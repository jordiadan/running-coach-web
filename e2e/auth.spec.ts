import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { loadEnv } from "vite";

const env = loadEnv("development", process.cwd(), "VITE_");
const authHost = new URL(env.VITE_SUPABASE_URL);
const storageKey = `sb-${authHost.hostname.split(".")[0]}-auth-token`;
const week = "2026-10-12";
const destination = `/portal?view=plan&week=${week}&date=2026-10-15`;
const login = "/login?" + new URLSearchParams({ next: destination });
const signIn = "Continue with Google";

function session(id: string, version: number, expiresAt = 4102444800) {
  const claims = Buffer.from(JSON.stringify({ session_id: id, v: version, exp: expiresAt })).toString("base64url");
  return {
    access_token: `header.${claims}.signature`,
    expires_at: expiresAt,
    expires_in: 3600,
    refresh_token: `refresh-${version}`,
    token_type: "bearer",
    user: { id: "fixture-runner", aud: "authenticated", role: "authenticated" },
  };
}

const stored = session("original-session", 1);
const refreshed = session("original-session", 2);
const signedIn = session("fresh-session", 3);
const bearer = (value: typeof stored) => `Bearer ${value.access_token}`;

async function seedSession(page: Page, value = stored) {
  await page.addInitScript(({ storageKey, value }) => {
    if (location.hostname !== "127.0.0.1" || sessionStorage.getItem("test-session-seeded")) return;
    sessionStorage.setItem("test-session-seeded", "true");
    localStorage.setItem(storageKey, JSON.stringify(value));
  }, { storageKey, value });
}

async function observeAuthScreens(page: Page) {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const title = document.querySelector("h1")?.textContent;
      if (title === "Sign in" || title === "You need to sign in first") {
        sessionStorage.setItem(title, "shown");
      }
    }).observe(document, { childList: true, subtree: true });
  });
}

type RequestFailure = 401 | 503 | "network" | undefined;

