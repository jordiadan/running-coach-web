import { expect, test, type Page } from "@playwright/test";
import { addDays, format } from "date-fns";
import { loadEnv } from "vite";

const env = loadEnv("development", process.cwd(), "VITE_");
const storageKey = `sb-${new URL(env.VITE_SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
const date = (offset: number) =>
  format(addDays(new Date(2026, 9, 12), offset), "yyyy-MM-dd");
const weeks = Array.from({ length: 8 }, (_, index) => {
  const starts = index * 7;
  const hasRecording = ![1, 4].includes(index);
  const recordedMinutes = [72, 0, 94, 103, 0, 110, 125, 145][index];
  const distanceMeters = index === 7 ? null : recordedMinutes * 160;
  const longRunSeconds = index === 7 ? 5100 : 3600;
  const composition = [
    {
      type: "EASY" as const,
      prescribedMinutes: 45,
      prescribedCount: 1,
      manuallyConfirmedCount: 1,
      matchedCount: 0,
      confirmedCount: 1,
    },
    {
      type: "LONG_RUN" as const,
      prescribedMinutes: 80 + index * 4,
      prescribedCount: 1,
      manuallyConfirmedCount: 0,
      matchedCount: Number(hasRecording),
      confirmedCount: Number(hasRecording),
    },
  ];
  return {
    weekStartDate: date(starts),
    plan:
      index === 1
        ? null
        : {
            prescribedMinutes: 125 + index * 4,
            prescribedCount: 2,
            confirmedCount: 1 + Number(hasRecording),
            manuallyConfirmedCount: 1,
            matchedCount: Number(hasRecording),
            composition,
            sessions: composition.map(
              ({ type, prescribedMinutes }, position) => ({
                date: date(starts + position * 6),
                type,
                title: position === 0 ? "Easy run" : "Sunday long run",
                prescribedMinutes,
                manuallyConfirmed: position === 0,
                activityConfirmed: position === 1 && hasRecording,
                matchedRecordingId:
                  position === 1 && hasRecording ? `run-${index}` : null,
                executionApplicable: true,
                historicalExecution:
                  position === 1 && hasRecording
                    ? {
                        status: "HISTORICAL_VERDICT",
                        evaluatedAt: `${date(starts + 6)}T18:00:00Z`,
                        duration: "SHORTER",
                        intensity: index === 7 ? "UNKNOWN" : "ON_TARGET",
                        structure: "NOT_APPLICABLE",
                      }
                    : null,
              }),
            ),
          },
    recorded: hasRecording
      ? {
          volume: {
            runCount: 3,
            movingSeconds: recordedMinutes * 60,
            distanceMeters,
            runsWithMovingTime: 2,
            runsWithDistance: distanceMeters === null ? 0 : 3,
          },
          matchedMovingSeconds: longRunSeconds,
          unmatchedMovingSeconds: recordedMinutes * 60 - longRunSeconds,
          longestObservedRecordingId: `run-${index}`,
          recordings: [
            {
              id: `run-${index}`,
              date: date(starts + 6),
              source: "GARMIN_CONNECT",
              deviceName: "Forerunner 265",
              movingSeconds: longRunSeconds,
              distanceMeters: distanceMeters === null ? null : 8000,
            },
            {
              id: `other-${index}`,
              date: date(starts + 2),
              source: "POLAR",
              deviceName: null,
              movingSeconds: recordedMinutes * 60 - longRunSeconds,
              distanceMeters:
                distanceMeters === null ? null : distanceMeters - 10000,
            },
            {
              id: `short-${index}`,
              date: date(starts + 3),
              source: "POLAR",
              deviceName: null,
              movingSeconds: null,
              distanceMeters: distanceMeters === null ? null : 2000,
            },
          ],
        }
      : null,
  };
});

const observed = {
  startDate: date(0),
  endDateExclusive: date(56),
  recordedActivityAvailability: "OBSERVED_ONLY",
  executionAvailability: "HISTORICAL_ONLY",
  weeks,
  previousFourWeeks: {
    planWeeks: 3,
    prescribedMinutes: null,
    prescribedCount: 6,
    confirmedCount: 6,
    weeksWithRecordings: 3,
    weeksWithMovingTime: 3,
    weeksWithDistance: 3,
    observedVolume: {
      runCount: 9,
      movingSeconds: 16140,
      distanceMeters: 43040,
      runsWithMovingTime: 6,
      runsWithDistance: 9,
    },
  },
  latestFourWeeks: {
    planWeeks: 4,
    prescribedMinutes: 588,
    prescribedCount: 8,
    confirmedCount: 7,
    weeksWithRecordings: 3,
    weeksWithMovingTime: 3,
    weeksWithDistance: 2,
    observedVolume: {
      runCount: 9,
      movingSeconds: 22800,
      distanceMeters: 37600,
      runsWithMovingTime: 6,
      runsWithDistance: 6,
    },
  },
  matchedLongRunChange: {
    firstRecordingId: "run-0",
    firstDate: date(6),
    latestRecordingId: "run-7",
    latestDate: date(55),
    changeSeconds: 1500,
  },
};

async function mockPortal(
  page: Page,
  response: () =>
    | { status?: number; json: unknown }
    | Promise<{ status?: number; json: unknown }>,
  signedIn = true,
) {
  let connected = true;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (signedIn) {
    await page.addInitScript(
      (key) =>
        localStorage.setItem(
          key,
          JSON.stringify({
            access_token: "fixture-token",
            refresh_token: "fixture-refresh",
            expires_at: 4102444800,
            token_type: "bearer",
            user: {
              id: "fixture-user",
              aud: "authenticated",
              role: "authenticated",
            },
          }),
        ),
      storageKey,
    );
  }
  let requests = 0;
  let planWeek: string | null = null;
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const headers = { "access-control-allow-origin": "*" };
    if (url.pathname.endsWith("/progress")) {
      requests++;
      expect(route.request().method()).toBe("GET");
      expect(route.request().headers().authorization).toBe(
        "Bearer fixture-token",
      );
      return route.fulfill({ ...(await response()), headers });
    }
    if (url.pathname.endsWith("/screen")) {
      planWeek = url.searchParams.get("weekStartDate");
      return route.fulfill({
        headers,
        json: {
          viewType: "PLAN",
          selectedWeekStartDate: planWeek,
          todayWeekStartDate: date(56),
          todaySessionDay: "MON",
          canGoPrevious: false,
          canGoNext: true,
          plan: {
            athleteId: "fixture-athlete",
            weekStartDate: planWeek,
            planId: "fixture-plan",
            summary: {},
            plan: {
              schemaVersion: "1.0",
              weekType: "BUILD",
              weekObjective: "Build a consistent training rhythm.",
              sessions: [
                {
                  day: "MON",
                  modality: "RUN",
                  type: "EASY",
                  title: "Easy run",
                  durationMinutes: 45,
                },
                {
                  day: "SUN",
                  modality: "RUN",
                  type: "LONG_RUN",
                  title: "Sunday long run",
                  durationMinutes: 108,
                },
              ],
              justification: [],
            },
          },
        },
      });
    }
    if (!url.pathname.endsWith("/bootstrap")) return route.abort();
    return route.fulfill({
      headers,
      json: {
        athleteId: "fixture-athlete",
        user: { userId: "fixture-user", displayName: "Test Runner" },
        profile: { isComplete: true },
        trainingProvider: {
          connected,
          activeProvider: connected ? "intervals" : undefined,
          readinessCapability: "full",
        },
        weeklyPlan: {
          targetWeekStartDate: date(56),
          hasPlan: true,
          status: "ready",
        },
        nextStep: connected ? "view_weekly_plan" : "connect_training_source",
      },
    });
  });
  return {
    errors,
    disconnect: () => {
      connected = false;
    },
    requests: () => requests,
    planWeek: () => planWeek,
  };
}

for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
]) {
  test(`authenticated Progress at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const mock = await mockPortal(page, () => ({ json: observed }));
    await page.goto("/portal");
    await page
      .getByRole("navigation")
      .getByRole("link", { name: "Progress" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Progress", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("A partial training picture")).toBeVisible();
    await expect(page.getByText("+25m in observed moving time")).toBeVisible();
    await expect(
      page.getByText("Data source includes Garmin Forerunner 265").first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Compare" })).toHaveCount(0);
    await expect(page.getByText("Easy runs above target")).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(viewport.width);
    await page.evaluate(() => document.fonts.ready);
    if (process.env.PROGRESS_SCREENSHOTS) {
      await page.screenshot({
        path: `${process.env.PROGRESS_SCREENSHOTS}/${viewport.width === 390 ? "mobile" : "desktop"}.png`,
        fullPage: viewport.width !== 390,
        animations: "disabled",
      });
    }
    await page.getByRole("button", { name: "Distance", exact: true }).click();
    await expect(
      page.getByText("2 of 4 weeks with data · 6 of 9 observed runs"),
    ).toBeVisible();
    const chart = page.getByRole("group", {
      name: "Select a week in the volume chart",
    });
    await chart.getByRole("button", { pressed: true }).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(chart.getByRole("button", { pressed: true })).toBeFocused();
    await expect(
      chart.getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/23–29 Nov/);
    await page.keyboard.press("End");
    await expect(
      chart.getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/data unavailable/);
    await page.getByText("Week details", { exact: true }).click();
    await expect(
      page.getByText(/Historical assessment · 6 Dec 2026/),
    ).toBeVisible();
    await expect(page.getByText("Shorter than planned")).toBeVisible();
    await expect(page.getByText("Unavailable · 0/3 runs")).toBeVisible();
    await page
      .getByRole("link", { name: "Open in Weekly Plan" })
      .last()
      .click();
    await expect(page).toHaveURL(/view=plan&week=2026-11-30&date=2026-12-06/);
    await expect.poll(mock.planWeek).toBe("2026-11-30");
    await expect(
      page.getByRole("tab", {
        name: /Sunday, December 6/,
        selected: true,
      }),
    ).toBeVisible();
    expect(mock.errors).toEqual([]);
  });
}

