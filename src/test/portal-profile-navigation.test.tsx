import { focusManager } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PortalPage from "@/pages/PortalPage";
import { supabase } from "@/integrations/supabase/client";
import { ApiError } from "@/lib/api";
import type { AthleteProfile, CurrentUserWeeklyCoachScreen, PortalBootstrapResponse } from "@/lib/portal-api";

const api = vi.hoisted(() => ({
  bootstrap: vi.fn(),
  profile: vi.fn(),
  save: vi.fn(),
  provider: vi.fn(),
  plan: vi.fn(),
  complete: vi.fn(),
}));

vi.mock("@/lib/portal-api", async () => ({
  ...await vi.importActual<typeof import("@/lib/portal-api")>("@/lib/portal-api"),
  bootstrapPortal: api.bootstrap,
  getAthleteProfile: api.profile,
  updateAthleteProfile: api.save,
  getTrainingProviderIntegrationStatus: api.provider,
  getCurrentUserWeeklyCoachScreen: api.plan,
  setCurrentUserWeeklyCoachSessionCompletion: api.complete,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: "user-1" } } } }),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
      signOut: vi.fn().mockResolvedValue(undefined),
    },
  },
}));

vi.mock("@/components/ThemeSwitcher", () => ({
  default: () => <button type="button">Theme</button>,
}));

const profile: AthleteProfile = {
  athleteId: "athlete-1",
  displayName: "Test Runner",
  trainingGoal: "prepare_for_race",
  runningDays: ["TUE", "THU", "SAT", "SUN"],
  longRunPreferredDay: "SUN",
  goalRaceEventName: "Test Half Marathon",
  goalRaceEventDate: "2027-04-26",
  goalRaceEventDistanceKm: 21.1,
  raceTargetType: "TIME",
  targetTimeSeconds: 6300,
  targetPaceSecondsPerKm: "",
};

const weeklyPlan: CurrentUserWeeklyCoachScreen = {
  viewType: "PLAN",
  selectedWeekStartDate: "2026-10-12",
  todayWeekStartDate: "2026-10-12",
  todaySessionDay: "MON",
  canGoPrevious: false,
  canGoNext: false,
  highlights: {},
  plan: {
    athleteId: "athlete-1",
    weekStartDate: "2026-10-12",
    planId: "plan-1",
    createdAt: "",
    updatedAt: "",
    summary: {},
    llmMeta: { provider: "", model: "", promptVersion: "" },
    plan: {
      schemaVersion: "1.0",
      weekType: "BUILD",
      weekObjective: "Aerobic training",
      progressionNote: "",
      sessions: [{
        day: "MON",
        modality: "RUN",
        type: "EASY",
        title: "Easy run",
        durationMinutes: 45,
        completed: false,
        intensityCategory: "LOW",
        placementReason: "Aerobic training",
      }],
      justification: [],
    },
  },
};

function HistoryControls() {
  const navigate = useNavigate();
  return <>
    <button type="button" onClick={() => navigate(-1)}>Browser Back</button>
    <button type="button" onClick={() => navigate(1)}>Browser Forward</button>
  </>;
}

function openPortal(entry = "/portal?view=profile") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <HistoryControls />
      <PortalPage />
    </MemoryRouter>,
  );
}

const bootstrap: PortalBootstrapResponse = {
  athleteId: "athlete-1",
  user: { userId: "user-1", displayName: "Test Runner" },
  profile: { isComplete: true },
  trainingProvider: { connected: true, activeProvider: "strava", readinessCapability: "limited" },
  weeklyPlan: { targetWeekStartDate: "2026-10-12", hasPlan: true, status: "ready" },
  nextStep: "view_weekly_plan",
};