async function mockServices(context: BrowserContext) {
  const model = {
    requests: [] as { path: string; token?: string; week: string | null }[],
    refreshCalls: 0,
    thursdayMinutes: 50,
    exchangeCalls: 0,
    logoutCalls: 0,
    refreshDenied: false,
    refreshWait: undefined as Promise<void> | undefined,
    callbackFailed: false,
    logoutFailed: false,
    unauthorized: new Set<string>(),
    requestFailure: undefined as ((path: string, token?: string) => RequestFailure | Promise<RequestFailure>) | undefined,
    logoutWait: undefined as Promise<void> | undefined,
  };

  await context.route("**/api/v1/**", async route => {
    const { pathname, searchParams } = new URL(route.request().url());
    const token = route.request().headers().authorization;
    model.requests.push({ path: pathname, token, week: searchParams.get("weekStartDate") });
    if (model.unauthorized.has(token)) return route.fulfill({ status: 401, json: {} });
    const failure = await model.requestFailure?.(pathname, token);
    if (failure === "network") return route.abort("failed");
    if (failure) return route.fulfill({ status: failure, json: {} });

    if (pathname.endsWith("/bootstrap")) {
      expect(searchParams.get("includeWeeklyPlan")).toBe("false");
      return route.fulfill({ json: {
        athleteId: "fixture-athlete",
        user: { userId: "fixture-runner" },
        profile: { isComplete: true },
        trainingProvider: { connected: true, activeProvider: "strava" },
        nextStep: "view_weekly_plan",
      } });
    }
    if (pathname.endsWith("/screen")) {
      return route.fulfill({ json: {
        viewType: "PLAN",
        selectedWeekStartDate: week,
        todayWeekStartDate: "2026-10-19",
        todaySessionDay: "MON",
        plan: {
          athleteId: "fixture-athlete",
          weekStartDate: week,
          planId: "fixture-plan",
          summary: {},
          plan: {
            weekType: "BUILD",
            weekObjective: "Build a steady training rhythm.",
            sessions: [
              { day: "MON", modality: "RUN", type: "EASY", title: "Monday easy run", durationMinutes: 45 },
              { day: "THU", modality: "RUN", type: "EASY", title: "Thursday workout", durationMinutes: model.thursdayMinutes },
            ],
          },
        },
      } });
    }
    if (pathname.endsWith("/fixture-athlete")) {
      return route.fulfill({ json: {
        athleteId: "fixture-athlete", displayName: "Fixture Runner", trainingGoalCode: "improve_running",
        runningDays: ["MON", "THU", "SAT", "SUN"], longRunPreferredDay: "SUN",
      } });
    }
    return route.fulfill({ status: 404, json: {} });
  });

  await context.route(`${authHost.origin}/auth/v1/**`, async route => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith("/authorize")) {
      expect(searchParams.get("provider")).toBe("google");
      expect(searchParams.get("code_challenge")).toBeTruthy();
      const redirect = searchParams.get("redirect_to");
      expect(redirect).toBe("http://127.0.0.1:5173/portal");
      return route.fulfill({
        contentType: "text/html",
        body: `<a href="${redirect}?code=fixture-code">Approve Google sign-in</a>
          <a href="${redirect}#error=access_denied&error_description=hidden-provider-detail">Cancel Google sign-in</a>`,
      });
    }
    if (searchParams.get("grant_type") === "pkce") {
      model.exchangeCalls++;
      expect(route.request().postDataJSON()).toMatchObject({
        auth_code: "fixture-code",
        code_verifier: expect.any(String),
      });
      if (model.callbackFailed) return route.fulfill({ status: 400, json: { error_code: "bad_code_verifier" } });
      return route.fulfill({ json: signedIn });
    }
    if (searchParams.get("grant_type") === "refresh_token") {
      model.refreshCalls++;
      await model.refreshWait;
      if (model.refreshDenied) return route.fulfill({ status: 400, json: { code: "refresh_token_not_found" } });
      return route.fulfill({ json: refreshed });
    }
    if (pathname.endsWith("/logout")) {
      model.logoutCalls++;
      await model.logoutWait;
      if (model.logoutFailed) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ status: 404, json: {} });
  });

  return model;
}

function selectedWorkout(page: Page) {
  return page.getByRole("tabpanel", { name: /Thursday, October 15/ });
}

async function chooseGoogle(page: Page, approve: boolean) {
  await page.getByRole("button", { name: signIn }).click();
  await page.getByRole("link", { name: approve ? "Approve Google sign-in" : "Cancel Google sign-in" }).click();
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`restores a signed-out workout link at ${viewport.width}px`, async ({ page, context }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await observeAuthScreens(page);
    const model = await mockServices(context);

    await page.goto(destination);
    await expect(page).toHaveURL(login);
    await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeFocused();
    expect(model.requests).toEqual([]);
    await expect(page.locator(".sign-in-photo img")).toHaveCSS("animation-name", "none");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: signIn })).toBeFocused();
    await page.keyboard.press("Enter");
    await page.getByRole("link", { name: "Approve Google sign-in" }).click();
    await expect(page).toHaveURL(destination);
    await expect(selectedWorkout(page)).toBeVisible();
    await expect(page.locator("#portal-content")).toBeFocused();
    expect(model.exchangeCalls).toBe(1);
    expect(model.requests.find(request => request.path.endsWith("/screen"))?.week).toBe(week);
    expect(await page.evaluate(() => sessionStorage.getItem("You need to sign in first"))).toBeNull();
  });
}

test("a valid existing session passes through login without showing the form", async ({ page, context }) => {
  await seedSession(page);
  await observeAuthScreens(page);
  const model = await mockServices(context);

  await page.goto(login);
  await expect(page).toHaveURL(destination);
  await expect(selectedWorkout(page)).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("Sign in"))).toBeNull();
  expect(model.refreshCalls).toBe(0);
});