test("partial recordings preserve confirmations and leave unmatched sessions unknown", async ({
  page,
}) => {
  const history = structuredClone(observed);
  const plan = history.weeks[7].plan!;
  plan.sessions.push({
    ...plan.sessions[0],
    date: date(50),
    title: "Unmatched easy run",
    manuallyConfirmed: false,
  });
  plan.prescribedCount++;
  plan.prescribedMinutes += 45;
  plan.composition[0].prescribedCount++;
  plan.composition[0].prescribedMinutes += 45;
  history.latestFourWeeks.prescribedCount++;
  history.latestFourWeeks.prescribedMinutes += 45;
  await mockPortal(page, () => ({ json: history }));
  await page.goto("/portal?view=progress");
  const rhythm = page.getByRole("region", { name: "Training rhythm" });
  await rhythm.getByText("Training rhythm", { exact: true }).click();
  const selected = rhythm.getByRole("button", { pressed: true });
  await expect(selected).toHaveAccessibleName(
    /2 of 3 confirmed.*1 activity confirmed.*1 manual · match unavailable.*1 evidence unavailable/,
  );
  await page.getByText("Week details", { exact: true }).click();
  const session = (title: string) =>
    page.getByRole("listitem").filter({
      has: page.getByRole("heading", { name: title, exact: true }),
    });
  await expect(session("Easy run")).toContainText("Confirmed manually");
  await expect(session("Easy run")).toContainText("Match unavailable");
  await expect(session("Sunday long run")).toContainText(
    "Confirmed by activity",
  );
  await expect(session("Sunday long run")).toContainText("1h 25m matched");
  await expect(session("Unmatched easy run")).toContainText(
    "No verified confirmation",
  );
  await expect(session("Unmatched easy run")).toContainText(
    "Match unavailable",
  );
});

