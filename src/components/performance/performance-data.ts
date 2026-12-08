import { addDays, format, startOfWeek, subWeeks } from "date-fns";

import type { WorkoutExecutionEvaluation } from "@/lib/portal-api";

import type { ProgressHistory } from "@/lib/progress-api";

type ProgressPlan = NonNullable<ProgressHistory["weeks"][number]["plan"]>;
type ProgressVolume = NonNullable<
  ProgressHistory["weeks"][number]["recorded"]
>["volume"];

export const workoutTypes = [
  "EASY",
  "LONG_RUN",
  "RECOVERY",
  "TEMPO",
  "VO2",
  "THRESHOLD_TEST",
] as const;
export type WorkoutType = (typeof workoutTypes)[number];
export const workoutLabels: Record<WorkoutType, string> = {
  EASY: "Easy",
  LONG_RUN: "Long run",
  RECOVERY: "Recovery",
  TEMPO: "Tempo",
  VO2: "VO₂ max",
  THRESHOLD_TEST: "Threshold test",
};
export type VolumeMetric = "durationMinutes" | "distanceKm" | "runCount";

export const dimensions = ["Duration", "Intensity", "Structure"] as const;
export type Dimension = (typeof dimensions)[number];
const verdictFields = {
  Duration: "durationExecution",
  Intensity: "intensityExecution",
  Structure: "structureExecution",
} as const;
type Evaluated = Omit<
  Extract<WorkoutExecutionEvaluation, { status: "EVALUATED" }>,
  "score"
>;
type Evaluation = Evaluated | { status: "INSUFFICIENT_EVIDENCE" };
type Verdict = Evaluated[(typeof verdictFields)[Dimension]];

export const verdictLabels: Record<Verdict, string> = {
  ON_TARGET: "As planned",
  SHORTER: "Shorter than planned",
  LONGER: "Longer than planned",
  TOO_HIGH: "Higher than planned",
  TOO_LOW: "Lower than planned",
  MIXED: "Mixed",
  AS_PLANNED: "As planned",
  PARTIAL: "Partly followed",
  OFF_PLAN: "Different from plan",
  UNKNOWN: "Not enough data",
  NOT_APPLICABLE: "Not applicable",
};

type Confirmation =
  | "MANUAL"
  | "SYNCED_ACTIVITY"
  | "SOURCE_UNKNOWN"
  | "WITHHELD"
  | null;
export const confirmationLabels: Record<Exclude<Confirmation, null>, string> = {
  MANUAL: "Confirmed manually",
  SYNCED_ACTIVITY: "Confirmed by activity",
  SOURCE_UNKNOWN: "Confirmed · source unknown",
  WITHHELD: "Confirmation unavailable",
};
type SampleRun = {
  day: number;
  type: WorkoutType;
  plannedMinutes: number;
  confirmation: Confirmation;
  recordedMinutes?: number;
  evaluation?: Evaluation;
  hasPrescribedStructure: boolean;
  title?: string;
  progressSession?: ProgressPlan["sessions"][number];
};

type RecordedRunning =
  | {
      availability: "available";
      distanceKm: number | null;
      durationMinutes: number | null;
      runCount: number;
      matchedMinutes: number | null;
      additionalMinutes: number | null;
      volume?: ProgressVolume;
      attribution?: string | null;
    }
  | { availability: "partial" | "restricted" | "missing"; reason: string };

export type PerformanceWeek = {
  weekStartDate: string;
  plan: SampleRun[] | null;
  progressPlan?: ProgressPlan | null;
  recorded: RecordedRunning;
};

export type SampleScenario =
  | "history"
  | "complete"
  | "unavailable"
  | "empty"
  | "zero"
  | "loading"
  | "error";

// Local fixtures from PR #24, extended with individual prescriptions and verdicts.
// An omitted recorded value means unknown; a known zero is represented explicitly.
const asPlanned: Evaluated = {
  status: "EVALUATED",
  durationExecution: "ON_TARGET",
  intensityExecution: "ON_TARGET",
  structureExecution: "NOT_APPLICABLE",
};
const easyHigh: Evaluated = { ...asPlanned, intensityExecution: "TOO_HIGH" };
const structured: Evaluated = {
  ...asPlanned,
  structureExecution: "AS_PLANNED",
};
const shortened: Evaluated = {
  ...structured,
  durationExecution: "SHORTER",
  structureExecution: "PARTIAL",
};
const noHeartRate: Evaluated = { ...asPlanned, intensityExecution: "UNKNOWN" };

