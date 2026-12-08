import { differenceInCalendarDays } from "date-fns";
import type { ProgressHistory, ProgressRecording } from "@/lib/progress-api";
import {
  weekDate,
  type PerformanceWeek,
  type VolumeMetric,
} from "./performance-data";

export const activityMessages: Record<
  ProgressHistory["recordedActivityAvailability"],
  string
> = {
  NO_CONNECTED_SOURCE:
    "Connect a training source to make eligible recordings available.",
  SOURCE_RESTRICTED:
    "Strava recordings and execution verdicts are unavailable in Progress.",
  UNVERIFIED_HISTORY: "No eligible recordings are available for this period.",
  OBSERVED_ONLY:
    "Observed subtotals reflect eligible recordings. Training history may be incomplete even in weeks with data.",
};

const minutes = (seconds: number | null) =>
  seconds === null ? null : seconds / 60;

export function garminAttribution(recordings: ProgressRecording[]) {
  const devices = [
    ...new Set(
      recordings
        .filter(({ source }) => source === "GARMIN_CONNECT")
        .map(({ deviceName }) => {
          const model = deviceName?.trim();
          return !model
            ? "Garmin"
            : /^Garmin\b/i.test(model)
              ? model
              : `Garmin ${model}`;
        }),
    ),
  ];
  return devices.length ? `Data source includes ${devices.join(", ")}` : null;
}

export function observedValue(
  volume: ProgressHistory["latestFourWeeks"]["observedVolume"],
  metric: VolumeMetric,
) {
  if (!volume) return null;
  if (metric === "durationMinutes") return minutes(volume.movingSeconds);
  if (metric === "distanceKm")
    return volume.distanceMeters === null ? null : volume.distanceMeters / 1000;
  return volume.runCount;
}

export function progressWeeks(history: ProgressHistory): PerformanceWeek[] {
  return history.weeks.map(({ weekStartDate, plan, recorded }) => ({
    weekStartDate,
    progressPlan: plan,
    plan:
      plan?.sessions.map((session) => {
        const match = recorded?.recordings.find(
          ({ id }) => id === session.matchedRecordingId,
        );
        return {
          day: differenceInCalendarDays(
            weekDate(session.date),
            weekDate(weekStartDate),
          ),
          type: session.type,
          title: session.title,
          plannedMinutes: session.prescribedMinutes,
          confirmation: session.manuallyConfirmed
            ? "MANUAL"
            : session.activityConfirmed
              ? "SYNCED_ACTIVITY"
              : null,
          recordedMinutes:
            match?.movingSeconds == null ? undefined : match.movingSeconds / 60,
          hasPrescribedStructure: false,
          progressSession: session,
        };
      }) ?? null,
    recorded: recorded
      ? {
          availability: "available",
          durationMinutes: observedValue(recorded.volume, "durationMinutes"),
          distanceKm: observedValue(recorded.volume, "distanceKm"),
          runCount: recorded.volume.runCount,
          matchedMinutes: minutes(recorded.matchedMovingSeconds),
          additionalMinutes: minutes(recorded.unmatchedMovingSeconds),
          volume: recorded.volume,
          attribution: garminAttribution(recorded.recordings),
        }
      : {
          availability:
            history.recordedActivityAvailability === "SOURCE_RESTRICTED"
              ? "restricted"
              : "missing",
          reason:
            history.recordedActivityAvailability === "OBSERVED_ONLY"
              ? "No eligible recordings for this week."
              : activityMessages[history.recordedActivityAvailability],
        },
  }));
}
