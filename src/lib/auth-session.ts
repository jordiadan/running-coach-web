import { useSyncExternalStore } from "react";
import { isAuthRefreshDiscardedError, isAuthRetryableFetchError, type Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { googleCallback, portalDestination, takeOAuthAttempt, type OAuthNotice } from "./auth-destination";

type ReauthenticationReason = "expired" | "identity-mismatch";
type SignInReason = ReauthenticationReason | "logout";

const rejectedSessionKey = "rc-rejected-auth-session";

type SessionScope = {
  key: number;
  userId: string;
  sessionId: string | null;
  controller: AbortController;
  session: Session;
  recovery: Promise<Session | null> | null;
  recoveredToken: string | null;
  signingOut: boolean;
};

type AuthState = {
  pending: boolean;
  unavailable: boolean;
  scope: SessionScope | null;
  reason?: SignInReason;
  callback?: { destination: string; notice?: OAuthNotice };
};

const initialState: AuthState = { pending: true, unavailable: false, scope: null };
let state = initialState;
let nextScopeKey = 0;
const listeners = new Set<() => void>();
const retiredSessions = new Set<string>();

function publish(update: Partial<AuthState>) {
  state = { ...state, ...update };
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useAuthState() {
  return useSyncExternalStore(subscribe, () => state);
}

export function assertActive(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Request aborted", "AbortError");
}

export function currentSessionScope() {
  return state.scope;
}

function withSessionLock<T>(operation: () => Promise<T>) {
  // Coordinate explicit auth operations across tabs where Web Locks are available.
  return navigator.locks ? navigator.locks.request("running-coach-session", operation) : operation();
}

function readSessionId(session: Session) {
  try {
    // This claim identifies the cache lifetime. The backend verifies the JWT.
    const payload = session.access_token?.split(".")[1];
    if (!payload) return null;
    const { session_id } = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof session_id === "string" ? session_id : null;
  } catch {
    return null;
  }
}

function retire(scope: SessionScope) {
  if (scope.sessionId) retiredSessions.add(scope.sessionId);
  scope.controller.abort();
}

function rejectedReason(sessionId: string | null, marker: string | null): ReauthenticationReason | undefined {
  if (!sessionId) return undefined;
  if (marker === `identity-mismatch:${sessionId}`) return "identity-mismatch";
  if (marker === `expired:${sessionId}`) return "expired";
}

function replaceSession(session: Session | null, reason?: SignInReason) {
  const previous = state.scope;
  const userId = session?.user?.id;
  if (!session || !userId) {
    if (previous) retire(previous);
    publish({ scope: null, pending: false, unavailable: false, reason: reason ?? state.reason });
    return;
  }

  const sessionId = readSessionId(session);
  const rejected = rejectedReason(sessionId, localStorage.getItem(rejectedSessionKey));
  if (rejected) {
    if (!previous) publish({ pending: false, unavailable: false, reason: rejected });
    return;
  }
  if (sessionId && retiredSessions.has(sessionId)) return;
  if (previous && previous.userId === userId && previous.sessionId === sessionId) {
    previous.session = session;
    if (state.pending) publish({ pending: false, unavailable: false });
    return;
  }
  if (previous) retire(previous);
  publish({
    scope: {
      key: ++nextScopeKey, userId, sessionId, session, controller: new AbortController(),
      recovery: null, recoveredToken: null, signingOut: false,
    },
    pending: false,
    unavailable: false,
    reason: undefined,
  });
}

export function requireReauthentication(scope: SessionScope, reason: ReauthenticationReason) {
  if (scope !== state.scope) return;
  // A fresh tab or an SDK token refresh must not reopen a rejected session.
  try {
    if (scope.sessionId) localStorage.setItem(rejectedSessionKey, `${reason}:${scope.sessionId}`);
  } finally {
    replaceSession(null, reason);
  }
}

let checkSession: (() => Promise<void>) | undefined;

export function retrySessionCheck() {
  return checkSession?.();
}

export function startAuth(callback: ReturnType<typeof googleCallback>) {
  let active = true;
  let authEvents = 0;
  let checkingCallback = Boolean(callback);

  const handleStorage = (event: StorageEvent) => {
    const scope = state.scope;
    if (event.key !== rejectedSessionKey || !scope) return;
    const rejected = rejectedReason(scope.sessionId, event.newValue);
    if (rejected) replaceSession(null, rejected);
  };
  window.addEventListener("storage", handleStorage);

  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
    if (!active || checkingCallback || event === "INITIAL_SESSION") return;
    authEvents++;
    const scope = state.scope;
    const reason = event === "SIGNED_OUT" && scope
      ? scope.signingOut ? "logout" : scope.recovery ? "expired" : undefined
      : undefined;
    replaceSession(session, reason);
  });

  checkSession = async () => {
    const atStart = authEvents;
    publish({ pending: true });
    try {
      const { data, error } = await supabase.auth.getSession();
      if (!active || authEvents !== atStart) return;
      if (error && isAuthRetryableFetchError(error)) {
        publish({ pending: false, unavailable: true });
      } else {
        replaceSession(data.session);
        if (error) publish({ reason: state.reason ?? "expired" });
      }
    } catch {
      if (active && authEvents === atStart) publish({ pending: false, unavailable: true });
    }
  };

  if (callback) {
    void (async () => {
      const attempt = takeOAuthAttempt();
      const destination = portalDestination(attempt);
      let notice: OAuthNotice | undefined = callback.notice;
      let session: Session | null = null;
      if (!notice && !attempt) notice = "interrupted";
      const code = callback.code;
      if (!notice && code) {
        try {
          const { data, error } = await withSessionLock(() => supabase.auth.exchangeCodeForSession(code));
          if (!error) session = data.session;
        } catch {
          // A failed exchange returns to the existing sign-in action.
        }
        if (!session) notice = "callback-failed";
      }
      if (!active) return;
      checkingCallback = false;
      publish({ callback: { destination, notice } });
      if (session) replaceSession(session);
      else await checkSession?.();
    })();
  } else {
    void checkSession();
  }

  return () => {
    active = false;
    checkSession = undefined;
    subscription.unsubscribe();
    window.removeEventListener("storage", handleStorage);
    state.scope?.controller.abort();
    state = initialState;
    retiredSessions.clear();
  };
}

