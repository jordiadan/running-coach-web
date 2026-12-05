import assert from 'node:assert/strict';
import { mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const output = resolve(process.argv[2] ?? '.design-experiment/three-directions/captures');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const base = new URL('./index.html', import.meta.url);
const viewports = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const concepts = ['briefing', 'measures', 'session'];
const failures = [];

try {
  for (const concept of concepts) {
    for (const [device, viewport] of Object.entries(viewports)) {
      const context = await browser.newContext({ viewport, recordVideo: { dir: output, size: viewport } });
      const page = await context.newPage();
      page.setDefaultTimeout(4500);
      page.on('pageerror', error => failures.push(error.message));
      const url = new URL(base);
      url.searchParams.set('concept', concept);
      const key = `${concept}-${device}`;
      try {
        await page.goto(url.href);
        await page.getByRole('heading', { name: 'Easy run + strides', exact: true }).waitFor();
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: `${output}/${key}-today.png` });
        await page.waitForTimeout(900);
        await page.getByRole('tab', { name: /Monday/ }).click();
        await page.getByRole('heading', { name: 'Easy aerobic run', exact: true }).waitFor();
        await page.locator('#workout').scrollIntoViewIfNeeded();
        await page.waitForTimeout(350);
        await page.screenshot({ path: `${output}/${key}-result.png`, ...(device === 'desktop' ? { fullPage: true } : {}) });
        await page.waitForTimeout(1400);
        for (const day of ['Tuesday', 'Wednesday', 'Thursday', 'Sunday']) {
          await page.getByRole('tab', { name: new RegExp(day) }).click();
          await page.waitForTimeout(device === 'mobile' ? 1000 : 780);
        }
        await page.getByRole('button', { name: 'Return to today' }).click();
        await page.getByRole('button', { name: 'Mark as complete', exact: true }).click();
        await page.getByRole('button', { name: 'Undo completion' }).waitFor();
        await page.waitForTimeout(950);
        await page.getByRole('button', { name: 'Undo completion' }).click();
        await page.getByRole('button', { name: 'Mark as complete', exact: true }).waitFor();
        await page.waitForTimeout(650);
      } finally {
        const video = page.video();
        await context.close();
        const original = await video.path();
        await video.saveAs(`${output}/${key}.webm`);
        await rm(original);
      }
    }

    for (const width of [320, 390, 768, 1024, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(4500);
      page.on('pageerror', error => failures.push(error.message));
      try {
        const url = new URL(base);
        url.searchParams.set('concept', concept);
        await page.goto(url.href);
        const today = page.getByRole('tab', { name: /Friday.*Today/ });
        await today.focus();
        await page.keyboard.press('Home');
        assert.equal(await page.getByRole('tab', { name: /Monday/ }).getAttribute('aria-selected'), 'true');
        assert.equal(await today.getAttribute('aria-selected'), 'false');
        assert.equal(await page.locator('#workout').getByText('94', { exact: true }).count(), 1);
        for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'End']) await page.keyboard.press(key);
        assert.equal(await page.getByRole('tab', { name: /Sunday/ }).getAttribute('aria-selected'), 'true');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${concept}/${width} overflows`);
        assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
        const minTarget = await page.getByRole('tab').evaluateAll(tabs => Math.min(...tabs.map(tab => Math.min(tab.offsetWidth, tab.offsetHeight))));
        assert(minTarget >= 44, `${concept}/${width} date target ${minTarget}px`);
        if (width === 390) {
          for (const [scenario, text] of [
            ['recorded', /Activity recorded/], ['insufficient', /Not enough activity data/],
            ['missing', /No session available/], ['empty', /No plan available/],
            ['unavailable', /Couldn.t load the week/],
          ]) {
            url.searchParams.set('scenario', scenario);
            url.searchParams.set('day', scenario === 'missing' ? 'SAT' : 'MON');
            await page.goto(url.href);
            await page.locator('#workout').getByText(text).first().waitFor();
            assert.equal(await page.locator('#workout').getByText('94', { exact: true }).count(), 0);
          }
        }
      } finally {
        await context.close();
      }
    }
  }
  assert.deepEqual(failures, []);
  console.log(`Captured and checked all ${concepts.length} concepts in ${output}`);
} finally {
  await browser.close();
}