test("Supabase refreshes an expired stored token before the first portal request", async ({ page, context }) => {
  await seedSession(page, session("original-session", 1, 1));
  const model = await mockServices(context);
  await page.goto(destination);
  await expect(selectedWorkout(page)).toBeVisible();
  expect(model.refreshCalls).toBe(1);
  expect(model.requests.map(request => request.token)).toEqual([bearer(refreshed), bearer(refreshed)]);
});

test("a backend 401 refreshes a still-stored token and recovers bootstrap", async ({ page, context }) => {
  await seedSession(page);
  const model = await mockServices(context);
  model.unauthorized.add(bearer(stored));
  await page.goto(destination);
  await expect(selectedWorkout(page)).toBeVisible();
  await expect(page).toHaveURL(destination);
  expect(model.refreshCalls).toBe(1);
  expect(model.requests.map(request => request.token)).toEqual([bearer(stored), bearer(refreshed), bearer(refreshed)]);
});

for (const { endpoint, replayFailure, refreshNotice, errorHeading } of [
  {
    endpoint: "/screen", replayFailure: 503,
    refreshNotice: "Your weekly plan couldn’t refresh.", errorHeading: "We couldn’t load your weekly plan",
  },
  {
    endpoint: "/bootstrap", replayFailure: "network",
    refreshNotice: "Your portal setup couldn’t refresh.", errorHeading: "We couldn't open your portal",
  },
] as const) {
  test(`hides cached content after a ${replayFailure} replay failure on ${endpoint}`, async ({ page, context }) => {
    await seedSession(page);
    const model = await mockServices(context);
    const applies = (path: string) => path.endsWith(endpoint);
    const refocus = () => page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
    const retry = page.getByRole("button", { name: "Try again", exact: true });
    const workout = selectedWorkout(page);

    await page.goto(destination);
    await expect(workout).toBeVisible();

    model.requestFailure = path => applies(path) ? 503 : undefined;
    await refocus();
    await expect(page.getByText(refreshNotice)).toBeVisible();
    await expect(workout).toBeVisible();
    expect(model.refreshCalls).toBe(0);

    const beforeReplay = model.requests.length;
    model.requestFailure = (path, token) => {
      if (applies(path)) return token === bearer(stored) ? 401 : replayFailure;
    };
    await retry.click();
    await expect(page.getByRole("heading", { name: errorHeading })).toBeVisible();
    await expect(workout).toHaveCount(0);
    expect(model.refreshCalls).toBe(1);
    expect(model.requests.slice(beforeReplay).filter(({ path }) => applies(path)).map(({ token }) => token))
      .toEqual([bearer(stored), bearer(refreshed)]);

    model.requestFailure = path => applies(path) ? 503 : undefined;
    await Promise.all([
      page.waitForResponse(response => applies(new URL(response.url()).pathname) && response.status() === 503),
      retry.click(),
    ]);
    await expect(retry).toBeEnabled();
    await expect(workout).toHaveCount(0);

    if (endpoint === "/bootstrap") {
      model.requestFailure = path => path.endsWith("/screen") ? 503 : undefined;
      await retry.click();
      await expect(page.getByRole("heading", { name: "We couldn’t load your weekly plan" })).toBeVisible();
      await expect(workout).toHaveCount(0);
    }

    model.requestFailure = undefined;
    await retry.click();
    await expect(workout).toBeVisible();
    await expect(page).toHaveURL(destination);
    expect(model.refreshCalls).toBe(1);
  });
}

test("a successful authorized replay refreshes an already visible workout", async ({ page, context }) => {
  await seedSession(page);
  const model = await mockServices(context);
  const workout = selectedWorkout(page);
  await page.goto(destination);
  await expect(workout.getByText("50 min", { exact: true })).toBeVisible();

  model.thursdayMinutes = 55;
  model.requestFailure = (path, token) => path.endsWith("/screen") && token === bearer(stored) ? 401 : undefined;
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));

  const planTokens = () => model.requests.filter(({ path }) => path.endsWith("/screen")).map(({ token }) => token);
  await expect.poll(planTokens).toEqual([bearer(stored), bearer(stored), bearer(refreshed)]);
  await expect(workout.getByText("55 min", { exact: true })).toBeVisible();
  expect(model.refreshCalls).toBe(1);
  await expect(page).toHaveURL(destination);
});

