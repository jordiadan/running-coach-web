import { z } from "zod";
import { ApiError, apiRequest } from "@/lib/api";

export type PortalBootstrapResponse = {
  athleteId: string;
  user: {
    userId: string;
    displayName: string;
    email?: string;
  };
  profile: {
    isComplete: boolean;
  };
  trainingProvider: {
    activeProvider?: string;
    connected: boolean;
    activeProviderAccountRef?: string;
    readinessCapability: string;
    lastProvider?: string;
    lastStatus?: string;
  };
  nextStep: "connect_training_source" | "complete_profile" | "view_weekly_plan";
};

export type TrainingProviderId = "intervals" | "strava";

function trainingProviderIntegrationPath(provider: TrainingProviderId, athleteId: string) {
  return `/api/v1/integrations/${provider}/${athleteId}`;
}

export type TrainingProviderIntegrationStatus = {
  provider: TrainingProviderId;
  connected: boolean;
  status: string;
  providerAccountRef?: string;
  authorizationStateExpiresAt?: string;
};

export type AthleteProfile = {
  athleteId: string;
  displayName: string;
  trainingGoal: TrainingGoalCode | "";
  runningDays: string[];
  longRunPreferredDay: string;
  goalRaceEventName: string;
  goalRaceEventDate: string;
  goalRaceEventDistanceKm: number | "";
  raceTargetType: RaceTargetType;
  targetTimeSeconds: number | "";
  targetPaceSecondsPerKm: number | "";
  heartRateZones?: AthleteHeartRateZones;
};

export type AthleteProfileUpdate = Omit<AthleteProfile, "athleteId" | "heartRateZones">;

export type AthleteHeartRateZone = {
  number: number;
  minBpmInclusive: number | null;
  maxBpmInclusive: number | null;
};

export type AthleteHeartRateZones =
  | {
      status: "AVAILABLE";
      zones: AthleteHeartRateZone[];
      sourceThresholdBpm: number;
      sourceThresholdMeasuredAt: string;
    }
  | { status: "CALIBRATION_REQUIRED" | "PENDING_CALCULATION" };

export type TrainingGoalCode = "prepare_for_race" | "improve_running";

export type RaceTargetType = "FINISH_ONLY" | "TIME" | "PACE";

export const trainingGoalOptions: { code: TrainingGoalCode; label: string }[] = [
  { code: "prepare_for_race", label: "Prepare for a race" },
  { code: "improve_running", label: "Improve my running" },
];

const durationExecutionValues = [
  "ON_TARGET",
  "SHORTER",
  "LONGER",
  "UNKNOWN",
] as const;
const intensityExecutionValues = [
  "ON_TARGET",
  "TOO_HIGH",
  "TOO_LOW",
  "MIXED",
  "UNKNOWN",
] as const;
const structureExecutionValues = [
  "AS_PLANNED",
  "PARTIAL",
  "OFF_PLAN",
  "NOT_APPLICABLE",
  "UNKNOWN",
] as const;

export type WorkoutExecutionEvaluation =
  | {
      status: "EVALUATED";
      score: number;
      durationExecution: (typeof durationExecutionValues)[number];
      intensityExecution: (typeof intensityExecutionValues)[number];
      structureExecution: (typeof structureExecutionValues)[number];
    }
  | { status: "INSUFFICIENT_EVIDENCE" };

function asExecutionEvaluation(
  value: unknown,
): WorkoutExecutionEvaluation | undefined {
  const evaluation = asRecord(value);
  if (evaluation.status === "INSUFFICIENT_EVIDENCE")
    return { status: "INSUFFICIENT_EVIDENCE" };
  if (
    evaluation.status !== "EVALUATED" ||
    typeof evaluation.score !== "number" ||
    !Number.isInteger(evaluation.score) ||
    evaluation.score < 0 ||
    evaluation.score > 100
  )
    return undefined;
  const durationExecution = durationExecutionValues.find(
    (value) => value === evaluation.durationExecution,
  );
  const intensityExecution = intensityExecutionValues.find(
    (value) => value === evaluation.intensityExecution,
  );
  const structureExecution = structureExecutionValues.find(
    (value) => value === evaluation.structureExecution,
  );
  if (!durationExecution || !intensityExecution || !structureExecution)
    return undefined;
  return {
    status: "EVALUATED",
    score: evaluation.score,
    durationExecution,
    intensityExecution,
    structureExecution,
  };
}