function matchesScope(session: Session, scope: SessionScope) {
  return session.user.id === scope.userId && readSessionId(session) === scope.sessionId;
}

function acceptRecoveredSession(scope: SessionScope, session: Session) {
  scope.recoveredToken = session.access_token;
  scope.session = session;
  return session;
}

export function recoverSession(scope: SessionScope, rejectedToken: string) {
  if (scope !== state.scope || scope.signingOut) return Promise.resolve(null);
  if (scope.recovery) return scope.recovery;
  if (scope.session.access_token !== rejectedToken) return Promise.resolve(scope.session);
  if (scope.recoveredToken === rejectedToken) {
    requireReauthentication(scope, "expired");
    return Promise.resolve(null);
  }

  const attempt = async () => {
    if (scope !== state.scope || scope.signingOut) return null;
    const { data: current, error: sessionError } = await supabase.auth.getSession();
    if (scope !== state.scope || scope.signingOut) return null;
    if (sessionError && isAuthRetryableFetchError(sessionError)) throw sessionError;

    const session = current.session;
    if (session && !matchesScope(session, scope)) {
      replaceSession(session);
      return null;
    }
    if (session && session.access_token !== rejectedToken) {
      return acceptRecoveredSession(scope, session);
    }

    if (session) {
      const refreshed = await supabase.auth.refreshSession({ refresh_token: session.refresh_token });
      if (scope !== state.scope || scope.signingOut) return null;
      // Supabase can discard our refresh if another client rotated the stored token first.
      const result = isAuthRefreshDiscardedError(refreshed.error) ? await supabase.auth.getSession() : refreshed;
      if (scope !== state.scope || scope.signingOut) return null;
      if (isAuthRetryableFetchError(result.error)) throw result.error;
      const updated = result.data.session;
      if (updated && !matchesScope(updated, scope)) {
        replaceSession(updated);
        return null;
      }
      if (updated && updated.access_token !== rejectedToken) return acceptRecoveredSession(scope, updated);
    }

    requireReauthentication(scope, "expired");
    return null;
  };

  scope.recovery = withSessionLock(attempt).finally(() => { scope.recovery = null; });
  return scope.recovery;
}

export async function signOut(scope: SessionScope) {
  if (scope !== state.scope || scope.signingOut) return;
  scope.signingOut = true;
  try {
    await withSessionLock(async () => {
      if (scope !== state.scope) return;
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (scope !== state.scope) return;
      if (sessionError) throw sessionError;
      if (data.session && !matchesScope(data.session, scope)) {
        replaceSession(data.session);
        return;
      }

      // Retain cross-device logout and clear private state after confirmation.
      const { error } = await supabase.auth.signOut({ scope: "global" });
      if (scope !== state.scope) return;
      if (error) throw error;
      replaceSession(null, "logout");
    });
  } finally {
    scope.signingOut = false;
  }
}