for (const stage of ["refresh", "replay", "ordinary read"] as const) {
  test(`returning to Weekly Plan after cancelling a pending ${stage} during navigation`, async ({ page, context }) => {
    await seedSession(page);
    const model = await mockServices(context);
    const workout = selectedWorkout(page);
    const screenRequests = () => model.requests.filter(({ path }) => path.endsWith("/screen"));
    const denied = stage !== "ordinary read";

    await page.goto(destination);
    await expect(workout.getByText("50 min", { exact: true })).toBeVisible();

    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    let failReturnRead!: () => void;
    const returnRead = new Promise<503>(resolve => { failReturnRead = () => resolve(503); });
    if (stage === "refresh") model.refreshWait = pending;
    model.requestFailure = async (path, token) => {
      if (!path.endsWith("/screen")) return;
      if (denied && token === bearer(stored)) return 401;
      await pending;
      return 503;
    };

    try {
      await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
      if (stage === "refresh") await expect.poll(() => model.refreshCalls).toBe(1);
      else await expect.poll(() => screenRequests().length).toBe(stage === "replay" ? 3 : 2);
      await page.getByRole("link", { name: "Profile", exact: true }).click();
      await expect(page).toHaveURL(/\/portal\?view=profile$/);
      await expect(workout).toHaveCount(0);

      const previousReads = screenRequests().length;
      model.requestFailure = path => path.endsWith("/screen") ? returnRead : undefined;
      await page.goBack();
      await expect(page).toHaveURL(destination);
      release();
      await expect.poll(() => screenRequests().length).toBe(previousReads + 1);
      if (denied) await expect(workout).toHaveCount(0);
      else await expect(workout.getByText("50 min", { exact: true })).toBeVisible();
      failReturnRead();

      if (denied) {
        await expect(page.getByRole("heading", { name: "We couldn’t load your weekly plan" })).toBeVisible();
        await expect(workout).toHaveCount(0);
      } else {
        await expect(page.getByText("Your weekly plan couldn’t refresh.")).toBeVisible();
        await expect(workout.getByText("50 min", { exact: true })).toBeVisible();
      }
      expect(model.refreshCalls).toBe(denied ? 1 : 0);

      model.thursdayMinutes = 55;
      model.requestFailure = undefined;
      await page.getByRole("button", { name: "Try again", exact: true }).click();
      await expect(workout.getByText("55 min", { exact: true })).toBeVisible();
    } finally {
      release();
      failReturnRead();
    }
  });
}

test("tabs with simultaneous backend 401s share the same refreshed token", async ({ page, context }) => {
  await seedSession(page);
  const model = await mockServices(context);
  model.unauthorized.add(bearer(stored));
  await page.goto("/privacy");
  const secondTab = await context.newPage();
  let finishRefresh!: () => void;
  model.refreshWait = new Promise(resolve => { finishRefresh = resolve; });

  await Promise.all([page.goto(destination), secondTab.goto(destination)]);
  await expect.poll(() => model.requests.filter(request => request.token === bearer(stored)).length).toBe(2);
  finishRefresh();
  await expect(selectedWorkout(page)).toBeVisible();
  await expect(selectedWorkout(secondTab)).toBeVisible();
  expect(model.refreshCalls).toBe(1);
});

