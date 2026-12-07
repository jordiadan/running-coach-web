import { addDays, format, startOfWeek, subWeeks } from "date-fns";

export const workoutTypes = ["Easy", "Long run", "Tempo", "Intervals"] as const;
export type WorkoutType = (typeof workoutTypes)[number];
export type VolumeMetric = "durationMinutes" | "distanceKm" | "runCount";

export const dimensions = ["Duration", "Intensity", "Structure"] as const;
type Dimension = (typeof dimensions)[number];
type Verdict =
  | "As planned"
  | "Shorter than planned"
  | "Higher than planned"
  | "Partly followed"
  | "Not enough data"
  | "Not applicable";
type Evaluation = Partial<Record<Dimension, Verdict>>;

type SampleRun = {
  day: number;
  type: WorkoutType;
  plannedMinutes: number;
  confirmed: boolean;
  recordedMinutes?: number;
  evaluation?: Evaluation;
  hasPrescribedStructure: boolean;
};

type RecordedRunning =
  | {
      availability: "available";
      distanceKm: number | null;
      durationMinutes: number;
      runCount: number;
      matchedMinutes: number | null;
      additionalMinutes: number | null;
    }
  | { availability: "partial" | "restricted" | "missing"; reason: string };

export type PerformanceWeek = {
  weekStartDate: string;
  plan: SampleRun[] | null;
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
const asPlanned: Evaluation = {
  Duration: "As planned",
  Intensity: "As planned",
};
const easyHigh: Evaluation = { ...asPlanned, Intensity: "Higher than planned" };
const structured: Evaluation = { ...asPlanned, Structure: "As planned" };
const shortened: Evaluation = {
  ...structured,
  Duration: "Shorter than planned",
  Structure: "Partly followed",
};
const noHeartRate: Evaluation = { ...asPlanned, Intensity: "Not enough data" };

type RunFixture = [
  type: WorkoutType,
  plannedMinutes: number,
  confirmed: boolean,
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
      ["Easy", 34, true, 36, asPlanned],
      ["Tempo", 40, true, undefined, undefined, true],
      ["Easy", 34, false],
      ["Long run", 88, true, 87, asPlanned],
    ],
  ],
  [
    31.5,
    192,
    4,
    [
      ["Easy", 36, true, 32, easyHigh],
      ["Intervals", 42, true, 38, shortened, true],
      ["Easy", 35, true, 30, asPlanned],
      ["Long run", 90, true, 92, asPlanned],
    ],
  ],
  [
    29.8,
    177,
    3,
    [
      ["Easy", 40, true, 35, asPlanned],
      ["Tempo", 43, false, undefined, undefined, true],
      ["Easy", 36, true],
      ["Long run", 96, true, 91, noHeartRate],
    ],
  ],
  [
    34.8,
    211,
    4,
    [
      ["Easy", 40, true, 39, asPlanned],
      ["Intervals", 48, true, 44, structured, true],
      ["Easy", 35, true],
      ["Long run", 105, true, 103, asPlanned],
    ],
  ],
  [
    29.4,
    181,
    3,
    [
      ["Easy", 35, true, 34, asPlanned],
      [
        "Tempo",
        45,
        true,
        43,
        { ...structured, Intensity: "Not enough data" },
        true,
      ],
      ["Easy", 30, false],
      ["Long run", 95, true, 104],
    ],
  ],
  [
    38.2,
    232,
    4,
    [
      ["Easy", 36, true, 36, asPlanned],
      ["Intervals", 54, true, 50, structured, true],
      ["Easy", 36, true, 36, easyHigh],
      ["Tempo", 34, true, undefined, undefined, true],
      ["Long run", 112, false, 110, asPlanned],
    ],
  ],
  [
    42.1,
    252,
    5,
    [
      ["Easy", 40, true, 37, easyHigh],
      ["Intervals", 50, true, 46, shortened, true],
      ["Easy", 35, true],
      ["Tempo", 30, true, 29, structured, true],
      ["Long run", 115, true, 116, asPlanned],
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
              confirmed,
              recordedMinutes,
              evaluation,
              hasPrescribedStructure = false,
            ],
            runIndex,
          ) => ({
            day: days[runIndex],
            type,
            plannedMinutes,
            confirmed,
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

function withoutActivity(plan: PerformanceWeek["plan"]) {
  return (
    plan?.map(
      ({ day, type, plannedMinutes, confirmed, hasPrescribedStructure }) => ({
        day,
        type,
        plannedMinutes,
        confirmed,
        hasPrescribedStructure,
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
        plan: withoutActivity(week.plan),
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
            confirmed: false,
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
  run.recordedMinutes !== undefined;

export function completionForWeek(week: PerformanceWeek) {
  const runs = week.plan ?? [];
  const confirmed = runs.filter((run) => run.confirmed);
  return {
    planned: runs.length,
    confirmed: confirmed.length,
    matched: confirmed.filter(hasRecording).length,
    manual:
      week.recorded.availability === "available"
        ? confirmed.filter((run) => !hasRecording(run)).length
        : 0,
    unconfirmed: runs.filter((run) => !run.confirmed && hasRecording(run))
      .length,
    neither:
      week.recorded.availability === "available"
        ? runs.filter((run) => !run.confirmed && !hasRecording(run)).length
        : 0,
    unknown: week.recorded.availability === "available" ? 0 : runs.length,
  };
}

export function summarizeHistory(weeks: PerformanceWeek[]) {
  const totals = {
    planned: 0,
    confirmed: 0,
    matched: 0,
    manual: 0,
    unconfirmed: 0,
    neither: 0,
    unknown: 0,
  };
  for (const week of weeks) {
    const counts = completionForWeek(week);
    totals.planned += counts.planned;
    totals.confirmed += counts.confirmed;
    totals.matched += counts.matched;
    totals.manual += counts.manual;
    totals.unconfirmed += counts.unconfirmed;
    totals.neither += counts.neither;
    totals.unknown += counts.unknown;
  }
  return totals;
}

export function prescribedMinutes(week: PerformanceWeek) {
  return week.plan?.reduce((sum, run) => sum + run.plannedMinutes, 0) ?? null;
}

export function matchedLongRun(week: PerformanceWeek) {
  return week.plan?.find((run) => run.type === "Long run" && hasRecording(run));
}

export function runVerdict(run: SampleRun, dimension: Dimension): Verdict {
  if (dimension === "Structure" && !run.hasPrescribedStructure)
    return "Not applicable";
  return run.evaluation?.[dimension] ?? "Not enough data";
}

export function executionForWeeks(weeks: PerformanceWeek[]) {
  const eligible = weeks.flatMap((week) =>
    (week.plan ?? []).filter(hasRecording).map((run) => ({ week, run })),
  );
  const evaluated = eligible.filter(({ run }) => run.evaluation);
  return {
    eligible,
    evaluated,
    verdicts: dimensions.map((dimension) => {
      const expected = eligible
        .map(({ run }) => runVerdict(run, dimension))
        .filter((verdict) => verdict !== "Not applicable");
      const known = expected.filter((verdict) => verdict !== "Not enough data");
      return {
        dimension,
        onTarget: known.filter((verdict) => verdict === "As planned").length,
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
  const hours = Math.floor(minutes / 60);
  const remainder = Math.round(minutes % 60);
  return hours > 0
    ? `${hours}h ${String(remainder).padStart(2, "0")}m`
    : `${remainder}m`;
}

export function metricValue(value: number, metric: VolumeMetric) {
  if (metric === "durationMinutes") return formatDuration(value);
  if (metric === "distanceKm") return `${value.toFixed(1)} km`;
  return `${value} ${value === 1 ? "run" : "runs"}`;
}
