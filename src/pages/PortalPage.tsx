import RunningCoachBrand, { RunningCoachMark } from "@/components/RunningCoachBrand";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Calendar, ChartNoAxesCombined, User, Link2, LogOut } from "lucide-react";
import { QueryCache, QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import ThemeSwitcher from "@/components/ThemeSwitcher";
import ConnectScreen from "@/components/portal/ConnectScreen";
import OnboardingScreen from "@/components/portal/OnboardingScreen";
import ProfileScreen, { type ProfileDraft } from "@/components/portal/ProfileScreen";
import ProgressScreen from "@/components/performance/ProgressScreen";
import WeeklyPlanScreen from "@/components/portal/WeeklyPlanScreen";
import "@/components/portal/portal.css";
import { Button } from "@/components/ui/button";
import { ApiError, isAccessError } from "@/lib/api";
import { bootstrapPortal } from "@/lib/portal-api";
import { supabase } from "@/integrations/supabase/client";

type Tab = "plan" | "progress" | "connect" | "profile";
type ProfileFocusTarget = "race-goal" | null;

const bootstrapKey = ["portal", "bootstrap"] as const;

function getSessionId(session: Session | null) {
  try {
    // Supabase keeps this claim stable across access-token refreshes.
    const payload = session?.access_token?.split(".")[1];
    if (!payload) return null;
    const { session_id } = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof session_id === "string" ? session_id : null;
  } catch {
    return null;
  }
}

const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: "plan", label: "Weekly Plan", icon: Calendar },
  { id: "progress", label: "Progress", icon: ChartNoAxesCombined },
  { id: "connect", label: "Connect", icon: Link2 },
  { id: "profile", label: "Profile", icon: User },
];

function PortalGate({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="portal-gate">
      <h1>{title}</h1>
      {children}
    </section>
  );
}

