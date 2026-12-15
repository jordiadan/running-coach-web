import { usePortalMutation } from "@/hooks/usePortalMutation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { addDays, differenceInCalendarWeeks, format, parseISO, startOfWeek } from "date-fns";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  ArrowDown,
  ArrowUp,
  CircleMinus,
  CircleHelp,
  CircleX,
  Minus,
  ExternalLink,
  Flag,
  CalendarOff,
  Check,
  Circle,
  Pause,
  Heart,
  RefreshCcw,
  ChevronDown,
  CornerUpLeft,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, isAccessError, requestErrorMessage } from "@/lib/api";
import { portalQuerySignal } from "@/lib/portal-query";
import {
  getCurrentUserWeeklyCoachScreen,
  isWeeklyCoachScreenNotFoundError,
  retryCurrentUserWeeklyPlanGeneration,
  setCurrentUserRaceGoalOutcome,
  setCurrentUserWeeklyCoachSessionCompletion,
  type CurrentUserWeeklyCoachScreen,
  type GoalOutcomeStatus,
  type GoalTimelineState,
  type WeeklyCoachSession,
  type WorkoutExecutionEvaluation,
} from "@/lib/portal-api";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { PortalPlaceholder, PortalRefreshNotice } from "@/components/portal/PortalLoading";
import WeekNavigator from "@/components/portal/WeekNavigator";
import WorkoutSteps from "@/components/portal/WorkoutSteps";
import "./portal.css";
import "./weekly-plan.css";
import "./weekly-plan-mobile.css";
import "./selected-workout.css";

type WeeklyPlanScreenProps = {
  athleteId: string;
  onSetNextGoal?: () => void;
  initialWeekStartDate?: string | null;
  initialSessionDate?: string | null;
};

const weekDayOrder = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

const shortDayLabels: Record<string, string> = {
  MON: "Mon",
  TUE: "Tue",
  WED: "Wed",
  THU: "Thu",
  FRI: "Fri",
  SAT: "Sat",
  SUN: "Sun",
};

const intensityLabels: Record<string, string> = {
  LOW: "Low",
  MODERATE: "Moderate",
  HIGH: "High",
  REST: "Rest",
};

const modalityLabels: Record<string, string> = {
  RUN: "Run",
  STRENGTH: "Strength",
  MOBILITY: "Mobility",
  REST: "Rest",
};

const runTypeLabels: Record<string, string> = {
  EASY: "Easy",
  RECOVERY: "Recovery",
  LONG_RUN: "Long run",
  TEMPO: "Tempo",
  VO2: "VO₂ max",
};

const raceProgressPhases = [
  { name: "BASE", weeks: [1, 8] },
  { name: "BUILD", weeks: [9, 16] },
  { name: "PEAK", weeks: [17, 20] },
  { name: "TAPER", weeks: [21, 22] },
] as const;

type GoalTimelineDisplayState = GoalTimelineState | "LEGACY_PAST";

type GoalTimelineDisplay = {
  state: GoalTimelineDisplayState;
  sectionLabel: string;
  badgeLabel: string;
  badgeClassName: string;
  dayLabel?: {
    value: string;
    unit?: string;
  };
};

type GoalOutcomeAction = Exclude<GoalOutcomeStatus, "UNKNOWN">;


