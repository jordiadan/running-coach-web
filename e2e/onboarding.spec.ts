import { test, expect, type Page } from "@playwright/test";
import { loadEnv } from "vite";
import { addWeeks, format } from "date-fns";
import { mkdirSync, writeFileSync } from "node:fs";

// Synthetic authentication is supplied only in the browser test context. All API
// traffic is intercepted; no real athlete, provider or account is contacted.
const fixtureEnv = loadEnv("development", process.cwd(), "VITE_");
const storageKey = `sb-${new URL(fixtureEnv.VITE_SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
const evidence = ".design-experiment/onboarding";
mkdirSync(evidence, { recursive: true });
type State = "connect" | "profile" | "sync" | "missing" | "preparing" | "failed" | "ready";
const titles: Record<State, string> = {
  connect: "Connect your training source",
  profile: "Set up your athlete profile",
  sync: "No plan for this week",
  missing: "No plan for this week",
  preparing: "Your plan is being prepared",
  failed: "We couldn’t generate your plan",
  ready: "Easy run",
};
const currentWeek = "2026-10-12";
const historicalWeek = "2026-10-05";
const futureWeek = "2026-10-19";

async function fixture(page: Page, initial: State) {
  const model = {
    state: initial, bootstrapError: false, retryError: false, saveError: false,
    bootstrapWait: undefined as Promise<void> | undefined,
    planWait: undefined as Promise<void> | undefined,
    screenError: null as number | "network" | null,
    history: false, retryAvailable: true, todayWeek: currentWeek,
    generationWeek: undefined as string | undefined,
    automaticRecoveryUntil: undefined as string | undefined,
    screenWeeks: [] as (string | null)[],
    retryWeeks: [] as (string | null)[],
    profileError: false, providerError: false, connectError: false, providerStatus: "ABSENT", oauth: false,
    provider: "intervals", connected: initial !== "connect", profileComplete: !["connect", "profile"].includes(initial),
    calls: [] as { method: string; path: string; body: unknown; }[],
    errors: [] as string[],
    profile: { displayName: "Alex Morgan", trainingGoalCode: "prepare_for_race", runningDays: ["TUE", "THU", "SAT", "SUN"], longRunPreferredDay: "SUN", preparation: { primaryGoal: { name: "Valencia Half Marathon", eventDate: "2027-04-25", distanceKm: 21.1, raceTarget: { type: "TIME", targetTimeSeconds: 6300 } } } },
  };
  page.on("pageerror", error => model.errors.push(error.message));
  await page.addInitScript(({ storageKey }) => localStorage.setItem(storageKey, JSON.stringify({ access_token: "synthetic-token", refresh_token: "synthetic-refresh", expires_at: 4102444800, token_type: "bearer", user: { id: "demo-user", aud: "authenticated", role: "authenticated", email: "runner@example.test" } })), { storageKey });
  await page.route("**/*", async route => {
    const req = route.request(), { pathname, hostname, searchParams } = new URL(req.url());
    if (!pathname.includes("/api/v1/")) {
      if (hostname === "127.0.0.1" || hostname.endsWith("googleapis.com") || hostname.endsWith("gstatic.com")) return route.continue();
      return route.abort();
    }
    model.calls.push({ method: req.method(), path: pathname, body: req.postData() });
    if (pathname.endsWith("/bootstrap")) {
      await model.bootstrapWait;
      if (model.bootstrapError) return route.fulfill({ status: 503, json: { message: "Synthetic bootstrap failure" } });
      const state = model.state;
      expect(searchParams.get("includeWeeklyPlan")).toBe("false");
      return route.fulfill({ json: {
        athleteId: "demo-athlete",
        user: { userId: "demo-user", displayName: "Alex Morgan" },
        profile: { isComplete: model.profileComplete },
        trainingProvider: {
          connected: model.connected,
          activeProvider: model.connected ? model.provider : undefined,
          readinessCapability: model.provider === "strava" ? "limited" : "full",
        },
        nextStep: state === "connect" ? "connect_training_source" : state === "profile" ? "complete_profile" : "view_weekly_plan",
      } });
    }
    if (pathname.endsWith("weekly-plan:retry")) {
      model.retryWeeks.push(searchParams.get("weekStartDate"));
      if (model.retryError) return route.fulfill({ status: 503, json: { message: "Synthetic retry failure" } });
      model.state = "preparing";
      return route.fulfill({ status: 204 });
    }
    if (pathname.includes("integrations")) {
      if (req.method() === "DELETE") { model.connected = false; model.state = "connect"; return route.fulfill({ status: 204 }); }
      if (req.method() === "POST") {
        if (model.connectError) return route.fulfill({ status: 503, json: { message: "Synthetic connection failure" } });
        if (model.oauth) {
          // The provider snapshot may lag the new authorization request.
          model.providerStatus = "ABSENT";
          return route.fulfill({ json: { redirectUrl: "https://provider.example.test/authorize" } });
        }
        model.provider = pathname.includes("strava") ? "strava" : "intervals";
        model.connected = true; model.state = "profile";
        return route.fulfill({ json: {} });
      }
      if (model.providerError) return route.fulfill({ status: 503, json: { message: "Synthetic provider failure" } });
      return route.fulfill({ json: { status: model.connected && pathname.includes(model.provider) ? "CONNECTED" : model.providerStatus } });
    }
    if (pathname.endsWith("/demo-athlete")) {
      if (req.method() === "PUT") {
        if (model.saveError) return route.fulfill({ status: 503, json: { message: "Synthetic save failure" } });
        const body = req.postDataJSON();
        model.profile = { ...model.profile, ...body, trainingGoalCode: body.trainingGoal };
        model.profileComplete = true; model.state = "sync";
        return route.fulfill({ status: 204 });
      }
      if (model.profileError) return route.fulfill({ status: 503, json: { message: "Synthetic profile failure" } });
      return route.fulfill({ json: model.profile });
    }
    if (pathname.endsWith("/screen")) {
      const requestedWeek = searchParams.get("weekStartDate");
      model.screenWeeks.push(requestedWeek);
      await model.planWait;
      if (model.screenError === "network") return route.abort("internetdisconnected");
      if (model.screenError) return route.fulfill({ status: model.screenError, json: { message: "Synthetic read failure" } });
      const selectedWeek = requestedWeek ?? model.todayWeek;
      const isCurrent = selectedWeek === model.todayWeek;
      const isHistory = model.history && selectedWeek === historicalWeek;
      const isFuture = selectedWeek > model.todayWeek;
      const isGenerationWeek = selectedWeek === (model.generationWeek ?? model.todayWeek);
      const hasPlan = isHistory || (isGenerationWeek && model.state === "ready");
      const previousWeek = isCurrent && model.history ? historicalWeek : isFuture ? model.todayWeek : undefined;
      const nextWeek = isHistory ? model.todayWeek : isCurrent && model.history ? futureWeek : undefined;
      const preparationStatus = isGenerationWeek && !hasPlan
        ? { connect: undefined, profile: undefined, sync: "AWAITING_INITIAL_SYNC", missing: undefined, ready: undefined,
            preparing: "PREPARING", failed: model.retryAvailable ? "RETRY_AVAILABLE" : "FAILED" }[model.state]
        : undefined;
      return route.fulfill({ json: {
        viewType: hasPlan ? "PLAN" : isFuture ? "FUTURE_PREVIEW" : "EMPTY",
        selectedWeekStartDate: selectedWeek,
        todayWeekStartDate: model.todayWeek,
        todaySessionDay: "MON",
        preparationStatus,
        automaticRecoveryUntil: isGenerationWeek && model.state === "failed" ? model.automaticRecoveryUntil : undefined,
        previousWeekStartDate: previousWeek,
        nextWeekStartDate: nextWeek,
        canGoPrevious: Boolean(previousWeek),
        canGoNext: Boolean(nextWeek),
        plan: hasPlan ? {
          athleteId: "demo-athlete", weekStartDate: selectedWeek, planId: `demo-plan-${selectedWeek}`, summary: {},
          plan: { schemaVersion: "1.0", weekType: "BUILD", weekObjective: "Build a consistent running rhythm.",
            sessions: [{
              day: "MON", modality: "RUN", type: "EASY", title: isHistory ? "Historical easy run" : "Easy run",
              durationMinutes: 40, intensityCategory: "LOW", instructions: "Run 40 min at conversational effort.",
            }], justification: [] },
        } : null,
      } });
    }
    if (pathname.endsWith("/progress")) {
      const start = new Date(2026, 7, 17);
      return route.fulfill({ json: {
        startDate: "2026-08-17",
        endDateExclusive: currentWeek,
        weeks: Array.from({ length: 8 }, (_, index) => ({
          weekStartDate: format(addWeeks(start, index), "yyyy-MM-dd"), plan: null, recorded: null,
        })),
        recordedActivityAvailability: "OBSERVED_ONLY",
        executionAvailability: "HISTORICAL_ONLY",
      } });
    }
    return route.fulfill({ json: {} });
  });
  return model;
}

async function open(page: Page, state: State) {
  const model = await fixture(page, state);
  await page.goto("/portal");
  await expect(page.getByRole("heading", { name: titles[state], exact: true })).toBeVisible();
  if (state === "profile") await expect(page.getByLabel("Display name")).toHaveValue("Alex Morgan");
  await page.evaluate(() => document.fonts.ready);
  return model;
}

async function capture(page: Page, name: string) {
  await page.screenshot({ path: `${evidence}/${process.env.CAPTURE_STAGE ?? "after"}-${name}.png`, fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

for (const { size, width, height, theme, reducedMotion } of [
  { size: "desktop", width: 1440, height: 900, theme: "warm", reducedMotion: "no-preference" },
  { size: "mobile", width: 390, height: 844, theme: "dark", reducedMotion: "reduce" },
] as const) {
  test(`opening and plan loading preserve the portal shell on ${size}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(theme => localStorage.setItem("rc-theme", theme), theme);
    const model = await fixture(page, "ready");
    let openPortal!: () => void;
    let showPlan!: () => void;
    model.bootstrapWait = new Promise<void>(resolve => { openPortal = resolve; });
    model.planWait = new Promise<void>(resolve => { showPlan = resolve; });
    await page.goto(size === "desktop" ? "/login" : "/portal");
    await page.waitForURL("**/portal");

    try {
      const opening = page.getByText("Opening Running Coach…");
      const mark = page.locator(".portal-opening-mark");
      const themeButton = page.getByRole("button", { name: "Change theme", exact: true });
      await expect(opening).toHaveCount(1);
      await expect(page.getByRole("navigation", { name: "Main navigation" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Log out" })).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      const themePosition = (await themeButton.boundingBox())!.x;
      const background = await page.locator(".portal-app").evaluate(el => getComputedStyle(el).backgroundColor);
      await expect(mark.locator("path").first()).toHaveCSS("animation-name", reducedMotion === "reduce" ? "none" : "portal-mark-track");
      await expect(mark).toHaveCSS("opacity", "1");
      if (size === "desktop") await capture(page, "startup-desktop");
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("main")).toBeFocused();

      openPortal();
      await expect(page.getByRole("link", { name: "Weekly Plan" })).toHaveAttribute("aria-current", "page");
      await expect(page.getByText("Loading your weekly plan…")).toHaveCount(1);
      await expect(opening).toHaveCount(0);
      expect(Math.abs((await themeButton.boundingBox())!.x - themePosition)).toBeLessThan(1);
      await expect(page.locator(".portal-app")).toHaveCSS("background-color", background);
      await expect(page.getByRole("button", { name: "Previous week" })).toBeDisabled();
      await expect(page.getByRole("button", { name: "Mark as complete" })).toHaveCount(0);
      await expect(page.getByRole("main")).toBeFocused();
      await page.getByRole("main").blur();
      await capture(page, `plan-loading-${size}`);

      showPlan();
      await expect(page.getByRole("heading", { name: "Easy run", exact: true })).toBeVisible();
      await expect(page.getByText("Loading your weekly plan…")).toHaveCount(0);
      if (size === "mobile") await capture(page, "plan-ready-mobile");
      expect(model.errors).toEqual([]);
    } finally {
      openPortal();
      showPlan();
    }
  });
}

