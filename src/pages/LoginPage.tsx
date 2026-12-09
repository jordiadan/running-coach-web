import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import RunningCoachBrand from "@/components/RunningCoachBrand";
import finishImage from "@/assets/landing/course-finish.webp";
import "./public.css";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export default function LoginPage() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    supabase.auth.getSession().then(({ data, error }) => {
      if (ignore) return;

      if (error) {
        setErrorMessage("We couldn't check your current session.");
        return;
      }

      if (data.session) {
        navigate("/portal", { replace: true });
      }
    });

    return () => {
      ignore = true;
    };
  }, [navigate]);

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setErrorMessage(null);

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/portal`,
      },
    });

    if (error) {
      setErrorMessage("Google sign-in could not be started.");
      setIsLoading(false);
    }
  };

  return (
    <div className="public-site sign-in">
      <main className="sign-in-content">
        <RunningCoachBrand />
        <div className="sign-in-form">
          <h1>Sign in</h1>
          <p>Open your weekly plan and pick up where you left off.</p>
          <Button
            variant="outline"
            size="lg"
            className="sign-in-google"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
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
          {errorMessage ? <p className="sign-in-error" role="alert">{errorMessage}</p> : null}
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
