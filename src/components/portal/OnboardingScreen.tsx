import { usePortalMutation } from "@/hooks/usePortalMutation";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { LayoutGroup, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import type { PortalBootstrapResponse } from "@/lib/portal-api";
import ConnectScreen from "@/components/portal/ConnectScreen";
import ProfileScreen, { type ProfileDraft } from "@/components/portal/ProfileScreen";
import "./onboarding.css";

type OnboardingScreenProps = {
  bootstrap: PortalBootstrapResponse;
  onRefresh: () => Promise<PortalBootstrapResponse | undefined>;
  refreshFailed?: boolean;
  profileDraft?: ProfileDraft | null;
  onProfileDraftChange?: (draft: ProfileDraft | null) => void;
  onProfileDirtyChange?: (dirty: boolean) => void;
};

const stepLabels = { connect: "Training source", profile: "Your profile" };
const steps = ["connect", "profile"] as const;

function providerLabel(provider: string | undefined) {
  return provider === "strava" ? "Strava" : provider === "intervals" ? "Intervals.icu" : "Connected";
}
const stepSpring = { type: "spring", stiffness: 380, damping: 36 } as const;

// Backend progression replaces controls immediately; motion never gates the next task.
function StepContent({ children }: { children: ReactNode; }) {
  const reduceMotion = useReducedMotion();
  return <motion.div
    style={{ opacity: 1 }}
    initial={reduceMotion ? false : { y: 7, opacity: 0.85 }}
    animate={{ y: 0, opacity: 1 }}
    transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
  >{children}</motion.div>;
}

export default function OnboardingScreen({ bootstrap, onRefresh, refreshFailed, profileDraft, onProfileDraftChange, onProfileDirtyChange }: OnboardingScreenProps) {
  const currentStep = bootstrap.nextStep === "connect_training_source" ? "connect" : "profile";
  const journeyId = useId();
  const reduceMotion = useReducedMotion();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(bootstrap.nextStep);
  const refresh = usePortalMutation({ mutationFn: onRefresh });
  // Refresh errors belong to the journey, not the child component's save/connect operation.
  const refreshSetup = async () => {
    try { return await refresh.mutateAsync(); } catch { return undefined; }
  };
  useEffect(() => {
    if (previousStep.current !== bootstrap.nextStep) {
      previousStep.current = bootstrap.nextStep;
      headingRef.current?.focus();
      headingRef.current?.scrollIntoView?.({ block: "start", behavior: "instant" });
    }
  }, [bootstrap.nextStep]);
  const title = currentStep === "connect" ? "Connect your training source" : "Set up your athlete profile";
  const description = currentStep === "connect"
    ? "Choose where you record your runs."
    : "Set your goal and choose the days you can run.";
  const completed = { connect: bootstrap.trainingProvider.connected, profile: bootstrap.profile.isComplete };
  const stepDetails = {
    connect: bootstrap.trainingProvider.connected ? providerLabel(bootstrap.trainingProvider.activeProvider) : "Choose a provider",
    profile: bootstrap.profile.isComplete ? "Profile saved" : "Goal and running days",
  };

  return (
    <MotionConfig reducedMotion={reduceMotion ? "always" : "never"} transition={reduceMotion ? { duration: 0 } : stepSpring}>
      <LayoutGroup id={journeyId}>
        <div className="onboarding-layout">
          <nav className="onboarding-journey" aria-label="Your setup">
            <ol className="onboarding-steps" aria-label="Setup progress">
              {steps.map((step, index) => <li key={step} aria-current={step === currentStep ? "step" : undefined} className={completed[step] ? "is-complete" : ""}>
                <span className="onboarding-step-number" aria-hidden="true">{completed[step] ? <motion.span initial={reduceMotion ? false : { scale: 0.7 }} animate={{ scale: 1 }}><Check size={14} /></motion.span> : index + 1}</span>
                <span className="onboarding-step-label">
                  {stepLabels[step]}
                  <span className="onboarding-step-detail">{stepDetails[step]}</span>
                </span>
                <span className="sr-only">{completed[step] ? ", complete" : step === currentStep ? ", current step" : ", upcoming"}</span>
              </li>)}
            </ol>
          </nav>
          <section className="onboarding-task" aria-labelledby="onboarding-title">
            <div className="portal-page-heading">
              <motion.h1 layout={reduceMotion ? false : "position"} transition={stepSpring} id="onboarding-title" ref={headingRef} tabIndex={-1}>{title}</motion.h1>
              <p>{description}</p>
            </div>
            {(refreshFailed ?? refresh.isError) && <div className="onboarding-refresh-error" role="alert"><p>We couldn’t check your setup. Your last loaded step is still here.</p><button type="button" className="portal-text-action" disabled={refresh.isPending} onClick={() => void refreshSetup()}>{refresh.isPending ? "Checking…" : "Try again"}</button></div>}
            <StepContent key={currentStep}>
              {bootstrap.nextStep === "connect_training_source" && <ConnectScreen athleteId={bootstrap.athleteId} trainingProvider={bootstrap.trainingProvider} variant="onboarding" onComplete={refreshSetup} />}
              {bootstrap.nextStep === "complete_profile" && <ProfileScreen athleteId={bootstrap.athleteId} variant="onboarding" onComplete={refreshSetup} onDirtyChange={onProfileDirtyChange} draft={profileDraft} onDraftChange={onProfileDraftChange} />}
            </StepContent>
          </section>
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
}