const workoutSchema = z.object({
  segments: z.array(z.object({
    repetitions: z.number().int().positive().max(20),
    steps: z.array(z.object({
      type: z.enum(["WARMUP", "EASY", "INTERVAL", "RECOVERY", "COOLDOWN"]),
      durationSeconds: z.number().int().positive(),
      target: z.discriminatedUnion("type", [
        z.object({ type: z.literal("PACE"), secondsPerKm: z.number().int().positive() }),
        z.object({ type: z.literal("HEART_RATE_ZONE"), zoneNumber: z.number().int().positive() }),
      ]).nullable(),
    })).nonempty(),
  })).nonempty(),
});

export type WorkoutPrescription = z.infer<typeof workoutSchema>;

export type WeeklyCoachSession = {
  day: string;
  modality: string;
  type: string;
  title: string;
  durationMinutes: number;
  completed?: boolean;
  completionSource?: "MANUAL" | "SYNCED_ACTIVITY";
  executionEvaluation?: WorkoutExecutionEvaluation;
  syncedActivity?: {
    activityId: string;
    provider?: string;
    activityUrl?: string;
    durationMinutes: number;
    distanceKm: number;
    elevationGainMeters?: number;
  };
  role?: string;
  intensityCategory: string;
  placementReason: string;
  notes?: string;
  instructions?: string | null;
  workout?: WorkoutPrescription;
  strengthFocus?: string[] | null;
};

function asSessionGuidance(session: Record<string, unknown>, workout?: WorkoutPrescription) {
  // Canonical guidance identifies the contract that filters historical RUN
  // text. Older responses must not turn legacy prose into a prescription.
  const legacyRun =
    session.modality === "RUN" &&
    !workout &&
    typeof session.instructions !== "string" &&
    session.instructions !== null;
  return {
    title: legacyRun ? "Run" : asString(session.title),
    notes: legacyRun ? undefined : asString(session.notes) || undefined,
    instructions: session.instructions === null
      ? null
      : asString(session.instructions) || undefined,
    ...(workout && { workout }),
  };
}

function asCompletionSource(value: unknown): WeeklyCoachSession["completionSource"] {
  return value === "MANUAL" || value === "SYNCED_ACTIVITY" ? value : undefined;
}

function asSyncedActivity(value: unknown): WeeklyCoachSession["syncedActivity"] {
  if (!value || typeof value !== "object") return undefined;
  const activity = value as Record<string, unknown>;
  if (typeof activity.activityId !== "string" || typeof activity.durationMinutes !== "number" ||
      typeof activity.distanceKm !== "number") return undefined;
  return {
    activityId: activity.activityId,
    provider: typeof activity.provider === "string" ? activity.provider : undefined,
    activityUrl: typeof activity.activityUrl === "string" ? activity.activityUrl : undefined,
    durationMinutes: activity.durationMinutes,
    distanceKm: activity.distanceKm,
    elevationGainMeters: typeof activity.elevationGainMeters === "number" ? activity.elevationGainMeters : undefined,
  };
}

export type WeeklyCoachPlan = {
  athleteId: string;
  weekStartDate: string;
  planId: string;
  createdAt: string;
  updatedAt: string;
  summary: {
    readinessScore?: number;
    fatigue?: number;
    sleepHours?: number;
    last7dDistanceKm?: number;
    completedWeekDistanceKm?: number;
    phase?: string;
    daysToGoal?: number;
    goalTimelineState?: GoalTimelineState;
    daysUntilGoal?: number;
    daysSinceGoal?: number;
    postGoalWindowDays?: number;
    postGoalRecoveryDay?: number;
  };
  plan: {
    schemaVersion: string;
    weekType: string;
    weekObjective: string;
    progressionNote: string;
    sessions: WeeklyCoachSession[];
    justification: string[];
  };
  llmMeta: {
    provider: string;
    model: string;
    promptVersion: string;
  };
};

export type CurrentUserWeeklyCoachScreenViewType = "PLAN" | "FUTURE_PREVIEW" | "EMPTY";

export type GoalTimelineState =
  | "UPCOMING"
  | "RACE_WEEK"
  | "RACE_DAY"
  | "POST_GOAL"
  | "EXPIRED";

