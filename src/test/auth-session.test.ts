import { AuthApiError, AuthRetryableFetchError, type AuthChangeEvent, type Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest, isAccessError, onDeniedQueryCancellation } from "@/lib/api";
import { currentSessionScope, signOut, startAuth } from "@/lib/auth-session";
import { googleCallback, loginDestination, portalDestination } from "@/lib/auth-destination";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  refreshSession: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));

function session(id: string, version: number, userId = "runner"): Session {
  const claims = btoa(JSON.stringify({ session_id: id, v: version })).replace(/=+$/, "");
  return { access_token: `header.${claims}.signature`, refresh_token: `refresh-${version}`, user: { id: userId } } as Session;
}

const first = session("first", 1);
const refreshed = session("first", 2);
const second = session("second", 1, "other-runner");
const response = (status: number) => new Response("{}", { status, headers: { "Content-Type": "application/json" } });
const authResponse = (session: Session | null) => ({ data: { session }, error: null });

let stop: (() => void) | undefined;
let notify: (event: AuthChangeEvent, session: Session | null) => void;

async function start(initial = first) {
  auth.getSession.mockResolvedValue(authResponse(initial));
  stop = startAuth(null);
  await vi.waitFor(() => expect(currentSessionScope()?.session).toBe(initial));
  return currentSessionScope()!;
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  auth.onAuthStateChange.mockImplementation(callback => {
    notify = callback;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
});

afterEach(() => {
  stop?.();
  stop = undefined;
  vi.unstubAllGlobals();
});

describe("portal destinations", () => {
  it.each([
    "https://evil.example/portal", "//evil.example/portal", "/\\evil.example/portal",
    "/portal/../login", "/portal%2fprofile", "/privacy", "/portal\r",
  ])("falls back to the portal for %s", value => {
    expect(portalDestination(value)).toBe("/portal");
  });

  it("preserves weekly workout links and strips unrelated parameters", () => {
    const next = "/portal?view=plan&week=2026-10-12&date=2026-10-15#weekly-workout-title";
    expect(portalDestination(next)).toBe(next);
    expect(portalDestination("/portal?view=profile&code=secret&next=//evil.example&week=2026-10-12")).toBe("/portal?view=profile");
    expect(new URL(loginDestination(next), "https://example.test").searchParams.get("next")).toBe(next);
  });

  it("classifies callbacks without reflecting provider messages", () => {
    expect(googleCallback(new URL("https://example.test/portal#error=access_denied&error_description=private")))
      .toEqual({ notice: "cancelled" });
    expect(googleCallback(new URL("https://example.test/portal?error_code=server_error")))
      .toEqual({ notice: "callback-failed" });
    expect(googleCallback(new URL("https://example.test/portal?code=one-time-code")))
      .toEqual({ code: "one-time-code" });
    expect(googleCallback(new URL("https://example.test/privacy?code=one-time-code"))).toBeNull();
  });
});

describe("authenticated requests", () => {
  it("shares one refresh across concurrent 401s and replays eligible requests once", async () => {
    await start();
    let finishRefresh!: () => void;
    auth.refreshSession.mockImplementation(() => new Promise(resolve => {
      finishRefresh = () => resolve(authResponse(refreshed));
    }));
    const requests: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url, init: RequestInit) => {
      const token = new Headers(init.headers).get("Authorization");
      requests.push(`${init.method ?? "GET"} ${token}`);
      return response(token === `Bearer ${refreshed.access_token}` ? 200 : 401);
    }));

    const read = apiRequest("/plan");
    const bootstrap = apiRequest("/bootstrap", { method: "POST", replayAfterAuthentication: true });
    const mutation = apiRequest("/completion", { method: "PUT", body: { completed: true } });
    const mutationResult = expect(mutation).rejects.toMatchObject({ status: 401, message: "Your session was restored. Try again." });
    await vi.waitFor(() => expect(auth.refreshSession).toHaveBeenCalledOnce());
    finishRefresh();

    await expect(read).resolves.toEqual({});
    await expect(bootstrap).resolves.toEqual({});
    await mutationResult;
    expect(requests).toEqual([
      `GET Bearer ${first.access_token}`,
      `POST Bearer ${first.access_token}`,
      `PUT Bearer ${first.access_token}`,
      `GET Bearer ${refreshed.access_token}`,
      `POST Bearer ${refreshed.access_token}`,
    ]);
    expect(auth.refreshSession).toHaveBeenCalledOnce();
  });

  it.each(["503", "network", "response body"] as const)("preserves the access denial when replay fails with %s", async failure => {
    const scope = await start();
    auth.refreshSession.mockResolvedValue(authResponse(refreshed));
    const networkError = new TypeError("Connection lost");
    const interrupted = response(200);
    vi.spyOn(interrupted, "json").mockRejectedValue(networkError);
    const fetch = vi.fn().mockResolvedValueOnce(response(401));
    if (failure === "network") fetch.mockRejectedValueOnce(networkError);
    else fetch.mockResolvedValueOnce(failure === "503" ? response(503) : interrupted);
    vi.stubGlobal("fetch", fetch);

    const error = await apiRequest("/plan").catch(error => error);

    expect(isAccessError(error)).toBe(true);
    if (failure === "503") {
      expect(error).toHaveProperty("cause.status", 503);
    } else {
      expect(error).toHaveProperty("cause", networkError);
    }
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(auth.refreshSession).toHaveBeenCalledOnce();
    expect(currentSessionScope()).toBe(scope);
  });

  it("quarantines a repeatedly rejected stored session across app reloads", async () => {
    await start();
    auth.refreshSession.mockResolvedValue(authResponse(refreshed));
    const fetch = vi.fn(async () => response(401));
    vi.stubGlobal("fetch", fetch);

    await expect(apiRequest("/plan")).rejects.toMatchObject({ name: "AbortError" });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(auth.refreshSession).toHaveBeenCalledOnce();
    notify("TOKEN_REFRESHED", session("first", 3));
    expect(currentSessionScope()).toBeNull();

    stop?.();
    auth.getSession.mockResolvedValue(authResponse(refreshed));
    stop = startAuth(null);
    await vi.waitFor(() => expect(auth.getSession).toHaveBeenCalledTimes(3));
    expect(currentSessionScope()).toBeNull();
    notify("SIGNED_IN", second);
    expect(currentSessionScope()?.userId).toBe("other-runner");
  });

  it("requires a fresh sign-in when the refresh token is rejected", async () => {
    await start();
    auth.refreshSession.mockResolvedValue({ data: { session: null }, error: new AuthApiError("Expired", 400, "refresh_token_not_found") });
    vi.stubGlobal("fetch", vi.fn(async () => response(401)));
    await expect(apiRequest("/plan")).rejects.toMatchObject({ name: "AbortError" });
    expect(currentSessionScope()).toBeNull();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("keeps the session during resource denials and backend or auth outages", async () => {
    const scope = await start();
    auth.refreshSession.mockResolvedValue({ data: { session: null }, error: new AuthRetryableFetchError("Offline", 503) });
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(response(403))
      .mockResolvedValueOnce(response(503))
      .mockRejectedValueOnce(new TypeError("Network unavailable"))
      .mockResolvedValueOnce(response(401)));

    await expect(apiRequest("/progress")).rejects.toMatchObject({ status: 403 });
    const outage = await apiRequest("/plan").catch(error => error);
    expect(outage).toMatchObject({ status: 503 });
    expect(isAccessError(outage)).toBe(false);
    const offline = await apiRequest("/plan").catch(error => error);
    expect(offline).toMatchObject({ message: "Network unavailable" });
    expect(isAccessError(offline)).toBe(false);
    expect(auth.refreshSession).not.toHaveBeenCalled();
    await expect(apiRequest("/plan")).rejects.toMatchObject({ status: 401, message: /Check your connection/ });
    expect(currentSessionScope()).toBe(scope);
  });

  it("keeps a temporary refresh failure separate from the denial of another resource", async () => {
    await start();
    const outage = new AuthRetryableFetchError("Offline", 503);
    let failRefresh!: () => void;
    auth.refreshSession.mockImplementation(() => new Promise(resolve => {
      failRefresh = () => resolve({ data: { session: null }, error: outage });
    }));
    const fetch = vi.fn().mockResolvedValueOnce(response(401));
    vi.stubGlobal("fetch", fetch);

    const denied = apiRequest("/plan").catch(error => error);
    await vi.waitFor(() => expect(auth.refreshSession).toHaveBeenCalledOnce());
    const waiting = apiRequest("/progress").catch(error => error);
    failRefresh();

    expect(isAccessError(await denied)).toBe(true);
    expect(await waiting).toBe(outage);
    expect(isAccessError(await waiting)).toBe(false);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("discards late read, write and recovery results after a session change", async () => {
    await start();
    let finishRefresh!: () => void;
    auth.refreshSession.mockImplementation(() => new Promise(resolve => {
      finishRefresh = () => resolve(authResponse(refreshed));
    }));
    const lateResponses: ((value: Response) => void)[] = [];
    const fetch = vi.fn()
      .mockResolvedValueOnce(response(401))
      .mockImplementation(() => new Promise(resolve => lateResponses.push(resolve)));
    vi.stubGlobal("fetch", fetch);

    const recovering = apiRequest("/bootstrap");
    const read = apiRequest("/plan");
    const mutation = apiRequest("/profile", { method: "PUT" });
    const results = Promise.allSettled([recovering, read, mutation]);
    await vi.waitFor(() => expect(auth.refreshSession).toHaveBeenCalledOnce());
    const signal = fetch.mock.calls[1][1].signal as AbortSignal;
    notify("SIGNED_OUT", null);
    expect(signal.aborted).toBe(true);
    notify("SIGNED_IN", second);
    notify("TOKEN_REFRESHED", refreshed);
    lateResponses.forEach(resolve => resolve(response(200)));
    finishRefresh();

    for (const result of await results) {
      expect(result).toMatchObject({ status: "rejected", reason: { name: "AbortError" } });
    }
    expect(currentSessionScope()?.session).toBe(second);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("treats a failed replay from the previous account as cancelled", async () => {
    await start();
    auth.refreshSession.mockResolvedValue(authResponse(refreshed));
    let failReplay!: () => void;
    const fetch = vi.fn()
      .mockResolvedValueOnce(response(401))
      .mockImplementationOnce(() => new Promise((_resolve, reject) => {
        failReplay = () => reject(new TypeError("Connection lost"));
      }));
    vi.stubGlobal("fetch", fetch);

    const request = new AbortController();
    const evict = vi.fn();
    onDeniedQueryCancellation(request.signal, evict);
    const result = expect(apiRequest("/plan", { signal: request.signal })).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    notify("SIGNED_IN", second);
    request.abort();
    failReplay();

    await result;
    expect(currentSessionScope()?.session).toBe(second);
    expect(evict).not.toHaveBeenCalled();
  });

  it("retains the session on logout failure and retires it on success", async () => {
    const scope = await start();
    auth.signOut
      .mockResolvedValueOnce({ error: new AuthRetryableFetchError("Offline", 503) })
      .mockResolvedValueOnce({ error: null });

    await expect(signOut(scope)).rejects.toThrow("Offline");
    expect(currentSessionScope()).toBe(scope);
    expect(scope.controller.signal.aborted).toBe(false);

    await signOut(scope);
    expect(currentSessionScope()).toBeNull();
    expect(scope.controller.signal.aborted).toBe(true);
    notify("SIGNED_IN", first);
    expect(currentSessionScope()).toBeNull();
  });
});