async function refocusWindow() {
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

function authSession(sessionId: string, issuedAt = 1) {
  const claims = btoa(JSON.stringify({ session_id: sessionId, iat: issuedAt })).replace(/=+$/, "");
  return { user: { id: "user-1" }, access_token: `header.${claims}.signature` } as Session;
}

async function finishRetries(action: () => void) {
  vi.useFakeTimers();
  try {
    await act(async () => {
      action();
      await vi.advanceTimersByTimeAsync(8000);
    });
  } finally {
    vi.useRealTimers();
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((settle, fail) => {
    resolve = settle;
    reject = fail;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, "scrollTo").mockImplementation(() => { });
  Element.prototype.scrollIntoView = vi.fn();
  api.bootstrap.mockResolvedValue(bootstrap);
  api.profile.mockResolvedValue(profile);
  api.save.mockResolvedValue(undefined);
  api.provider.mockResolvedValue({ provider: "strava", status: "connected", connected: true });
  api.plan.mockResolvedValue(weeklyPlan);
});

describe("portal profile navigation", () => {
  it("clears draft guards after saving a reverted target with an unchanged server snapshot", async () => {
    openPortal();
    const target = await screen.findByRole("textbox", { name: "Target time" });
    await waitFor(() => expect(target).toHaveValue("1:45:00"));
    fireEvent.change(target, { target: { value: "1:45:01" } });
    fireEvent.change(target, { target: { value: "1:45:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Profile saved.")).toBeVisible();

    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
    fireEvent.click(screen.getByRole("link", { name: "Connect" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Connect your data" })).toBeVisible());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("restores raw drafts across history and clears them only after explicit discard", async () => {
    openPortal("/portal?view=connect");
    fireEvent.click(await screen.findByRole("link", { name: "Profile" }));
    const name = await screen.findByLabelText("Display name");
    await waitFor(() => expect(name).toHaveValue("Test Runner"));
    fireEvent.change(name, { target: { value: "Draft Runner" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Target time" }), { target: { value: "1:" } });
    fireEvent.click(screen.getByRole("button", { name: "Browser Back" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Connect your data" })).toBeVisible());
    fireEvent.click(screen.getByRole("button", { name: "Browser Forward" }));
    await waitFor(() => expect(screen.getByLabelText("Display name")).toHaveValue("Draft Runner"));
    expect(screen.getByRole("textbox", { name: "Target time" })).toHaveValue("1:");

    fireEvent.click(screen.getByRole("link", { name: "Connect" }));
    fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("textbox", { name: "Target time" })).toHaveValue("1:");
    fireEvent.click(screen.getByRole("link", { name: "Connect" }));
    fireEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await screen.findByRole("heading", { name: "Connect your data" });
    fireEvent.click(screen.getByRole("link", { name: "Profile" }));
    await waitFor(() => expect(screen.getByLabelText("Display name")).toHaveValue("Test Runner"));
    expect(screen.getByRole("textbox", { name: "Target time" })).toHaveValue("1:45:00");
    expect(api.save).not.toHaveBeenCalled();
  });

  it("keeps a single main landmark for the plan and its error state", async () => {
    api.plan.mockRejectedValueOnce(new Error("Unavailable"));
    openPortal("/portal?view=plan");
    await screen.findByRole("heading", { name: "We couldn't load your weekly plan" });
    expect(screen.getAllByRole("main")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: "Your schedule" });
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });
});

describe("portal loading and account changes", () => {
  it("keeps the same opening state until session and bootstrap resolve", async () => {
    const session = deferred<Awaited<ReturnType<typeof supabase.auth.getSession>>>();
    const setup = deferred<PortalBootstrapResponse>();
    vi.mocked(supabase.auth.getSession).mockReturnValueOnce(session.promise);
    api.bootstrap.mockReturnValueOnce(setup.promise);
    openPortal();

    const opening = screen.getByText("Opening Running Coach…");
    expect(api.bootstrap).not.toHaveBeenCalled();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();

    await act(async () => session.resolve({ data: { session: { user: { id: "user-1" } } as Session }, error: null }));
    await waitFor(() => expect(api.bootstrap).toHaveBeenCalledOnce());
    expect(screen.getByText("Opening Running Coach…")).toBe(opening);
    expect(api.profile).not.toHaveBeenCalled();

    await act(async () => setup.resolve(bootstrap));
    await waitFor(() => expect(screen.getByLabelText("Display name")).toHaveValue("Test Runner"));
    expect(opening).not.toBeInTheDocument();
  });

  it("ignores an older session check after a sign-out event", async () => {
    const session = deferred<Awaited<ReturnType<typeof supabase.auth.getSession>>>();
    vi.mocked(supabase.auth.getSession).mockReturnValueOnce(session.promise);
    openPortal();
    const onAuthChange = vi.mocked(supabase.auth.onAuthStateChange).mock.lastCall![0];

    act(() => onAuthChange("SIGNED_OUT", null));
    await act(async () => session.resolve({ data: { session: { user: { id: "user-1" } } as Session }, error: null }));

    expect(screen.getByRole("link", { name: "Back to login" })).toHaveAttribute("href", "/login");
    expect(api.bootstrap).not.toHaveBeenCalled();
  });

  it("rejects setup for a different account and keeps the retry in place", async () => {
    api.bootstrap.mockResolvedValueOnce({ ...bootstrap, user: { userId: "user-2", displayName: "Another Runner" } });
    openPortal();
    const error = await screen.findByRole("heading", { name: "We couldn't open your portal" });
    expect(api.profile).not.toHaveBeenCalled();

    const retry = deferred<PortalBootstrapResponse>();
    api.bootstrap.mockReturnValueOnce(retry.promise);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Trying again…" })).toBeDisabled();
    expect(error).toBeVisible();
    expect(screen.queryByText("Opening Running Coach…")).not.toBeInTheDocument();

    await act(async () => retry.resolve(bootstrap));
    await waitFor(() => expect(screen.getByLabelText("Display name")).toHaveValue("Test Runner"));
  });

  it("discards the prior profile and draft when the user changes", async () => {
    openPortal();
    await waitFor(() => expect(screen.getByLabelText("Display name")).toHaveValue("Test Runner"));
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Private draft" } });

    const setup = deferred<PortalBootstrapResponse>();
    const newProfile = deferred<AthleteProfile>();
    api.bootstrap.mockReturnValueOnce(setup.promise);
    api.profile.mockReturnValueOnce(newProfile.promise);
    const onAuthChange = vi.mocked(supabase.auth.onAuthStateChange).mock.lastCall![0];
    act(() => onAuthChange("SIGNED_IN", { user: { id: "user-2" } } as Session));

    expect(screen.getByText("Opening Running Coach…")).toBeInTheDocument();
    expect(screen.queryByLabelText("Display name")).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("Private draft")).not.toBeInTheDocument();
    await act(async () => setup.resolve({ ...bootstrap, user: { userId: "user-2", displayName: "Another Runner" } }));
    expect(await screen.findByText("Loading your profile…")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Test Runner")).not.toBeInTheDocument();
    await act(async () => newProfile.resolve({ ...profile, displayName: "Another Runner" }));
    await waitFor(() => expect(screen.getByLabelText("Display name")).toHaveValue("Another Runner"));
  });

  it("discards late plan responses after sign-out and a new sign-in", async () => {
    openPortal("/portal");
    await screen.findByRole("heading", { name: "Easy run" });
    const oldRequest = deferred<CurrentUserWeeklyCoachScreen>();
    api.plan.mockReturnValueOnce(oldRequest.promise);
    await refocusWindow();
    await waitFor(() => expect(api.plan).toHaveBeenCalledTimes(2));

    const onAuthChange = vi.mocked(supabase.auth.onAuthStateChange).mock.lastCall![0];
    act(() => onAuthChange("SIGNED_OUT", null));
    expect(screen.getByRole("link", { name: "Back to login" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Easy run" })).not.toBeInTheDocument();

    const newRequest = deferred<CurrentUserWeeklyCoachScreen>();
    api.plan.mockReturnValueOnce(newRequest.promise);
    act(() => onAuthChange("SIGNED_IN", authSession("second")));
    await screen.findByText("Loading your weekly plan…");
    await act(async () => oldRequest.resolve(weeklyPlan));
    expect(screen.queryByRole("heading", { name: "Easy run" })).not.toBeInTheDocument();

    await act(async () => newRequest.reject(new ApiError("Temporarily unavailable", 503, null)));
    await screen.findByRole("heading", { name: "We couldn't load your weekly plan" });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Easy run" })).toBeVisible();
  });

  it("keeps a draft during token refresh and discards it when the same user starts a new session", async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValueOnce({
      data: { session: authSession("first") }, error: null,
    });
    openPortal();
    await waitFor(() => expect(screen.getByLabelText("Display name")).toHaveValue("Test Runner"));
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "First session draft" } });

    const onAuthChange = vi.mocked(supabase.auth.onAuthStateChange).mock.lastCall![0];
    act(() => onAuthChange("TOKEN_REFRESHED", authSession("first", 2)));
    expect(screen.getByLabelText("Display name")).toHaveValue("First session draft");
    expect(api.bootstrap).toHaveBeenCalledOnce();

    const newBootstrap = deferred<PortalBootstrapResponse>();
    api.bootstrap.mockReturnValueOnce(newBootstrap.promise);
    act(() => onAuthChange("SIGNED_IN", authSession("second")));
    expect(screen.getByText("Opening Running Coach…")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("First session draft")).not.toBeInTheDocument();
    await act(async () => newBootstrap.resolve(bootstrap));
    await waitFor(() => expect(screen.getByLabelText("Display name")).toHaveValue("Test Runner"));
  });

  it("keeps the portal closed after bootstrap denial and revalidates the plan on recovery", async () => {
    openPortal("/portal");
    await screen.findByRole("heading", { name: "Easy run" });
    api.bootstrap.mockRejectedValueOnce(new ApiError("Temporarily unavailable", 503, null));
    await refocusWindow();
    expect(screen.getByRole("heading", { name: "Easy run" })).toBeVisible();

    api.bootstrap.mockRejectedValueOnce(new ApiError("Access denied", 403, null));
    await refocusWindow();
    const gate = await screen.findByRole("heading", { name: "We couldn't open your portal" });
    expect(screen.getByRole("banner")).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Easy run" })).not.toBeInTheDocument();

    const retry = deferred<PortalBootstrapResponse>();
    api.bootstrap.mockReturnValueOnce(retry.promise);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await act(async () => retry.reject(new Error("Network failure")));
    await waitFor(() => expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled());
    expect(gate).toBeVisible();

    const plan = deferred<CurrentUserWeeklyCoachScreen>();
    api.plan.mockReturnValueOnce(plan.promise);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Loading your weekly plan…")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Easy run" })).not.toBeInTheDocument();
    await act(async () => plan.resolve(weeklyPlan));
    expect(await screen.findByRole("heading", { name: "Easy run" })).toBeVisible();
  });

  it("keeps the profile and its draft hidden through a failed retry until recovery", async () => {
    openPortal();
    await waitFor(() => expect(screen.getByLabelText("Display name")).toHaveValue("Test Runner"));
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Private draft" } });

    api.profile.mockRejectedValueOnce(new ApiError("Access denied", 401, null));
    await refocusWindow();
    const error = await screen.findByRole("heading", { name: "We couldn't load your profile" });
    expect(api.profile).toHaveBeenCalledTimes(2);
    expect(screen.queryByLabelText("Display name")).not.toBeInTheDocument();

    api.profile.mockRejectedValue(new ApiError("Temporarily unavailable", 503, null));
    await finishRetries(() => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
    await waitFor(() => expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled());
    expect(api.profile).toHaveBeenCalledTimes(6);
    expect(error).toBeVisible();
    expect(screen.queryByLabelText("Display name")).not.toBeInTheDocument();

    api.profile.mockResolvedValue(profile);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByLabelText("Display name")).toHaveValue("Test Runner"));
  });

  it("hides denied provider account details while retaining the other source's status", async () => {
    api.bootstrap.mockResolvedValue({
      ...bootstrap,
      trainingProvider: { ...bootstrap.trainingProvider, activeProviderAccountRef: "old-account" },
    });
    const strava = { provider: "strava", status: "connected", connected: true };
    api.provider.mockImplementation(async (provider: string) => provider === "strava"
      ? strava
      : { provider, status: "auth_failed", connected: false });

    openPortal("/portal?view=connect");
    expect(await screen.findByText("Connected as old-account.")).toBeVisible();
    const stravaCard = within(screen.getByRole("region", { name: "Strava" }));
    const intervalsCard = within(screen.getByRole("region", { name: "Intervals.icu" }));
    api.provider.mockImplementation(async (provider: string) => {
      if (provider === "strava") throw new ApiError("Access denied", 403, null);
      return { provider, status: "auth_failed", connected: false };
    });
    await refocusWindow();
    const retry = await stravaCard.findByRole("button", { name: "Check again" });
    expect(stravaCard.queryByText("Connected as old-account.")).not.toBeInTheDocument();
    expect(intervalsCard.getByText("Needs retry")).toBeVisible();

    api.provider.mockRejectedValue(new ApiError("Temporarily unavailable", 503, null));
    await finishRetries(() => fireEvent.click(retry));
    await waitFor(() => expect(retry).toBeEnabled());
    expect(stravaCard.queryByText(/Connected as/)).not.toBeInTheDocument();

    api.provider.mockResolvedValueOnce({ ...strava, providerAccountRef: "verified-account" });
    fireEvent.click(retry);
    expect(await stravaCard.findByText("Connected as verified-account.")).toBeVisible();
  });

  it.each([401, 403])("keeps the plan hidden after %i until a successful refresh", async (status) => {
    openPortal("/portal");
    const overview = await screen.findByRole("heading", { name: "Your schedule" });
    const update = deferred<CurrentUserWeeklyCoachScreen>();
    api.plan.mockReturnValueOnce(update.promise);
    await refocusWindow();
    await waitFor(() => expect(api.plan).toHaveBeenCalledTimes(2));
    expect(overview).toBeVisible();
    await act(async () => update.reject(new ApiError("Temporarily unavailable", 503, null)));
    expect(await screen.findByText("Your weekly plan couldn’t refresh.")).toBeVisible();
    expect(overview).toBeVisible();

    api.plan.mockRejectedValueOnce(new ApiError("Access denied", status, null));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    const error = await screen.findByRole("heading", { name: "We couldn't load your weekly plan" });
    expect(overview).not.toBeInTheDocument();

    const retry = deferred<CurrentUserWeeklyCoachScreen>();
    api.plan.mockReturnValueOnce(retry.promise);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await act(async () => retry.reject(new ApiError("Temporarily unavailable", 503, null)));
    await waitFor(() => expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled());
    expect(error).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Your schedule" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Your schedule" })).toBeVisible();
  });

  it("does not restore a denied plan when an in-flight completion fails", async () => {
    openPortal("/portal");
    const completion = deferred<void>();
    api.complete.mockReturnValueOnce(completion.promise);
    fireEvent.click(await screen.findByRole("button", { name: "Mark Easy run as complete" }));
    await waitFor(() => expect(api.complete).toHaveBeenCalledOnce());

    api.plan.mockRejectedValueOnce(new ApiError("Access denied", 403, null));
    await refocusWindow();
    const error = await screen.findByRole("heading", { name: "We couldn't load your weekly plan" });
    api.plan.mockRejectedValueOnce(new ApiError("Temporarily unavailable", 503, null));
    await act(async () => completion.reject(new Error("Network failure")));
    await waitFor(() => expect(api.plan).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled());
    expect(error).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Easy run" })).not.toBeInTheDocument();
  });
});