type RunFixture = [
  type: WorkoutType,
  plannedMinutes: number,
  confirmation: Confirmation,
  recordedMinutes?: number,
  evaluation?: Evaluation,
  hasPrescribedStructure?: boolean,
];
type WeekFixture = [number, number, number, RunFixture[] | null];

const sampleFacts: WeekFixture[] = [
  [24.6, 151, 3, null],
  [
    28.2,
    174,
    3,
    [
      ["EASY", 34, "MANUAL", 36, asPlanned],
      ["THRESHOLD_TEST", 40, "MANUAL", 40, undefined, true],
      ["RECOVERY", 34, null],
      ["LONG_RUN", 88, "SYNCED_ACTIVITY", 87, asPlanned],
    ],
  ],
  [
    31.5,
    192,
    4,
    [
      ["EASY", 36, "SYNCED_ACTIVITY", 32, easyHigh],
      ["VO2", 42, "SYNCED_ACTIVITY", 38, shortened, true],
      ["EASY", 35, "SYNCED_ACTIVITY", 30, asPlanned],
      ["LONG_RUN", 90, "SYNCED_ACTIVITY", 92, asPlanned],
    ],
  ],
  [
    29.8,
    177,
    3,
    [
      ["EASY", 40, "SYNCED_ACTIVITY", 35, asPlanned],
      ["TEMPO", 43, null, undefined, undefined, true],
      ["RECOVERY", 36, "MANUAL"],
      ["LONG_RUN", 96, "SYNCED_ACTIVITY", 91, noHeartRate],
    ],
  ],
  [
    34.8,
    211,
    4,
    [
      ["EASY", 40, "SYNCED_ACTIVITY", 39, asPlanned],
      ["VO2", 48, "SYNCED_ACTIVITY", 44, structured, true],
      ["RECOVERY", 35, "MANUAL"],
      ["LONG_RUN", 105, "SYNCED_ACTIVITY", 103, asPlanned],
    ],
  ],
  [
    29.4,
    181,
    3,
    [
      ["EASY", 35, "SYNCED_ACTIVITY", 34, asPlanned],
      [
        "TEMPO",
        45,
        "SYNCED_ACTIVITY",
        43,
        { ...structured, intensityExecution: "UNKNOWN" },
        true,
      ],
      ["RECOVERY", 30, null],
      ["LONG_RUN", 95, "SYNCED_ACTIVITY", 104],
    ],
  ],
  [
    38.2,
    232,
    4,
    [
      ["EASY", 36, "SYNCED_ACTIVITY", 36, asPlanned],
      ["VO2", 54, "SYNCED_ACTIVITY", 50, structured, true],
      ["EASY", 36, "MANUAL", 36, easyHigh],
      ["TEMPO", 34, "MANUAL", undefined, undefined, true],
      ["LONG_RUN", 112, null, 110, asPlanned],
    ],
  ],
  [
    42.1,
    252,
    5,
    [
      ["EASY", 40, "SYNCED_ACTIVITY", 37, easyHigh],
      ["VO2", 50, "SYNCED_ACTIVITY", 46, shortened, true],
      ["RECOVERY", 35, "MANUAL"],
      ["TEMPO", 30, "SYNCED_ACTIVITY", 29, structured, true],
      ["LONG_RUN", 115, "SYNCED_ACTIVITY", 116, asPlanned],
    ],
  ],
];

export function createSampleHistory(
  referenceDate = new Date(),
): PerformanceWeek[] {
  const monday = startOfWeek(referenceDate, { weekStartsOn: 1 });
  return sampleFacts.map(
    ([distanceKm, durationMinutes, runCount, runs], index) => {
      const days = runs?.length === 5 ? [0, 1, 3, 4, 6] : [0, 2, 4, 6];
      const plan =
        runs?.map(
          (
            [
              type,
              plannedMinutes,
              confirmation,
              recordedMinutes,
              evaluation,
              hasPrescribedStructure = false,
            ],
            runIndex,
          ) => ({
            day: days[runIndex],
            type,
            plannedMinutes,
            confirmation,
            recordedMinutes,
            evaluation,
            hasPrescribedStructure,
          }),
        ) ?? null;
      const matchedMinutes =
        plan?.reduce((sum, run) => sum + (run.recordedMinutes ?? 0), 0) ?? null;
      return {
        weekStartDate: format(subWeeks(monday, 8 - index), "yyyy-MM-dd"),
        plan,
        recorded: {
          availability: "available",
          distanceKm,
          durationMinutes,
          runCount,
          matchedMinutes,
          additionalMinutes:
            matchedMinutes === null ? null : durationMinutes - matchedMinutes,
        },
      };
    },
  );
}

