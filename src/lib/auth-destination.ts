const portalPath = "/portal";
const portalViews = ["plan", "profile", "connect", "progress"];
const portalAnchors = ["#portal-content", "#weekly-workout-title", "#weekly-schedule-title"];
const oauthAttemptKey = "rc-google-sign-in";

export function portalDestination(value: string | null | undefined) {
  if (!value || !/^\/portal(?:[?#]|$)/.test(value)) return portalPath;

  const url = new URL(value, "https://running-coach.invalid");
  const params = new URLSearchParams();
  const view = url.searchParams.get("view");
  if (view && portalViews.includes(view)) params.set("view", view);
  if (!params.has("view") || view === "plan") {
    for (const key of ["week", "date"]) {
      const date = url.searchParams.get(key);
      if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) params.set(key, date);
    }
  }

  return portalPath + (params.size ? "?" + params.toString() : "") +
    (portalAnchors.includes(url.hash) ? url.hash : "");
}

export function loginDestination(next?: string) {
  const destination = portalDestination(next);
  return destination === portalPath ? "/login" : "/login?" + new URLSearchParams({ next: destination });
}

export function rememberOAuthAttempt(destination: string) {
  sessionStorage.setItem(oauthAttemptKey, portalDestination(destination));
}

export function takeOAuthAttempt() {
  try {
    const destination = sessionStorage.getItem(oauthAttemptKey);
    sessionStorage.removeItem(oauthAttemptKey);
    return destination;
  } catch {
    return null;
  }
}

export type OAuthNotice = "cancelled" | "interrupted" | "callback-failed";

export function googleCallback({ pathname, search, hash }: { pathname: string; search: string; hash: string }) {
  // Keep the existing, allowlisted Supabase callback URL.
  if (pathname !== portalPath) return null;
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.slice(1));
  const get = (key: string) => query.get(key) ?? fragment.get(key);
  const code = get("code");
  const error = get("error");
  const errorCode = get("error_code");
  if (error || errorCode || get("error_description")) {
    return { notice: error === "access_denied" || errorCode === "access_denied" ? "cancelled" : "callback-failed" } as const;
  }
  if (code) return { code } as const;
  if (get("access_token")) return { notice: "interrupted" } as const;
  return null;
}
