import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WeeklyPlanScreen from "@/components/portal/WeeklyPlanScreen";
import type {
  CurrentUserWeeklyCoachScreen,
  WeeklyCoachSession,
} from "@/lib/portal-api";

const api = vi.hoisted(() => ({
  getScreen: vi.fn(),
  complete: vi.fn(),
  outcome: vi.fn(),
}));
vi.mock("@/lib/portal-api", async () => ({
  ...await vi.importActual<typeof import("@/lib/portal-api")>("@/lib/portal-api"),
  getCurrentUserWeeklyCoachScreen: api.getScreen,
  setCurrentUserWeeklyCoachSessionCompletion: api.complete,
  setCurrentUserRaceGoalOutcome: api.outcome,
}));

const run: WeeklyCoachSession = {
  day: "MON",
  modality: "RUN",
  type: "EASY",
  title: "Easy run",
  durationMinutes: 45,
  completed: false,
  intensityCategory: "LOW",
  placementReason: "Aerobic work",
  instructions: "- Easy: 45 min\n\nTotal: 45 min",
};

function payload(sessions = [run]): CurrentUserWeeklyCoachScreen {
  return {
    viewType: "PLAN",
    selectedWeekStartDate: "2026-10-12",
    todayWeekStartDate: "2026-10-12",
    todaySessionDay: "MON",
    canGoPrevious: false,
    canGoNext: false,
    highlights: {},
    plan: {
      athleteId: "athlete",
      weekStartDate: "2026-10-12",
      planId: "plan",
      createdAt: "",
      updatedAt: "",
      summary: {},
      llmMeta: { provider: "", model: "", promptVersion: "" },
      plan: {
        schemaVersion: "1.0",
        weekType: "BUILD",
        weekObjective: "Aerobic training",
        progressionNote: "",
        sessions,
        justification: [],
      },
    },
  };
}

function open(
  data = payload(),
  initialWeekStartDate?: string,
) {
  api.getScreen.mockResolvedValue(data);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <WeeklyPlanScreen
        athleteId="athlete"
        initialWeekStartDate={initialWeekStartDate}
      />
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  vi.resetAllMocks();
  api.complete.mockResolvedValue(undefined);
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => vi.unstubAllGlobals());