export type GoalOutcomeStatus = "UNKNOWN" | "COMPLETED" | "SKIPPED";

const weeklyPreparationStatuses = ["AWAITING_INITIAL_SYNC", "PREPARING", "FAILED", "RETRY_AVAILABLE"] as const;

export type CurrentUserWeeklyCoachScreen = {
  preparationStatus?: (typeof weeklyPreparationStatuses)[number];
  automaticRecoveryUntil?: string;
  viewType: CurrentUserWeeklyCoachScreenViewType;
  selectedWeekStartDate: string;
  todayWeekStartDate: string;
  latestGeneratedWeekStartDate?: string;
  futurePreviewWeekStartDate?: string;
  previousWeekStartDate?: string;
  nextWeekStartDate?: string;
  canGoPrevious: boolean;
  canGoNext: boolean;
  todaySessionDay?: string;
  upNextSessionDay?: string;
  goal?: {
    goalSummary: string;
    primaryGoal: {
      name: string;
      eventDate: string;
      distanceKm: number;
    };
    phase: string;
    daysToGoal: number;
    goalTimelineState?: GoalTimelineState;
    daysUntilGoal?: number;
    daysSinceGoal?: number;
    postGoalWindowDays?: number;
    postGoalRecoveryDay?: number;
    goalOutcomeStatus?: GoalOutcomeStatus;
    nextSecondaryGoal?: {
      role: string;
      name: string;
      eventDate: string;
      distanceKm: number;
      daysUntilEvent: number;
    };
  };
  highlights: {
    longRun?: {
      day: string;
      title: string;
      durationMinutes: number;
      intensityCategory: string;
    };
  };
  plan?: WeeklyCoachPlan;
};

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return typeof value === "object" && value !== null ? (value as UnknownRecord) : {};
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumberOrBlank(value: unknown): number | "" {
  return typeof value === "number" && Number.isFinite(value) ? value : "";
}

function asOptionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function asHeartRateZones(value: unknown): AthleteHeartRateZones | undefined {
  const record = asRecord(value);
  if (record.status === "CALIBRATION_REQUIRED" || record.status === "PENDING_CALCULATION") {
    return { status: record.status };
  }
  const isBpm = (bpm: unknown): bpm is number =>
    typeof bpm === "number" && Number.isInteger(bpm) && bpm > 0;
  if (
    record.status !== "AVAILABLE" ||
    !isBpm(record.sourceThresholdBpm) ||
    typeof record.sourceThresholdMeasuredAt !== "string" ||
    !Number.isFinite(Date.parse(record.sourceThresholdMeasuredAt)) ||
    !Array.isArray(record.zones) ||
    record.zones.length !== 5
  ) {
    return undefined;
  }
  const zones: AthleteHeartRateZone[] = [];
  for (const [index, item] of record.zones.entries()) {
    const zone = asRecord(item);
    const { minBpmInclusive, maxBpmInclusive } = zone;
    if (
      zone.number !== index + 1 ||
      !(index === 0 ? minBpmInclusive === null : isBpm(minBpmInclusive)) ||
      !(index === 4 ? maxBpmInclusive === null : isBpm(maxBpmInclusive))
    ) {
      return undefined;
    }
    zones.push({
      number: index + 1,
      minBpmInclusive: minBpmInclusive as number | null,
      maxBpmInclusive: maxBpmInclusive as number | null,
    });
  }
  return {
    status: "AVAILABLE",
    zones,
    sourceThresholdBpm: record.sourceThresholdBpm,
    sourceThresholdMeasuredAt: record.sourceThresholdMeasuredAt,
  };
}

function asGoalTimelineState(value: unknown): GoalTimelineState | undefined {
  const state = asString(value);

  if (
    state === "UPCOMING" ||
    state === "RACE_WEEK" ||
    state === "RACE_DAY" ||
    state === "POST_GOAL" ||
    state === "EXPIRED"
  ) {
    return state;
  }

  return undefined;
}

function asGoalOutcomeStatus(value: unknown): GoalOutcomeStatus | undefined {
  const status = asString(value);

  if (status === "UNKNOWN" || status === "COMPLETED" || status === "SKIPPED") {
    return status;
  }

  return undefined;
}