test("disconnected athletes can review sessions without Weekly Plan links", async ({
  page,
}) => {
  const mock = await mockPortal(page, () => ({
    json: {
      ...observed,
      recordedActivityAvailability: "NO_CONNECTED_SOURCE",
      executionAvailability: "UNVERIFIED_EVIDENCE",
      matchedLongRunChange: null,
      weeks: weeks.map((week) => ({
        ...week,
        recorded: null,
        plan: week.plan && {
          ...week.plan,
          confirmedCount: 1,
          matchedCount: 0,
          sessions: week.plan.sessions.map((session) => ({
            ...session,
            activityConfirmed: false,
            matchedRecordingId: null,
            historicalExecution: null,
          })),
        },
      })),
    },
  }));
  mock.disconnect();
  await page.goto("/portal?view=progress");
  await page.getByText("Week details", { exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Sunday long run" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open in Weekly Plan" }),
  ).toHaveCount(0);
});

test("matched long runs show why the comparison is unavailable", async ({
  page,
}) => {
  await mockPortal(page, () => ({
    json: { ...observed, matchedLongRunChange: null },
  }));
  await page.goto("/portal?view=progress");
  const longRuns = page.getByRole("region", { name: "Long-run development" });
  await expect(
    longRuns.getByText("Comparable moving times are unavailable for this period."),
  ).toBeVisible();
  await expect(longRuns.getByText("1h 25m recorded")).toBeVisible();
});