test("repeated backend rejection stays on reauthentication across reload, then restores the workout", async ({ page, context }) => {
  await seedSession(page);
  const model = await mockServices(context);
  model.unauthorized.add(bearer(stored));
  model.unauthorized.add(bearer(refreshed));

  await page.goto(destination);
  await expect(page).toHaveURL(login);
  await expect(page.getByRole("heading", { name: "Sign in again" })).toBeFocused();
  expect(model.refreshCalls).toBe(1);
  const requests = model.requests.length;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sign in again" })).toBeVisible();
  expect(model.requests).toHaveLength(requests);

  await chooseGoogle(page, true);
  await expect(page).toHaveURL(destination);
  await expect(selectedWorkout(page)).toBeVisible();
  expect(model.refreshCalls).toBe(1);
});

test("a rejected refresh token leads to a functional reauthentication", async ({ page, context }) => {
  await seedSession(page);
  const model = await mockServices(context);
  model.unauthorized.add(bearer(stored));
  model.refreshDenied = true;

  await page.goto(destination);
  await expect(page).toHaveURL(login);
  await expect(page.getByRole("heading", { name: "Sign in again" })).toBeVisible();
  await chooseGoogle(page, true);
  await expect(selectedWorkout(page)).toBeVisible();
  expect(model.refreshCalls).toBe(1);
});

test("Google cancellation, interrupted navigation and callback failure stay on login", async ({ page, context }) => {
  const model = await mockServices(context);
  await page.goto(destination);
  await chooseGoogle(page, false);
  await expect(page).toHaveURL(login);
  await expect(page.getByRole("alert")).toHaveText("Google sign-in was cancelled. Try again when you’re ready.");
  expect(model.exchangeCalls).toBe(0);

  await page.getByRole("button", { name: signIn }).click();
  await expect(page.getByRole("link", { name: "Approve Google sign-in" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("alert")).toHaveText("Google sign-in was interrupted. Start again to continue.");
  await expect(page.getByRole("button", { name: signIn })).toBeEnabled();

  model.callbackFailed = true;
  await chooseGoogle(page, true);
  await expect(page).toHaveURL(login);
  await expect(page.getByRole("alert")).toHaveText("We couldn’t complete Google sign-in. Please try again.");
  expect(model.exchangeCalls).toBe(1);
  expect(model.requests).toHaveLength(0);
});

test("an unrecognized callback and an external destination cannot open the portal", async ({ page, context }) => {
  const model = await mockServices(context);
  await page.goto("/portal?code=orphaned");
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("alert")).toContainText("sign-in was interrupted");
  expect(model.exchangeCalls).toBe(0);

  await page.goto("/login?next=//foreign.example/portal");
  await chooseGoogle(page, true);
  await expect(page).toHaveURL("/portal");
  expect(model.exchangeCalls).toBe(1);
});

test("failed logout preserves the draft and confirmed logout clears both tabs", async ({ page, context }) => {
  await seedSession(page);
  const model = await mockServices(context);
  await page.goto("/portal?view=profile");
  const input = page.getByLabel("Display name");
  await expect(input).toHaveValue("Fixture Runner");
  await input.fill("Unsaved fixture");
  const secondTab = await context.newPage();
  await secondTab.goto(destination);
  await expect(selectedWorkout(secondTab)).toBeVisible();

  let finishLogout!: () => void;
  model.logoutWait = new Promise(resolve => { finishLogout = resolve; });
  model.logoutFailed = true;
  const logout = page.getByRole("button", { name: "Log out" });
  await logout.click();
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(logout).toBeDisabled();
  await expect.poll(() => model.logoutCalls).toBe(1);
  await logout.evaluate((element: HTMLButtonElement) => { element.click(); });
  expect(model.logoutCalls).toBe(1);
  finishLogout();

  await expect(page.getByRole("alert")).toContainText("We couldn’t sign you out. Try again.");
  await expect(logout).toBeFocused();
  await expect(input).toHaveValue("Unsaved fixture");

  model.logoutFailed = false;
  await logout.click();
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(page).toHaveURL("/login");
  await expect(secondTab).toHaveURL(login);
  await expect(selectedWorkout(secondTab)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeFocused();

  await chooseGoogle(page, true);
  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await expect(input).toHaveValue("Fixture Runner");
});