const weekdayCodeByBackendValue: Record<string, string> = {
  MONDAY: "MON",
  TUESDAY: "TUE",
  WEDNESDAY: "WED",
  THURSDAY: "THU",
  FRIDAY: "FRI",
  SATURDAY: "SAT",
  SUNDAY: "SUN",
  MON: "MON",
  TUE: "TUE",
  WED: "WED",
  THU: "THU",
  FRI: "FRI",
  SAT: "SAT",
  SUN: "SUN",
};

function asWeekdayCode(value: unknown): string {
  const day = asString(value).toUpperCase();
  return weekdayCodeByBackendValue[day] ?? asString(value);
}

function asTrainingGoalCode(value: unknown): TrainingGoalCode | undefined {
  const code = asString(value);

  return trainingGoalOptions.some((option) => option.code === code)
    ? (code as TrainingGoalCode)
    : undefined;
}

function asRaceTargetType(value: unknown): RaceTargetType {
  const type = asString(value);

  if (type === "TIME" || type === "PACE") {
    return type;
  }

  return "FINISH_ONLY";
}

function asBootstrapNextStep(value: unknown): PortalBootstrapResponse["nextStep"] | undefined {
  switch (value) {
    case "connect_intervals":
      return "connect_training_source";
    case "prepare_weekly_plan":
      return "view_weekly_plan";
    case "connect_training_source":
    case "complete_profile":
    case "view_weekly_plan":
      return value;
    default:
      return undefined;
  }
}

function getApiErrorCode(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;

  const payload = asRecord(error.payload);
  return asString(payload.code) || asString(payload.errorCode) || undefined;
}

export function isWeeklyCoachPlanNotFoundError(error: unknown) {
  return (
    error instanceof ApiError &&
    error.status === 404 &&
    getApiErrorCode(error) === "WEEKLY_COACH_PLAN_NOT_FOUND"
  );
}

export function isWeeklyCoachScreenNotFoundError(error: unknown) {
  return (
    error instanceof ApiError &&
    error.status === 404 &&
    getApiErrorCode(error) === "WEEKLY_COACH_SCREEN_NOT_FOUND"
  );
}

export async function bootstrapPortal(signal?: AbortSignal): Promise<PortalBootstrapResponse> {
  const payload = await apiRequest<unknown>("/api/v1/me/bootstrap?includeWeeklyPlan=false", {
    method: "POST",
    signal,
    // The backend ensures one account under a per-user transaction lock.
    replayAfterAuthentication: true,
  });
  const record = asRecord(payload);
  const user = asRecord(record.user);
  const profile = asRecord(record.profile);
  const trainingProvider = asRecord(record.trainingProvider);
  const legacyIntervals = asRecord(record.intervals);
  const athleteId = asString(record.athleteId);
  const userId = asString(user.userId);
  const nextStep = asBootstrapNextStep(record.nextStep);
  const readinessCapability =
    asString(trainingProvider.readinessCapability) ||
    (legacyIntervals.connected ? "full" : "unavailable");

  if (!athleteId || !userId || !nextStep) {
    throw new Error("Missing bootstrap metadata in /api/v1/me/bootstrap");
  }

  return {
    athleteId,
    user: {
      userId,
      displayName: asString(user.displayName),
      email: asString(user.email) || undefined,
    },
    profile: {
      isComplete: Boolean(profile.isComplete),
    },
    trainingProvider: {
      activeProvider:
        asString(trainingProvider.activeProvider) ||
        (legacyIntervals.connected ? "intervals" : undefined),
      connected: Boolean(trainingProvider.connected) || Boolean(legacyIntervals.connected),
      activeProviderAccountRef:
        asString(trainingProvider.activeProviderAccountRef) ||
        asString(legacyIntervals.providerAccountRef) ||
        undefined,
      readinessCapability,
      lastProvider: asString(trainingProvider.lastProvider) || undefined,
      lastStatus: asString(trainingProvider.lastStatus) || undefined,
    },
    nextStep,
  } satisfies PortalBootstrapResponse;
}

export async function retryCurrentUserWeeklyPlanGeneration(weekStartDate: string) {
  const week = encodeURIComponent(weekStartDate);
  await apiRequest<void>(`/api/v1/me/onboarding/weekly-plan:retry?weekStartDate=${week}`, {
    method: "POST",
  });
}

export async function setCurrentUserWeeklyCoachSessionCompletion(
  weekStartDate: string,
  day: string,
  completed: boolean,
) {
  await apiRequest<void>(`/api/v1/me/weekly-coach/weeks/${weekStartDate}/sessions/${day}/completion`, {
    method: "PUT",
    body: { completed },
  });
}