describe("weekly training redesign regressions", () => {
  it("expands the same mobile course and collapses it after choosing a day", async () => {
    vi.stubGlobal("innerWidth", 390);
    open(payload([
      run,
      { ...run, day: "THU", modality: "STRENGTH", title: "Strength", strengthFocus: ["Core"] },
    ]));

    const today = await screen.findByRole("region", { name: "Today's session" });
    expect(within(today).getByRole("region", { name: "Workout instructions" })).toBeVisible();
    const course = screen.getByRole("tablist", { name: "Sessions by day" });
    const strength = within(course).getByRole("tab", { name: /Strength/ });
    expect(course).toHaveAttribute("aria-orientation", "horizontal");
    expect(screen.queryByText("Scale 0–60 min")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Full schedule" }));
    expect(course).toHaveAttribute("aria-orientation", "vertical");
    expect(screen.getByRole("button", { name: "Compact week" })).toHaveAttribute("aria-expanded", "true");
    expect(within(course).getAllByText("No session available")).toHaveLength(5);
    expect(screen.getByText("Scale 0–60 min")).toBeVisible();

    fireEvent.click(strength);
    expect(strength).toHaveFocus();
    expect(course).toHaveAttribute("aria-orientation", "horizontal");
    expect(screen.getByRole("button", { name: "Full schedule" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("list", { name: "Strength focus" })).toHaveTextContent("Core");

    fireEvent.keyDown(strength, { key: "Enter" });
    await waitFor(() => expect(screen.getByRole("heading", { name: "Strength" })).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Easy run" })).toHaveFocus());
    expect(screen.queryByRole("button", { name: "Today" })).not.toBeInTheDocument();
  });

  it("shows workout types and keeps recordings separate from confirmed completion in the compact course", async () => {
    vi.stubGlobal("innerWidth", 320);
    const data = payload([
      { ...run, role: "KEY", syncedActivity: { activityId: "activity", durationMinutes: 46, distanceKm: 8 } },
      { ...run, day: "TUE", title: "Strength", modality: "STRENGTH", completed: true, completionSource: "MANUAL" },
      { ...run, day: "SUN", type: "LONG_RUN", title: "Long run", role: "KEY", durationMinutes: 110 },
    ]);
    data.todaySessionDay = "WED";
    open(data);

    const course = await screen.findByRole("tablist", { name: "Sessions by day" });
    const recorded = within(course).getByRole("tab", { name: /Monday.*Easy run/ });
    const manual = within(course).getByRole("tab", { name: /Tuesday.*Strength/ });
    const longRun = within(course).getByRole("tab", { name: /Sunday.*Long run/ });
    expect(recorded).toHaveAccessibleDescription(/Recorded · completion unconfirmed, key session, Easy/);
    expect(within(recorded).getByText("Easy", { exact: true })).toBeVisible();
    expect(within(recorded).getByText("Logged", { exact: true })).toBeVisible();
    expect(within(recorded).queryByText("Done", { exact: true })).not.toBeInTheDocument();
    expect(within(manual).getByText("Strength", { exact: true })).toBeVisible();
    expect(within(manual).getByText("Done", { exact: true })).toBeVisible();
    expect(manual).toHaveAccessibleDescription(/Marked complete, Strength/);
    expect(within(longRun).getByText("Long run", { exact: true })).toBeVisible();
    expect(within(longRun).getByText("110 min", { exact: true })).toBeVisible();
    expect(recorded.querySelector(".weekly-key-marker")).toBeVisible();
    expect(longRun.querySelector(".weekly-key-marker")).toBeVisible();
    expect(screen.getByText("1 of 3")).toBeVisible();
    expect(screen.getByText("1 recorded, awaiting confirmation · 1 still scheduled")).toBeVisible();
    expect(within(course).getByRole("tab", { current: "date" })).toHaveAccessibleName(/Wednesday.*No session/);
    fireEvent.click(recorded);
    expect(within(screen.getByRole("tabpanel")).getByText("Recorded · completion unconfirmed")).toBeVisible();
    expect(within(screen.getByRole("tabpanel")).queryByRole("heading", { name: "Execution feedback" })).not.toBeInTheDocument();
  });

  it("uses the weekly read to distinguish preparation from a missing plan", async () => {
    const data: CurrentUserWeeklyCoachScreen = { ...payload(), viewType: "EMPTY", plan: undefined };
    const client = open({ ...data, preparationStatus: "PREPARING" });

    expect(await screen.findByRole("heading", { name: "Your plan is being prepared" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /refresh|retry/i })).not.toBeInTheDocument();

    api.getScreen.mockResolvedValue(data);
    await client.invalidateQueries();
    expect(await screen.findByRole("heading", { name: "No plan for this week" })).toBeVisible();
    expect(screen.queryByText(/syncing|in progress/i)).not.toBeInTheDocument();
  });

  it("never offers completion for today's rest day even when other sessions support it", async () => {
    const data = payload([
      { ...run, day: "TUE" },
      {
        ...run,
        modality: "REST",
        title: "Rest day",
        intensityCategory: "REST",
        durationMinutes: 0,
      },
    ]);
    open(data);
    const today = await screen.findByRole("region", {
      name: "Today's session",
    });
    expect(
      within(today).queryByRole("button", { name: /complete/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Mark Rest day/ }),
    ).not.toBeInTheDocument();
    expect(api.complete).not.toHaveBeenCalled();
  });

  it("does not borrow another session's completion capability", async () => {
    open(
      payload([
        { ...run, completed: undefined },
        { ...run, day: "TUE" },
      ]),
    );
    const today = await screen.findByRole("region", {
      name: "Today's session",
    });
    expect(
      within(today).queryByRole("button", { name: /complete/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark Easy run as complete" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Tuesday.*Easy run/ }));
    expect(
      screen.getAllByRole("button", { name: "Mark Easy run as complete" }),
    ).toHaveLength(1);
  });

  it("disables today's undo while a completion request is pending", async () => {
    api.complete.mockImplementation(() => new Promise(() => {}));
    const data = payload();
    data.canGoNext = true;
    data.nextWeekStartDate = "2026-10-19";
    open(data);
    fireEvent.click(
      await screen.findByRole("button", { name: "Mark Easy run as complete" }),
    );
    const action = await screen.findByRole("button", { name: "Mark Easy run as incomplete" });
    expect(action).toBeDisabled();
    expect(action).toHaveTextContent("Saving…");
    expect(api.complete).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Next week" })).toBeDisabled();
  });

  it("rolls back failed completion and gives an inline recovery message", async () => {
    api.complete.mockRejectedValueOnce(new Error("Unavailable"));
    open();
    fireEvent.click(
      await screen.findByRole("button", { name: "Mark Easy run as complete" }),
    );
    expect(
      await screen.findByText("Could not save completion. Please try again."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Mark Easy run as complete" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Mark Easy run as complete" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("handles missing structured workouts without falling back to legacy running notes", async () => {
    open(payload([{ ...run, instructions: undefined, notes: "5 × 3 min hard" }]));
    const panel = await screen.findByRole("tabpanel", { name: /Easy run/ });
    expect(panel).toBeVisible();
    expect(
      within(panel!).getByText("Structured workout instructions are unavailable for this session."),
    ).toBeInTheDocument();
    expect(screen.queryByText("5 × 3 min hard")).not.toBeInTheDocument();
  });

  it("renders canonical intervals and approved notes in the selected workout", async () => {
    const instructions = [
      "- Warm-up: 15 min", "", "Repeat 4 times:",
      "- Work: 3 min at 5:15/km", "- Recovery: 3 min", "",
      "- Work: 3 min at 5:15/km", "- Cooldown: 10 min", "", "Total: 52 min",
    ].join("\n");
    open(payload([{
      ...run, type: "TEMPO", title: "Tempo run", durationMinutes: 52,
      instructions, notes: "Run with relaxed shoulders.",
    }]));
    const today = await screen.findByRole("region", { name: "Today's session" });
    const workout = within(today).getByRole("region", { name: "Workout instructions" });
    expect(workout).toHaveTextContent("Repeat 4 times:");
    expect(workout).toHaveTextContent("Total: 52 min");
    expect(within(workout).getByText(instructions, {
      exact: true, normalizer: (text) => text,
    })).toBeVisible();
    expect(within(workout).queryByText("Run with relaxed shoulders.")).not.toBeInTheDocument();
    expect(within(today).getByRole("region", { name: "Coaching notes" })).toHaveTextContent("Run with relaxed shoulders.");
    expect(screen.getAllByRole("region", { name: "Workout instructions" })).toHaveLength(1);
  });

  it("presents one ordered repeat group using only the prescribed step targets", async () => {
    open(payload([{
      ...run,
      workout: {
        segments: [
          { repetitions: 1, steps: [{ type: "WARMUP", durationSeconds: 600, target: null }] },
          {
            repetitions: 5,
            steps: [
              { type: "INTERVAL", durationSeconds: 240, target: { type: "PACE", secondsPerKm: 247 } },
              { type: "RECOVERY", durationSeconds: 90, target: null },
            ],
          },
          { repetitions: 1, steps: [{ type: "COOLDOWN", durationSeconds: 600, target: null }] },
        ],
      },
    }]));

    const workout = await screen.findByRole("region", { name: "Workout instructions" });
    const [sequence, repeats] = within(workout).getAllByRole("list");
    const [warmup, group, work, recovery, cooldown] = within(sequence).getAllByRole("listitem");
    expect(warmup).toHaveTextContent("Warm-up10 min");
    expect(group).toHaveTextContent("Repeat 5 times");
    expect(group).toContainElement(repeats);
    expect(work).toHaveTextContent("Pace 4:07/km");
    expect(work).toHaveTextContent("4 min");
    expect(recovery).toHaveTextContent("Recovery1 min 30 sec");
    expect(cooldown).toHaveTextContent("Cooldown10 min");
    expect(within(workout).getByText("47 min 30 sec")).toBeVisible();
    expect(within(workout).queryByText(/Total: 45 min/)).not.toBeInTheDocument();
  });

  it("toggles mobile coaching notes and resets the disclosure when switching workouts", async () => {
    vi.stubGlobal("innerWidth", 390);
    const notes = "Keep the effort conversational.";
    open(payload([
      { ...run, notes },
      { ...run, day: "THU", title: "Steady run", notes: "Ease into the first mile." },
    ]));

    const today = await screen.findByRole("region", { name: "Today's session" });
    const summary = within(today).getByText("Coaching notes", { selector: "summary" });
    const disclosure = summary.closest("details");
    const coaching = within(today).getByText(notes);
    expect(disclosure).not.toHaveAttribute("open");
    expect(coaching).not.toBeVisible();
    expect(within(today).getByRole("region", { name: "Workout instructions" })).toBeVisible();

    fireEvent.click(summary);
    expect(disclosure).toHaveAttribute("open");
    expect(coaching).toBeVisible();
    fireEvent.click(summary);
    expect(coaching).not.toBeVisible();

    fireEvent.click(summary);
    fireEvent.click(screen.getByRole("tab", { name: /Thursday.*Steady run/ }));
    expect(screen.getByText("Ease into the first mile.")).not.toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: /Monday.*Easy run/ }));
    expect(screen.getByText(notes)).not.toBeVisible();
  });

  it.each([390, 1024])("shows approved coaching at %ipx when an older session has no structured workout", async (width) => {
    vi.stubGlobal("innerWidth", width);
    open(payload([{ ...run, instructions: null, notes: "Run with relaxed shoulders." }]));
    const today = await screen.findByRole("region", { name: "Today's session" });
    expect(within(today).getByText(
      "Structured workout instructions are unavailable for this session.",
    )).toBeVisible();
    expect(within(today).getByRole("region", { name: "Coaching notes" })).toBeVisible();
    expect(within(today).getByText("Run with relaxed shoulders.")).toBeVisible();
  });

  it("changes the selected workout with arrow keys and keeps focus on its day", async () => {
    open(payload([
      run,
      { ...run, day: "THU", title: "Strength", modality: "STRENGTH", strengthFocus: ["Core"] },
    ]));
    const first = await screen.findByRole("tab", { name: /Monday.*Easy run/ });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(screen.getByRole("tab", { name: /Tuesday.*No session/ })).toHaveFocus();
    expect(screen.getByRole("heading", { name: "No session available" })).toBeVisible();
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    const strength = screen.getByRole("tab", { name: /Thursday.*Strength/ });
    expect(strength).toHaveFocus();
    expect(strength).toHaveAttribute("aria-selected", "true");
    expect(first).toHaveAttribute("tabindex", "-1");
    expect(within(screen.getByRole("tabpanel", { name: /Strength/ })).getByText("Core")).toBeVisible();
    fireEvent.keyDown(strength, { key: "Home" });
    expect(first).toHaveFocus();
    expect(screen.getByRole("tabpanel", { name: /Easy run/ })).toBeVisible();
  });

  it("only offers later workouts from the desktop Next session button", async () => {
    const data = payload([
      run,
      { ...run, day: "TUE", title: "Short run" },
      { ...run, day: "THU", title: "Threshold run" },
      { ...run, day: "FRI", title: "Rest day", modality: "REST" },
      { ...run, day: "SAT", title: "Completed run", completed: true },
      { ...run, day: "SUN", title: "Long run" },
    ]);
    data.upNextSessionDay = "TUE";
    open(data);

    expect(await screen.findByRole("button", { name: "Next · Short run" })).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: /Thursday.*Threshold run/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next · Long run" }));

    const panel = screen.getByRole("tabpanel", { name: /Sunday.*Long run/ });
    expect(within(panel).queryByRole("button", { name: /^Next ·/ })).not.toBeInTheDocument();
  });

  it("keeps recorded metrics distinct from planned duration and manual completion", async () => {
    open(
      payload([
        {
          ...run,
          syncedActivity: {
            activityId: "activity",
            provider: "INTERVALS",
            activityUrl: "https://intervals.icu/activities/activity",
            durationMinutes: 47,
            distanceKm: 8.2,
          },
        },
      ]),
    );
    const recorded = await screen.findByRole("region", { name: "Recorded activity" });
    expect(within(recorded).getByText("8.2 km")).toBeVisible();
    expect(within(recorded).getByText("47 min")).toBeVisible();
    expect(screen.getAllByText("45 min").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: "Mark Easy run as complete" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("explains an empty session array instead of rendering an empty agenda", async () => {
    open(payload([]));
    expect(await screen.findByText("No sessions in this plan")).toBeVisible();
    expect(
      screen.queryByRole("tablist", { name: "Sessions by day" }),
    ).not.toBeInTheDocument();
  });

  it("labels the last-seven-days fallback accurately", async () => {
    const data = payload();
    data.plan!.summary.last7dDistanceKm = 22;
    open(data);
    expect(await screen.findByText("Last 7 days")).toBeVisible();
    expect(screen.queryByText("Distance completed")).not.toBeInTheDocument();
  });

  it("shows prescribed time separately from recorded activity and excludes rest from the total", async () => {
    open(
      payload([
        {
          ...run,
          durationMinutes: 45,
          syncedActivity: {
            activityId: "activity",
            provider: "INTERVALS",
            durationMinutes: 63,
            distanceKm: 8.2,
          },
        },
        {
          ...run,
          day: "TUE",
          title: "Strength",
          modality: "STRENGTH",
          durationMinutes: 30,
        },
        {
          ...run,
          day: "WED",
          title: "Rest",
          modality: "REST",
          durationMinutes: 999,
        },
      ]),
    );
    const schedule = await screen.findByRole("region", {
      name: "Your schedule",
    });
    expect(within(schedule).getByText("75 min")).toBeInTheDocument();
    expect(within(schedule).getByText("Scale 0–90 min")).toBeVisible();
    expect(
      within(schedule).getByRole("tab", { name: /Easy run/ }),
    ).toHaveAccessibleDescription(/45 min planned/);
    expect(
      within(schedule).getByRole("tab", { name: /Strength/ }),
    ).toHaveAccessibleDescription(/30 min planned/);
    fireEvent.click(
      within(schedule).getByRole("tab", { name: /Easy run/ }),
    );
    const recorded = within(schedule).getByRole("region", {
      name: "Recorded activity",
    });
    expect(within(recorded).getByText("8.2 km")).toBeVisible();
    const durations = within(recorded).getByLabelText(
      "Planned and recorded duration",
    );
    expect(durations).toHaveTextContent("Planned45 min");
    expect(durations).toHaveTextContent("Recorded63 min");
    expect(within(schedule).getByText("75 min")).toBeInTheDocument();
  });

  it("keeps a partial plan in chronological order without inventing the missing days", async () => {
    open(payload([{ ...run, day: "SUN", title: "Long run" }, run]));
    const schedule = await screen.findByRole("tablist", { name: "Sessions by day" });
    const tabs = within(schedule).getAllByRole("tab");
    expect(tabs).toHaveLength(7);
    expect(tabs[0]).toHaveAccessibleName(/Monday.*Easy run/);
    expect(tabs[6]).toHaveAccessibleName(/Sunday.*Long run/);
    fireEvent.click(within(schedule).getByRole("tab", { name: /Tuesday.*No session/ }));
    expect(screen.getByRole("tabpanel", { name: /Tuesday.*No session/ })).toHaveTextContent("This day has no workout details.");
    expect(screen.queryByRole("button", { name: /Mark.*complete/ })).not.toBeInTheDocument();
    expect(within(schedule).queryByText("Rest day")).not.toBeInTheDocument();
  });

  it("keeps elapsed time, session outcomes, and the selected day distinct", async () => {
    const data = payload([
      run,
      { ...run, day: "TUE", title: "Unknown completion", completed: undefined },
      { ...run, day: "WED", title: "Today's run", role: "KEY" },
      { ...run, day: "THU", title: "Tomorrow's run" },
      { ...run, day: "FRI", title: "Rest", modality: "REST", completed: true },
      { ...run, day: "SUN", title: "Completed workout", completed: true },
    ]);
    data.todaySessionDay = "WED";
    open(data);

    const route = await screen.findByRole("tablist", { name: "Sessions by day" });
    const monday = within(route).getByRole("tab", { name: /Easy run/ });
    const today = within(route).getByRole("tab", { name: /Today's run/ });
    expect(monday).toHaveAccessibleDescription(/^Completion unconfirmed/);
    expect(within(route).getByRole("tab", { name: /Unknown completion/ }))
      .toHaveAccessibleDescription(/^Completion unconfirmed/);
    expect(today).toHaveAccessibleDescription(/Planned.*key session/);
    expect(within(route).getByRole("tab", { name: /Tomorrow's run/ }))
      .toHaveAccessibleDescription(/^Upcoming/);
    expect(within(route).getByRole("tab", { name: /Friday.*Rest/ }))
      .toHaveAccessibleDescription("Scheduled rest");
    expect(within(route).getByRole("tab", { name: /Saturday.*No session/ }))
      .toHaveAttribute("aria-selected", "false");
    expect(within(route).getByRole("tab", { name: /Completed workout/ }))
      .toHaveAccessibleDescription(/^Completed/);
    expect(screen.getByText("1 of 5", { exact: true })).toBeVisible();
    expect(screen.getByText("2 unconfirmed · 2 still scheduled")).toBeVisible();

    fireEvent.click(monday);
    expect(monday).toHaveAttribute("aria-selected", "true");
    expect(within(screen.getByRole("tabpanel")).getByText("Completion unconfirmed", { exact: true })).toBeVisible();
    expect(today).toHaveAttribute("aria-selected", "false");
    expect(today).toHaveAttribute("aria-current", "date");
  });

  it("shows the next session when the current day has no prescription", async () => {
    open(payload([{ ...run, day: "TUE", title: "Next easy run" }]));
    const next = await screen.findByRole("region", { name: "Next session" });
    expect(screen.getByText("No session scheduled today.")).toBeVisible();
    expect(screen.getByRole("tab", { name: /Monday.*No session/ })).toHaveAttribute("aria-current", "date");
    expect(within(next).getByRole("heading", { name: "Next easy run" })).toBeVisible();
    expect(screen.getByRole("tab", { name: /Next easy run/ })).toHaveAttribute("aria-selected", "true");
  });

  it("describes an all-rest plan without a zero-of-zero completion target or prescribed training time", async () => {
    open(
      payload([
        {
          ...run,
          modality: "REST",
          title: "Rest day",
          completed: true,
          durationMinutes: 0,
        },
      ]),
    );
    const schedule = await screen.findByRole("region", {
      name: "Your schedule",
    });
    expect(within(schedule).getByText("1 rest day")).toBeInTheDocument();
    expect(within(schedule).queryByText(/complete$/)).not.toBeInTheDocument();
    expect(
      within(schedule).queryByText(/NaN|Infinity/),
    ).not.toBeInTheDocument();
    expect(
      within(schedule).queryByRole("button", { name: /Mark/ }),
    ).not.toBeInTheDocument();
  });

  it("keeps zero-duration sessions inspectable without an invalid comparison scale", async () => {
    open(payload([{ ...run, title: "Strength session", modality: "STRENGTH", durationMinutes: 0 }]));
    const schedule = await screen.findByRole("region", {
      name: "Your schedule",
    });
    const detail = within(schedule).getByRole("tab", { name: /Strength session/ });
    expect(detail).toHaveAccessibleDescription(/planned duration unavailable/);
    expect(
      within(schedule).queryByText(/NaN|Infinity/),
    ).not.toBeInTheDocument();
    fireEvent.click(detail);
    expect(
      within(schedule).getByText("Planned duration unavailable"),
    ).toBeInTheDocument();
    expect(schedule).not.toHaveTextContent(/NaN|Infinity/);
  });

  it("exposes only the selected day's detail to assistive technology during a change", async () => {
    open(
      payload([
        run,
        {
          ...run,
          day: "TUE",
          title: "Strength",
          modality: "STRENGTH",
          instructions: undefined,
          notes: "Work with control.",
        },
      ]),
    );
    const first = await screen.findByRole("tab", { name: /Easy run/ });
    const second = screen.getByRole("tab", { name: /Strength/ });
    expect(first).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: /Easy run/ })).toBeVisible();
    fireEvent.click(second);
    expect(first).toHaveAttribute("aria-selected", "false");
    expect(second).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
    expect(within(screen.getByRole("tabpanel", { name: /Strength/ })).getByText("Work with control.")).toBeVisible();
    expect(screen.queryByRole("region", { name: "Workout instructions" })).not.toBeInTheDocument();
  });

  it("updates the weekly time and resets details when navigating to a historical plan", async () => {
    const data = payload();
    data.previousWeekStartDate = "2026-10-05";
    data.canGoPrevious = true;
    const past = payload([{ ...run, durationMinutes: 25 }]);
    past.todayWeekStartDate = data.todayWeekStartDate;
    past.selectedWeekStartDate = "2026-10-05";
    past.plan!.weekStartDate = "2026-10-05";
    open(data);
    fireEvent.click(
      await screen.findByRole("tab", { name: /Easy run/ }),
    );
    api.getScreen.mockResolvedValue(past);
    fireEvent.click(screen.getByRole("button", { name: "Previous week" }));
    await waitFor(() =>
      expect(
        screen.getByRole("tab", { name: /Easy run/ }),
      ).toHaveAccessibleDescription(/25 min planned/),
    );
    const schedule = screen.getByRole("region", { name: "Your schedule" });
    expect(
      within(schedule).getByRole("tab", { name: /Easy run/ }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      within(schedule).queryByRole("button", { name: "Mark Easy run as complete" }),
    ).not.toBeInTheDocument();
  });

  it.each(["2026-10-05", "2026-10-19"])(
    "allows retry when week %s fails to load",
    async (week) => {
      const data = payload();
      api.getScreen.mockRejectedValueOnce(new Error("Unavailable"));
      open(data, week);
      fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
      expect(
        await screen.findByRole("heading", { name: "Your schedule" }),
      ).toBeVisible();
      expect(api.getScreen).toHaveBeenLastCalledWith(week, expect.any(AbortSignal));
    },
  );
});