// Measures actual computed colors, compositing every ancestor surface. Disabled
// controls and visually hidden accessibility copy are excluded, not muted copy.
async function contrast(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    function rgba(color: string) { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); return Array.from(ctx.getImageData(0, 0, 1, 1).data).map((v, i) => i === 3 ? v / 255 : v); }
    function blend(f: number[], b: number[]) { return f.slice(0, 3).map((v, i) => v * f[3] + b[i] * (1 - f[3])).concat(1); }
    function lum(c: number[]) { return c.slice(0, 3).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); }
    let checked = 0, minimum = 100; const failures: { text: string; ratio: number; }[] = [];
    const walker = document.createTreeWalker(document.querySelector(".portal-app")!, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode, el = node.parentElement!;
      if (!node.textContent?.trim() || el.getBoundingClientRect().height === 0 || el.closest("[hidden],.sr-only,button:disabled,details:not([open]) > p")) continue;
      const style = getComputedStyle(el); if (style.visibility === "hidden") continue;
      const chain: Element[] = []; for (let e: Element | null = el; e; e = e.parentElement) chain.unshift(e);
      let bg = [255, 255, 255, 1]; for (const e of chain) bg = blend(rgba(getComputedStyle(e).backgroundColor), bg);
      const fg = blend(rgba(style.color), bg), l1 = lum(fg), l2 = lum(bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && parseFloat(style.fontWeight) >= 700);
      checked++; minimum = Math.min(minimum, ratio);
      if (ratio < (large ? 3 : 4.5)) failures.push({ text: node.textContent!.trim().slice(0, 70), ratio });
    }
    return { checked, minimum, failures };
  });
}