export async function setCurrentUserRaceGoalOutcome(outcome: Exclude<GoalOutcomeStatus, "UNKNOWN">) {
  await apiRequest<void>("/api/v1/me/race-goals/current/outcome", {
    method: "PUT",
    body: { outcome },
  });
}

export async function getTrainingProviderIntegrationStatus(provider: TrainingProviderId, athleteId: string, signal?: AbortSignal) {
  const payload = await apiRequest<unknown>(trainingProviderIntegrationPath(provider, athleteId), signal ? { signal } : undefined);
  const record = asRecord(payload);
  const status = asString(record.status);

  return {
    provider,
    connected: status.toUpperCase() === "CONNECTED",
    status,
    providerAccountRef: asString(record.providerAccountRef) || undefined,
    authorizationStateExpiresAt: asString(record.authorizationStateExpiresAt) || undefined,
  } satisfies TrainingProviderIntegrationStatus;
}

export async function connectTrainingProvider(
  provider: TrainingProviderId,
  athleteId: string,
  replaceExistingProvider = false,
) {
  const action = replaceExistingProvider ? "replace" : "connect";
  const payload = await apiRequest<unknown>(`${trainingProviderIntegrationPath(provider, athleteId)}/${action}`, {
    method: "POST",
  });
  const record = asRecord(payload);

  return {
    redirectUrl:
      asString(record.redirectUrl) || asString(record.authorizationUrl) || asString(record.url) || undefined,
  };
}

export async function disconnectTrainingProvider(provider: TrainingProviderId, athleteId: string) {
  await apiRequest<void>(trainingProviderIntegrationPath(provider, athleteId), {
    method: "DELETE",
  });
}

export async function getAthleteProfile(athleteId: string, signal?: AbortSignal): Promise<AthleteProfile | undefined> {
  let payload: unknown;

  try {
    payload = await apiRequest<unknown>(`/api/v1/athletes/${athleteId}`, signal ? { signal } : undefined);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return undefined;
    }

    throw error;
  }

  const record = asRecord(payload);
  const preparation = asRecord(record.preparation);
  const primaryGoal = asRecord(preparation.primaryGoal);
  const raceTarget = asRecord(primaryGoal.raceTarget);
  const trainingGoalCode =
    asTrainingGoalCode(record.trainingGoalCode) ??
    trainingGoalOptions.find((option) => option.label.toLowerCase() === asString(record.trainingGoal).trim().toLowerCase())?.code;

  return {
    athleteId,
    displayName: asString(record.displayName),
    trainingGoal: trainingGoalCode ?? "",
    runningDays: asStringArray(record.runningDays),
    longRunPreferredDay: asString(record.longRunPreferredDay),
    goalRaceEventName: asString(primaryGoal.name),
    goalRaceEventDate: asString(primaryGoal.eventDate),
    goalRaceEventDistanceKm: asNumberOrBlank(primaryGoal.distanceKm),
    raceTargetType: asRaceTargetType(raceTarget.type),
    targetTimeSeconds: asNumberOrBlank(raceTarget.targetTimeSeconds),
    targetPaceSecondsPerKm: asNumberOrBlank(raceTarget.targetPaceSecondsPerKm),
    heartRateZones: asHeartRateZones(record.heartRateZones),
  } satisfies AthleteProfile;
}

export async function updateAthleteProfile(athleteId: string, input: AthleteProfileUpdate) {
  const raceTarget =
    input.raceTargetType === "TIME"
      ? {
          type: input.raceTargetType,
          targetTimeSeconds: input.targetTimeSeconds === "" ? 0 : input.targetTimeSeconds,
        }
      : input.raceTargetType === "PACE"
        ? {
            type: input.raceTargetType,
            targetPaceSecondsPerKm:
              input.targetPaceSecondsPerKm === "" ? 0 : input.targetPaceSecondsPerKm,
          }
        : { type: input.raceTargetType };

  return apiRequest<unknown>(`/api/v1/athletes/${athleteId}`, {
    method: "PUT",
    body: {
      displayName: input.displayName,
      trainingGoal: input.trainingGoal,
      runningDays: input.runningDays,
      longRunPreferredDay: input.longRunPreferredDay,
      ...(input.trainingGoal === "prepare_for_race"
        ? {
            preparation: {
              primaryGoal: {
                name: input.goalRaceEventName,
                eventDate: input.goalRaceEventDate,
                distanceKm:
                  input.goalRaceEventDistanceKm === "" ? 0 : input.goalRaceEventDistanceKm,
                raceTarget,
              },
              secondaryGoals: [],
            },
          }
        : {}),
    },
  });
}

