import { assertActive, currentSessionScope, recoverSession, requireReauthentication } from "./auth-session";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

class SessionRecoveryError extends ApiError {
  constructor(restored: boolean) {
    super(restored
      ? "Your session was restored. Try again."
      : "We couldn’t restore your session. Check your connection and try again.", 401, null);
  }
}

class AuthenticationReplayError extends Error {
  constructor(readonly cause: unknown) {
    super("Could not verify access after session recovery.");
    this.name = "AuthenticationReplayError";
  }
}

export function isForbidden(error: unknown) {
  return error instanceof ApiError && error.status === 403;
}

export function isAccessError(error: unknown) {
  return error instanceof AuthenticationReplayError ||
    (error instanceof ApiError && error.status === 401) || isForbidden(error);
}

export function requestErrorMessage(error: unknown, fallback: string, forbidden: string) {
  if (isForbidden(error)) return forbidden;
  if (error instanceof SessionRecoveryError) return error.message;
  return fallback;
}

const deniedQueryCancellationHandlers = new WeakMap<AbortSignal, () => void>();

export function onDeniedQueryCancellation(signal: AbortSignal, evict: () => void) {
  deniedQueryCancellationHandlers.set(signal, evict);
}

type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  replayAfterAuthentication?: boolean;
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const scope = currentSessionScope();
  if (!scope) throw new DOMException("Session ended", "AbortError");

  const { headers, body, signal: requestSignal, replayAfterAuthentication, ...request } = options;
  const sessionSignal = scope.controller.signal;
  const controller = requestSignal ? new AbortController() : null;
  const abort = () => controller?.abort();
  if (requestSignal) {
    requestSignal.addEventListener("abort", abort);
    sessionSignal.addEventListener("abort", abort);
    if (requestSignal.aborted || sessionSignal.aborted) abort();
  }
  const signal = controller?.signal ?? sessionSignal;
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Content-Type", "application/json");

  const send = (token: string) => {
    assertActive(signal);
    requestHeaders.set("Authorization", `Bearer ${token}`);
    return fetch(`${API_BASE_URL}${path}`, {
      ...request,
      cache: "no-store",
      headers: requestHeaders,
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  };

  const recover = async (rejectedToken: string) => {
    try {
      return await recoverSession(scope, rejectedToken);
    } catch {
      assertActive(signal);
      throw new SessionRecoveryError(false);
    }
  };

  let replaying = false;
  try {
    // Only this request’s own 401 marks its resource as denied.
    if (scope.recovery) await scope.recovery;
    const token = scope.session.access_token;
    let response = await send(token);
    assertActive(signal);
    if (requestSignal && (response.status === 401 || response.status === 403)) {
      const evict = deniedQueryCancellationHandlers.get(requestSignal);
      if (evict) {
        requestSignal.addEventListener("abort", () => {
          if (!sessionSignal.aborted) evict();
        }, { once: true });
      }
    }
    if (response.status === 401) {
      const recovered = await recover(token);
      assertActive(signal);
      if (recovered) {
        const method = (request.method ?? "GET").toUpperCase();
        if (method !== "GET" && method !== "HEAD" && !replayAfterAuthentication) {
          throw new SessionRecoveryError(true);
        }
        replaying = true;
        response = await send(recovered.access_token);
        assertActive(signal);
        if (response.status === 401 && scope.session.access_token === recovered.access_token) {
          requireReauthentication(scope, "expired");
          assertActive(signal);
        }
      }
    }

    const contentType = response.headers.get("content-type") ?? "";
    const bodyRead = contentType.includes("application/json") ? response.json() : response.text();
    const payload = await (replaying && response.ok ? bodyRead : bodyRead.catch(() => null));
    assertActive(signal);

    if (!response.ok) {
      throw new ApiError(
        typeof payload === "object" && payload !== null && "message" in payload
          ? String(payload.message)
          : `Request failed with status ${response.status}`,
        response.status,
        payload,
      );
    }

    return payload as T;
  } catch (error) {
    assertActive(signal);
    if (replaying && !isAccessError(error)) {
      // The failed replay did not re-establish access to the cached resource.
      throw new AuthenticationReplayError(error);
    }
    throw error;
  } finally {
    requestSignal?.removeEventListener("abort", abort);
    sessionSignal.removeEventListener("abort", abort);
  }
}
