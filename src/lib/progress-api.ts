import { apiRequest } from "@/lib/api";
import type { WorkoutType } from "@/components/performance/performance-data";

type ProgressVolume = {
  runCount: number;
  movingSeconds: number | null;
  runsWithMovingTime: number;
  distanceMeters: number | null;
  runsWithDistance: number;
};

type ProgressPeriod = {
  planWeeks: number;
  prescribedMinutes: number | null;
  prescribedCount: number | null;
  confirmedCount: number | null;
  weeksWithRecordings: number;
  weeksWithMovingTime: number;
  weeksWithDistance: number;
  observedVolume: ProgressVolume | null;
};

type ProgressPlanCounts = {
  prescribedMinutes: number;
  prescribedCount: number;
  manuallyConfirmedCount: number;
  confirmedCount: number;
  matchedCount: number;
};

export type ProgressRecording = {
  id: string;
  date: string;
  source: string;
  deviceName: string | null;
  movingSeconds: number | null;
  distanceMeters: number | null;
};

export type ProgressExecution = {
  evaluatedAt: string;
  status: "HISTORICAL_VERDICT" | "INSUFFICIENT_EVIDENCE";
  duration: string | null;
  intensity: string | null;
  structure: string | null;
};

export type ProgressHistory = {
  startDate: string;
  endDateExclusive: string;
  recordedActivityAvailability:
    | "NO_CONNECTED_SOURCE"
    | "SOURCE_RESTRICTED"
    | "UNVERIFIED_HISTORY"
    | "OBSERVED_ONLY";
  executionAvailability:
    | "UNVERIFIED_EVIDENCE"
    | "SOURCE_RESTRICTED"
    | "HISTORICAL_ONLY";
  previousFourWeeks: ProgressPeriod;
  latestFourWeeks: ProgressPeriod;
  matchedLongRunChange: {
    firstRecordingId: string;
    firstDate: string;
    latestRecordingId: string;
    latestDate: string;
    changeSeconds: number;
  } | null;
  weeks: {
    weekStartDate: string;
    plan:
      | (ProgressPlanCounts & {
          composition: (ProgressPlanCounts & { type: WorkoutType })[];
          sessions: {
            date: string;
            type: WorkoutType;
            title: string;
            prescribedMinutes: number;
            manuallyConfirmed: boolean;
            activityConfirmed: boolean;
            matchedRecordingId: string | null;
            executionApplicable: boolean;
            historicalExecution: ProgressExecution | null;
          }[];
        })
      | null;
    recorded: {
      volume: ProgressVolume;
      matchedMovingSeconds: number | null;
      unmatchedMovingSeconds: number | null;
      longestObservedRecordingId: string | null;
      recordings: ProgressRecording[];
    } | null;
  }[];
};

export async function getAthleteProgress(signal: AbortSignal) {
  const history = await apiRequest<ProgressHistory>("/api/v1/me/progress", {
    signal,
    cache: "no-store",
  });
  if (!Array.isArray(history?.weeks) || history.weeks.length !== 8) {
    throw new Error("Invalid progress history");
  }
  return history;
}