export async function getWeeklyCoachPlan(athleteId: string, weekStartDate: string) {
  let payload: unknown;

  try {
    payload = await apiRequest<unknown>(`/api/v1/weekly-coach/plans/${athleteId}/${weekStartDate}`);
  } catch (error) {
    if (isWeeklyCoachPlanNotFoundError(error)) {
      return undefined;
    }

    throw error;
  }

  const record = asRecord(payload);
  const plan = asRecord(record.plan);
  const summary = asRecord(record.summary);
  const llmMeta = asRecord(record.llmMeta);
  const sessions = Array.isArray(plan.sessions) ? plan.sessions.map((item) => asRecord(item)) : [];
  const justification = Array.isArray(plan.justification)
    ? plan.justification.filter((item): item is string => typeof item === "string")
    : [];

  return {
    athleteId: asString(record.athleteId),
    weekStartDate: asString(record.weekStartDate),
    planId: asString(record.planId),
    createdAt: asString(record.createdAt),
    updatedAt: asString(record.updatedAt),
    summary: {
      readinessScore: asOptionalNumber(summary.readinessScore),
      fatigue: asOptionalNumber(summary.fatigue),
      sleepHours: asOptionalNumber(summary.sleepHours),
      last7dDistanceKm: asOptionalNumber(summary.last7dDistanceKm),
      completedWeekDistanceKm: asOptionalNumber(summary.completedWeekDistanceKm),
      phase: asString(summary.phase) || undefined,
      daysToGoal: asOptionalNumber(summary.daysToGoal),
      goalTimelineState: asGoalTimelineState(summary.goalTimelineState),
      daysUntilGoal: asOptionalNumber(summary.daysUntilGoal),
      daysSinceGoal: asOptionalNumber(summary.daysSinceGoal),
      postGoalWindowDays: asOptionalNumber(summary.postGoalWindowDays),
      postGoalRecoveryDay: asOptionalNumber(summary.postGoalRecoveryDay),
    },
    plan: {
      schemaVersion: asString(plan.schemaVersion),
      weekType: asString(plan.weekType),
      weekObjective: asString(plan.weekObjective),
      progressionNote: asString(plan.progressionNote),
      sessions: sessions.map((session) => ({
        day: asWeekdayCode(session.day),
        modality: asString(session.modality),
        type: asString(session.type),
        ...asSessionGuidance(session),
        durationMinutes: typeof session.durationMinutes === "number" ? session.durationMinutes : 0,
        completed: typeof session.completed === "boolean" ? session.completed : undefined,
        completionSource: asCompletionSource(session.completionSource),
        syncedActivity: asSyncedActivity(session.syncedActivity),
        role: asString(session.role) || undefined,
        intensityCategory: asString(session.intensityCategory),
        placementReason: asString(session.placementReason),
        strengthFocus: Array.isArray(session.strengthFocus)
          ? session.strengthFocus.filter((item): item is string => typeof item === "string")
          : undefined,
      })),
      justification,
    },
    llmMeta: {
      provider: asString(llmMeta.provider),
      model: asString(llmMeta.model),
      promptVersion: asString(llmMeta.promptVersion),
    },
  } satisfies WeeklyCoachPlan;
}

