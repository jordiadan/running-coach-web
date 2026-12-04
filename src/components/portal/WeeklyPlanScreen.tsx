import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { addDays, differenceInCalendarWeeks, format, parseISO } from "date-fns";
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
  Timer,
  Flag,
  CalendarOff,
  Check,
  Dumbbell,
  Heart,
  Moon,
  RefreshCcw,
  StretchHorizontal,
  Footprints,
  CalendarDays,
  ChevronDown,
  CornerUpLeft,
  X,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import {
  getCurrentUserWeeklyCoachScreen,
  setCurrentUserRaceGoalOutcome,
  setCurrentUserWeeklyCoachSessionCompletion,
  type CurrentUserWeeklyCoachScreen,
  type GoalOutcomeStatus,
  type GoalTimelineState,
  type WeeklyCoachSession,
  type WorkoutExecutionEvaluation,
} from "@/lib/portal-api";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerPortal,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Drawer as DrawerPrimitive } from "vaul";
import { useIsMobile } from "@/hooks/use-mobile";
import WeekNavigator from "@/components/portal/WeekNavigator";
import "./portal.css";
import "./weekly-plan.css";
import "./weekly-plan-mobile.css";
import "./selected-workout.css";

type WeeklyPlanScreenProps = {
  athleteId: string;
  targetWeekStartDate: string;
  isPreparing: boolean;
  onRefresh: () => void | Promise<unknown>;
  onSetNextGoal?: () => void;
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

const typeConfig: Record<string, { icon: typeof Footprints; label: string }> = {
  RUN: { icon: Footprints, label: "Run" },
  STRENGTH: { icon: Dumbbell, label: "Strength" },
  MOBILITY: { icon: StretchHorizontal, label: "Mobility" },
  REST: { icon: Moon, label: "Rest" },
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

const screenShellClassName = "weekly-plan weekly-plan--state";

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
  return (
    <section
      className="weekly-execution"
      aria-label="Compared with plan"
    >
      <div className="weekly-execution-heading">
        <h3>Execution feedback</h3>
        <p className="weekly-execution-score">
          <strong role="img" aria-label={`Execution score ${evaluation.score} out of 100`}>
            {evaluation.score}/100
          </strong>
          <span aria-hidden="true">Execution score</span>
        </p>
      </div>
      <dl>
        {[
          { label: "Duration", value: durationLabels[evaluation.durationExecution], status: evaluation.durationExecution },
          { label: "Intensity", value: intensityLabels[evaluation.intensityExecution], status: evaluation.intensityExecution },
          { label: "Structure", value: structureLabels[evaluation.structureExecution], status: evaluation.structureExecution },
        ].map(({ label, value, status }) => {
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

function RecordedActivity({ session }: { session: WeeklyCoachSession }) {
  const activity = session.syncedActivity;
  if (!activity) return null;

  const planned = plannedWorkoutMinutes(session);
  const recorded = Number.isFinite(activity.durationMinutes) && activity.durationMinutes >= 0
    ? activity.durationMinutes
    : undefined;
  const maxMinutes = Math.max(planned ?? 0, recorded ?? 0);
  const plannedPosition = planned === undefined ? undefined : boundedPercent(planned, maxMinutes);
  const delta = planned !== undefined && recorded !== undefined
    ? (Math.round(recorded * 10) - Math.round(planned * 10)) / 10
    : undefined;
  const distance = Number.isFinite(activity.distanceKm) && activity.distanceKm >= 0 &&
    (session.modality === "RUN" || activity.distanceKm > 0) ? activity.distanceKm : undefined;

  return (
    <section className="weekly-recorded" aria-label="Recorded activity">
      <div className="weekly-recorded-heading">
        <h3>Recorded activity</h3>
        {distance !== undefined ? (
          <p className="weekly-recorded-distance">
            <strong>{formatDecimal(distance)} km</strong>
            <span>Distance</span>
          </p>
        ) : null}
        <SyncedActivityBadge session={session} />
      </div>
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
                  {minutes !== undefined && maxMinutes > 0 ? (
                    <span style={{ width: `${boundedPercent(minutes, maxMinutes)}%` }} />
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

  return "Could not update race outcome. Try again.";
}

function WorkoutGuidance({ session, mobile }: { session: WeeklyCoachSession; mobile: boolean }) {
  const isRest = session.modality === "REST";
  const isRun = session.modality === "RUN";
  const instructions = session.instructions;
  const notes = isRun && instructions === undefined ? undefined : session.notes;
  const focus = session.strengthFocus;
  const hasPrescription = Boolean(instructions || focus?.length || isRun);
  const notesTitle = isRest ? "Recovery notes" : "Coaching notes";

  return (
    <div className="weekly-guidance">
      {hasPrescription ? (
        <div className="weekly-workout-prescription">
          {instructions || isRun ? (
            <section aria-label="Workout instructions">
              <h3>Workout instructions</h3>
              {instructions ? (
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
      {notes ? (
        mobile && instructions ? (
          <details className="weekly-disclosure weekly-coaching-notes">
            <summary>{notesTitle}<ChevronDown size={18} aria-hidden="true" /></summary>
            <p>{notes}</p>
          </details>
        ) : (
          <section aria-label={notesTitle} className="weekly-coaching-notes">
            <h3>{notesTitle}</h3>
            <p>{notes}</p>
          </section>
        )
      ) : null}
      {!hasPrescription && !notes ? (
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
    hasRecorded: sessions.some(session => sessionMinutes(session.syncedActivity?.durationMinutes) > 0),
    maxMinutes: Math.max(0, ...sessions.flatMap(session => [
      session.modality === "REST" ? 0 : sessionMinutes(session.durationMinutes),
      sessionMinutes(session.syncedActivity?.durationMinutes),
    ])),
  };
}

function workoutStatus(session: WeeklyCoachSession, elapsed: boolean) {
  if (session.modality === "REST") return "Rest";
  if (session.completed === true) {
    return session.completionSource === "MANUAL" ? "Marked complete" : "Completed";
  }
  if (session.syncedActivity) return "Activity recorded";
  return elapsed ? "Completion unconfirmed" : "Planned";
}

function canShowExecution(session: WeeklyCoachSession) {
  return session.completed === true && session.modality === "RUN" &&
    ["EASY", "RECOVERY", "LONG_RUN", "TEMPO", "VO2"].includes(session.type) &&
    Boolean(session.syncedActivity);
}

function getExecutionScore(session: WeeklyCoachSession) {
  const evaluation = session.executionEvaluation;
  return canShowExecution(session) && evaluation?.status === "EVALUATED" ? evaluation.score : undefined;
}

function WeekSchedule({
  sessions,
  selectedDay,
  todayDay,
  weekStartDate,
  weekLoad,
  elapsedThrough,
  remaining,
  mobile,
  onSelect,
}: {
  sessions: WeeklyCoachSession[];
  selectedDay: string;
  todayDay?: string;
  weekStartDate: string;
  weekLoad: ReturnType<typeof getWeekLoad>;
  elapsedThrough: number;
  remaining?: number;
  mobile: boolean;
  onSelect: (day: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const sheetTitle = useRef<HTMLHeadingElement>(null);
  const pickedDay = useRef(false);
  const weekStart = parseISO(weekStartDate);
  const byDay = new Map(sessions.map(session => [session.day, session]));
  const { planned, completed, training, hasCompletion, hasRecorded, maxMinutes } = weekLoad;

  return (
    <Drawer open={open} onOpenChange={setOpen} autoFocus handleOnly shouldScaleBackground={false}>
      <DrawerTrigger className="weekly-schedule-trigger">
        <CalendarDays size={16} aria-hidden="true" /> {mobile ? "Schedule" : "Schedule details"}
      </DrawerTrigger>
      <DrawerPortal>
        <DrawerPrimitive.Overlay className="weekly-sheet-overlay" />
        <DrawerPrimitive.Content
          className="weekly-sheet"
          onOpenAutoFocus={event => {
            event.preventDefault();
            sheetTitle.current?.focus();
          }}
          onCloseAutoFocus={event => {
            if (!pickedDay.current) return;
            pickedDay.current = false;
            event.preventDefault();
            const title = document.getElementById("weekly-workout-title");
            title?.focus({ preventScroll: true });
            title?.scrollIntoView?.({ block: "nearest" });
          }}
        >
          <DrawerPrimitive.Handle className="weekly-sheet-grip" preventCycle />
          <header className="weekly-sheet-header">
            <DrawerTitle ref={sheetTitle} tabIndex={-1}>Week schedule</DrawerTitle>
            <DrawerClose aria-label="Close schedule"><X size={20} aria-hidden="true" /></DrawerClose>
            <DrawerDescription>{formatWeekRangeLabel(weekStart, addDays(weekStart, 6))}</DrawerDescription>
            {planned > 0 || hasCompletion || remaining !== undefined ? (
              <p className="weekly-sheet-summary">
                {planned > 0 ? <span>{formatDecimal(planned)} min planned</span> : null}
                {hasCompletion ? <span>{completed} of {training.length} complete</span> : null}
                {remaining !== undefined ? <span>{remaining} remaining</span> : null}
              </p>
            ) : null}
            {maxMinutes > 0 && <div className="weekly-sheet-legend" aria-hidden="true">
              {planned > 0 && <span><i />Planned</span>}
              {hasRecorded && <span><i className="is-recorded" />Recorded</span>}
              <span>0–{formatDecimal(maxMinutes)} min</span>
            </div>}
          </header>
          <ol className="weekly-sheet-days">
            {weekDayOrder.map((day, index) => {
              const date = addDays(weekStart, index);
              const session = byDay.get(day);
              const isToday = todayDay === day;
              const isRest = session?.modality === "REST";
              const minutes = isRest ? 0 : sessionMinutes(session?.durationMinutes);
              const recorded = sessionMinutes(session?.syncedActivity?.durationMinutes);
              const isComplete = !isRest && session?.completed === true;
              const status = session ? workoutStatus(session, index < elapsedThrough) : undefined;
              const score = session ? getExecutionScore(session) : undefined;
              const modality = session ? (typeConfig[session.modality] ?? typeConfig.RUN) : undefined;
              const Icon = modality?.icon;
              const dateLabel = isToday ? "Today" : format(date, "EEE");
              const weekday = (
                <time dateTime={format(date, "yyyy-MM-dd")}>
                  <span>{dateLabel}</span><strong>{format(date, "d")}</strong>
                </time>
              );
              return (
                <li key={day} className={isToday ? "is-today" : undefined}>
                  {session ? (
                    <button
                      type="button"
                      aria-current={day === selectedDay ? "true" : undefined}
                      onClick={() => {
                        pickedDay.current = true;
                        onSelect(day);
                        setOpen(false);
                      }}
                    >
                      {weekday}
                      <span className="weekly-sheet-workout">
                        <strong>{session.title}</strong>
                        <span className="weekly-sheet-meta">
                          <span>{Icon ? <Icon size={14} aria-hidden="true" /> : null}{modality?.label}</span>
                          {!isRest && session.intensityCategory ? (
                            <span className={session.intensityCategory === "HIGH" ? "is-high" : undefined}>
                              {intensityLabels[session.intensityCategory] ?? session.intensityCategory} intensity
                            </span>
                          ) : null}
                          {session.role === "KEY" && <span className="weekly-sheet-key"><span className="weekly-key-marker" aria-hidden="true" />Key</span>}
                        </span>
                        {(minutes > 0 || recorded > 0) && <span className="weekly-sheet-load" aria-hidden="true">
                          {minutes > 0 && <span style={{ width: `${boundedPercent(minutes, maxMinutes)}%` }} />}
                          {recorded > 0 && <span className="is-recorded" style={{ width: `${boundedPercent(recorded, maxMinutes)}%` }} />}
                        </span>}
                        {score !== undefined ? <span className="weekly-sheet-meta">Execution {score}/100</span> : null}
                      </span>
                      <span className="weekly-sheet-status">
                        {minutes > 0 ? <span className="weekly-sheet-duration">{formatDecimal(minutes)} min <span className="sr-only">planned</span></span> : null}
                        {recorded > 0 ? <span>{formatDecimal(recorded)} min recorded</span> : null}
                        {isComplete ? (
                          <span className="weekly-sheet-complete"><Check size={13} aria-hidden="true" /> {status}</span>
                        ) : !isRest ? <span>{status}</span> : null}
                      </span>
                    </button>
                  ) : <div className="weekly-sheet-unplanned">{weekday}<span>No session planned</span></div>}
                </li>
              );
            })}
          </ol>
        </DrawerPrimitive.Content>
      </DrawerPortal>
    </Drawer>
  );
}

function WeekMap({
  sessions,
  selectedDay,
  todayDay,
  weekStartDate,
  weekLoad,
  elapsedThrough,
  remaining,
  mobile,
  schedule,
  onSelect,
}: {
  sessions: WeeklyCoachSession[];
  selectedDay: string;
  todayDay?: string;
  weekStartDate: string;
  weekLoad: ReturnType<typeof getWeekLoad>;
  elapsedThrough: number;
  remaining?: number;
  mobile: boolean;
  schedule?: ReactNode;
  onSelect: (day: string) => void;
}) {
  const id = useId();
  const reduceMotion = useReducedMotion();
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});
  const byDay = new Map(sessions.map(session => [session.day, session]));
  const days = weekDayOrder.filter(day => byDay.has(day));
  const { training, planned, completed, hasCompletion, hasRecorded, maxMinutes } = weekLoad;
  const weekStart = parseISO(weekStartDate);
  const coursePosition = boundedPercent(
    elapsedThrough + (todayDay ? 0.5 : 0),
    weekDayOrder.length,
  );

  function moveSelection(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const index = days.findIndex(available => available === day);
    const next = {
      ArrowLeft: days[(index - 1 + days.length) % days.length],
      ArrowRight: days[(index + 1) % days.length],
      Home: days[0],
      End: days[days.length - 1],
    }[event.key];
    if (!next) return;
    event.preventDefault();
    onSelect(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className="weekly-map">
      <div className={mobile ? "sr-only" : "weekly-map-header"}>
        <h2 id="weekly-schedule-title" tabIndex={-1}>Your schedule</h2>
        <div className="weekly-map-total">
          {planned > 0 ? <span><strong>{formatDecimal(planned)} min</strong> planned</span> : null}
          {hasCompletion ? <span><strong>{completed} of {training.length}</strong> complete</span> : (
            <span>{training.length === 0
              ? `${sessions.length} rest ${sessions.length === 1 ? "day" : "days"}`
              : `${training.length} ${training.length === 1 ? "session" : "sessions"}`}</span>
          )}
          {remaining !== undefined ? <span><strong>{remaining}</strong> remaining</span> : null}
          {schedule}
        </div>
      </div>
      <div className="weekly-map-grid" role="tablist" aria-label="Sessions by day">
        {(mobile || maxMinutes > 0) && (
          <div
            className="weekly-course-trace"
            style={{ "--course-position": `${coursePosition}%` } as CSSProperties}
            aria-hidden="true"
          >
            <span />
            {todayDay ? <i /> : null}
          </div>
        )}
        {!mobile && maxMinutes > 0 && (
          <svg className="weekly-course-grid" viewBox="0 0 700 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 50H700" className="weekly-course-gridline" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
        {weekDayOrder.map((day, index) => {
          const session = byDay.get(day);
          const date = addDays(weekStart, index);
          const selected = day === selectedDay;
          const isToday = day === todayDay;
          const isRest = session?.modality === "REST";
          const duration = sessionMinutes(session?.durationMinutes);
          const activity = session?.syncedActivity;
          const plannedPercent = isRest ? 0 : boundedPercent(duration, maxMinutes);
          const recordedPercent = boundedPercent(sessionMinutes(activity?.durationMinutes), maxMinutes);
          const config = session ? (typeConfig[session.modality] ?? typeConfig.RUN) : undefined;
          const Icon = config?.icon;
          const dateLabel = format(date, "EEEE, MMMM d");
          const dayLabel = (
            <span className="weekly-map-day">
              <span>{isToday ? "Today" : shortDayLabel(day)}</span>
              <time dateTime={format(date, "yyyy-MM-dd")}>{format(date, "d")}</time>
              {session && !isRest && typeof session.completed === "boolean" ? (
                <motion.span
                  className="weekly-map-check"
                  aria-hidden="true"
                  initial={false}
                  animate={{ opacity: session.completed ? 1 : 0, scale: session.completed ? 1 : 0.6 }}
                  transition={{ duration: reduceMotion ? 0 : 0.16 }}
                >
                  <Check size={12} />
                </motion.span>
              ) : null}
            </span>
          );
          if (!session) {
            return (
              <span
                key={day}
                className="weekly-map-station is-unplanned"
                role="tab"
                aria-disabled="true"
                aria-selected="false"
                aria-current={isToday ? "date" : undefined}
                aria-label={`${dateLabel}: No session`}
              >
                {dayLabel}
                {!mobile && maxMinutes > 0 ? <span className="weekly-map-plot" /> : null}
                {!mobile && <span className="weekly-map-kind">No plan</span>}
              </span>
            );
          }
          const status = workoutStatus(session, index < elapsedThrough);
          const score = getExecutionScore(session);
          return (
            <button
              key={day}
              type="button"
              role="tab"
              id={`week-day-${day}`}
              ref={node => { tabs.current[day] = node; }}
              className="weekly-map-station"
              tabIndex={selected ? 0 : -1}
              aria-selected={selected}
              aria-current={isToday ? "date" : undefined}
              aria-controls="weekly-workout-panel"
              aria-label={`${dateLabel}: ${session.title}`}
              aria-describedby={`week-day-${day}-summary`}
              onClick={() => onSelect(day)}
              onKeyDown={event => moveSelection(event, day)}
            >
              {selected ? (
                <motion.span
                  className="weekly-map-selection"
                  layoutId={reduceMotion ? undefined : `${id}-week-selection`}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  aria-hidden="true"
                />
              ) : null}
              {dayLabel}
              {!mobile && maxMinutes > 0 ? (
                <span className={`weekly-map-plot${recordedPercent > 0 ? " has-recorded" : ""}`} aria-hidden="true">
                  {plannedPercent > 0 && (
                    <span className="weekly-course-planned" style={{ height: `${plannedPercent}%` }} />
                  )}
                  <span
                    className={`weekly-course-point${session.role === "KEY" ? " is-key" : ""}${isRest ? " is-rest" : ""}`}
                    style={{ bottom: `${plannedPercent}%` }}
                  />
                  {recordedPercent > 0 && (
                    <span className="weekly-course-recorded" style={{ height: `${recordedPercent}%` }} />
                  )}
                </span>
              ) : null}
              {!mobile && <span className="weekly-map-kind" aria-hidden="true">
                {Icon ? <Icon size={16} /> : null}
                <span>{isRest ? "Rest" : `${formatDecimal(duration)}m`}</span>
              </span>}
              {!mobile && <span className="weekly-map-title" aria-hidden="true">{session.title}</span>}
              {!mobile && score !== undefined ? (
                <span className="weekly-map-score" aria-hidden="true">Execution <strong>{score}/100</strong></span>
              ) : null}
              <span id={`week-day-${day}-summary`} className="sr-only">
                {status}{isRest ? "" : `, ${config?.label}, ${intensityLabels[session.intensityCategory] ?? session.intensityCategory} intensity, ${formatDecimal(duration)} min planned`}
                {activity ? `, ${formatDecimal(activity.durationMinutes)} min recorded` : ""}
                {session.role === "KEY" ? ", key session" : ""}
                {score !== undefined ? `, execution score ${score} out of 100` : ""}
              </span>
            </button>
          );
        })}
      </div>
      {!mobile && maxMinutes > 0 ? (
        <div className="weekly-map-legend">
          {planned > 0 ? <span><i className="is-planned" aria-hidden="true" />Planned</span> : null}
          {sessions.some(session => session.role === "KEY") ? <span><i className="is-key" aria-hidden="true" />Key session</span> : null}
          {hasRecorded ? <span><i className="is-recorded" aria-hidden="true" />Recorded</span> : null}
          {completed > 0 ? <span><Check size={12} className="weekly-map-legend-check" aria-hidden="true" />Complete</span> : null}
          <span className="weekly-map-scale">Scale 0–{formatDecimal(maxMinutes)} min</span>
        </div>
      ) : null}
    </div>
  );
}

function SelectedWorkout({
  session,
  todayDay,
  mobile,
  date,
  schedule,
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
  session: WeeklyCoachSession;
  todayDay?: string;
  mobile: boolean;
  date?: Date;
  schedule?: ReactNode;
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
  const isRest = session.modality === "REST";
  const isDone = session.completed === true && !isRest;
  const isToday = todayDay === session.day;
  const isNext = upNextDay === session.day;
  const activity = session.syncedActivity;
  const canComplete = isCurrentWeek && !isRest && typeof session.completed === "boolean";
  const showExecution = canShowExecution(session);
  const evaluation = showExecution ? session.executionEvaluation : undefined;
  const config = typeConfig[session.modality];
  const ModalityIcon = config?.icon;
  const StatusIcon = isDone ? Check : activity ? Activity : !isRest && elapsed ? CircleHelp : null;
  const heading = useRef<HTMLHeadingElement>(null);
  const planned = plannedWorkoutMinutes(session);
  const intensity = intensityLabels[session.intensityCategory] ?? session.intensityCategory;
  const prescription = <WorkoutGuidance session={session} mobile={mobile} />;
  const headingText = session.title || config?.label || "Workout";

  function focusWorkout() {
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "nearest" });
    });
  }

  return (
    <div
      className="weekly-workout-panel"
      role="tabpanel"
      id="weekly-workout-panel"
      aria-labelledby={`week-day-${session.day}`}
      tabIndex={0}
    >
      <section
        className="weekly-workout"
        aria-label={isToday ? "Today's session" : isNext ? "Next session" : "Selected workout"}
      >
        {mobile ? (
          <div className="weekly-session-toolbar">
            {date ? <time dateTime={format(date, "yyyy-MM-dd")}>
              {isToday ? `Today · ${format(date, "MMM d")}` : format(date, "EEE, MMM d")}
            </time> : null}
            <div className="weekly-session-tools">
              {returnToToday ? (
                <button type="button" className="weekly-schedule-trigger weekly-today-trigger" onClick={() => {
                  returnToToday();
                  focusWorkout();
                }}>
                  <CornerUpLeft size={15} aria-hidden="true" /> Today
                </button>
              ) : null}
              {schedule}
            </div>
          </div>
        ) : null}
        <header className="weekly-workout-heading">
          <div className="weekly-workout-name">
            <h2 id="weekly-workout-title" ref={heading} tabIndex={-1}>{headingText}</h2>
            <p className={`weekly-workout-status${isDone ? " is-done" : ""}`}>
              {StatusIcon ? <StatusIcon size={16} aria-hidden="true" /> : null}
              {isRest ? "Scheduled rest" : workoutStatus(session, elapsed)}
            </p>
          </div>
          <div className="weekly-workout-meta">
            <span>
              {ModalityIcon ? <ModalityIcon size={16} aria-hidden="true" /> : null}
              {!mobile ? `${isToday ? "Today" : shortDayLabel(session.day)} · ` : null}
              {config?.label ?? (session.modality || "Workout")}
            </span>
            {!isRest ? (
              <span>
                <Timer size={16} aria-hidden="true" />
                {planned === undefined ? "Planned duration unavailable" : `${formatDecimal(planned)} min planned`}
              </span>
            ) : null}
            {!isRest && intensity ? <span>{intensity} intensity</span> : null}
            {session.role === "KEY" ? <span><span className="weekly-key-marker" aria-hidden="true" />Key session</span> : null}
          </div>
        </header>
        <motion.div
          key={session.day}
          className="weekly-workout-body"
          initial={reduceMotion ? false : { opacity: 0.72, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          {activity ? (
            <div className="weekly-workout-result">
              <RecordedActivity session={session} />
              {showExecution ? <ExecutionFeedbackDetails evaluation={evaluation} /> : null}
            </div>
          ) : null}
          {mobile && activity ? (
            <details className="weekly-disclosure weekly-original-plan">
              <summary>Original plan<ChevronDown size={18} aria-hidden="true" /></summary>
              {prescription}
            </details>
          ) : prescription}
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
                <span><small>Up next</small><strong>{next.title}</strong></span>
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

export default function WeeklyPlanScreen({
  athleteId,
  targetWeekStartDate,
  isPreparing,
  onRefresh,
  onSetNextGoal,
}: WeeklyPlanScreenProps) {
  const mobile = useIsMobile();
  const [selectedWeekStartDate, setSelectedWeekStartDate] =
    useState(targetWeekStartDate);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const focusTodayOnLoad = useRef(false);
  const [outcomePendingAction, setOutcomePendingAction] =
    useState<GoalOutcomeAction | null>(null);
  const [outcomeError, setOutcomeError] = useState<string | undefined>(
    undefined,
  );
  const queryClient = useQueryClient();

  useEffect(() => {
    setSelectedWeekStartDate(targetWeekStartDate);
  }, [targetWeekStartDate]);

  const screenQuery = useQuery({
    queryKey: [
      "portal",
      "weekly-coach-screen",
      athleteId,
      selectedWeekStartDate,
    ],
    queryFn: () => getCurrentUserWeeklyCoachScreen(selectedWeekStartDate),
    enabled:
      Boolean(selectedWeekStartDate) &&
      !(isPreparing && selectedWeekStartDate === targetWeekStartDate),
    retry: false,
  });

  const completionMutation = useMutation({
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
      await queryClient.cancelQueries({
        queryKey: [
          "portal",
          "weekly-coach-screen",
          athleteId,
          selectedWeekStartDate,
        ],
      });

      const previousScreen =
        queryClient.getQueryData<CurrentUserWeeklyCoachScreen>([
          "portal",
          "weekly-coach-screen",
          athleteId,
          selectedWeekStartDate,
        ]);

      queryClient.setQueryData<CurrentUserWeeklyCoachScreen>(
        ["portal", "weekly-coach-screen", athleteId, selectedWeekStartDate],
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

      return { previousScreen };
    },
    onError: (_error, _variables, context) => {
      if (!context?.previousScreen) return;

      queryClient.setQueryData(
        ["portal", "weekly-coach-screen", athleteId, selectedWeekStartDate],
        context.previousScreen,
      );
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: [
          "portal",
          "weekly-coach-screen",
          athleteId,
          selectedWeekStartDate,
        ],
      });
    },
  });

  const raceGoalOutcomeMutation = useMutation({
    mutationFn: (outcome: GoalOutcomeAction) =>
      setCurrentUserRaceGoalOutcome(outcome),
    onMutate: (outcome) => {
      setOutcomePendingAction(outcome);
      setOutcomeError(undefined);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [
          "portal",
          "weekly-coach-screen",
          athleteId,
          selectedWeekStartDate,
        ],
      });
    },
    onError: (error) => {
      setOutcomeError(goalOutcomeErrorMessage(error));
    },
    onSettled: () => {
      setOutcomePendingAction(null);
    },
  });

  useEffect(() => {
    setSelectedDay(null);
    setOutcomeError(undefined);
  }, [selectedWeekStartDate]);

  const screen = screenQuery.data;
  const plan = screen?.plan;
  const isCurrentWeek = screen
    ? screen.selectedWeekStartDate === screen.todayWeekStartDate
    : selectedWeekStartDate === targetWeekStartDate;

  useEffect(() => {
    if (!focusTodayOnLoad.current || !isCurrentWeek || screenQuery.isLoading) return;
    focusTodayOnLoad.current = false;
    const heading = document.getElementById("weekly-workout-title") ??
      document.getElementById("weekly-schedule-title");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "nearest" });
  }, [isCurrentWeek, screenQuery.isLoading, selectedWeekStartDate]);
  const isFutureWeek = screen
    ? differenceInCalendarWeeks(
        parseISO(screen.selectedWeekStartDate),
        parseISO(screen.todayWeekStartDate),
      ) > 0
    : selectedWeekStartDate > targetWeekStartDate;
  const isPastWeek = screen
    ? differenceInCalendarWeeks(
        parseISO(screen.selectedWeekStartDate),
        parseISO(screen.todayWeekStartDate),
      ) < 0
    : selectedWeekStartDate < targetWeekStartDate;
  const weekRangeLabel = useMemo(() => {
    if (!selectedWeekStartDate) return undefined;

    const start = parseISO(selectedWeekStartDate);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return formatWeekRangeLabel(start, end);
  }, [selectedWeekStartDate]);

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
  const remaining = isCurrentWeek && weekLoad?.training.length
    ? weekLoad.training.filter(session =>
        dayOrderIndex(session.day) >= elapsedThrough && session.completed !== true && !session.syncedActivity,
      ).length
    : undefined;
  const weekStatus = !screen || isCurrentWeek
    ? "This week"
    : isFutureWeek
      ? "Future"
      : `${Math.abs(differenceInCalendarWeeks(
          parseISO(screen.selectedWeekStartDate),
          parseISO(screen.todayWeekStartDate),
        ))}w ago`;
  let weekContext = weekStatus;
  if (mobile && weekLoad && weekType) {
    const count = weekLoad.training.length;
    if (isCurrentWeek && count > 0) {
      const progress = weekLoad.hasCompletion
        ? `${weekLoad.completed} of ${count} complete`
        : `${count} ${count === 1 ? "session" : "sessions"}`;
      weekContext = `${weekType} · ${progress} · ${remaining}\u00a0remaining`;
    } else {
      weekContext = `${weekStatus} · ${weekType}`;
    }
  }
  const header = (
    <header className="weekly-header">
      <div className={mobile ? "sr-only" : undefined}>
        <h1>Your training week</h1>
        {plan ? (
          <p>
            {weekType} week
            {phase && formatWeekType(phase) !== formatWeekType(plan.plan.weekType)
              ? ` · ${formatWeekType(phase)} phase`
              : null}
          </p>
        ) : null}
      </div>
      <WeekNavigator
        onPrevious={() => {
          if (screen?.previousWeekStartDate)
            setSelectedWeekStartDate(screen.previousWeekStartDate);
        }}
        onNext={() => {
          if (screen?.nextWeekStartDate)
            setSelectedWeekStartDate(screen.nextWeekStartDate);
        }}
        onCurrent={() => {
          focusTodayOnLoad.current = mobile;
          setSelectedDay(null);
          setSelectedWeekStartDate(
            screen?.todayWeekStartDate ?? targetWeekStartDate,
          );
        }}
        weekLabel={weekRangeLabel ?? ""}
        weekContext={weekContext}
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
        showReturnToCurrent={
          selectedWeekStartDate !==
          (screen?.todayWeekStartDate ?? targetWeekStartDate)
        }
      />
    </header>
  );

  if (
    (isPreparing && isCurrentWeek) ||
    screenQuery.isLoading ||
    screenQuery.isError ||
    !plan
  ) {
    const preparing = isPreparing && isCurrentWeek;
    const loading = screenQuery.isLoading && !preparing;
    const error = screenQuery.isError;
    const title = preparing
      ? "Preparing your weekly plan"
      : loading
        ? "Loading your weekly plan…"
        : error
          ? "We couldn't load your weekly plan"
          : isFutureWeek
            ? "No plan yet"
            : isPastWeek
              ? "No data for this week"
              : "We're syncing your weekly plan";
    const description = preparing
      ? `We're preparing your plan for ${weekRangeLabel}. First plans are generated automatically once onboarding is complete, and future plans are refreshed on Sunday night.`
      : error
        ? "Your plan may still be syncing. Try again in a moment."
        : isFutureWeek
          ? "Future plans are generated automatically at the end of each week based on your recent training context."
          : isPastWeek
            ? "Historical weekly plan data is not available here yet."
            : "Your plan is not readable yet. Refresh in a moment and we'll check again.";
    return (
      <section
        className={mobile ? `${screenShellClassName} weekly-plan--mobile` : screenShellClassName}
        aria-label="Weekly training plan"
      >
        {header}
        <section
          className="weekly-empty"
          aria-busy={loading || preparing}
          aria-live="polite"
        >
          {!loading ? (
            <CalendarOff size={28} aria-hidden="true" />
          ) : (
            <div className="weekly-skeleton" aria-hidden="true">
              {weekDayOrder.map(day => <span key={day} />)}
            </div>
          )}
          <h2 id="weekly-schedule-title" tabIndex={-1}>{title}</h2>
          {!loading ? <p>{description}</p> : null}
          {!loading && (error || (!isFutureWeek && !isPastWeek)) ? (
            <Button
              type="button"
              variant="outline"
              disabled={screenQuery.isFetching}
              onClick={() => {
                if (!preparing) void screenQuery.refetch();
                void onRefresh();
              }}
            >
              {screenQuery.isFetching
                ? "Refreshing…"
                : error
                  ? "Try again"
                  : "Refresh"}
            </Button>
          ) : null}
        </section>
      </section>
    );
  }

  const sessions = [...plan.plan.sessions].sort(
    (a, b) => dayOrderIndex(a.day) - dayOrderIndex(b.day),
  );
  const derivedUpNextDay = todayDay
    ? sessions.find(
        (session) =>
          dayOrderIndex(session.day) > dayOrderIndex(todayDay) &&
          session.modality !== "REST" &&
          session.completed !== true,
      )?.day
    : undefined;
  const upNextDay = isCurrentWeek
    ? (screen?.upNextSessionDay ?? derivedUpNextDay)
    : undefined;
  const todaySession = todayDay
    ? sessions.find((session) => session.day === todayDay)
    : undefined;
  const upNextSession = upNextDay
    ? sessions.find((session) => session.day === upNextDay)
    : undefined;
  const selectedSession = sessions.find(session => session.day === selectedDay) ??
    todaySession ?? upNextSession ?? sessions[0];
  const selectedDayIndex = selectedSession ? dayOrderIndex(selectedSession.day) : -1;
  const nextSession = upNextSession && selectedDayIndex >= dayOrderIndex(upNextSession.day)
    ? sessions.find(session =>
        dayOrderIndex(session.day) > selectedDayIndex &&
        session.modality !== "REST" && session.completed !== true
      )
    : upNextSession;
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
  const mobileWorkout = mobile && Boolean(selectedSession);
  const isSelectedCompletion =
    completionMutation.variables?.day === selectedSession?.day &&
    completionMutation.variables?.weekStartDate === (plan.weekStartDate ?? screen?.selectedWeekStartDate);
  const saveMessage = !isSelectedCompletion
    ? ""
    : completionMutation.isPending
      ? "Saving completion…"
      : completionMutation.isError
        ? "Could not save completion. Please try again."
        : completionMutation.isSuccess
          ? "Completion saved."
          : "";

  const schedule = selectedSession && weekLoad ? (
    <WeekSchedule
      sessions={sessions}
      selectedDay={selectedSession.day}
      todayDay={todayDay}
      weekStartDate={selectedWeekStartDate}
      weekLoad={weekLoad}
      elapsedThrough={elapsedThrough}
      remaining={remaining}
      mobile={mobile}
      onSelect={setSelectedDay}
    />
  ) : undefined;

  return (
    <section className={mobile ? "weekly-plan weekly-plan--mobile" : "weekly-plan"} aria-label="Weekly training plan">
      <a className="weekly-skip" href={mobileWorkout ? "#weekly-workout-title" : "#weekly-schedule-title"}>
        {mobileWorkout ? "Skip to workout" : "Skip to schedule"}
      </a>
      {header}
      <section className="weekly-schedule" aria-labelledby={mobileWorkout ? "weekly-workout-title" : "weekly-schedule-title"}>
        {selectedSession && weekLoad ? (
          <>
            <WeekMap
              sessions={sessions}
              selectedDay={selectedSession.day}
              todayDay={todayDay}
              weekStartDate={selectedWeekStartDate}
              weekLoad={weekLoad}
              elapsedThrough={elapsedThrough}
              remaining={remaining}
              mobile={mobile}
              schedule={!mobile ? schedule : undefined}
              onSelect={setSelectedDay}
            />
            {isCurrentWeek && !todaySession ? (
              <p className="weekly-today-empty">No session scheduled today.</p>
            ) : null}
            <SelectedWorkout
              session={selectedSession}
              todayDay={todayDay}
              mobile={mobile}
              date={mobile && selectedDayIndex < weekDayOrder.length
                ? addDays(parseISO(selectedWeekStartDate), selectedDayIndex)
                : undefined}
              schedule={mobile ? schedule : undefined}
              returnToToday={mobile && todaySession && selectedSession.day !== todaySession.day
                ? () => setSelectedDay(null)
                : undefined}
              elapsed={selectedDayIndex < elapsedThrough}
              upNextDay={upNextSession?.day}
              next={nextSession}
              isCurrentWeek={isCurrentWeek}
              isPending={completionMutation.isPending}
              saveMessage={saveMessage}
              onComplete={() => toggleComplete(selectedSession.day)}
              onSelectNext={setSelectedDay}
            />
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
    </section>
  );
}