function withoutActivity(plan: PerformanceWeek["plan"], restrict = false) {
  return (
    plan?.map(
      ({
        day,
        type,
        plannedMinutes,
        confirmation,
        hasPrescribedStructure,
      }) => ({
        day,
        type,
        plannedMinutes,
        hasPrescribedStructure,
        confirmation:
          restrict &&
          (confirmation === "SYNCED_ACTIVITY" ||
            confirmation === "SOURCE_UNKNOWN")
            ? ("WITHHELD" as const)
            : confirmation,
      }),
    ) ?? null
  );
}

export function applySampleScenario(
  weeks: PerformanceWeek[],
  scenario: SampleScenario,
): PerformanceWeek[] {
  return weeks.map((week, index) => {
    if (scenario === "history" && index === 3) {
      return {
        ...week,
        plan: withoutActivity(week.plan),
        recorded: {
          availability: "partial",
          reason:
            "Activity coverage is incomplete for this week. Weekly recorded totals are unavailable.",
        },
      };
    }
    if (scenario === "empty") {
      return {
        ...week,
        plan: null,
        recorded: {
          availability: "missing",
          reason: "No recorded history is available yet.",
        },
      };
    }
    if (scenario === "unavailable") {
      return {
        ...week,
        plan: withoutActivity(week.plan, true),
        recorded: {
          availability: "restricted",
          reason: "Recorded evidence is unavailable for this source.",
        },
      };
    }
    if (scenario === "zero") {
      return {
        ...week,
        plan:
          withoutActivity(week.plan ?? weeks[1].plan)?.map((run) => ({
            ...run,
            confirmation: null,
          })) ?? null,
        recorded: {
          availability: "available",
          distanceKm: 0,
          durationMinutes: 0,
          runCount: 0,
          matchedMinutes: 0,
          additionalMinutes: 0,
        },
      };
    }
    if (
      scenario === "history" &&
      index === 1 &&
      week.recorded.availability === "available"
    ) {
      return { ...week, recorded: { ...week.recorded, distanceKm: null } };
    }
    return week;
  });
}

export const hasRecording = (run: SampleRun) =>
  run.progressSession
    ? run.progressSession.matchedRecordingId !== null
    : run.recordedMinutes !== undefined;

export const isExecutionEligible = (run: SampleRun) =>
  run.progressSession?.executionApplicable ?? run.type !== "THRESHOLD_TEST";

export type CompletionKind =
  | "matched"
  | "manualMatched"
  | "manual"
  | "manualUnverified"
  | "unconfirmed"
  | "neither"
  | "unknown";

export const isConfirmed = ({ confirmation }: SampleRun) =>
  confirmation !== null && confirmation !== "WITHHELD";

export function completionKind(
  week: PerformanceWeek,
  run: SampleRun,
): CompletionKind {
  if (run.confirmation === "MANUAL") {
    if (hasRecording(run)) return "manualMatched";
    return run.progressSession || week.recorded.availability !== "available"
      ? "manualUnverified"
      : "manual";
  }
  if (
    (!run.progressSession && week.recorded.availability !== "available") ||
    run.confirmation === "SOURCE_UNKNOWN" ||
    run.confirmation === "WITHHELD"
  )
    return "unknown";
  if (hasRecording(run)) return isConfirmed(run) ? "matched" : "unconfirmed";
  return run.progressSession || isConfirmed(run) ? "unknown" : "neither";
}

const emptyCompletionCounts = {
  planned: 0,
  confirmed: 0,
  matched: 0,
  manualMatched: 0,
  manual: 0,
  manualUnverified: 0,
  unconfirmed: 0,
  neither: 0,
  unknown: 0,
};

export function completionForWeek(week: PerformanceWeek) {
  const runs = week.plan ?? [];
  const counts = { ...emptyCompletionCounts, planned: runs.length };
  for (const run of runs) {
    counts.confirmed += Number(isConfirmed(run));
    counts[completionKind(week, run)] += 1;
  }
  if (week.progressPlan) {
    counts.planned = week.progressPlan.prescribedCount;
    counts.confirmed = week.progressPlan.confirmedCount;
  }
  return counts;
}

export function summarizeHistory(weeks: PerformanceWeek[]) {
  const totals = { ...emptyCompletionCounts };
  for (const week of weeks) {
    const counts = completionForWeek(week);
    for (const metric of Object.keys(totals) as (keyof typeof totals)[]) {
      totals[metric] += counts[metric];
    }
  }
  return totals;
}