export async function getCurrentUserWeeklyCoachScreen(weekStartDate?: string, signal?: AbortSignal): Promise<CurrentUserWeeklyCoachScreen> {
  const search = weekStartDate ? `?weekStartDate=${encodeURIComponent(weekStartDate)}` : "";
  const payload = await apiRequest<unknown>(`/api/v1/me/weekly-coach/screen${search}`, signal ? { signal } : undefined);
  const record = asRecord(payload);
  const goal = asRecord(record.goal);
  const primaryGoal = asRecord(goal.primaryGoal);
  const nextSecondaryGoal = asRecord(goal.nextSecondaryGoal);
  const highlights = asRecord(record.highlights);
  const longRun = asRecord(highlights.longRun);
  const planRecord = record.plan ? asRecord(record.plan) : undefined;
  const planBody = planRecord ? asRecord(planRecord.plan) : undefined;
  const summary = planRecord ? asRecord(planRecord.summary) : undefined;
  const llmMeta = planRecord ? asRecord(planRecord.llmMeta) : undefined;
  const sessions =
    planBody && Array.isArray(planBody.sessions) ? planBody.sessions.map((item) => asRecord(item)) : [];
  const justification =
    planBody && Array.isArray(planBody.justification)
      ? planBody.justification.filter((item): item is string => typeof item === "string")
      : [];
  const viewType = asString(record.viewType);

  if (viewType !== "PLAN" && viewType !== "FUTURE_PREVIEW" && viewType !== "EMPTY") {
    throw new Error("Missing weekly coach screen view type");
  }

  const selectedWeekStartDate = asString(record.selectedWeekStartDate);
  const todayWeekStartDate = asString(record.todayWeekStartDate);

  if (!selectedWeekStartDate || !todayWeekStartDate) {
    throw new Error("Missing weekly coach screen dates");
  }

  return {
    viewType,
    preparationStatus: weeklyPreparationStatuses.find(status => status === record.preparationStatus),
    automaticRecoveryUntil: asString(record.automaticRecoveryUntil) || undefined,
    selectedWeekStartDate,
    todayWeekStartDate,
    latestGeneratedWeekStartDate: asString(record.latestGeneratedWeekStartDate) || undefined,
    futurePreviewWeekStartDate: asString(record.futurePreviewWeekStartDate) || undefined,
    previousWeekStartDate: asString(record.previousWeekStartDate) || undefined,
    nextWeekStartDate: asString(record.nextWeekStartDate) || undefined,
    canGoPrevious: Boolean(record.canGoPrevious),
    canGoNext: Boolean(record.canGoNext),
    todaySessionDay: asWeekdayCode(record.todaySessionDay) || undefined,
    upNextSessionDay: asWeekdayCode(record.upNextSessionDay) || undefined,
    goal: record.goal
      ? {
          goalSummary: asString(goal.goalSummary),
          primaryGoal: {
            name: asString(primaryGoal.name),
            eventDate: asString(primaryGoal.eventDate),
            distanceKm: asOptionalNumber(primaryGoal.distanceKm) ?? 0,
          },
          phase: asString(goal.phase),
          daysToGoal: asOptionalNumber(goal.daysToGoal) ?? 0,
          goalTimelineState: asGoalTimelineState(goal.goalTimelineState),
          daysUntilGoal: asOptionalNumber(goal.daysUntilGoal),
          daysSinceGoal: asOptionalNumber(goal.daysSinceGoal),
          postGoalWindowDays: asOptionalNumber(goal.postGoalWindowDays),
          postGoalRecoveryDay: asOptionalNumber(goal.postGoalRecoveryDay),
          goalOutcomeStatus: asGoalOutcomeStatus(goal.goalOutcomeStatus),
          nextSecondaryGoal: goal.nextSecondaryGoal
            ? {
                role: asString(nextSecondaryGoal.role),
                name: asString(nextSecondaryGoal.name),
                eventDate: asString(nextSecondaryGoal.eventDate),
                distanceKm: asOptionalNumber(nextSecondaryGoal.distanceKm) ?? 0,
                daysUntilEvent: asOptionalNumber(nextSecondaryGoal.daysUntilEvent) ?? 0,
              }
            : undefined,
        }
      : undefined,
    highlights: {
      longRun: highlights.longRun
        ? {
            day: asWeekdayCode(longRun.day),
            title: asString(longRun.title),
            durationMinutes: asOptionalNumber(longRun.durationMinutes) ?? 0,
            intensityCategory: asString(longRun.intensityCategory),
          }
        : undefined,
    },
    plan: planRecord
      ? ({
          athleteId: "",
          weekStartDate: asString(planRecord.weekStartDate),
          planId: asString(planRecord.planId),
          createdAt: asString(planRecord.createdAt),
          updatedAt: asString(planRecord.updatedAt),
          summary: {
            readinessScore: asOptionalNumber(summary?.readinessScore),
            fatigue: asOptionalNumber(summary?.fatigue),
            sleepHours: asOptionalNumber(summary?.sleepHours),
            last7dDistanceKm: asOptionalNumber(summary?.last7dDistanceKm),
            completedWeekDistanceKm: asOptionalNumber(summary?.completedWeekDistanceKm),
            phase: asString(summary?.phase) || undefined,
            daysToGoal: asOptionalNumber(summary?.daysToGoal),
            goalTimelineState: asGoalTimelineState(summary?.goalTimelineState),
            daysUntilGoal: asOptionalNumber(summary?.daysUntilGoal),
            daysSinceGoal: asOptionalNumber(summary?.daysSinceGoal),
            postGoalWindowDays: asOptionalNumber(summary?.postGoalWindowDays),
            postGoalRecoveryDay: asOptionalNumber(summary?.postGoalRecoveryDay),
          },
          plan: {
            schemaVersion: asString(planBody?.schemaVersion),
            weekType: asString(planBody?.weekType),
            weekObjective: asString(planBody?.weekObjective),
            progressionNote: asString(planBody?.progressionNote),
            sessions: sessions.map((session) => ({
              day: asWeekdayCode(session.day),
              modality: asString(session.modality),
              type: asString(session.type),
              ...asSessionGuidance(session, workoutSchema.safeParse(session.workout).data),
              durationMinutes: typeof session.durationMinutes === "number" ? session.durationMinutes : 0,
              completed: typeof session.completed === "boolean" ? session.completed : undefined,
              completionSource: asCompletionSource(session.completionSource),
              syncedActivity: asSyncedActivity(session.syncedActivity),
              executionEvaluation: asExecutionEvaluation(session.executionEvaluation),
              role: asString(session.role) || undefined,
              intensityCategory: asString(session.intensityCategory),
              placementReason: asString(session.placementReason),
              strengthFocus: Array.isArray(session.strengthFocus)
                ? session.strengthFocus.filter((item): item is string => typeof item === "string")
                : undefined,
            })),
            justification,
          },
          llmMeta: {
            provider: asString(llmMeta?.provider),
            model: asString(llmMeta?.model),
            promptVersion: asString(llmMeta?.promptVersion),
          },
        } satisfies WeeklyCoachPlan)
      : undefined,
  } satisfies CurrentUserWeeklyCoachScreen;
}