test("denied Progress history stays hidden until a successful refresh", async ({ page }) => {
  let response: { status?: number; json: unknown } = { json: observed };
  await mockPortal(page, () => response);
  await page.goto("/portal?view=progress");
  const history = page.getByText("8 completed weeks");
  await expect(history).toBeVisible();

  const refocus = () => page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  response = { status: 503, json: {} };
  await refocus();
  await expect(page.getByText("Your training history couldn’t refresh.")).toBeVisible();
  await expect(history).toBeVisible();

  response = { status: 403, json: {} };
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("alert")).toContainText("Progress is unavailable for this account");
  await expect(history).toHaveCount(0);

  response = { status: 503, json: {} };
  await refocus();
  await expect(page.getByRole("alert")).toContainText("Training history couldn’t load");
  await expect(history).toHaveCount(0);

  response = { json: observed };
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(history).toBeVisible();
});

test("retry recovers into restricted plan-only history and empty state", async ({
  page,
}) => {
  let response: { status?: number; json: unknown } = { status: 503, json: {} };
  let finishLoading: () => void = () => {};
  const load = new Promise<void>((resolve) => {
    finishLoading = resolve;
  });
  const mock = await mockPortal(page, async () => {
    await load;
    return response;
  });
  await page.goto("/portal?view=progress");
  try {
    await expect(page.getByRole("status")).toContainText(
      "Loading training history",
    );
    await expect(page.getByRole("heading", { name: "Progress", exact: true })).toBeVisible();
    await expect(page.locator(".progress-chart-placeholder")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Loading training history…" })).toHaveCount(0);
  } finally {
    finishLoading();
  }
  await expect(page.getByRole("alert")).toContainText(
    "Training history couldn’t load",
  );
  const noPlan = {
    planWeeks: 0,
    prescribedMinutes: null,
    prescribedCount: null,
    confirmedCount: null,
    observedVolume: null,
    weeksWithMovingTime: 0,
    weeksWithDistance: 0,
    weeksWithRecordings: 0,
  };
  response = {
    json: {
      ...observed,
      recordedActivityAvailability: "SOURCE_RESTRICTED",
      executionAvailability: "SOURCE_RESTRICTED",
      previousFourWeeks: noPlan,
      latestFourWeeks: noPlan,
      matchedLongRunChange: null,
      weeks: weeks.map((week) => ({
        ...week,
        recorded: null,
        plan: week.plan && {
          ...week.plan,
          confirmedCount: 1,
          matchedCount: 0,
          sessions: week.plan.sessions.map((session) => ({
            ...session,
            activityConfirmed: false,
            matchedRecordingId: null,
            historicalExecution: null,
          })),
        },
      })),
    },
  };
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page
      .getByText(
        "Strava recordings and execution verdicts are unavailable in Progress.",
      )
      .first(),
  ).toBeVisible();
  await expect(
    page.getByText("Only manual confirmations are visible"),
  ).toBeVisible();
  await expect(page.getByText("Garmin", { exact: false })).toHaveCount(0);
  expect(mock.requests()).toBe(2);

  response = {
    json: {
      ...observed,
      previousFourWeeks: noPlan,
      latestFourWeeks: noPlan,
      recordedActivityAvailability: "NO_CONNECTED_SOURCE",
      executionAvailability: "UNVERIFIED_EVIDENCE",
      matchedLongRunChange: null,
      weeks: weeks.map(({ weekStartDate }) => ({
        weekStartDate,
        plan: null,
        recorded: null,
      })),
    },
  };
  mock.disconnect();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "No training history available" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Connect a training source" }),
  ).toBeVisible();
});

test("Progress is gated when signed out", async ({ page }) => {
  const mock = await mockPortal(page, () => ({ json: observed }), false);
  await page.goto("/portal?view=progress");
  await expect(
    page.getByRole("heading", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login\?next=%2Fportal%3Fview%3Dprogress$/);
  expect(mock.requests()).toBe(0);
});
