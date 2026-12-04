import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { addDays, differenceInCalendarWeeks, format, parseISO } from "date-fns";
import {
  ArrowRight,
  ArrowDown,
  ArrowUp,
  CircleMinus,
  CircleHelp,
  CircleX,
  Minus,
  Circle,
  Diamond,
  ExternalLink,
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
      <p className="weekly-execution-empty">
        {evaluation
          ? "Not enough activity data to evaluate this workout."
          : "No execution evaluation available."}
      </p>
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
        <h3>Compared with plan</h3>
        <span role="img" aria-label={`Execution score ${evaluation.score} out of 100`}>
          <strong>{evaluation.score}<small>/100</small></strong>
        </span>
      </div>
      <div className="weekly-score-rail" aria-hidden="true">
        <span style={{ "--score": boundedPercent(evaluation.score, 100) / 100 } as CSSProperties} />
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

  const comparison = [
    { label: "Planned", minutes: session.durationMinutes },
    { label: "Recorded", minutes: activity.durationMinutes },
  ];
  const maxMinutes = Math.max(...comparison.map(({ minutes }) => minutes));
  return (
    <section className="weekly-recorded" aria-label="Recorded activity">
      <div>
        <h3>Recorded activity</h3>
        <strong className="weekly-recorded-distance">{formatDecimal(activity.distanceKm)} km</strong>
      </div>
      {maxMinutes > 0 ? (
        <dl aria-label="Planned and recorded duration">
          {comparison.map(({ label, minutes }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <span className="weekly-recorded-track" aria-hidden="true">
                  <span style={{ width: `${boundedPercent(minutes, maxMinutes)}%` }} />
                </span>
                <span>{formatDecimal(minutes)} min</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>{formatDecimal(activity.durationMinutes)} min recorded</p>
      )}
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

function RunningGuidance({ session, mobile }: { session: WeeklyCoachSession; mobile: boolean }) {
  const notes = session.instructions !== undefined ? session.notes : undefined;
  return (
    <div className="weekly-guidance">
      <section aria-label="Workout instructions" className="weekly-instructions">
        <h3>Workout instructions</h3>
        {session.instructions ? (
          <p className="weekly-workout-instructions">{session.instructions}</p>
        ) : (
          <p className="weekly-instructions-empty">Structured workout instructions are unavailable for this session.</p>
        )}
      </section>
      {notes ? (
        mobile && session.instructions ? (
          <details className="weekly-disclosure weekly-coaching-notes">
            <summary>Coaching notes<ChevronDown size={18} aria-hidden="true" /></summary>
            <p>{notes}</p>
          </details>
        ) : (
          <section aria-label="Coaching notes" className="weekly-coaching-notes">
            <h3>Coaching notes</h3>
            <p>{notes}</p>
          </section>
        )
      ) : null}
    </div>
  );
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

function sessionState(session: WeeklyCoachSession | undefined, elapsed: boolean) {
  if (!session) return "unavailable";
  if (session.modality === "REST") return "rest";
  if (session.completed === true) return "completed";
  if (session.syncedActivity) return "recorded";
  if (elapsed) return session.completed === false ? "missed" : "unknown";
  return "planned";
}

const stationStates = {
  unavailable: { label: "Unavailable", icon: Minus },
  rest: { label: "Rest", icon: Moon },
  completed: { label: "Completed", icon: Check },
  recorded: { label: "Recorded", icon: Footprints },
  missed: { label: "Missed", icon: X },
  unknown: { label: "No result", icon: CircleHelp },
  planned: { label: "Planned", icon: Circle },
};

function WeekSchedule({
  sessions,
  selectedDay,
  todayDay,
  weekStartDate,
  weekLoad,
  elapsedThrough,
  onSelect,
}: {
  sessions: WeeklyCoachSession[];
  selectedDay: string;
  todayDay?: string;
  weekStartDate: string;
  weekLoad: ReturnType<typeof getWeekLoad>;
  elapsedThrough: number;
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
        <CalendarDays size={16} aria-hidden="true" /> Schedule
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
            {planned > 0 || hasCompletion ? (
              <p className="weekly-sheet-summary">
                {planned > 0 ? <span>{formatDecimal(planned)} min planned</span> : null}
                {hasCompletion ? <span>{completed} of {training.length} complete</span> : null}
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
              const state = stationStates[sessionState(session, index < elapsedThrough)];
              const StatusIcon = state.icon;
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
                      </span>
                      <span className="weekly-sheet-status">
                        {minutes > 0 ? <span className="weekly-sheet-duration">{formatDecimal(minutes)} min <span className="sr-only">planned</span></span> : null}
                        {recorded > 0 ? <span>{formatDecimal(recorded)} min recorded</span> : null}
                        {!isRest ? (
                          <span className="weekly-sheet-status-label"><StatusIcon size={13} aria-hidden="true" /> {state.label}</span>
                        ) : null}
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

const compactCourse = [[120, 31], [355, 53], [600, 28], [845, 45], [845, 143], [600, 158], [355, 135]];
const wideCourse = [[78, 64], [218, 90], [354, 36], [496, 53], [647, 88], [792, 46], [922, 66]];

function courseSegments(points: number[][]) {
  return points.slice(1).map(([x, y], i) => {
    const [fromX, fromY] = points[i];
    const midX = (fromX + x) / 2;
    if (fromX === x) {
      // Vertical tangent through the hairpin, horizontal tangents at the stations.
      const turnX = x + 120;
      const midY = (fromY + y) / 2;
      return `C ${turnX} ${fromY} ${turnX} ${fromY + 22} ${turnX} ${midY} S ${turnX} ${y} ${x} ${y}`;
    }
    return `C ${midX} ${fromY} ${midX} ${y} ${x} ${y}`;
  });
}

function WeekMap({
  sessions,
  selectedDay,
  todayDay,
  elapsedThrough,
  weekLoad,
  weekStartDate,
  mobile,
  onSelect,
}: {
  sessions: WeeklyCoachSession[];
  selectedDay: string;
  todayDay?: string;
  elapsedThrough: number;
  weekLoad: ReturnType<typeof getWeekLoad>;
  weekStartDate: string;
  mobile: boolean;
  onSelect: (day: string) => void;
}) {
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});
  const byDay = new Map(sessions.map(session => [session.day, session]));
  const days = weekDayOrder.filter(day => byDay.has(day));
  const { training, planned, completed, hasCompletion } = weekLoad;
  const weekStart = parseISO(weekStartDate);
  const points = mobile ? compactCourse : wideCourse;
  const segments = courseSegments(points);
  const origin = `M ${points[0].join(" ")}`;
  const elapsedPath = segments.slice(0, elapsedThrough).join(" ");
  const selectedPoint = points[dayOrderIndex(selectedDay)];
  const pointStyle = ([x, y]: number[]) => ({ left: `${x / 10}%`, top: y });

  function moveSelection(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const index = days.findIndex(available => available === day);
    const previous = days[(index - 1 + days.length) % days.length];
    const following = days[(index + 1) % days.length];
    const next = {
      ArrowLeft: previous,
      ArrowUp: previous,
      ArrowRight: following,
      ArrowDown: following,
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
      <header className="weekly-map-header">
        <h2 id="weekly-schedule-title" tabIndex={-1}>Week route</h2>
        <div className="weekly-map-progress">
          <p>
            {hasCompletion ? <><strong>{completed} of {training.length}</strong> complete</> :
              training.length === 0 ? `${sessions.length} rest ${sessions.length === 1 ? "day" : "days"}` :
                `${training.length} ${training.length === 1 ? "workout" : "workouts"}`}
          </p>
          {hasCompletion ? (
            <span className="weekly-map-progress-bar" aria-hidden="true">
              <span style={{ width: `${boundedPercent(completed, training.length)}%` }} />
            </span>
          ) : null}
        </div>
      </header>
      <div
        className="weekly-map-grid"
        role="tablist"
        aria-label="Sessions by day"
        aria-orientation="horizontal"
      >
        <svg className="weekly-course-trace" viewBox={`0 0 1000 ${mobile ? 218 : 188}`} preserveAspectRatio="none" fill="none" aria-hidden="true">
          <path className="weekly-course-lanes" d={`${origin} ${segments.join(" ")}`} />
          <path className="weekly-course-center" d={`${origin} ${segments.join(" ")}`} />
          {elapsedPath ? (
            <path key={weekStartDate} className="weekly-course-elapsed" d={`${origin} ${elapsedPath}`} />
          ) : null}
        </svg>
        {mobile ? <ChevronDown className="weekly-course-turn" size={14} aria-hidden="true" /> : null}
        {selectedPoint ? <span className="weekly-map-selection" style={pointStyle(selectedPoint)} aria-hidden="true" /> : null}
        {weekDayOrder.map((day, index) => {
          const session = byDay.get(day);
          const date = addDays(weekStart, index);
          const selected = day === selectedDay;
          const isToday = day === todayDay;
          const milestone = session?.role === "KEY" && session.modality !== "REST";
          const state = sessionState(session, index < elapsedThrough);
          const { label, icon: StatusIcon } = stationStates[state];
          const modality = session ? (typeConfig[session.modality] ?? typeConfig.RUN) : undefined;
          const style = pointStyle(points[index]);
          const dateLabel = format(date, "EEEE, MMMM d");
          const className = "weekly-map-station";
          const content = (
            <>
              <span className="weekly-station-mark" aria-hidden="true">
                <span className="weekly-station-shape" />
                <StatusIcon size={16} strokeWidth={2.25} />
              </span>
              <span className="weekly-station-day">{isToday ? "Today" : shortDayLabel(day)}</span>
              {session && !mobile ? <span className="weekly-station-title">{session.title}</span> : null}
              <span className="weekly-station-state">{mobile && state === "planned" ? modality?.label : label}</span>
            </>
          );

          if (!session) {
            return (
              <span key={day} className={className} style={style} data-state={state} role="tab"
                aria-disabled="true" aria-selected="false" aria-current={isToday ? "date" : undefined}
                aria-label={`${dateLabel}: No session available`}>
                {content}
              </span>
            );
          }

          return (
            <button
              key={day}
              type="button"
              role="tab"
              id={`week-day-${day}`}
              ref={node => { tabs.current[day] = node; }}
              className={className}
              style={style}
              data-state={state}
              data-milestone={milestone || undefined}
              tabIndex={selected ? 0 : -1}
              aria-selected={selected}
              aria-current={isToday ? "date" : undefined}
              aria-controls="weekly-workout-panel"
              aria-label={`${dateLabel}: ${session.title}`}
              aria-describedby={`week-day-${day}-summary`}
              onClick={() => onSelect(day)}
              onKeyDown={event => moveSelection(event, day)}
            >
              {content}
              <span id={`week-day-${day}-summary`} className="sr-only">
                {label}
                {state !== "rest" ? `, ${modality?.label}, ${intensityLabels[session.intensityCategory] ?? session.intensityCategory} intensity, ${formatDecimal(sessionMinutes(session.durationMinutes))} min planned` : ""}
                {session.syncedActivity ? `, ${formatDecimal(session.syncedActivity.durationMinutes)} min recorded` : ""}
                {milestone ? ", key session" : ""}
              </span>
            </button>
          );
        })}
      </div>
      <div className="weekly-map-keyline">
        {!mobile && planned > 0 ? <span><strong>{formatDecimal(planned)} min</strong> planned</span> : null}
        {elapsedPath ? <span><i className="weekly-elapsed-mark" /> Days passed</span> : null}
        {sessions.some(session => session.role === "KEY" && session.modality !== "REST") ? (
          <span><Diamond size={12} aria-hidden="true" /> Key session</span>
        ) : null}
      </div>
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
  const state = sessionState(session, elapsed);
  const isRest = session.modality === "REST";
  const isDone = session.completed === true && !isRest;
  const isToday = todayDay === session.day;
  const isNext = upNextDay === session.day;
  const activity = session.syncedActivity;
  const canComplete = isCurrentWeek && !isRest && typeof session.completed === "boolean";
  const showExecution = isDone && session.modality === "RUN" &&
    ["EASY", "RECOVERY", "LONG_RUN", "TEMPO", "VO2"].includes(session.type) && Boolean(activity);
  const evaluation = showExecution ? session.executionEvaluation : undefined;
  const config = typeConfig[session.modality] ?? typeConfig.RUN;
  const Icon = config.icon;
  const heading = useRef<HTMLHeadingElement>(null);
  const prescription = (
    <div className="weekly-workout-prescription">
      {session.modality === "RUN" ? <RunningGuidance session={session} mobile={mobile} /> : (
        <>
          <h3>{isRest ? "Recovery notes" : "Prescription"}</h3>
          {session.notes ? <p>{session.notes}</p> : null}
        </>
      )}
      {session.strengthFocus?.length ? (
        <ul className="weekly-strength-focus" aria-label="Strength focus">
          {session.strengthFocus.map(focus => <li key={focus}>{focus}</li>)}
        </ul>
      ) : null}
      {session.modality !== "RUN" && !session.notes && !session.strengthFocus?.length ? (
        <p>{isRest ? "No training session planned for this day." : `${session.durationMinutes} minutes planned at ${(intensityLabels[session.intensityCategory] ?? session.intensityCategory).toLowerCase()} intensity.`}</p>
      ) : null}
    </div>
  );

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
        <header className="weekly-workout-heading">
          <div className="weekly-session-toolbar">
            {date ? <time dateTime={format(date, "yyyy-MM-dd")}>
              {isToday ? `Today · ${format(date, "MMM d")}` : format(date, "EEE, MMM d")}
            </time> : null}
            {returnToToday || schedule ? (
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
            ) : null}
          </div>
          <div className="weekly-workout-name">
            <h2 id="weekly-workout-title" ref={heading} tabIndex={-1}>
              <span key={session.day}>{session.title}</span>
            </h2>
          </div>
          {!isRest && !activity ? (
            <p className="weekly-workout-duration"><strong>{formatDecimal(sessionMinutes(session.durationMinutes))}</strong><span>min planned</span></p>
          ) : null}
          <div className="weekly-workout-meta">
            <span><Icon size={16} aria-hidden="true" />{config.label}</span>
            {!isRest ? <span>{intensityLabels[session.intensityCategory] ?? session.intensityCategory} intensity</span> : null}
            {session.role === "KEY" ? <span><span className="weekly-key-marker" aria-hidden="true" />Key session</span> : null}
            {state === "missed" || state === "unknown" ? (
              <span className="weekly-workout-missed">{stationStates[state].label}</span>
            ) : null}
            {isDone ? (
              <span className="weekly-workout-done">
                <Check size={15} aria-hidden="true" />
                {session.completionSource === "MANUAL" ? "Marked complete" : "Completed"}
              </span>
            ) : null}
          </div>
        </header>
        <div
          key={session.day}
          className={`weekly-workout-body${activity ? " has-activity" : ""}`}
        >
          {activity ? (
            <div className="weekly-workout-result">
              <RecordedActivity session={session} />
              {showExecution ? <ExecutionFeedbackDetails evaluation={evaluation} /> : null}
              <SyncedActivityBadge session={session} />
            </div>
          ) : null}
          {mobile && activity ? (
            <details className="weekly-disclosure weekly-original-plan">
              <summary>Original plan<ChevronDown size={18} aria-hidden="true" /></summary>
              {prescription}
            </details>
          ) : prescription}
        </div>
        {canComplete || next ? (
          <div className="weekly-workout-actions">
            {canComplete ? (
              <div>
                <button
                  type="button"
                  className={`weekly-primary${isDone ? " is-done" : ""}`}
                  aria-label={`Mark ${session.title} as ${isDone ? "incomplete" : "complete"}`}
                  aria-pressed={isDone}
                  disabled={isPending}
                  onClick={onComplete}
                >
                  {isDone ? (
                    <RefreshCcw size={16} aria-hidden="true" />
                  ) : (
                    <Check size={17} aria-hidden="true" />
                  )}
                  {isPending ? "Saving…" : isDone ? "Undo completion" : "Mark as complete"}
                </button>
                <p className="weekly-save-status" role="status">{saveMessage}</p>
              </div>
            ) : null}
            {next ? (
              <button type="button" className="weekly-up-next" onClick={() => {
                onSelectNext(next.day);
                focusWorkout();
              }}>
                {mobile ? <span><small>Up next</small><strong>{next.title}</strong></span> : `Next · ${next.title}`}
                <ArrowRight size={mobile ? 18 : 16} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}
        {isToday && isDone && !next ? <p className="weekly-save-status">No upcoming sessions this week.</p> : null}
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
  const weekStatus = !screen || isCurrentWeek
    ? "This week"
    : isFutureWeek
      ? "Future"
      : `${Math.abs(differenceInCalendarWeeks(
          parseISO(screen.selectedWeekStartDate),
          parseISO(screen.todayWeekStartDate),
        ))}w ago`;
  const weekContext = mobile && weekType ? `${weekStatus} · ${weekType}` : weekStatus;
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
  const derivedTodayDay = isCurrentWeek
    ? dayCodeForDate(new Date())
    : undefined;
  const reportedToday = screen?.todaySessionDay;
  const todayDay = isCurrentWeek && reportedToday && dayOrderIndex(reportedToday) < weekDayOrder.length
    ? reportedToday
    : derivedTodayDay;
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
  const elapsedThrough = isPastWeek
    ? weekDayOrder.length
    : todayDay
      ? dayOrderIndex(todayDay)
      : 0;
  const weekLoad = getWeekLoad(sessions);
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

  return (
    <section className={mobile ? "weekly-plan weekly-plan--mobile" : "weekly-plan"} aria-label="Weekly training plan">
      <a className="weekly-skip" href={selectedSession ? "#weekly-workout-title" : "#weekly-schedule-title"}>
        {selectedSession ? "Skip to workout" : "Skip to schedule"}
      </a>
      {header}
      <section className="weekly-schedule" aria-labelledby="weekly-schedule-title">
        {selectedSession ? (
          <>
            <WeekMap
              sessions={sessions}
              selectedDay={selectedSession.day}
              todayDay={todayDay}
              weekStartDate={selectedWeekStartDate}
              elapsedThrough={elapsedThrough}
              weekLoad={weekLoad}
              mobile={mobile}
              onSelect={setSelectedDay}
            />
            <div className="weekly-session-column">
              {isCurrentWeek && !todaySession ? (
                <p className="weekly-today-empty">No session scheduled today.</p>
              ) : null}
              <SelectedWorkout
                session={selectedSession}
                todayDay={todayDay}
                mobile={mobile}
                date={selectedDayIndex < weekDayOrder.length
                  ? addDays(parseISO(selectedWeekStartDate), selectedDayIndex)
                  : undefined}
                elapsed={selectedDayIndex < elapsedThrough}
                schedule={(
                  <WeekSchedule
                    sessions={sessions}
                    selectedDay={selectedSession.day}
                    todayDay={todayDay}
                    weekStartDate={selectedWeekStartDate}
                    weekLoad={weekLoad}
                    elapsedThrough={elapsedThrough}
                    onSelect={setSelectedDay}
                  />
                )}
                returnToToday={mobile && todaySession && selectedSession.day !== todaySession.day
                  ? () => setSelectedDay(null)
                  : undefined}
                upNextDay={upNextSession?.day}
                next={nextSession}
                isCurrentWeek={isCurrentWeek}
                isPending={completionMutation.isPending}
                saveMessage={saveMessage}
                onComplete={() => toggleComplete(selectedSession.day)}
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
    </section>
  );
}