export function isProfileComplete(profile: AthleteProfile | undefined) {
  if (!profile) return false;

  return isProfileUpdateComplete(profile);
}

export function isProfileUpdateComplete(profile: AthleteProfileUpdate) {
  const baseProfileComplete = Boolean(
    profile.displayName.trim() &&
      profile.displayName.trim().length <= 120 &&
      profile.trainingGoal &&
      new Set(profile.runningDays).size >= 4 &&
      profile.longRunPreferredDay &&
      profile.runningDays.includes(profile.longRunPreferredDay),
  );

  if (!baseProfileComplete || profile.trainingGoal === "") return false;
  if (profile.trainingGoal === "improve_running") return true;

  const raceTargetComplete =
    profile.raceTargetType === "FINISH_ONLY" ||
    (profile.raceTargetType === "TIME" &&
      profile.targetTimeSeconds !== "" &&
      Number.isFinite(profile.targetTimeSeconds) &&
      profile.targetTimeSeconds > 0) ||
    (profile.raceTargetType === "PACE" &&
      profile.targetPaceSecondsPerKm !== "" &&
      Number.isFinite(profile.targetPaceSecondsPerKm) &&
      profile.targetPaceSecondsPerKm > 0);

  return Boolean(
    profile.goalRaceEventName.trim() &&
      profile.goalRaceEventName.trim().length <= 120 &&
      isFutureOrPresentIsoDate(profile.goalRaceEventDate) &&
      profile.goalRaceEventDistanceKm !== "" &&
      Number.isFinite(profile.goalRaceEventDistanceKm) &&
      profile.goalRaceEventDistanceKm >= 1 &&
      profile.goalRaceEventDistanceKm <= 250 &&
      raceTargetComplete,
  );
}

function isFutureOrPresentIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  const selectedDate = new Date(year, month - 1, day);
  if (Number.isNaN(selectedDate.getTime())) return false;
  if (
    selectedDate.getFullYear() !== year ||
    selectedDate.getMonth() !== month - 1 ||
    selectedDate.getDate() !== day
  ) {
    return false;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return selectedDate >= today;
}
