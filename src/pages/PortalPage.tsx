import { PortalMutationScope } from "@/hooks/usePortalMutation";
import { PortalRefreshNotice } from "@/components/portal/PortalLoading";
import RunningCoachBrand, { RunningCoachMark } from "@/components/RunningCoachBrand";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Calendar, ChartNoAxesCombined, User, Link2, LogOut } from "lucide-react";
import { QueryCache, QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import ThemeSwitcher from "@/components/ThemeSwitcher";
import ConnectScreen from "@/components/portal/ConnectScreen";
import OnboardingScreen from "@/components/portal/OnboardingScreen";
import ProfileScreen, { type ProfileDraft } from "@/components/portal/ProfileScreen";
import ProgressScreen from "@/components/performance/ProgressScreen";
import WeeklyPlanScreen from "@/components/portal/WeeklyPlanScreen";
import "@/components/portal/portal.css";
import { Button } from "@/components/ui/button";
import { isAccessError, requestErrorMessage } from "@/lib/api";
import { googleCallback, loginDestination } from "@/lib/auth-destination";
import { assertActive, currentSessionScope, requireReauthentication, signOut, useAuthState } from "@/lib/auth-session";
import { bootstrapPortal } from "@/lib/portal-api";

type Tab = "plan" | "progress" | "connect" | "profile";
type ProfileFocusTarget = "race-goal" | null;

const bootstrapKey = ["portal", "bootstrap"] as const;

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

type SessionScope = NonNullable<ReturnType<typeof currentSessionScope>>;

export default function PortalPage() {
  const auth = useAuthState();
  const location = useLocation();
  const callback = googleCallback(location) ? auth.callback : undefined;
  if (auth.pending) return null;
  if (callback && auth.scope) {
    return <Navigate to={callback.destination} state={{ fromSignIn: true }} replace />;
  }
  if (!auth.scope) {
    const next = callback?.destination ?? location.pathname + location.search + location.hash;
    return <Navigate
      to={loginDestination(auth.reason === "logout" ? undefined : next)}
      state={{ oauthNotice: callback?.notice }}
      replace
    />;
  }
  return <PortalSession key={auth.scope.key} scope={auth.scope} />;
}

function PortalSession({ scope }: { scope: SessionScope }) {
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
  useEffect(() => {
    const clear = () => client.clear();
    const signal = scope.controller.signal;
    if (signal.aborted) clear();
    signal.addEventListener("abort", clear, { once: true });
    return () => {
      signal.removeEventListener("abort", clear);
      clear();
    };
  }, [client, scope]);

  return (
    <QueryClientProvider client={client}>
      <PortalMutationScope.Provider value={scope.controller.signal}>
        <PortalContent scope={scope} />
      </PortalMutationScope.Provider>
    </QueryClientProvider>
  );
}

function PortalContent({ scope }: { scope: SessionScope }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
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
  const [previousNextStep, setPreviousNextStep] = useState<Awaited<ReturnType<typeof bootstrapPortal>>["nextStep"] | null>(null);
  const wasInSetup = useRef(false);
  const focusOnOpen = useRef(Boolean(location.state?.fromSignIn));
  const logoutPending = useRef(false);
  const [logoutState, setLogoutState] = useState<"idle" | "pending" | "failed">("idle");
  const reduceMotion = useReducedMotion();

  const bootstrapQuery = useQuery({
    queryKey: bootstrapKey,
    queryFn: async ({ signal }) => {
      const bootstrap = await bootstrapPortal(signal);
      assertActive(scope.controller.signal);
      if (bootstrap.user.userId !== scope.userId) {
        requireReauthentication(scope, "identity-mismatch");
        assertActive(scope.controller.signal);
      }
      return bootstrap;
    },
    retry: false,
  });
  const bootstrap = !isAccessError(bootstrapQuery.error) ? bootstrapQuery.data : undefined;
  const athleteId = bootstrap?.athleteId;
  const nextStep = bootstrap?.nextStep;
  const isPortalReady = nextStep === "view_weekly_plan";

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
  }

  useEffect(() => {
    if ((bootstrap && focusOnOpen.current) || (isPortalReady && wasInSetup.current)) {
      focusOnOpen.current = false;
      document.getElementById("portal-content")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    wasInSetup.current = Boolean(nextStep && !isPortalReady);
  }, [bootstrap, isPortalReady, nextStep]);

  useEffect(() => {
    if (!hasUnsavedProfile || logoutState === "pending") return;
    const preventDraftLoss = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", preventDraftLoss);
    return () => window.removeEventListener("beforeunload", preventDraftLoss);
  }, [hasUnsavedProfile, logoutState]);

  const handleLogout = async () => {
    if (logoutPending.current) return;
    logoutPending.current = true;
    setLogoutState("pending");
    try {
      await signOut(scope);
    } catch {
      if (!scope.controller.signal.aborted) {
        logoutPending.current = false;
        setLogoutState("failed");
        document.getElementById("portal-logout")?.focus({ preventScroll: true });
      }
    }
  };

  const confirmNavigation = () => {
    const destination = pendingNavigation;
    setPendingNavigation(null);
    if (destination === "logout") {
      void handleLogout();
      return;
    }
    setProfileDirty(false);
    setProfileDraft(null);
    if (destination === "home") navigate("/");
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

  const pending = bootstrapQuery.isLoading && bootstrapQuery.errorUpdatedAt === 0;
  let gate: ReactNode;
  if (pending) {
    gate = (
      <div className="portal-opening" role="status">
        <span className="sr-only">Opening Running Coach…</span>
        <RunningCoachMark className="portal-opening-mark" />
      </div>
    );
  } else if (!bootstrap || !athleteId) {
    gate = (
      <PortalGate title="We couldn't open your portal">
        <p role="alert">{requestErrorMessage(
          bootstrapQuery.error,
          "We couldn’t load your setup. Try again to pick up where you left off.",
          "This account doesn’t have access to the portal.",
        )}</p>
        <Button className="mt-6 mr-3" disabled={bootstrapQuery.isFetching} onClick={() => void bootstrapQuery.refetch()}>
          {bootstrapQuery.isFetching ? "Trying again…" : "Try again"}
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
            <button
              id="portal-logout"
              type="button"
              disabled={pending}
              aria-disabled={logoutState === "pending"}
              aria-busy={logoutState === "pending"}
              onClick={() => {
                if (!logoutPending.current) {
                  if (hasUnsavedProfile) setPendingNavigation("logout");
                  else void handleLogout();
                }
              }}
              className="portal-logout"
            >
              <LogOut aria-hidden="true" />
              <span>Log out</span>
            </button>
            {logoutState === "pending" && <span className="sr-only" role="status">Signing out…</span>}
          </div>
        </div>
      </header>

      <main id="portal-content" tabIndex={-1} className={`portal-content ${pending ? "portal-content-opening" : progressOpen ? "portal-content-progress" : isPortalReady ? "" : "portal-content-onboarding"}`}>
        {logoutState === "failed" && (
          <p className="portal-inline-error" role="alert">We couldn’t sign you out. Try again.</p>
        )}
        {bootstrap && (isPortalReady || progressOpen) && bootstrapQuery.isRefetchError && (
          <PortalRefreshNotice
            message="Your portal setup couldn’t refresh."
            refreshing={bootstrapQuery.isFetching}
            onRetry={() => void bootstrapQuery.refetch()}
          />
        )}
        {!bootstrap || !athleteId ? gate : isPortalReady || progressOpen ? (
          <motion.div
            key={activeTab}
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
