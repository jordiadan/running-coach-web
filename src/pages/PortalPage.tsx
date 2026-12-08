import RunningCoachBrand from "@/components/RunningCoachBrand";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Calendar, ChartNoAxesCombined, User, Link2, LogOut } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import ThemeSwitcher from "@/components/ThemeSwitcher";
import ConnectScreen from "@/components/portal/ConnectScreen";
import OnboardingScreen from "@/components/portal/OnboardingScreen";
import ProfileScreen, { type ProfileDraft } from "@/components/portal/ProfileScreen";
import ProgressScreen from "@/components/performance/ProgressScreen";
import WeeklyPlanScreen from "@/components/portal/WeeklyPlanScreen";
import "@/components/portal/portal.css";
import { Button } from "@/components/ui/button";
import { bootstrapPortal } from "@/lib/portal-api";
import { supabase } from "@/integrations/supabase/client";

type Tab = "plan" | "progress" | "connect" | "profile";
type ProfileFocusTarget = "race-goal" | null;

const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: "plan", label: "Weekly Plan", icon: Calendar },
  { id: "progress", label: "Progress", icon: ChartNoAxesCombined },
  { id: "connect", label: "Connect", icon: Link2 },
  { id: "profile", label: "Profile", icon: User },
];

function PortalGate({ title, loading = false, children }: { title: string; loading?: boolean; children?: ReactNode }) {
  return (
    <div className="portal-gate">
      <RunningCoachBrand />
      <main className="portal-gate-content">
        <h1 role={loading ? "status" : undefined}>{title}</h1>
        {children}
        {loading && <div className="portal-gate-progress" aria-hidden="true"><span /><span /><span /></div>}
      </main>
    </div>
  );
}

export default function PortalPage() {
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
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [showReadyTransition, setShowReadyTransition] = useState(false);
  const [previousNextStep, setPreviousNextStep] = useState<Awaited<ReturnType<typeof bootstrapPortal>>["nextStep"] | null>(null);
  const focusPortalOnMountRef = useRef(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setHasSession(Boolean(data.session));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setHasSession(Boolean(session));
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const bootstrapQuery = useQuery({
    queryKey: ["portal", "bootstrap"],
    queryFn: bootstrapPortal,
    enabled: hasSession === true,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.nextStep === "prepare_weekly_plan" ? 5000 : false,
  });
  const athleteId = bootstrapQuery.data?.athleteId;
  const nextStep = bootstrapQuery.data?.nextStep;
  const isPortalReady = nextStep === "view_weekly_plan" && !showReadyTransition;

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

  if (hasSession === null || (hasSession && bootstrapQuery.isLoading)) {
    return <PortalGate title={hasSession === null ? "Checking your session…" : "Loading your portal…"} loading />;
  }

  if (hasSession === false) {
    return (
      <PortalGate title="You need to sign in first">
        <p>Continue with Google to open your training plan.</p>
        <Button asChild className="mt-6" data-gate-primary>
          <Link to="/login" replace>Back to login</Link>
        </Button>
      </PortalGate>
    );
  }

  if (!bootstrapQuery.data || !athleteId) {
    return (
      <PortalGate title="We couldn't open your portal">
        <p role="alert">We couldn't load your setup. Try again to pick up where you left off.</p>
        <Button className="mt-6 mr-3" data-gate-primary disabled={bootstrapQuery.isFetching} onClick={() => void bootstrapQuery.refetch()}>
          {bootstrapQuery.isFetching ? "Trying again…" : "Try again"}
        </Button>
        <Button className="mt-6" variant="hero-outline" data-gate-secondary onClick={handleLogout}>
          Sign out
        </Button>
      </PortalGate>
    );
  }

  const canReviewDisconnectedHistory =
    bootstrapQuery.data.profile.isComplete && nextStep === "connect_training_source";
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
            <button type="button" onClick={() => hasUnsavedProfile ? setPendingNavigation("logout") : void handleLogout()} className="portal-logout">
              <LogOut aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        </div>
      </header>

      <main id="portal-content" tabIndex={-1} className={`portal-content ${progressOpen ? "portal-content-progress" : isPortalReady ? "" : "portal-content-onboarding"}`}>
        {isPortalReady || progressOpen ? (
          <motion.div
            key="portal-shell"
            ref={node => {
              if (node && focusPortalOnMountRef.current) {
                focusPortalOnMountRef.current = false;
                document.getElementById("portal-content")?.focus();
              }
            }}
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.16 }}
          >
            <motion.div
              key={activeTab}
              initial={reduceMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.16 }}
            >
              {activeTab === "plan" && (
                <WeeklyPlanScreen
                  key={`${searchParams.get("week")}:${searchParams.get("date")}`}
                  initialWeekStartDate={searchParams.get("week")}
                  initialSessionDate={searchParams.get("date")}
                  athleteId={athleteId}
                  targetWeekStartDate={bootstrapQuery.data.weeklyPlan.targetWeekStartDate}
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
                  trainingProvider={bootstrapQuery.data.trainingProvider}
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
          </motion.div>
        ) : (
          <motion.div
            key="onboarding-shell"
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.16 }}
          >
            <OnboardingScreen
              bootstrap={bootstrapQuery.data}
              onRefresh={async () => {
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