function formatWeekType(weekType: string) {
  if (!weekType) return "Planned week";
  return weekType
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function shortDayLabel(day: string) {
  return shortDayLabels[day] ?? day;
}

function dayOrderIndex(day: string) {
  const index = weekDayOrder.findIndex((item) => item === day);
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

function dayCodeForDate(date: Date) {
  return weekDayOrder[(date.getDay() + 6) % 7];
}

function formatDecimal(value: number | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value % 1 === 0 ? String(value) : value.toFixed(1);
}

function SyncedActivityBadge({ session }: { session: WeeklyCoachSession }) {
  const activity = session.syncedActivity;
  if (!activity) return null;
  if (activity.provider !== "STRAVA" && activity.provider !== "INTERVALS") {
    return (
      <span className="weekly-provider">
        Synced activity{activity.provider ? ` · ${activity.provider}` : ""}
      </span>
    );
  }
  const providerName =
    activity.provider === "STRAVA"
      ? "Strava"
      : activity.provider === "INTERVALS"
        ? "Intervals"
        : activity.provider;
  if (!activity.activityUrl) {
    return (
      <span
        className="weekly-provider"
        aria-label={`Synced from ${providerName ?? "activity source"}`}
      >
        Synced{providerName ? ` from ${providerName}` : " activity"}
      </span>
    );
  }
  return (
    <a
      href={activity.activityUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="weekly-provider"
      aria-label={`View on ${providerName ?? "activity source"} (opens in a new tab)`}
    >
      {activity.provider === "STRAVA" ? (
        <span className="weekly-provider-logo">
          <img src="/strava-echelon-white.svg" alt="" width={10} height={12} />
        </span>
      ) : null}
      View on {providerName}
      <ExternalLink size={13} aria-hidden="true" />
    </a>
  );
}

const executionMarks = {
  ON_TARGET: Check,
  AS_PLANNED: Check,
  SHORTER: ArrowDown,
  LONGER: ArrowUp,
  TOO_HIGH: ArrowUp,
  TOO_LOW: ArrowDown,
  MIXED: CircleMinus,
  PARTIAL: CircleMinus,
  OFF_PLAN: CircleX,
  NOT_APPLICABLE: Minus,
  UNKNOWN: CircleHelp,
};

function executionVerdicts(evaluation: Extract<WorkoutExecutionEvaluation, { status: "EVALUATED" }>) {
  const durationLabels: Record<
    Extract<
      WorkoutExecutionEvaluation,
      { status: "EVALUATED" }
    >["durationExecution"],
    string
  > = {
    ON_TARGET: "As planned",
    SHORTER: "Shorter than planned",
    LONGER: "Longer than planned",
    UNKNOWN: "Not enough data",
  };
  const intensityLabels: Record<
    Extract<
      WorkoutExecutionEvaluation,
      { status: "EVALUATED" }
    >["intensityExecution"],
    string
  > = {
    ON_TARGET: "As planned",
    TOO_HIGH: "Higher than planned",
    TOO_LOW: "Lower than planned",
    MIXED: "Mixed",
    UNKNOWN: "Not enough data",
  };
  const structureLabels: Record<
    Extract<
      WorkoutExecutionEvaluation,
      { status: "EVALUATED" }
    >["structureExecution"],
    string
  > = {
    AS_PLANNED: "As planned",
    PARTIAL: "Partly followed",
    OFF_PLAN: "Different from plan",
    NOT_APPLICABLE: "Not applicable",
    UNKNOWN: "Not enough data",
  };
  return [
    { label: "Duration", value: durationLabels[evaluation.durationExecution], status: evaluation.durationExecution },
    { label: "Intensity", value: intensityLabels[evaluation.intensityExecution], status: evaluation.intensityExecution },
    { label: "Structure", value: structureLabels[evaluation.structureExecution], status: evaluation.structureExecution },
  ];
}

function ExecutionFeedbackDetails({
  evaluation,
}: {
  evaluation?: WorkoutExecutionEvaluation;
}) {
  if (!evaluation || evaluation.status === "INSUFFICIENT_EVIDENCE") {
    return (
      <section className="weekly-execution">
        <h3>Execution feedback</h3>
        <p>
          {evaluation
            ? "Not enough activity data to evaluate this workout."
            : "No execution evaluation available."}
        </p>
      </section>
    );
  }
  return (
    <section
      className="weekly-execution"
      aria-label="Compared with plan"
    >
      <div className="weekly-execution-heading">
        <h3>Execution feedback</h3>
        <p className="weekly-execution-score">
          <strong role="img" aria-label={`Execution score ${evaluation.score} out of 100`}>
            {evaluation.score}<small>/100</small>
          </strong>
          <span aria-hidden="true">Execution score</span>
        </p>
      </div>
      <dl>
        {executionVerdicts(evaluation).map(({ label, value, status }) => {
          const Mark = executionMarks[status];
          const onTarget = status === "ON_TARGET" || status === "AS_PLANNED";
          return (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <Mark size={16} className={onTarget ? "is-on-target" : undefined} aria-hidden="true" />
                {value}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function RecordedActivity({ session, scale }: { session: WeeklyCoachSession; scale: number }) {
  const activity = session.syncedActivity;
  if (!activity) return null;

  const planned = plannedWorkoutMinutes(session);
  const recorded = recordedWorkoutMinutes(session);
  const plannedPosition = planned === undefined ? undefined : boundedPercent(planned, scale);
  const delta = planned !== undefined && recorded !== undefined
    ? (Math.round(recorded * 10) - Math.round(planned * 10)) / 10
    : undefined;
  const distance = Number.isFinite(activity.distanceKm) && activity.distanceKm >= 0 &&
    (session.modality === "RUN" || activity.distanceKm > 0) ? activity.distanceKm : undefined;

  const showExecution = canShowExecution(session);
  return (
    <section className="weekly-recorded" aria-label="Recorded activity" data-execution={showExecution}>
      <header className="weekly-recorded-heading">
        <h3>Recorded activity</h3>
        <div className="weekly-recorded-source">
          {distance !== undefined ? (
            <p className="weekly-recorded-distance">
              <strong>{formatDecimal(distance)} km</strong>
              <span className="sr-only">Distance</span>
            </p>
          ) : null}
          <SyncedActivityBadge session={session} />
        </div>
      </header>
      <div className="weekly-duration-comparison">
        <div className="weekly-duration-heading">
          <h4>Duration</h4>
          {delta !== undefined ? (
            <p>{delta === 0 ? "Same duration" : `${formatDecimal(Math.abs(delta))} min ${delta > 0 ? "over" : "under"} plan`}</p>
          ) : null}
        </div>
        <dl aria-label="Planned and recorded duration">
          {[
            { label: "Planned", minutes: planned },
            { label: "Recorded", minutes: recorded },
          ].map(({ label, minutes }) => (
            <div key={label} className={label === "Recorded" ? "is-recorded" : undefined}>
              <dt>{label}</dt>
              <dd>
                <span className="weekly-recorded-track" aria-hidden="true">
                  {minutes !== undefined ? (
                    <span style={{ width: `${boundedPercent(minutes, scale)}%` }} />
                  ) : null}
                  {label === "Recorded" && minutes !== undefined && plannedPosition !== undefined ? (
                    <i style={{ left: `${plannedPosition}%` }} />
                  ) : null}
                </span>
                <strong>{minutes === undefined ? "Unavailable" : `${formatDecimal(minutes)} min`}</strong>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {showExecution ? <ExecutionFeedbackDetails evaluation={session.executionEvaluation} /> : null}
    </section>
  );
}

function formatWeekRangeLabel(start: Date, end: Date) {
  const sameMonth = format(start, "MMM yyyy") === format(end, "MMM yyyy");
  const sameYear = format(start, "yyyy") === format(end, "yyyy");

  if (sameMonth) {
    return `${format(start, "MMM d")} – ${format(end, "d, yyyy")}`;
  }

  if (sameYear) {
    return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
  }

  return `${format(start, "MMM d, yyyy")} – ${format(end, "MMM d, yyyy")}`;
}

function boundedPercent(value: number, max: number) {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(100, (value / max) * 100));
}

function deriveGoalTimelineDisplay(
  goal: CurrentUserWeeklyCoachScreen["goal"],
): GoalTimelineDisplay | undefined {
  if (!goal) return undefined;

  const legacyDaysToGoal = Number.isFinite(goal.daysToGoal)
    ? goal.daysToGoal
    : undefined;
  const state: GoalTimelineDisplayState =
    goal.goalTimelineState ??
    (typeof legacyDaysToGoal === "number" && legacyDaysToGoal < 0
      ? "LEGACY_PAST"
      : "UPCOMING");

  const futureDays =
    goal.daysUntilGoal ??
    (typeof legacyDaysToGoal === "number"
      ? Math.max(0, legacyDaysToGoal)
      : undefined);
  const pastDays =
    goal.daysSinceGoal ??
    (typeof legacyDaysToGoal === "number" && legacyDaysToGoal < 0
      ? Math.abs(legacyDaysToGoal)
      : undefined);

  const badgeClassNames: Record<GoalTimelineDisplayState, string> = {
    UPCOMING: "border-border bg-muted/40 text-muted-foreground",
    RACE_WEEK: "border-accent/20 bg-accent/10 text-accent",
    RACE_DAY: "border-primary/20 bg-primary/10 text-primary",
    POST_GOAL: "border-primary/20 bg-primary/10 text-primary",
    EXPIRED: "border-muted-foreground/20 bg-muted/50 text-muted-foreground",
    LEGACY_PAST: "border-accent/20 bg-accent/10 text-accent",
  };

  const meta: Record<
    GoalTimelineDisplayState,
    Pick<GoalTimelineDisplay, "sectionLabel" | "badgeLabel">
  > = {
    UPCOMING: { sectionLabel: "Road to race", badgeLabel: "Upcoming" },
    RACE_WEEK: { sectionLabel: "Road to race", badgeLabel: "Race week" },
    RACE_DAY: { sectionLabel: "Today is the day", badgeLabel: "Race day" },
    POST_GOAL: { sectionLabel: "Post-race", badgeLabel: "Recovery window" },
    EXPIRED: { sectionLabel: "Past goal", badgeLabel: "Expired" },
    LEGACY_PAST: { sectionLabel: "Past goal", badgeLabel: "Result not logged" },
  };

  const dayLabel = (() => {
    if (state === "RACE_DAY") return { value: "Today" };
    if (
      state === "POST_GOAL" ||
      state === "EXPIRED" ||
      state === "LEGACY_PAST"
    ) {
      return typeof pastDays === "number"
        ? { value: `${pastDays}d`, unit: "ago" }
        : undefined;
    }

    return typeof futureDays === "number"
      ? { value: `${futureDays}`, unit: "d to go" }
      : undefined;
  })();

  return {
    state,
    sectionLabel: meta[state].sectionLabel,
    badgeLabel: meta[state].badgeLabel,
    badgeClassName: badgeClassNames[state],
    dayLabel,
  };
}

function canSetGoalOutcome(
  goal: CurrentUserWeeklyCoachScreen["goal"],
  timeline: GoalTimelineDisplay,
) {
  if (!goal) return false;

  const outcomeStatus = goal.goalOutcomeStatus ?? "UNKNOWN";
  return (
    outcomeStatus === "UNKNOWN" &&
    (timeline.state === "RACE_DAY" || timeline.state === "POST_GOAL")
  );
}

function nextGoalCtaLabel(
  goal: CurrentUserWeeklyCoachScreen["goal"],
  timeline: GoalTimelineDisplay,
) {
  if (!goal) return undefined;

  const outcomeStatus = goal.goalOutcomeStatus ?? "UNKNOWN";

  if (outcomeStatus === "COMPLETED") return "Plan next race";
  if (outcomeStatus === "SKIPPED") return "Set new goal";
  if (timeline.state === "EXPIRED") return "Set next goal";

  return undefined;
}

function goalOutcomeErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.status === 409) {
    return "Race outcome can only be set on or after race day.";
  }

  return requestErrorMessage(error, "Could not update race outcome. Try again.", "This account can’t update the race outcome.");
}

function WorkoutGuidance({ session, mobile }: { session: WeeklyCoachSession; mobile: boolean }) {
  const isRest = session.modality === "REST";
  const isRun = session.modality === "RUN";
  const { instructions, workout } = session;
  const notes = isRun && !workout && instructions === undefined ? undefined : session.notes;
  const focus = session.strengthFocus;
  const hasInstructions = Boolean(workout || instructions);
  const hasPrescription = hasInstructions || Boolean(focus?.length || isRun);
  const placement = session.placementReason;
  const notesTitle = isRest ? "Recovery notes" : "Coaching notes";
  const coaching = <>{placement ? <p>{placement}</p> : null}{notes ? <p>{notes}</p> : null}</>;

  return (
    <div className="weekly-guidance">
      {hasPrescription ? (
        <div className="weekly-workout-prescription">
          {hasInstructions || isRun ? (
            <section aria-label="Workout instructions">
              <h3>{session.syncedActivity ? "Original prescription" : "Workout instructions"}</h3>
              {workout ? (
                <WorkoutSteps workout={workout} />
              ) : instructions ? (
                <p className="weekly-workout-instructions">{instructions}</p>
              ) : (
                <p className="weekly-guidance-empty">Structured workout instructions are unavailable for this session.</p>
              )}
            </section>
          ) : null}
          {focus?.length ? (
            <section>
              <h3>Strength focus</h3>
              <ul className="weekly-strength-focus" aria-label="Strength focus">
                {focus.map((item, index) => <li key={index}>{item}</li>)}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
      {placement || notes ? (
        mobile && hasInstructions ? (
          <details className="weekly-disclosure weekly-coaching-notes">
            <summary>{notesTitle}<ChevronDown size={18} aria-hidden="true" /></summary>
            {coaching}
          </details>
        ) : (
          <section aria-label={notesTitle} className="weekly-coaching-notes">
            <h3>{notesTitle}</h3>
            {coaching}
          </section>
        )
      ) : null}
      {!hasPrescription && !notes && !placement ? (
        <p className="weekly-guidance-empty">
          {isRest ? "No training session planned for this day." : "No workout guidance available for this session."}
        </p>
      ) : null}
    </div>
  );
}

function plannedWorkoutMinutes(session: WeeklyCoachSession) {
  // The decoder also uses zero for a missing planned duration.
  return session.modality !== "REST" && Number.isFinite(session.durationMinutes) && session.durationMinutes > 0
    ? session.durationMinutes
    : undefined;
}

function sessionMinutes(value: number | undefined) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, value)
    : 0;
}

function getWeekLoad(sessions: WeeklyCoachSession[]) {
  const training = sessions.filter(session => session.modality !== "REST");
  return {
    training,
    planned: training.reduce((total, session) => total + sessionMinutes(session.durationMinutes), 0),
    completed: training.filter(session => session.completed === true).length,
    hasCompletion: training.some(session => typeof session.completed === "boolean"),
    maxMinutes: Math.max(0, ...sessions.flatMap(session => [
      plannedWorkoutMinutes(session) ?? 0,
      recordedWorkoutMinutes(session) ?? 0,
    ])),
  };
}

const workoutStates = {
  missing: { label: "No session available", compact: "None", icon: Minus },
  rest: { label: "Scheduled rest", compact: "Rest", icon: Pause },
  manual: { label: "Marked complete", compact: "Done", icon: Check },
  done: { label: "Completed", compact: "Done", icon: Check },
  recorded: { label: "Recorded · completion unconfirmed", compact: "Logged", icon: Activity },
  unconfirmed: { label: "Completion unconfirmed", compact: "Pending", icon: CircleHelp },
  planned: { label: "Planned", compact: "Planned", icon: Circle },
  upcoming: { label: "Upcoming", compact: "Ahead", icon: Circle },
} as const;

function workoutState(session: WeeklyCoachSession | undefined, elapsed: boolean, today: boolean) {
  if (!session) return "missing";
  if (session.modality === "REST") return "rest";
  if (session.completed === true) return session.completionSource === "MANUAL" ? "manual" : "done";
  if (session.syncedActivity) return "recorded";
  if (elapsed) return "unconfirmed";
  return today ? "planned" : "upcoming";
}

function recordedWorkoutMinutes(session: WeeklyCoachSession | undefined) {
  const minutes = session?.syncedActivity?.durationMinutes;
  return typeof minutes === "number" && Number.isFinite(minutes) && minutes >= 0 ? minutes : undefined;
}

function focusWorkout() {
  requestAnimationFrame(() => {
    const title = document.getElementById("weekly-workout-title");
    title?.focus({ preventScroll: true });
    title?.scrollIntoView?.({ block: "nearest" });
  });
}

function canShowExecution(session: WeeklyCoachSession) {
  return session.completed === true && session.modality === "RUN" &&
    ["EASY", "RECOVERY", "LONG_RUN", "TEMPO", "VO2"].includes(session.type) &&
    Boolean(session.syncedActivity);
}

function WeekMap({
  sessions,
  selectedDay,
  todayDay,
  weekStartDate,
  maxMinutes,
  scale,
  elapsedThrough,
  mobile,
  onSelect,
}: {
  sessions: WeeklyCoachSession[];
  selectedDay: string;
  todayDay?: string;
  weekStartDate: string;
  maxMinutes: number;
  scale: number;
  elapsedThrough: number;
  mobile: boolean;
  onSelect: (day: string) => void;
}) {
  const id = useId();
  const reduceMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});
  const byDay = new Map(sessions.map(session => [session.day, session]));
  const weekStart = parseISO(weekStartDate);
  const compact = mobile && !expanded;

  if (!mobile && expanded) setExpanded(false);

  function moveSelection(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setExpanded(false);
      focusWorkout();
      return;
    }
    const last = weekDayOrder.length - 1;
    const previous = index === 0 ? last : index - 1;
    const following = index === last ? 0 : index + 1;
    const next = {
      ArrowLeft: previous,
      ArrowUp: previous,
      ArrowRight: following,
      ArrowDown: following,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const day = weekDayOrder[next];
    onSelect(day);
    tabs.current[day]?.focus();
  }

  return (
    <div className="weekly-map" data-compact={compact}>
      <div className="weekly-map-header">
        <h2 id="weekly-schedule-title" tabIndex={-1}>Your schedule</h2>
        {!compact && maxMinutes > 0 ? <span>Scale 0–{formatDecimal(scale)} min</span> : null}
        {mobile ? (
          <button type="button" className="weekly-schedule-trigger" aria-expanded={expanded}
            aria-controls={id} onClick={() => setExpanded(value => !value)}>
            {expanded ? "Compact week" : "Full schedule"}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <div className="weekly-map-grid" id={id} role="tablist" aria-label="Sessions by day"
        aria-orientation={compact ? "horizontal" : "vertical"}>
        {weekDayOrder.map((day, index) => {
          const session = byDay.get(day);
          const date = addDays(weekStart, index);
          const selected = day === selectedDay;
          const isToday = day === todayDay;
          const elapsed = index < elapsedThrough;
          const state = workoutState(session, elapsed, isToday);
          const { label, compact: compactLabel, icon: Icon } = workoutStates[state];
          const title = session?.title || (session ? modalityLabels[session.modality] || "Workout" : label);
          const trainingType = session && state !== "rest"
            ? (session.modality === "RUN" ? runTypeLabels[session.type] : undefined)
              ?? modalityLabels[session.modality]
              ?? "Workout"
            : undefined;
          const planned = session ? plannedWorkoutMinutes(session) : undefined;
          const recorded = recordedWorkoutMinutes(session);
          const evaluation = session && canShowExecution(session) ? session.executionEvaluation : undefined;
          const score = evaluation?.status === "EVALUATED" ? evaluation.score : undefined;
          const insufficient = evaluation?.status === "INSUFFICIENT_EVIDENCE";
          const keySession = session?.role === "KEY";
          const showCompactDuration = (state === "planned" || state === "upcoming") && planned !== undefined;
          return (
            <button
              key={day}
              type="button"
              role="tab"
              id={`week-day-${day}`}
              ref={node => { tabs.current[day] = node; }}
              className="weekly-map-station"
              data-state={state}
              data-position={isToday ? "current" : elapsed ? "elapsed" : "ahead"}
              tabIndex={selected ? 0 : -1}
              aria-selected={selected}
              aria-current={isToday ? "date" : undefined}
              aria-controls="weekly-workout-panel"
              aria-label={`${format(date, "EEEE, MMMM d")}${isToday ? ", Today" : ""}: ${title}`}
              aria-describedby={session ? `week-day-${day}-summary` : undefined}
              onClick={() => {
                onSelect(day);
                if (compact || !mobile) return;
                setExpanded(false);
                tabs.current[day]?.focus({ preventScroll: true });
                requestAnimationFrame(() => tabs.current[day]?.scrollIntoView?.({ block: "nearest" }));
              }}
              onKeyDown={event => moveSelection(event, index)}
            >
              {selected && !compact ? (
                <motion.span
                  className="weekly-map-selection"
                  layoutId={reduceMotion ? undefined : `${id}-week-selection`}
                  transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
                  aria-hidden="true"
                />
              ) : null}
              <span className="weekly-map-node" aria-hidden="true"><Icon size={12} /></span>
              <span className="weekly-map-day" aria-hidden="true">
                <span>{compact && isToday ? "Today" : shortDayLabel(day)}</span>
                <time dateTime={format(date, "yyyy-MM-dd")}>{format(date, "d")}</time>
                {compact && keySession && <i className="weekly-key-marker" />}
              </span>
              {compact ? (
                <>
                  {trainingType && <strong className="weekly-map-type" aria-hidden="true">{trainingType}</strong>}
                  <span className="weekly-map-compact" aria-hidden="true">
                    {showCompactDuration ? <b>{formatDecimal(planned)} min</b> : compactLabel}
                  </span>
                </>
              ) : (
                <>
                  <span className="weekly-map-info" aria-hidden="true">
                    {isToday && <span className="weekly-map-today">Today</span>}
                    <strong>{title}{keySession && <span className="weekly-map-key"><i className="weekly-key-marker" />Key</span>}</strong>
                    {session && <span className="weekly-map-status">{label}</span>}
                    {score !== undefined && <span className="weekly-map-score">Execution <b>{score}/100</b></span>}
                    {insufficient && <span>Not enough data to evaluate</span>}
                  </span>
                  {(planned !== undefined || recorded !== undefined) && (
                    <span className="weekly-map-durations" aria-hidden="true">
                      {([
                        ["Planned", planned],
                        ["Recorded", recorded],
                      ] as const).map(([name, minutes]) => minutes !== undefined && (
                        <span className="weekly-map-duration" data-duration={name} key={name}>
                          <span>{name}</span>
                          <i><span style={{ width: `${boundedPercent(minutes, scale)}%` }} /></i>
                          <b>{formatDecimal(minutes)} min</b>
                        </span>
                      ))}
                    </span>
                  )}
                </>
              )}
              {session && <span id={`week-day-${day}-summary`} className="sr-only">
                {label}
                {keySession ? ", key session" : ""}
                {compact && trainingType ? `, ${trainingType}` : ""}
                {planned === undefined ? (state === "rest" ? "" : ", planned duration unavailable") : `, ${formatDecimal(planned)} min planned`}
                {recorded === undefined ? "" : `, ${formatDecimal(recorded)} min recorded`}
                {score === undefined ? "" : `, execution score ${score} out of 100`}
                {insufficient ? ", not enough data to evaluate" : ""}
              </span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SelectedWorkout({
  session,
  day,
  todayDay,
  mobile,
  date,
  scale,
  returnToToday,
  elapsed,
  upNextDay,
  next,
  isCurrentWeek,
  isPending,
  saveMessage,
  onComplete,
  onSelectNext,
}: {
  session?: WeeklyCoachSession;
  day: string;
  todayDay?: string;
  mobile: boolean;
  date: Date;
  scale: number;
  returnToToday?: () => void;
  elapsed: boolean;
  upNextDay?: string;
  next?: WeeklyCoachSession;
  isCurrentWeek: boolean;
  isPending: boolean;
  saveMessage: string;
  onComplete: () => void;
  onSelectNext: (day: string) => void;
}) {
  const reduceMotion = useReducedMotion();
  const isRest = session?.modality === "REST";
  const isDone = session?.completed === true && !isRest;
  const isToday = todayDay === day;
  const isNext = upNextDay === day;
  const activity = session?.syncedActivity;
  const canComplete = isCurrentWeek && !isRest && typeof session?.completed === "boolean";
  const modality = session ? modalityLabels[session.modality] ?? session.modality : "";
  const state = workoutState(session, elapsed, isToday);
  const { label, icon: StatusIcon } = workoutStates[state];
  const planned = session ? plannedWorkoutMinutes(session) : undefined;
  const intensity = session ? intensityLabels[session.intensityCategory] ?? session.intensityCategory : undefined;
  const headingText = session ? session.title || modality || "Workout" : label;

  return (
    <div
      className="weekly-workout-panel"
      role="tabpanel"
      id="weekly-workout-panel"
      aria-labelledby={`week-day-${day}`}
      tabIndex={0}
    >
      <section
        className="weekly-workout"
        aria-label={isToday ? "Today's session" : isNext ? "Next session" : "Selected workout"}
      >
        <div className="weekly-session-toolbar">
          <div className="weekly-workout-date">
            {isToday ? <strong>Today</strong> : null}
            <time dateTime={format(date, "yyyy-MM-dd")}>{format(date, "EEEE, MMM d")}</time>
          </div>
          {returnToToday ? (
            <button type="button" className="weekly-today-trigger" onClick={() => {
              returnToToday();
              focusWorkout();
            }}>
              <CornerUpLeft size={15} aria-hidden="true" /> Today
            </button>
          ) : null}
        </div>
        <header className="weekly-workout-heading">
          <h2 id="weekly-workout-title" tabIndex={-1}>{headingText}</h2>
          {session ? (
            <div className="weekly-workout-status" data-state={state}>
              <span><StatusIcon size={16} aria-hidden="true" />{label}</span>
              {session.role === "KEY" ? <span className="weekly-workout-key"><i className="weekly-key-marker" />Key session</span> : null}
            </div>
          ) : null}
          {session && !isRest ? (
            <p className="weekly-workout-meta">
              {[modality, intensity ? `${intensity} intensity` : ""].filter(Boolean).join(" · ")}
              {!activity && planned === undefined ? <span>Planned duration unavailable</span> : null}
            </p>
          ) : null}
          {planned !== undefined && !activity ? (
            <p className="weekly-workout-measure">
              <strong>{formatDecimal(planned)} <small>min</small></strong><span>Planned</span>
            </p>
          ) : null}
        </header>
        <motion.div
          key={day}
          className="weekly-workout-body"
          initial={reduceMotion ? false : { opacity: 0.72, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          {session && activity ? (
            <RecordedActivity session={session} scale={scale} />
          ) : null}
          {session ? <WorkoutGuidance session={session} mobile={mobile} /> : (
            <p className="weekly-guidance-empty">This day has no workout details.</p>
          )}
        </motion.div>
        {canComplete || next || (isToday && isDone) ? (
          <footer className="weekly-workout-actions">
            {canComplete ? (
              <div>
                <button
                  type="button"
                  className={`weekly-primary${isDone ? " is-done" : ""}`}
                  aria-label={`Mark ${headingText} as ${isDone ? "incomplete" : "complete"}`}
                  aria-pressed={isDone}
                  disabled={isPending}
                  onClick={onComplete}
                >
                  {isDone ? <RefreshCcw size={16} aria-hidden="true" /> : <Check size={17} aria-hidden="true" />}
                  {isPending ? "Saving…" : isDone ? "Undo completion" : "Mark as complete"}
                </button>
                <p className="weekly-save-status" role="status">{saveMessage}</p>
              </div>
            ) : null}
            {next ? (
              <button type="button" className="weekly-up-next" aria-label={`Next · ${next.title}`} onClick={() => {
                onSelectNext(next.day);
                focusWorkout();
              }}>
                <span><small>{elapsed || isToday ? "Up next" : "Following session"} · {shortDayLabel(next.day)}</small><strong>{next.title}</strong></span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            ) : isToday && isDone ? (
              <p className="weekly-save-status">No upcoming sessions this week.</p>
            ) : null}
          </footer>
        ) : null}
      </section>
    </div>
  );
}

function WeekMetrics({
  completedWeekDistanceKm,
  distanceLabel,
  longRunMinutes,
  sleepHours,
}: {
  completedWeekDistanceKm?: number;
  distanceLabel: string;
  longRunMinutes?: number;
  sleepHours?: number;
}) {
  return (
    <section className="weekly-metrics" aria-label="This week metrics">
      <h3>Training snapshot</h3>
      <dl>
        <div>
          <dt>{distanceLabel}</dt>
          <dd>
            {formatDecimal(completedWeekDistanceKm)}
            {typeof completedWeekDistanceKm === "number" ? (
              <span> km</span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt>Long run planned</dt>
          <dd>
            {formatDecimal(longRunMinutes)}
            {typeof longRunMinutes === "number" ? <span> min</span> : null}
          </dd>
        </div>
        <div>
          <dt>Average sleep</dt>
          <dd>
            {formatDecimal(sleepHours)}
            {typeof sleepHours === "number" ? <span> h</span> : null}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function RaceGoalCard({
  goal,
  raceGoalDateLabel,
  outcomePending,
  outcomeError,
  outcomePendingAction,
  onSetOutcome,
  onSetNextGoal,
}: {
  goal: CurrentUserWeeklyCoachScreen["goal"];
  raceGoalDateLabel: string | undefined;
  outcomePending: boolean;
  outcomeError: string | undefined;
  outcomePendingAction: GoalOutcomeAction | null;
  onSetOutcome: (outcome: GoalOutcomeAction) => void;
  onSetNextGoal?: () => void;
}) {
  if (!goal) return null;

  const timeline = deriveGoalTimelineDisplay(goal);
  if (!timeline) return null;

  const activePhase = (goal.phase || "BASE").toUpperCase();
  const activePhaseIndex = raceProgressPhases.findIndex(
    (phase) => phase.name === activePhase,
  );
  const normalizedPhaseIndex = activePhaseIndex === -1 ? 0 : activePhaseIndex;
  const showPhaseTimeline =
    timeline.state === "UPCOMING" || timeline.state === "RACE_WEEK";
  const outcomeStatus = goal.goalOutcomeStatus ?? "UNKNOWN";
  const showRecoveryWindow =
    timeline.state === "POST_GOAL" &&
    outcomeStatus !== "SKIPPED" &&
    typeof goal.postGoalRecoveryDay === "number" &&
    typeof goal.postGoalWindowDays === "number" &&
    goal.postGoalWindowDays > 0;
  const recoveryPercent = showRecoveryWindow
    ? boundedPercent(
        goal.postGoalRecoveryDay ?? 0,
        goal.postGoalWindowDays ?? 0,
      )
    : 0;
  const isPostGoal = timeline.state === "POST_GOAL";
  const isRaceDay = timeline.state === "RACE_DAY";
  const isPastGoal =
    timeline.state === "EXPIRED" || timeline.state === "LEGACY_PAST";
  const GoalIcon = isPostGoal ? Heart : Flag;
  const canSetOutcome = canSetGoalOutcome(goal, timeline);
  const badgeLabel =
    outcomeStatus === "COMPLETED"
      ? "Completed"
      : outcomeStatus === "SKIPPED"
        ? "Skipped"
        : timeline.badgeLabel;
  const outcomeCopy =
    outcomeStatus === "COMPLETED"
      ? "Race completed. Recovery-first training can continue."
      : outcomeStatus === "SKIPPED"
        ? "Goal skipped. This race will not guide recovery or race preparation."
        : undefined;
  const ctaLabel = nextGoalCtaLabel(goal, timeline);

  return (
    <section className="weekly-goal" aria-label={timeline.sectionLabel}>
      <div className="weekly-section-heading">
        <h3>{timeline.sectionLabel}</h3>
        <span className="weekly-tag">{badgeLabel}</span>
      </div>
      <div className="weekly-goal-name">
        <GoalIcon size={19} aria-hidden="true" />
        <h4>{goal.primaryGoal.name}</h4>
      </div>
      <div className="weekly-goal-date">
        {raceGoalDateLabel ? <span>{raceGoalDateLabel}</span> : null}
        {timeline.dayLabel ? (
          <strong>
            {timeline.dayLabel.value} <span>{timeline.dayLabel.unit}</span>
          </strong>
        ) : null}
      </div>
      {showPhaseTimeline ? (
        <ol className="weekly-phases" aria-label="Training phases">
          {raceProgressPhases.map((phase, index) => (
            <li
              key={phase.name}
              aria-current={index === normalizedPhaseIndex ? "step" : undefined}
              className={index < normalizedPhaseIndex ? "is-past" : ""}
            >
              <span aria-hidden="true" />
              <span>{formatWeekType(phase.name)}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {showRecoveryWindow ? (
        <div className="weekly-recovery">
          <p>
            Recovery window{" "}
            <strong>
              day {goal.postGoalRecoveryDay} of {goal.postGoalWindowDays}
            </strong>
          </p>
          <progress
            max={100}
            value={recoveryPercent}
            aria-label="Recovery window"
          />
          <p>
            Easy efforts and short runs only while the coach rebuilds training
            around recovery.
          </p>
        </div>
      ) : null}
      <p className="weekly-goal-context">
        {outcomeCopy ??
          (isRaceDay
            ? "Trust your training. Run smart."
            : isPostGoal
              ? "Recovery-first training this week."
              : isPastGoal
                ? "Recovery window closed"
                : goal.goalSummary)}
      </p>
      {canSetOutcome ? (
        <div className="weekly-goal-actions">
          <Button
            type="button"
            size="sm"
            onClick={() => onSetOutcome("COMPLETED")}
            disabled={outcomePending}
          >
            {outcomePending && outcomePendingAction === "COMPLETED"
              ? "Saving…"
              : "Mark completed"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onSetOutcome("SKIPPED")}
            disabled={outcomePending}
          >
            {outcomePending && outcomePendingAction === "SKIPPED"
              ? "Saving…"
              : "Skip goal"}
          </Button>
        </div>
      ) : null}
      {ctaLabel && onSetNextGoal ? (
        <Button
          type="button"
          className="weekly-next-goal"
          onClick={onSetNextGoal}
        >
          {ctaLabel}
          <ArrowRight size={15} aria-hidden="true" />
        </Button>
      ) : null}
      {outcomeError ? (
        <p className="weekly-error" role="alert">
          {outcomeError}
        </p>
      ) : null}
    </section>
  );
}

function WeeklyPlanSkeleton({ mobile }: { mobile: boolean }) {
  return (
    <div className="weekly-schedule">
      <div className="weekly-map-total space-y-2 py-1">
        <PortalPlaceholder className="h-4 w-52" />
        <PortalPlaceholder className="h-3 w-36" />
      </div>
      <div className="weekly-workspace" aria-hidden="true">
        <div className="weekly-map weekly-map-placeholder" data-compact={mobile}>
          <div className="weekly-map-header">
            <PortalPlaceholder className="h-5 w-28" />
            <PortalPlaceholder className="h-3 w-16" />
          </div>
          <div className="weekly-map-grid">
            {weekDayOrder.map(day => (
              <div className="weekly-map-station" key={day}>
                <span className="weekly-map-node" />
                <PortalPlaceholder className="h-3 w-6" />
                <PortalPlaceholder className="h-3 w-3/4" />
                <PortalPlaceholder className={mobile ? "h-2.5 w-5" : "h-2 w-3/4"} />
              </div>
            ))}
          </div>
        </div>
        <div className="weekly-workout-panel">
          <div className="weekly-workout">
            <PortalPlaceholder className="my-1 h-3 w-24" />
            <div className="weekly-workout-heading">
              <PortalPlaceholder className="col-span-full mb-1 h-8 w-3/5" />
              <div className="space-y-2">
                <PortalPlaceholder className="h-4 w-24" />
                <PortalPlaceholder className="h-3 w-28" />
              </div>
              <PortalPlaceholder className="h-9 w-12" />
            </div>
            <div className="space-y-3 border-t border-[var(--week-line)] pt-5">
              <PortalPlaceholder className="h-4 w-28" />
              <PortalPlaceholder className="h-3 w-11/12" />
              <PortalPlaceholder className="h-3 w-2/3" />
            </div>
            <PortalPlaceholder className="my-2 h-4 w-28" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function WeeklyPlanScreen({
  athleteId,
  onSetNextGoal,
  initialWeekStartDate,
  initialSessionDate,
}: WeeklyPlanScreenProps) {
  const mobile = useIsMobile(861);
  const requestedWeek = initialWeekStartDate && /^\d{4}-\d{2}-\d{2}$/.test(initialWeekStartDate)
    ? parseISO(initialWeekStartDate)
    : null;
  const validWeek = requestedWeek?.getDay() === 1;
  const [selectedWeek, setSelectedWeek] = useState(validWeek ? initialWeekStartDate : null);
  const [selectedDay, setSelectedDay] = useState<string | null>(() =>
    validWeek && initialSessionDate
      ? weekDayOrder.find((_, index) => format(addDays(requestedWeek, index), "yyyy-MM-dd") === initialSessionDate) ?? null
      : null,
  );
  const focusTodayOnLoad = useRef(false);
  const [outcomePendingAction, setOutcomePendingAction] =
    useState<GoalOutcomeAction | null>(null);
  const [outcomeError, setOutcomeError] = useState<string | undefined>(
    undefined,
  );
  const queryClient = useQueryClient();

  function selectWeek(weekStartDate: string | null) {
    setSelectedWeek(weekStartDate);
    setSelectedDay(null);
    setOutcomeError(undefined);
  }

  const screenKey = ["portal", "weekly-coach-screen", athleteId, selectedWeek] as const;
  const screenQuery = useQuery({
    queryKey: screenKey,
    queryFn: context => getCurrentUserWeeklyCoachScreen(selectedWeek ?? undefined, portalQuerySignal(context)),
    retry: false,
    refetchInterval: ({ state }) => {
      const current = state.data;
      if (!current || current.plan || isAccessError(state.error) || isWeeklyCoachScreenNotFoundError(state.error)) {
        return false;
      }
      switch (current.preparationStatus) {
        case "PREPARING":
          return 5000;
        case "AWAITING_INITIAL_SYNC":
          return 15000;
        case "FAILED":
        case "RETRY_AVAILABLE": {
          // A slow check follows the backend's recovery window and expires even
          // if failed reads leave the old recovery deadline in the cache.
          const recoveryUntil = Date.parse(current.automaticRecoveryUntil ?? "");
          const lastReadAt = Math.max(state.dataUpdatedAt, state.errorUpdatedAt);
          return lastReadAt < recoveryUntil ? 60_000 : false;
        }
        default:
          // An event can request generation after an empty read. Check less often
          // while a current or upcoming week is visible.
          return current.selectedWeekStartDate >= current.todayWeekStartDate ? 30000 : false;
      }
    },
  });
  const retryGeneration = usePortalMutation({
    mutationFn: retryCurrentUserWeeklyPlanGeneration,
    onSettled: (_result, _error, weekStartDate) => queryClient.invalidateQueries({
      queryKey: ["portal", "weekly-coach-screen", athleteId],
      predicate: ({ queryKey }) => queryKey[3] === null || queryKey[3] === weekStartDate,
    }),
  });

  const completionMutation = usePortalMutation({
    mutationFn: ({
      weekStartDate,
      day,
      completed,
    }: {
      weekStartDate: string;
      day: string;
      completed: boolean;
    }) =>
      setCurrentUserWeeklyCoachSessionCompletion(weekStartDate, day, completed),
    onMutate: async ({ day, completed }) => {
      await queryClient.cancelQueries({ queryKey: screenKey });
      const previousScreen = queryClient.getQueryData<CurrentUserWeeklyCoachScreen>(screenKey);
      const optimisticScreen = queryClient.setQueryData<CurrentUserWeeklyCoachScreen>(
        screenKey,
        (current) => {
          if (!current?.plan) return current;

          return {
            ...current,
            plan: {
              ...current.plan,
              plan: {
                ...current.plan.plan,
                sessions: current.plan.plan.sessions.map((session) =>
                  session.day === day
                    ? {
                        ...session,
                        completed,
                        completionSource: completed
                          ? ("MANUAL" as const)
                          : undefined,
                      }
                    : session,
                ),
              },
            },
          };
        },
      );

      return { previousScreen, optimisticScreen };
    },
    onError: (_error, _variables, context) => {
      // Never restore a snapshot removed by an access error or replaced by a newer read.
      if (context?.previousScreen && queryClient.getQueryData(screenKey) === context.optimisticScreen) {
        queryClient.setQueryData(screenKey, context.previousScreen);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: screenKey });
    },
  });

  const raceGoalOutcomeMutation = usePortalMutation({
    mutationFn: (outcome: GoalOutcomeAction) =>
      setCurrentUserRaceGoalOutcome(outcome),
    onMutate: (outcome) => {
      setOutcomePendingAction(outcome);
      setOutcomeError(undefined);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: screenKey });
    },
    onError: (error) => {
      setOutcomeError(goalOutcomeErrorMessage(error));
    },
    onSettled: () => {
      setOutcomePendingAction(null);
    },
  });

  const unavailable = isWeeklyCoachScreenNotFoundError(screenQuery.error);
  const screen = !isAccessError(screenQuery.error) && !unavailable ? screenQuery.data : undefined;
  const plan = screen?.plan;
  const pending = screenQuery.isLoading && screenQuery.errorUpdatedAt === 0;
  const todayWeek = screen?.todayWeekStartDate ?? format(startOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd");
  const selectedWeekStartDate = screen?.selectedWeekStartDate ?? selectedWeek ?? todayWeek;
  const isCurrentWeek = selectedWeekStartDate === todayWeek;
  const isFutureWeek = screen?.viewType === "FUTURE_PREVIEW" || selectedWeekStartDate > todayWeek;
  const isPastWeek = selectedWeekStartDate < todayWeek;

  useEffect(() => {
    if (!focusTodayOnLoad.current || selectedWeek !== null || pending) return;
    focusTodayOnLoad.current = false;
    const heading = document.getElementById("weekly-workout-title") ??
      document.getElementById("weekly-schedule-title");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "nearest" });
  }, [selectedWeek, pending]);

  const weekStart = parseISO(selectedWeekStartDate);
  const weekRangeLabel = formatWeekRangeLabel(weekStart, addDays(weekStart, 6));

  const toggleComplete = (day: string) => {
    if (!isCurrentWeek || completionMutation.isPending) return;
    const currentScreen = screenQuery.data;
    const session = currentScreen?.plan?.plan.sessions.find(
      (item) => item.day === day,
    );
    const weekStartDate =
      currentScreen?.plan?.weekStartDate ??
      currentScreen?.selectedWeekStartDate;
    if (!session || !weekStartDate || typeof session.completed !== "boolean")
      return;

    completionMutation.mutate({
      weekStartDate,
      day,
      completed: !session.completed,
    });
  };

  const phase = plan?.summary.phase ?? screen?.goal?.phase;
  const weekType = plan && formatWeekType(plan.plan.weekType);
  const reportedToday = screen?.todaySessionDay;
  const todayDay = isCurrentWeek
    ? (weekDayOrder.some(day => day === reportedToday) ? reportedToday : dayCodeForDate(new Date()))
    : undefined;
  const elapsedThrough = isPastWeek ? weekDayOrder.length : todayDay ? dayOrderIndex(todayDay) : 0;
  const weekLoad = plan ? getWeekLoad(plan.plan.sessions) : undefined;
  const durationScale = Math.max(30, Math.ceil((weekLoad?.maxMinutes ?? 0) / 30) * 30);
  const weekContext = isCurrentWeek
    ? "This week"
    : isFutureWeek
      ? "Future"
      : `${Math.abs(differenceInCalendarWeeks(weekStart, parseISO(todayWeek)))}w ago`;
  const className = mobile ? "weekly-plan weekly-plan--mobile" : "weekly-plan";
  const refresh = () => { void screenQuery.refetch(); };
  const error = screenQuery.isError && !unavailable;
  const preparationStatus = screen?.preparationStatus;
  const failed = preparationStatus === "FAILED" || preparationStatus === "RETRY_AVAILABLE";
  const retryAvailable = !error && preparationStatus === "RETRY_AVAILABLE";
  const retryError = retryGeneration.isError && retryGeneration.variables === selectedWeekStartDate;
  let statusTitle = isFutureWeek ? "No plan yet" : "No plan for this week";
  let statusDescription: string | undefined;
  if (error) {
    statusTitle = "We couldn’t load your weekly plan";
    statusDescription = requestErrorMessage(screenQuery.error, "", "This account doesn’t have access to this plan.");
  } else if (unavailable) {
    statusTitle = "This week is unavailable";
  } else if (preparationStatus === "PREPARING") {
    statusTitle = "Your plan is being prepared";
    statusDescription = "Your sessions will appear here when the plan is ready.";
  } else if (failed) {
    statusTitle = "We couldn’t generate your plan";
  } else if (preparationStatus === "AWAITING_INITIAL_SYNC") {
    statusDescription = "Your first plan depends on your initial training import, which is pending.";
  }
  const header = (
    <header className="weekly-header" key="week-header">
      <div className={mobile ? "sr-only" : undefined}>
        <h1>Your training week</h1>
        {plan ? (
          <p>
            {weekType} week
            {phase && formatWeekType(phase) !== formatWeekType(plan.plan.weekType)
              ? ` · ${formatWeekType(phase)} phase`
              : null}
          </p>
        ) : pending && !mobile ? (
          <div className="mt-2 py-1"><PortalPlaceholder className="h-3.5 w-28" /></div>
        ) : null}
      </div>
      <span className="sr-only" role="status">
        {pending ? "Loading your weekly plan…" : plan ? "Weekly plan available." : statusTitle}
      </span>
      <WeekNavigator
        onPrevious={() => {
          if (screen?.previousWeekStartDate)
            selectWeek(screen.previousWeekStartDate === todayWeek ? null : screen.previousWeekStartDate);
        }}
        onNext={() => {
          if (screen?.nextWeekStartDate)
            selectWeek(screen.nextWeekStartDate === todayWeek ? null : screen.nextWeekStartDate);
        }}
        onCurrent={() => {
          focusTodayOnLoad.current = mobile;
          selectWeek(null);
        }}
        weekLabel={weekRangeLabel}
        weekContext={mobile && weekType ? `${weekContext} · ${weekType}` : weekContext}
        returnLabel={mobile ? "Today" : undefined}
        canGoPrevious={
          Boolean(screen?.canGoPrevious) &&
          !completionMutation.isPending &&
          !raceGoalOutcomeMutation.isPending
        }
        canGoNext={
          Boolean(screen?.canGoNext) &&
          !completionMutation.isPending &&
          !raceGoalOutcomeMutation.isPending
        }
        showReturnToCurrent={selectedWeek !== null && !isCurrentWeek}
      />
    </header>
  );

  if (pending) {
    return (
      <section className={className} aria-label="Weekly training plan">
        {header}
        <WeeklyPlanSkeleton mobile={mobile} />
      </section>
    );
  }

  if (!plan) {
    return (
      <section className={className} aria-label="Weekly training plan">
        {header}
        <section className="weekly-unavailable" aria-labelledby="weekly-schedule-title">
          <h2 id="weekly-schedule-title" tabIndex={-1}>{statusTitle}</h2>
          {statusDescription && <p>{statusDescription}</p>}
          {error && (
            <Button type="button" variant="outline" disabled={screenQuery.isFetching} onClick={refresh}>
              {screenQuery.isFetching ? "Trying again…" : "Try again"}
            </Button>
          )}
          {retryAvailable && (
            <Button
              type="button"
              variant="outline"
              disabled={retryGeneration.isPending}
              onClick={() => {
                document.getElementById("weekly-schedule-title")?.focus({ preventScroll: true });
                retryGeneration.mutate(selectedWeekStartDate);
              }}
            >
              {retryGeneration.isPending ? "Retrying…" : "Retry plan generation"}
            </Button>
          )}
          {retryAvailable && retryError && <p className="weekly-error" role="alert">{requestErrorMessage(retryGeneration.error, "We couldn’t restart your plan. Try again.", "This account can’t restart plan generation.")}</p>}
        </section>
      </section>
    );
  }

  const sessions = [...plan.plan.sessions].sort(
    (a, b) => dayOrderIndex(a.day) - dayOrderIndex(b.day),
  );
  const scheduled = (weekLoad?.training ?? []).filter(session => {
    const state = workoutState(session, dayOrderIndex(session.day) < elapsedThrough, session.day === todayDay);
    return state === "planned" || state === "upcoming";
  });
  const upcoming = isCurrentWeek ? scheduled.filter(session => dayOrderIndex(session.day) > elapsedThrough) : [];
  const upNextSession = upcoming.find(session => session.day === screen?.upNextSessionDay) ?? upcoming[0];
  const todaySession = sessions.find(session => session.day === todayDay);
  const activeDay = selectedDay ?? todaySession?.day ?? upNextSession?.day ?? sessions[0]?.day;
  const selectedSession = sessions.find(session => session.day === activeDay);
  const selectedDayIndex = activeDay ? dayOrderIndex(activeDay) : -1;
  const nextSession = upcoming.find(session => dayOrderIndex(session.day) > selectedDayIndex);
  const recordedUnconfirmed = weekLoad?.training.filter(session => session.completed !== true && session.syncedActivity).length ?? 0;
  const unconfirmed = weekLoad?.training.filter(session =>
    workoutState(session, dayOrderIndex(session.day) < elapsedThrough, session.day === todayDay) === "unconfirmed"
  ).length ?? 0;
  const progressDetails = [
    unconfirmed ? `${unconfirmed} unconfirmed` : "",
    recordedUnconfirmed ? `${recordedUnconfirmed} recorded, awaiting confirmation` : "",
    isCurrentWeek && weekLoad?.training.length ? `${scheduled.length} still scheduled` : "",
  ].filter(Boolean);
  const weekFocus = plan.plan.weekObjective ? (
    <section className="weekly-coach" aria-labelledby="week-focus">
      <h3 id="week-focus">The week's focus</h3>
      <p>{plan.plan.weekObjective}</p>
      {plan.plan.progressionNote ? (
        <p className="weekly-progression">{plan.plan.progressionNote}</p>
      ) : null}
    </section>
  ) : null;
  const goal = screen?.goal;
  const raceGoalDateLabel = goal?.primaryGoal.eventDate
    ? format(parseISO(goal.primaryGoal.eventDate), "MMM d, yyyy")
    : undefined;
  const timeline = deriveGoalTimelineDisplay(goal);
  const hasGoalAction = Boolean(timeline && (
    canSetGoalOutcome(goal, timeline) || (onSetNextGoal && nextGoalCtaLabel(goal, timeline))
  ));
  const review = (
    <div className="weekly-review-content">
      {weekFocus}
      <WeekMetrics
        completedWeekDistanceKm={plan.summary.completedWeekDistanceKm ?? plan.summary.last7dDistanceKm}
        distanceLabel={typeof plan.summary.completedWeekDistanceKm === "number" ? "Distance completed" : "Last 7 days"}
        longRunMinutes={screen?.highlights.longRun?.durationMinutes}
        sleepHours={plan.summary.sleepHours}
      />
      <RaceGoalCard
        goal={goal}
        raceGoalDateLabel={raceGoalDateLabel}
        outcomePending={raceGoalOutcomeMutation.isPending}
        outcomeError={outcomeError}
        outcomePendingAction={outcomePendingAction}
        onSetOutcome={(outcome) => raceGoalOutcomeMutation.mutate(outcome)}
        onSetNextGoal={onSetNextGoal}
      />
    </div>
  );
  const mobileWorkout = mobile && Boolean(activeDay);
  const isSelectedCompletion =
    completionMutation.variables?.day === selectedSession?.day &&
    completionMutation.variables?.weekStartDate === (plan.weekStartDate ?? screen?.selectedWeekStartDate);
  const saveMessage = !isSelectedCompletion
    ? ""
    : completionMutation.isPending
      ? "Saving completion…"
      : completionMutation.isError
        ? requestErrorMessage(completionMutation.error, "Could not save completion. Please try again.", "This account can’t change workout completion.")
        : completionMutation.isSuccess
          ? "Completion saved."
          : "";

  return (
    <section className={className} aria-label="Weekly training plan">
      <a className="weekly-skip" href={mobileWorkout ? "#weekly-workout-title" : "#weekly-schedule-title"}>
        {mobileWorkout ? "Skip to workout" : "Skip to schedule"}
      </a>
      {header}
      <section className="weekly-schedule" aria-labelledby="weekly-schedule-title">
        {activeDay && weekLoad ? (
          <>
            <div className="weekly-map-total" role="status">
              {weekLoad.training.length ? (
                <p>{weekLoad.hasCompletion ? <><strong>{weekLoad.completed} of {weekLoad.training.length}</strong> workouts complete</>
                  : `${weekLoad.training.length} ${weekLoad.training.length === 1 ? "session" : "sessions"}`}
                  {weekLoad.planned > 0 && <span className="weekly-total-minutes"><strong>{formatDecimal(weekLoad.planned)} min</strong> planned</span>}
                </p>
              ) : <p>{sessions.length} rest {sessions.length === 1 ? "day" : "days"}</p>}
              {progressDetails.length > 0 ? <p>{progressDetails.join(" · ")}</p> : null}
            </div>
            {isCurrentWeek && !todaySession && activeDay !== todayDay ? (
              <p className="weekly-today-empty">No session scheduled today.</p>
            ) : null}
            <div className="weekly-workspace">
              <WeekMap
                key={selectedWeekStartDate}
                sessions={sessions}
                selectedDay={activeDay}
                todayDay={todayDay}
                weekStartDate={selectedWeekStartDate}
                maxMinutes={weekLoad.maxMinutes}
                scale={durationScale}
                elapsedThrough={elapsedThrough}
                mobile={mobile}
                onSelect={setSelectedDay}
              />
              <SelectedWorkout
                session={selectedSession}
                day={activeDay}
                todayDay={todayDay}
                mobile={mobile}
                date={addDays(parseISO(selectedWeekStartDate), selectedDayIndex)}
                scale={durationScale}
                returnToToday={todayDay && activeDay !== todayDay ? () => setSelectedDay(todayDay) : undefined}
                elapsed={selectedDayIndex < elapsedThrough}
                upNextDay={upNextSession?.day}
                next={nextSession}
                isCurrentWeek={isCurrentWeek}
                isPending={completionMutation.isPending}
                saveMessage={saveMessage}
                onComplete={() => toggleComplete(activeDay)}
                onSelectNext={setSelectedDay}
              />
            </div>
          </>
        ) : (
          <>
            <h2 id="weekly-schedule-title" tabIndex={-1}>Your schedule</h2>
            <div className="weekly-empty">
              <CalendarOff size={24} aria-hidden="true" />
              <h3>No sessions in this plan</h3>
              <p>Your weekly plan has no sessions to display. Check another week or refresh the plan.</p>
            </div>
          </>
        )}
      </section>
      {mobile ? (
        <details className="weekly-review weekly-disclosure" open={hasGoalAction || undefined}>
          <summary>Week review<ChevronDown size={20} aria-hidden="true" /></summary>
          {review}
        </details>
      ) : (
        <section className="weekly-review" aria-labelledby="weekly-review-title">
          <h2 id="weekly-review-title">Week review</h2>
          {review}
        </section>
      )}
      {screenQuery.isRefetchError && (
        <PortalRefreshNotice
          message="Your weekly plan couldn’t refresh."
          refreshing={screenQuery.isFetching}
          onRetry={refresh}
        />
      )}
    </section>
  );
}
