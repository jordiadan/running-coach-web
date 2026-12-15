import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import RunningCoachBrand from "@/components/RunningCoachBrand";
import finishImage from "@/assets/landing/course-finish.webp";
import "./public.css";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { portalDestination, rememberOAuthAttempt, takeOAuthAttempt, type OAuthNotice } from "@/lib/auth-destination";
import { retrySessionCheck, useAuthState } from "@/lib/auth-session";

const oauthMessages: Record<OAuthNotice, string> = {
  cancelled: "Google sign-in was cancelled. Try again when you’re ready.",
  interrupted: "Google sign-in was interrupted. Start again to continue.",
  "callback-failed": "We couldn’t complete Google sign-in. Please try again.",
};

export default function LoginPage() {
  const auth = useAuthState();
  const location = useLocation();
  const destination = portalDestination(new URLSearchParams(location.search).get("next"));
  const heading = useRef<HTMLHeadingElement>(null);
  const starting = useRef(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const oauthNotice: OAuthNotice | undefined = location.state?.oauthNotice;

  useEffect(() => {
    if (auth.pending || auth.scope) return;
    heading.current?.focus({ preventScroll: true });
  }, [auth.pending, auth.scope]);

  useEffect(() => {
    const interrupted = () => {
      if (!takeOAuthAttempt()) return;
      starting.current = false;
      setIsLoading(false);
      setErrorMessage(oauthMessages.interrupted);
    };

    interrupted();
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) interrupted(); };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  const handleGoogleSignIn = async () => {
    if (starting.current) return;
    starting.current = true;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      rememberOAuthAttempt(destination);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/portal`,
          ...(auth.reason === "identity-mismatch" ? { queryParams: { prompt: "select_account" } } : {}),
        },
      });
      if (!error) return;
    } catch {
      // Treat a thrown network or storage error like a failed sign-in start.
    }

    takeOAuthAttempt();
    starting.current = false;
    setIsLoading(false);
    setErrorMessage("We couldn’t open Google sign-in. Please try again.");
  };

  if (auth.pending && !auth.unavailable) return null;
  if (auth.scope) return <Navigate to={destination} state={{ fromSignIn: true }} replace />;

  const notice = errorMessage ?? (oauthNotice && !isLoading ? oauthMessages[oauthNotice] : undefined);
  const reauthentication = auth.reason === "expired" || auth.reason === "identity-mismatch";

  return (
    <div className="public-site sign-in">
      <main className="sign-in-content">
        <RunningCoachBrand />
        <div className="sign-in-form">
          <h1 ref={heading} tabIndex={-1}>{reauthentication ? "Sign in again" : "Sign in"}</h1>
          <p>{auth.unavailable
            ? "We couldn’t check your session. Check your connection and try again."
            : auth.reason === "identity-mismatch"
              ? "We couldn’t verify your portal account. Choose your Running Coach account in Google."
              : reauthentication
                ? "Your session ended. Continue with Google to pick up where you left off."
                : "Open your weekly plan and pick up where you left off."}</p>
          {auth.unavailable ? (
            <Button
              className="sign-in-google"
              aria-busy={auth.pending}
              aria-disabled={auth.pending}
              onClick={() => { if (!auth.pending) void retrySessionCheck(); }}
            >
              {auth.pending ? "Checking…" : "Try again"}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="lg"
              className="sign-in-google"
              onClick={handleGoogleSignIn}
              aria-disabled={isLoading}
              aria-busy={isLoading}
            >
              <svg className="w-5 h-5" aria-hidden="true" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              {isLoading ? "Opening Google…" : "Continue with Google"}
            </Button>
          )}
          {notice && <p className="sign-in-error" role="alert">{notice}</p>}
        </div>
        <Link className="sign-in-privacy" to="/privacy">Privacy policy</Link>
      </main>
      <div className="sign-in-photo" aria-hidden="true">
        <img src={finishImage} alt="" width={1550} height={1034} fetchPriority="high" />
        <svg viewBox="0 0 640 400" preserveAspectRatio="none" fill="none">
          <path d="M-20 369 92 320 198 338 318 278 397 282 531 234 660 242" vectorEffect="non-scaling-stroke" />
          <path d="m318 272 6 6-6 6-6-6Z" className="sign-in-waypoint" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
    </div>
  );
}