for (const state of ["connect", "profile", "missing", "preparing", "failed"] as const) {
  test(`visual states and themes: ${state}`, async ({ page }) => {
    const model = await open(page, state);
    const audits = [];
    for (const [theme, label, token] of [["warm", "Warm & Earthy", "40 20% 97%"], ["dark", "Dark & Bold", "0 0% 6%"], ["bright", "Clean & Bright", "0 0% 100%"], ["forest", "Forest & Deep", "150 15% 8%"]]) {
      await page.getByRole("button", { name: "Change theme", exact: true }).click();
      await page.getByRole("menuitemradio", { name: label }).click();
      // Inherited theme colors transition through nested controls; allow them to settle.
      await page.waitForTimeout(1000);
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background").trim())).toBe(token);
      await page.getByRole("heading", { name: titles[state], exact: true }).click();
      for (const [size, width, height] of [["desktop", 1440, 1000], ["mobile", 390, 844]] as const) {
        await page.setViewportSize({ width, height }); await page.evaluate(() => scrollTo(0, 0));
        const audit = await contrast(page); audits.push({ state, theme, size, ...audit });
        await capture(page, `${state}-${theme}-${size}`);
      }
    }
    writeFileSync(`${evidence}/${state}-contrast.json`, JSON.stringify(audits, null, 2));
    expect(audits.flatMap(a => a.failures.map(f => ({ theme: a.theme, ...f })))).toEqual([]);
    for (const width of [320, 640, 768, 900, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow at ${width}`).toBe(true);
      if (state === "profile") for (const day of await page.locator(".profile-day-grid button").all()) {
        const box = (await day.boundingBox())!; expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
      }
    }
    expect(await page.getByRole("main").count()).toBe(1);
    expect(await page.locator('[aria-current="step"]').count()).toBe(state === "connect" || state === "profile" ? 1 : 0);
    expect(await page.getByRole("progressbar").count()).toBe(0);
    expect(model.errors).toEqual([]);
  });
}

test("completes setup and opens the portal before sync and generation finish", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const model = await open(page, "connect");
  await page.getByRole("radio", { name: "Intervals.icu", exact: true }).check();
  await page.waitForTimeout(200);
  await page.getByRole("radio", { name: "Strava", exact: true }).check();
  await page.waitForTimeout(400);
  await capture(page, "selected-source-desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  await capture(page, "selected-source-mobile");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Connect Strava", exact: true }).click();
  await expect(page.getByRole("heading", { name: titles.profile })).toBeFocused();
  await expect(page.getByLabel("Display name")).toHaveValue("Alex Morgan");
  await page.getByLabel("Display name").fill("Alex Runner");
  await page.getByRole("button", { name: "Monday", exact: true }).click();
  await page.getByLabel("Preferred long run day").selectOption("MON");
  await page.getByRole("button", { name: "Sunday", exact: true }).click();
  await expect(page.getByRole("option", { name: "Sunday" })).toHaveCount(0);
  await page.getByRole("radio", { name: "Target pace", exact: true }).check();
  await page.getByRole("textbox", { name: "Target pace / km", exact: true }).fill("5:00");
  await expect(page.getByLabel("Equivalent time")).toHaveValue("1:45:30");
  model.saveError = true;
  await page.getByRole("button", { name: "Save & continue", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("We couldn't save your profile.");
  await expect(page.getByLabel("Display name")).toHaveValue("Alex Runner");
  model.saveError = false;
  await page.getByRole("button", { name: "Save & continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: titles.sync })).toBeVisible();
  await expect(page.getByText(/initial training import.*pending/)).toBeVisible();
  await expect(page.getByRole("main")).toBeFocused();
  await expect(page.getByRole("link", { name: "Weekly Plan", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Your setup" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open weekly plan" })).toHaveCount(0);
  expect(model.calls.some(c => c.method === "PUT")).toBe(true);
  expect(model.errors).toEqual([]);
});

test("retry recovers failed generation and announces readiness with reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  const model = await open(page, "failed");
  model.retryError = true;
  const retry = page.getByRole("button", { name: "Retry plan generation" });
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("We couldn’t restart your plan.");
  model.retryError = false;
  await retry.click();
  const status = page.getByRole("heading", { name: titles.preparing });
  await expect(status).toBeVisible();
  await expect(status).toBeFocused();
  await expect(page.getByRole("link", { name: "Profile", exact: true })).toBeVisible();

  model.state = "ready";
  await page.clock.fastForward(5100);
  await expect(page.getByRole("heading", { name: titles.ready, exact: true })).toBeVisible();
  await expect(page.getByText("Weekly plan available.", { exact: true })).toHaveAttribute("role", "status");
  await expect(page.getByRole("button", { name: "Open weekly plan" })).toHaveCount(0);
  expect(await page.locator(".weekly-plan").evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  expect(model.retryWeeks).toEqual([currentWeek, currentWeek]);
  expect(model.errors).toEqual([]);
});

test("a failed upcoming plan appears automatically on its selected week after rollover", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-10-18T23:59:30Z") });
  const model = await fixture(page, "failed");
  model.history = true;
  model.generationWeek = futureWeek;
  model.retryAvailable = false;
  model.automaticRecoveryUntil = "2026-10-19T22:00:00Z";
  const destination = `/portal?view=plan&week=${futureWeek}`;
  await page.goto(destination);
  await expect(page.getByRole("heading", { name: titles.failed })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry plan generation" })).toHaveCount(0);

  model.todayWeek = futureWeek;
  model.state = "ready";
  await page.clock.fastForward(61_000);
  await expect(page.getByRole("heading", { name: titles.ready, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Weekly Plan", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Previous week" })).toBeEnabled();
  await expect(page).toHaveURL(destination);
  await page.clock.fastForward(120_000);
  expect(model.screenWeeks).toEqual([futureWeek, futureWeek]);
  expect(model.retryWeeks).toEqual([]);
});

test("a manually retryable plan switches to preparation and readiness during automatic recovery", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install({ time: new Date("2026-10-12T10:00:00Z") });
  const model = await fixture(page, "failed");
  model.automaticRecoveryUntil = "2026-10-12T22:00:00Z";
  await page.goto("/portal");
  await expect(page.getByRole("button", { name: "Retry plan generation" })).toBeVisible();

  model.state = "preparing";
  await page.clock.fastForward(61_000);
  await expect(page.getByRole("heading", { name: titles.preparing })).toBeVisible();
  model.state = "ready";
  await page.clock.fastForward(5100);
  await expect(page.getByRole("heading", { name: titles.ready, exact: true })).toBeVisible();
  await expect(page.getByText("Weekly plan available.", { exact: true })).toHaveAttribute("role", "status");
  expect(model.screenWeeks).toEqual([null, null, null]);
  expect(model.retryWeeks).toEqual([]);
});

test("polling stops when automatic recovery fails even if manual retry stays available", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-10-12T10:00:00Z") });
  const model = await fixture(page, "failed");
  model.automaticRecoveryUntil = "2026-10-12T22:00:00Z";
  await page.goto("/portal");
  await expect(page.getByRole("button", { name: "Retry plan generation" })).toBeVisible();

  model.state = "preparing";
  await page.clock.fastForward(61_000);
  await expect(page.getByRole("heading", { name: titles.preparing })).toBeVisible();
  model.state = "failed";
  model.automaticRecoveryUntil = undefined;
  await page.clock.fastForward(5100);
  await expect(page.getByRole("heading", { name: titles.failed })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry plan generation" })).toBeVisible();
  await page.clock.fastForward(120_000);
  expect(model.screenWeeks).toEqual([null, null, null]);
  expect(model.retryWeeks).toEqual([]);
});

test("an expired recovery window stops polling through a read outage", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-10-12T21:59:30Z") });
  const model = await fixture(page, "failed");
  model.automaticRecoveryUntil = "2026-10-12T22:00:00Z";
  await page.goto("/portal");
  await expect(page.getByRole("heading", { name: titles.failed })).toBeVisible();

  model.screenError = 503;
  await page.clock.fastForward(61_000);
  await expect(page.getByRole("heading", { name: "We couldn’t load your weekly plan" })).toBeVisible();
  await page.clock.fastForward(120_000);
  expect(model.screenWeeks).toEqual([null, null]);
});

test("keeps historical navigation through preparation, completion, and rollover", async ({ page }) => {
  const model = await fixture(page, "preparing");
  model.history = true;
  await page.goto("/portal");
  await expect(page.getByRole("heading", { name: titles.preparing })).toBeVisible();
  const previous = page.getByRole("button", { name: "Previous week" });
  await previous.focus();
  await page.keyboard.press("Enter");
  const history = page.getByRole("heading", { name: "Historical easy run" });
  await expect(history).toBeVisible();

  model.state = "ready";
  model.todayWeek = futureWeek;
  const reads = model.screenWeeks.length;
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect.poll(() => model.screenWeeks.length).toBeGreaterThan(reads);
  await expect(history).toBeVisible();
  expect(model.screenWeeks.slice(1)).toEqual(expect.arrayContaining([historicalWeek]));
  expect(model.screenWeeks.slice(1).every(week => week === historicalWeek)).toBe(true);
  await page.getByRole("button", { name: "This week", exact: true }).click();
  await expect(page.getByRole("heading", { name: titles.ready, exact: true })).toBeVisible();
  expect(model.screenWeeks.at(-1)).toBeNull();
});

test("distinguishes missing, historical, future, network, and generation failures", async ({ page }) => {
  await page.clock.install();
  const model = await fixture(page, "missing");
  model.history = true;
  await page.goto("/portal");
  await expect(page.getByRole("heading", { name: titles.missing })).toBeVisible();
  await expect(page.getByText(/syncing|being prepared/i)).toHaveCount(0);
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page.getByRole("heading", { name: "Historical easy run" })).toBeVisible();
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(page.getByRole("heading", { name: titles.missing })).toBeVisible();
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(page.getByRole("heading", { name: "No plan yet" })).toBeVisible();

  model.screenError = "network";
  await page.goto("/portal?view=plan&week=2026-09-28");
  const error = page.getByRole("heading", { name: "We couldn’t load your weekly plan" });
  await expect(error).toBeVisible();
  model.screenError = 503;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(error).toBeVisible();
  model.screenError = null;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "No plan for this week" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry plan generation" })).toHaveCount(0);

  model.state = "failed";
  model.retryAvailable = false;
  await page.getByRole("button", { name: "This week", exact: true }).click();
  await expect(page.getByRole("heading", { name: titles.failed })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry plan generation" })).toHaveCount(0);
  await page.getByRole("link", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Connect your data" })).toBeVisible();
});

for (const tab of ["progress", "profile"] as const) {
  test(`plan completion preserves the ${tab} destination`, async ({ page }) => {
    await page.clock.install();
    const model = await fixture(page, "preparing");
    await page.goto(`/portal?view=${tab}`);
    const navigation = page.getByRole("navigation", { name: "Main navigation" });
    const destination = navigation.getByRole("link", { name: tab === "progress" ? "Progress" : "Profile", exact: true });
    await expect(destination).toHaveAttribute("aria-current", "page");
    if (tab === "profile") await expect(page.getByLabel("Display name")).toHaveValue("Alex Morgan");
    else await expect(page.getByText("8 completed weeks")).toBeVisible();
    model.state = "ready";
    await page.clock.fastForward(35000);
    await expect(destination).toHaveAttribute("aria-current", "page");
    await expect(page).toHaveURL(new RegExp(`view=${tab}$`));
    expect(model.screenWeeks).toEqual([]);
    await navigation.getByRole("link", { name: "Weekly Plan" }).click();
    await expect(page.getByRole("heading", { name: titles.ready, exact: true })).toBeVisible();
  });
}

test("a missing current plan appears automatically without implying active generation", async ({ page }) => {
  await page.clock.install();
  const model = await open(page, "missing");
  expect(model.screenWeeks).toEqual([null]);
  model.state = "ready";
  await page.clock.fastForward(31000);
  await expect(page.getByRole("heading", { name: titles.ready, exact: true })).toBeVisible();
  await page.clock.fastForward(35000);
  expect(model.screenWeeks).toEqual([null, null]);
  expect(model.calls.filter(call => call.path.endsWith("/bootstrap"))).toHaveLength(1);
});

test("onboarding draft exit guard and keyboard access", async ({ page }) => {
  const model = await open(page, "profile");
  const exitDialog = page.getByRole("alertdialog");
  await page.getByLabel("Display name").fill("Unsaved runner");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(exitDialog).toBeVisible();
  await page.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(exitDialog).toBeHidden();
  await expect(page.getByLabel("Display name")).toHaveValue("Unsaved runner");
  await page.getByRole("link", { name: "Running Coach home" }).click();
  await expect(exitDialog.getByRole("button", { name: "Keep editing", exact: true })).toBeFocused();
  await exitDialog.evaluate((dialog) => Promise.all(dialog.getAnimations().map((animation) => animation.finished)));
  await page.keyboard.press("Escape");
  await expect(exitDialog).toBeHidden();
  await page.getByRole("button", { name: /Race date:/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Race date:/ })).toBeFocused();
  await page.getByLabel("Display name").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("combobox", { name: "Training goal" })).toBeFocused();
  expect(model.errors).toEqual([]);
});

test("race date can be changed with the calendar keyboard controls", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-12T12:00:00"));
  const model = await open(page, "profile");
  const trigger = page.getByRole("button", { name: /Race date:/ });

  await trigger.click();
  const calendar = page.getByRole("grid");
  await expect(calendar).toBeVisible();
  await expect(calendar.getByRole("button", { name: /October 12/ })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(calendar.getByRole("button", { name: /October 13/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAccessibleName("Race date: October 13th, 2026");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(model.errors).toEqual([]);
});

test("initial ready bootstrap opens the weekly plan and allows portal navigation", async ({ page }) => {
  const model = await fixture(page, "ready");
  await page.goto("/portal");
  await expect(page.getByRole("region", { name: "Today's session" }).getByRole("heading", { name: "Easy run", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open weekly plan" })).toHaveCount(0);
  await page.getByRole("tab", { name: /Monday.*Easy run/ }).focus();
  await page.getByRole("link", { name: "Connect", exact: true }).click();
  await expect(page).toHaveURL(/view=connect/);
  await expect(page.getByRole("heading", { name: "Connect your data" })).toBeVisible();
  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await expect(page.getByLabel("Display name")).toHaveValue("Alex Morgan");
  await page.getByLabel("Display name").fill("Unsaved runner");
  await page.getByRole("link", { name: "Weekly Plan" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.getByLabel("Display name")).toHaveValue("Unsaved runner");
  expect(model.errors).toEqual([]);
});

test("provider authorization polling and failed authorization recovery", async ({ page }) => {
  const model = await fixture(page, "connect");
  model.providerStatus = "AUTH_FAILED";
  model.oauth = true;
  await page.goto("/portal");
  const provider = page.getByRole("region", { name: "Intervals.icu", exact: true });
  await expect(provider.getByText("Needs retry", { exact: true })).toBeVisible();
  // Observe the real component's popup request without opening a live provider.
  await page.evaluate(() => {
    (window as Window & { oauthRequest?: unknown; }).oauthRequest = null;
    window.open = (...args) => { (window as Window & { oauthRequest?: unknown; }).oauthRequest = args; return {} as Window; };
  });
  await page.getByRole("radio", { name: "Intervals.icu", exact: true }).check();
  await page.getByRole("button", { name: "Reconnect Intervals.icu", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as Window & { oauthRequest?: unknown; }).oauthRequest)).toEqual(["https://provider.example.test/authorize", "_blank", "noopener,noreferrer"]);
  model.providerStatus = "PENDING_AUTHORIZATION";
  await expect(provider.getByText("Waiting", { exact: true })).toBeVisible({ timeout: 5000 });
  model.providerStatus = "CONNECTED"; model.connected = true; model.state = "profile";
  await expect(page.getByRole("heading", { name: titles.profile })).toBeVisible({ timeout: 6000 });
  expect(model.errors).toEqual([]);
});

test("profile, provider and initial bootstrap errors remain recoverable", async ({ page }) => {
  const model = await fixture(page, "profile");
  model.bootstrapError = true;
  await page.goto("/portal");
  await expect(page.getByRole("heading", { name: "We couldn't open your portal" })).toBeVisible();
  model.bootstrapError = false; model.profileError = true;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("heading", { name: "We couldn't load your profile" })).toBeVisible({ timeout: 15000 });
  model.profileError = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByLabel("Display name")).toHaveValue("Alex Morgan");
  // Reload resumes the source step when the backend asks for reconnection.
  model.state = "connect"; model.connected = false; model.providerError = true;
  await page.reload();
  const checkStrava = page.getByRole("region", { name: "Strava", exact: true })
    .getByRole("button", { name: "Check again", exact: true });
  await expect(checkStrava).toBeEnabled({ timeout: 15000 });
  await expect(page.getByText("Status unavailable")).toHaveCount(2);
  model.providerError = false;
  await checkStrava.click();
  await expect(page.getByText("Status unavailable")).toHaveCount(1);
  expect(model.errors).toEqual([]);
});


test("source selection has one action, native keyboard control and reduced-motion continuity", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const model = await open(page, "connect");
  const action = page.getByRole("button", { name: "Connect a source", exact: true });
  await expect(action).toBeDisabled();
  const strava = page.getByRole("radio", { name: "Strava", exact: true });
  await strava.focus();
  await page.keyboard.press("Space");
  await expect(strava).toBeChecked();
  await expect(page.getByRole("button", { name: "Connect Strava", exact: true })).toBeEnabled();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("radio", { name: "Intervals.icu", exact: true })).toBeChecked();
  await expect(page.locator(".onboarding-source-selection")).toHaveCount(1);
  await expect(page.locator(".onboarding-source-selection")).toHaveCSS("transform", "none");
  await page.getByText("What’s shared?", { exact: true }).click();
  await expect(page.getByText("Strava shares runs", { exact: false })).toBeVisible();
  model.connectError = true;
  await page.getByRole("button", { name: "Connect Intervals.icu", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("We couldn't connect this source. Try again.");
  await expect(page.getByRole("radio", { name: "Intervals.icu", exact: true })).toBeChecked();
  model.connectError = false;
  await page.getByRole("button", { name: "Connect Intervals.icu", exact: true }).click();
  await expect(page.getByRole("heading", { name: titles.profile })).toBeFocused();
  await expect(page.locator("[inert]")).toHaveCount(0);
  expect(model.calls.filter(c => c.method === "POST" && c.path.includes("integrations"))).toHaveLength(2);
  expect(model.errors).toEqual([]);
});