export default function PortalPage() {
  const [session, setSession] = useState<{ userId: string | null | undefined; sessionId: string | null; scope: number }>({
    userId: undefined,
    sessionId: null,
    scope: 0,
  });

  useEffect(() => {
    let mounted = true;
    let receivedAuthEvent = false;

    const updateSession = (session: Session | null) => {
      if (!mounted) return;
      const userId = session?.user?.id ?? null;
      const sessionId = getSessionId(session);
      setSession(current => current.userId === userId && current.sessionId === sessionId ? current : {
        userId,
        sessionId,
        scope: current.userId ? current.scope + 1 : current.scope,
      });
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      receivedAuthEvent = true;
      updateSession(session);
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!receivedAuthEvent) updateSession(error ? null : data.session);
    }, () => {
      if (!receivedAuthEvent) updateSession(null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  return <PortalSession key={session.scope} userId={session.userId} />;
}

function PortalSession({ userId }: { userId: string | null | undefined }) {
  // Keep queries, mutations and drafts within the current authenticated session.
  const [client] = useState(() => {
    const queryCache = new QueryCache({
      onError: (error, query) => {
        if (!isAccessError(error)) return;
        // Keep the error and retry state, but remove the last authorized result.
        query.setState({ data: undefined });
        if (query.queryKey[1] === "bootstrap") {
          // A denied portal gate also invalidates data loaded behind it.
          for (const otherQuery of queryCache.getAll()) {
            if (otherQuery !== query) queryCache.remove(otherQuery);
          }
        }
      },
    });
    return new QueryClient({
      queryCache,
      defaultOptions: { queries: { retry: (count, error) => !isAccessError(error) && count < 3 } },
    });
  });
  useEffect(() => () => client.clear(), [client]);

  return (
    <QueryClientProvider client={client}>
      <PortalContent userId={userId} />
    </QueryClientProvider>
  );
}

function PortalContent({ userId }: { userId: string | null | undefined }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("view");
  const activeTab: Tab = requestedTab === "profile" || requestedTab === "connect" || requestedTab === "progress" ? requestedTab : "plan";
  const setActiveTab = useCallback((tab: Tab) => {
    setSearchParams(previous => { const next = new URLSearchParams(previous); next.set("view", tab); next.delete("week"); next.delete("date"); return next; });
  }, [setSearchParams]);
  const [profileDirty, setProfileDirty] = useState(false);
  const [profileDraft, setProfileDraft] = useState<ProfileDraft | null>(null);
  const hasUnsavedProfile = profileDirty || profileDraft !== null;
  const [pendingNavigation, setPendingNavigation] = useState<Tab | "home" | "logout" | null>(null);
  const [profileFocusTarget, setProfileFocusTarget] = useState<ProfileFocusTarget>(null);
  const [showReadyTransition, setShowReadyTransition] = useState(false);
  const [previousNextStep, setPreviousNextStep] = useState<Awaited<ReturnType<typeof bootstrapPortal>>["nextStep"] | null>(null);
  const focusPortalOnMountRef = useRef(false);
  const reduceMotion = useReducedMotion();

  const bootstrapQuery = useQuery({
    queryKey: bootstrapKey,
    queryFn: async () => {
      const bootstrap = await bootstrapPortal();
      if (bootstrap.user.userId !== userId) {
        throw new ApiError("Portal account does not match the session", 403, null);
      }
      return bootstrap;
    },
    enabled: Boolean(userId),
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.nextStep === "prepare_weekly_plan" ? 5000 : false,
  });
  const bootstrap = userId && !isAccessError(bootstrapQuery.error) ? bootstrapQuery.data : undefined;
  const athleteId = bootstrap?.athleteId;
  const nextStep = bootstrap?.nextStep;
  const isPortalReady = nextStep === "view_weekly_plan" && !showReadyTransition;

  if (isAccessError(bootstrapQuery.error) && (hasUnsavedProfile || pendingNavigation)) {
    setProfileDirty(false);
    setProfileDraft(null);
    setPendingNavigation(null);
  }

  if (nextStep && nextStep !== previousNextStep) {
    setPreviousNextStep(nextStep);

    if (previousNextStep === "complete_profile") {
      setProfileDirty(false);
      setProfileDraft(null);
    }

    if (previousNextStep !== null && nextStep === "view_weekly_plan") {
      setShowReadyTransition(true);
    }
  }

  useEffect(() => {
    if (!hasUnsavedProfile) return;
    const preventDraftLoss = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", preventDraftLoss);
    return () => window.removeEventListener("beforeunload", preventDraftLoss);
  }, [hasUnsavedProfile]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/login", { replace: true });
  };

  const confirmNavigation = () => {
    const destination = pendingNavigation;
    setPendingNavigation(null);
    setProfileDirty(false);
    setProfileDraft(null);
    if (destination === "home") navigate("/");
    else if (destination === "logout") void handleLogout();
    else if (destination) { setActiveTab(destination); window.scrollTo({ top: 0, behavior: "instant" }); }
  };

  const guardNavigation = (event: React.MouseEvent<HTMLAnchorElement>, destination: Tab | "home") => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    if (hasUnsavedProfile && (destination === "home" || (destination !== activeTab && destination !== "profile"))) {
      event.preventDefault();
      setPendingNavigation(destination);
      return;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const handleSetNextGoal = useCallback(() => {
    setActiveTab("profile");
    setProfileFocusTarget("race-goal");
  }, [setActiveTab]);

  const handleProfileFocusTargetHandled = useCallback(() => {
    setProfileFocusTarget(null);
  }, []);

  const pending = userId === undefined ||
    (bootstrapQuery.isLoading && bootstrapQuery.errorUpdatedAt === 0);
  let gate: ReactNode;
  if (pending) {
    gate = (
      <div className="portal-opening" role="status">
        <span className="sr-only">Opening Running Coach…</span>
        <RunningCoachMark className="portal-opening-mark" />
      </div>
    );
  } else if (userId === null) {
    gate = (
      <PortalGate title="You need to sign in first">
        <p>Continue with Google to open your training plan.</p>
        <Button asChild className="mt-6">
          <Link to="/login" replace>Back to login</Link>
        </Button>
      </PortalGate>
    );
  } else if (!bootstrap || !athleteId) {
    gate = (
      <PortalGate title="We couldn't open your portal">
        <p role="alert">We couldn't load your setup. Try again to pick up where you left off.</p>
        <Button className="mt-6 mr-3" disabled={bootstrapQuery.isFetching} onClick={() => void bootstrapQuery.refetch()}>
          {bootstrapQuery.isFetching ? "Trying again…" : "Try again"}
        </Button>
        <Button className="mt-6" variant="hero-outline" onClick={handleLogout}>
          Sign out
        </Button>
      </PortalGate>
    );
  }

  const canReviewDisconnectedHistory =
    bootstrap?.profile.isComplete && nextStep === "connect_training_source";
  const progressOpen = activeTab === "progress" && (isPortalReady || canReviewDisconnectedHistory);
  const visibleTabs = isPortalReady
    ? tabs
    : tabs.filter(({ id }) => id === "connect" || id === "progress");

  return (
    <div className="portal-app min-h-screen bg-background">
      <a href="#portal-content" className="portal-skip">Skip to content</a>
      <header className="portal-header">
        <div className="portal-header-inner">
          <RunningCoachBrand
            onClick={event => guardNavigation(event, "home")}
          />
          {(isPortalReady || canReviewDisconnectedHistory) && (
            <nav className={`portal-navigation ${isPortalReady ? "" : "portal-navigation-reconnect"}`} aria-label="Main navigation">
              {visibleTabs.map((tab) => {
                const destination = new URLSearchParams(searchParams);
                destination.set("view", tab.id);
                destination.delete("week");
                destination.delete("date");
                return <Link
                  key={tab.id}
                  to={{ search: destination.toString() }}
                  onClick={event => guardNavigation(event, tab.id)}
                  aria-current={(isPortalReady || progressOpen ? activeTab : "connect") === tab.id ? "page" : undefined}
                  aria-controls="portal-content"
                  className="portal-nav-item"
                >
                  <tab.icon aria-hidden="true" strokeWidth={1.75} />
                  <span>{tab.label}</span>
                </Link>;
              })}
            </nav>
          )}
          <div className="portal-account-actions">
            <ThemeSwitcher />
            <button type="button" disabled={!bootstrap} onClick={() => hasUnsavedProfile ? setPendingNavigation("logout") : void handleLogout()} className="portal-logout">
              <LogOut aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        </div>
      </header>

      <main id="portal-content" tabIndex={-1} className={`portal-content ${pending ? "portal-content-opening" : progressOpen ? "portal-content-progress" : isPortalReady ? "" : "portal-content-onboarding"}`}>
        {!bootstrap || !athleteId ? gate : isPortalReady || progressOpen ? (
          <motion.div
            key={activeTab}
            ref={node => {
              if (node && focusPortalOnMountRef.current) {
                focusPortalOnMountRef.current = false;
                document.getElementById("portal-content")?.focus();
              }
            }}
            initial={reduceMotion ? false : { opacity: 0.92 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.16 }}
          >
            {activeTab === "plan" && (
              <WeeklyPlanScreen
                key={`${searchParams.get("week")}:${searchParams.get("date")}`}
                initialWeekStartDate={searchParams.get("week")}
                initialSessionDate={searchParams.get("date")}
                athleteId={athleteId}
                targetWeekStartDate={bootstrap.weeklyPlan.targetWeekStartDate}
                isPreparing={false}
                onRefresh={() => bootstrapQuery.refetch()}
                onSetNextGoal={handleSetNextGoal}
              />
            )}
            {activeTab === "progress" && (
              <ProgressScreen
                athleteId={athleteId}
                canOpenWeeklyPlan={isPortalReady}
              />
            )}
            {activeTab === "connect" && (
              <ConnectScreen
                athleteId={athleteId}
                trainingProvider={bootstrap.trainingProvider}
              />
            )}
            {activeTab === "profile" && (
              <ProfileScreen
                athleteId={athleteId}
                focusTarget={profileFocusTarget}
                onFocusTargetHandled={handleProfileFocusTargetHandled}
                onDirtyChange={setProfileDirty}
                draft={profileDraft}
                onDraftChange={setProfileDraft}
              />
            )}
          </motion.div>
        ) : (
          <motion.div
            key="onboarding-shell"
            initial={reduceMotion ? false : { opacity: 0.92 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.16 }}
          >
            <OnboardingScreen
              bootstrap={bootstrap}
              onRefresh={async () => {
                if (!queryClient.getQueryState(bootstrapKey)) return;
                const result = await bootstrapQuery.refetch();
                if (result.isError) throw result.error;
                return result.data;
              }}
              refreshFailed={bootstrapQuery.isError}
              profileDraft={profileDraft}
              onProfileDraftChange={setProfileDraft}
              onProfileDirtyChange={setProfileDirty}
              onEnterPortal={() => {
                focusPortalOnMountRef.current = true;
                setActiveTab("plan");
                setShowReadyTransition(false);
                window.scrollTo({ top: 0, behavior: "instant" });
              }}
            />
          </motion.div>
        )}
      </main>
      <AlertDialog open={pendingNavigation !== null} onOpenChange={open => { if (!open) setPendingNavigation(null); }}>
        <AlertDialogContent className="portal-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>Your profile has unsaved changes. Stay here to save them, or discard them and continue.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction className="portal-dialog-confirm" onClick={confirmNavigation}>Discard changes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