export function trainingMix(week: PerformanceWeek) {
  if (week.progressPlan) {
    return Object.fromEntries(
      week.progressPlan.composition.map(({ type, prescribedMinutes }) => [
        type,
        prescribedMinutes,
      ]),
    );
  }
  return (
    week.plan?.reduce(
      (totals, run) => {
        totals[run.type] += run.plannedMinutes;
        return totals;
      },
      {
        EASY: 0,
        LONG_RUN: 0,
        RECOVERY: 0,
        TEMPO: 0,
        VO2: 0,
        THRESHOLD_TEST: 0,
      },
    ) ?? null
  );
}

export function prescribedMinutes(week: PerformanceWeek) {
  if (week.progressPlan) return week.progressPlan.prescribedMinutes;
  return week.plan?.reduce((sum, run) => sum + run.plannedMinutes, 0) ?? null;
}

export function matchedLongRun(week: PerformanceWeek) {
  return week.plan?.find((run) => run.type === "LONG_RUN" && hasRecording(run));
}

export function runVerdict(run: SampleRun, dimension: Dimension): Verdict {
  if (run.progressSession) {
    const execution = run.progressSession.historicalExecution;
    const field = dimension.toLowerCase() as
      | "duration"
      | "intensity"
      | "structure";
    const verdict = execution?.[field];
    return isExecutionEligible(run) &&
      verdict &&
      Object.prototype.hasOwnProperty.call(verdictLabels, verdict)
      ? (verdict as Verdict)
      : "UNKNOWN";
  }
  if (
    !isExecutionEligible(run) ||
    (dimension === "Structure" && !run.hasPrescribedStructure)
  )
    return "NOT_APPLICABLE";
  return run.evaluation?.status === "EVALUATED"
    ? run.evaluation[verdictFields[dimension]]
    : "UNKNOWN";
}

export function executionForWeeks(weeks: PerformanceWeek[]) {
  const eligible = weeks.flatMap((week) =>
    (week.plan ?? [])
      .filter(
        (run) =>
          hasRecording(run) &&
          isExecutionEligible(run) &&
          (!run.progressSession ||
            run.progressSession.historicalExecution !== null),
      )
      .map((run) => ({ week, run })),
  );
  const evaluated = eligible.filter(
    ({ run }) => run.evaluation?.status === "EVALUATED",
  );
  return {
    eligible,
    evaluated,
    verdicts: dimensions.map((dimension) => {
      const expected = eligible
        .map(({ run }) => runVerdict(run, dimension))
        .filter((verdict) => verdict !== "NOT_APPLICABLE");
      const known = expected.filter((verdict) => verdict !== "UNKNOWN");
      return {
        dimension,
        onTarget: known.filter(
          (verdict) => verdict === "ON_TARGET" || verdict === "AS_PLANNED",
        ).length,
        known: known.length,
        unknown: expected.length - known.length,
      };
    }),
  };
}

export function recordedValue(week: PerformanceWeek, metric: VolumeMetric) {
  return week.recorded.availability === "available"
    ? week.recorded[metric]
    : null;
}

export function compareFourWeeks(
  weeks: PerformanceWeek[],
  metric: VolumeMetric = "durationMinutes",
) {
  // Both blocks in the sample use the same source and measurement method.
  const values = weeks.map((week) => recordedValue(week, metric));
  if (values.length !== 8 || values.some((value) => value === null))
    return null;
  const sum = (block: number[]) =>
    block.reduce((total, value) => total + value, 0);
  return {
    latest: sum(values.slice(4)),
    previous: sum(values.slice(0, 4)),
  };
}

export function weekDate(date: string) {
  // Date-only values stay in the local calendar, without UTC date shifts.
  return new Date(`${date}T12:00:00`);
}

export function weekRange(date: string) {
  const start = weekDate(date);
  const end = addDays(start, 6);
  return format(start, "MMM") === format(end, "MMM")
    ? `${format(start, "d")}–${format(end, "d MMM")}`
    : `${format(start, "d MMM")} – ${format(end, "d MMM")}`;
}

export function formatDuration(minutes: number) {
  if (minutes > 0 && minutes < 1) return "<1m";
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  return hours > 0
    ? `${hours}h ${String(remainder).padStart(2, "0")}m`
    : `${remainder}m`;
}

export function metricValue(value: number, metric: VolumeMetric) {
  if (metric === "durationMinutes") return formatDuration(value);
  if (metric === "distanceKm")
    return value > 0 && value < 0.1 ? "<0.1 km" : `${value.toFixed(1)} km`;
  return `${value} ${value === 1 ? "run" : "runs"}`;
}
