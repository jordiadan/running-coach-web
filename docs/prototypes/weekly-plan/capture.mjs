import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const output = resolve(process.argv[2] ?? '.design-experiment/weekly-plan/captures');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const base = new URL('./index.html', import.meta.url);
const errors = [];

async function verify(width, height, device) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 600, reducedMotion: 'reduce' });
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(base.href);
    const heading = name => page.getByRole('heading', { name, exact: true });
    const tab = day => page.getByRole('tab', { name: new RegExp(day) });
    const button = name => page.getByRole('button', { name, exact: true });
    const choose = day => width < 600 ? tab(day).tap() : tab(day).click();
    const workout = page.locator('#workout');
    await heading('Easy run + strides').waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert(await page.locator('.canonical').first().evaluate(element => element.getBoundingClientRect().bottom < innerHeight));
    assert.match(await page.locator('#week-progress').innerText(), /2 of 6 workouts complete.*1 unconfirmed · 3 still scheduled/s);
    assert.equal(await tab('Friday').getAttribute('aria-current'), 'date');
    assert.match(await tab('Monday').innerText(), /Completed.*Execution 94\/100.*Intensity higher than planned.*Planned.*42 min.*Recorded.*43.2 min/s);
    assert.match(await tab('Tuesday').innerText(), /Marked complete/);
    assert.match(await tab('Wednesday').innerText(), /Key.*Completion unconfirmed/s);
    assert.match(await tab('Thursday').innerText(), /Scheduled rest/);
    assert.match(await tab('Sunday').innerText(), /Key.*Upcoming.*85 min/s);
    const tracks = await tab('Monday').locator('.duration-track').evaluateAll(elements => elements.map(element => {
      const { x, width } = element.getBoundingClientRect();
      return { x, width, fill: element.firstElementChild.getBoundingClientRect().width };
    }));
    assert.equal(tracks[0].x, tracks[1].x);
    assert.equal(tracks[0].width, tracks[1].width);
    assert(tracks[1].fill > tracks[0].fill && tracks[0].fill > 0, `${width}: ${JSON.stringify(tracks)}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width} overflows`);
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    const minTarget = await page.getByRole('tab').evaluateAll(nodes => Math.min(...nodes.map(node => node.offsetHeight)));
    assert(minTarget >= 44, `${width}: date target ${minTarget}px`);
    if (device) await page.screenshot({ path: `${output}/${device}-today.png` });

    if (width <= 860) {
      await page.getByRole('link', { name: 'See week' }).click();
      assert.equal(await page.locator(':focus').textContent(), 'The week');
      if (device) await page.screenshot({ path: `${output}/${device}-week.png` });
    }
    await choose('Monday');
    await heading('Easy aerobic run').waitFor();
    assert.equal(await tab('Friday').getAttribute('aria-current'), 'date');
    assert.equal(await tab('Monday').getAttribute('aria-selected'), 'true');
    assert.match(await workout.innerText(), /Recorded result.*8.4 km · Strava.*1.2 min over plan.*94\/100.*Higher than planned.*Original prescription.*Easy miles before Wednesday’s speed work/s);
    if (device) await page.screenshot({ path: `${output}/${device}-result.png` });

    await tab('Monday').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await tab('Tuesday').getAttribute('aria-selected'), 'true');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator(':focus').textContent(), 'Threshold intervals');
    assert.equal(await workout.locator('.canonical').textContent(),
      'Warm up: 15 min easy.\nMain set: 4 × 6 min at threshold, with 90 sec easy between reps.\nCool down: jog easy to 55 min total.');
    await tab('Wednesday').focus();
    await page.keyboard.press('End');
    assert.equal(await tab('Sunday').getAttribute('aria-selected'), 'true');
    await button('Today').click();
    const next = workout.getByRole('button', { name: /Up next · Saturday/ });
    await next.click();
    await heading('Hips and ankles').waitFor();
    await workout.getByRole('button', { name: /Following session · Sunday/ }).click();
    await heading('Long aerobic run').waitFor();
    await button('Today').click();
    await button('Mark as complete').click();
    assert.equal(await button('Undo completion').evaluate(element => element === document.activeElement), true);
    assert.match(await page.locator('#week-progress').innerText(), /3 of 6 workouts complete.*2 still scheduled/s);
    await button('Undo completion').click();
    assert.match(await page.locator('#week-progress').innerText(), /2 of 6 workouts complete.*3 still scheduled/s);

    if (device === 'mobile') {
      for (const [scenario, day, expected] of [
        ['recorded', 'MON', /Recorded · completion unconfirmed/],
        ['insufficient', 'MON', /Not enough activity data/],
        ['missing', 'SAT', /No session available/],
        ['empty', 'MON', /No plan available/],
        ['unavailable', 'MON', /Couldn.t load the week/],
      ]) {
        const url = new URL(base);
        url.search = new URLSearchParams({ scenario, day });
        await page.goto(url.href);
        await workout.getByText(expected).first().waitFor();
        assert.equal(await page.getByText('94/100', { exact: true }).count(), 0);
      }
      await page.getByRole('link', { name: 'Try again' }).click();
      await heading('Easy run + strides').waitFor();
    }
  } finally {
    await page.close();
  }
}

try {
  for (const [width, height, device] of [
    [320, 760], [390, 844, 'mobile'], [768, 900], [861, 850], [1024, 850], [1440, 900, 'desktop'],
  ]) {
    await verify(width, height, device);
  }
  const animated = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  try {
    await animated.goto(base.href);
    const motionNames = await animated.getByRole('tab', { name: /Monday/ }).evaluate(tab => {
      tab.click();
      return document.getAnimations().map(animation => animation.effect.target.className);
    });
    assert(motionNames.includes('day-guide'));
    assert(motionNames.includes('workout-interior is-changing'));
  } finally {
    await animated.close();
  }
  assert.deepEqual(errors, []);
  console.log(`Course Trace checked at six widths. Captures in ${output}`);
} finally {
  await browser.close();
}
