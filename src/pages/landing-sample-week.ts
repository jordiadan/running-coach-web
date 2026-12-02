import type { WeeklyCoachSession } from "@/lib/portal-api";

const sampleLongRun: WeeklyCoachSession = {
  day: "SUN",
  modality: "RUN",
  type: "LONG_RUN",
  title: "Long aerobic run",
  durationMinutes: 85,
  intensityCategory: "MODERATE",
  completed: false,
  role: "KEY",
  instructions: "Run 85 min at a steady, conversational effort. Start easy and keep the effort even on hills.",
  placementReason: "",
};

const sampleSchedule: Omit<WeeklyCoachSession, "placementReason">[] = [
  {
    day: "MON",
    modality: "RUN",
    type: "EASY",
    title: "Easy aerobic run",
    durationMinutes: 42,
    intensityCategory: "LOW",
    completed: true,
    completionSource: "SYNCED_ACTIVITY",
    instructions: "Run 42 minutes at an easy, conversational effort.",
    syncedActivity: {
      activityId: "sample-easy-run",
      provider: "STRAVA",
      durationMinutes: 43.2,
      distanceKm: 8.4,
    },
    executionEvaluation: {
      status: "EVALUATED",
      score: 94,
      durationExecution: "ON_TARGET",
      intensityExecution: "TOO_HIGH",
      structureExecution: "NOT_APPLICABLE",
    },
  },
  {
    day: "TUE",
    modality: "STRENGTH",
    type: "STRENGTH",
    title: "Single-leg strength",
    durationMinutes: 30,
    intensityCategory: "MODERATE",
    completed: true,
    completionSource: "MANUAL",
    strengthFocus: ["Single-leg stability", "Calves and glutes"],
  },
  {
    day: "WED",
    modality: "RUN",
    type: "TEMPO",
    title: "Threshold intervals",
    durationMinutes: 55,
    intensityCategory: "HIGH",
    completed: false,
    role: "KEY",
    instructions: "Warm up: 15 min easy.\nMain set: 4 × 6 min at threshold, with 90 sec easy between reps.\nCool down: jog easy to 55 min total.",
  },
  {
    day: "THU",
    modality: "REST",
    type: "REST",
    title: "Rest day",
    durationMinutes: 0,
    intensityCategory: "REST",
    notes: "Take the day off running. An easy walk is fine if your legs feel good.",
  },
  {
    day: "FRI",
    modality: "RUN",
    type: "EASY",
    title: "Easy run + strides",
    durationMinutes: 35,
    intensityCategory: "LOW",
    completed: false,
    instructions: "Run easy for 25 min. Finish with 4 × 20 sec relaxed strides, walking back between each. Jog easy to 35 min total.",
  },
  {
    day: "SAT",
    modality: "MOBILITY",
    type: "MOBILITY",
    title: "Hips and ankles",
    durationMinutes: 25,
    intensityCategory: "LOW",
    completed: false,
    notes: "Move through ankle rocks, hip switches and calf raises at an easy effort.",
  },
  sampleLongRun,
];

export const sampleSessions = sampleSchedule.map<WeeklyCoachSession>(session => ({ ...session, placementReason: "" }));

export type Point = readonly [number, number];

export const chartWidth = 700;
export const chartHeight = 240;
const chartMinutes = 90;

export function minutesY(minutes: number) {
  return 210 - minutes / chartMinutes * 180;
}

export const weekRoute: Point[] = [
  [-28, 155],
  ...sampleSessions.map((session, index): Point => [index * 100 + 50, minutesY(session.durationMinutes)]),
  [728, 32],
];

export function coursePath(points: Point[], road = 0) {
  return points.reduce((path, [x, y], index) => {
    if (index === 0) return `M${x},${y}`;
    const [previousX, previousY] = points[index - 1];
    const previous = points[Math.max(0, index - 2)];
    const next = points[Math.min(index + 1, points.length - 1)];
    const graphHandle = (x - previousX) * .46;
    const outX = graphHandle * (1 - road) + (x - previous[0]) * road / 6;
    const inX = graphHandle * (1 - road) + (next[0] - previousX) * road / 6;
    const outY = (y - previous[1]) * road / 6;
    const inY = (next[1] - previousY) * road / 6;
    return `${path} C${previousX + outX},${previousY + outY} ${x - inX},${y - inY} ${x},${y}`;
  }, "");
}
