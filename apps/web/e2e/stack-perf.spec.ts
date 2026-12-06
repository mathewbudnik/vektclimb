import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { board } from './fixtures/league';

// DIVISIONS on a slow phone: 4x CPU throttle at 390x844. Phones have no stack: the header crest opens the
// All divisions sheet, and picking a division loads its board. Opening the sheet and changing division must
// not block the main thread for long, and must hold the frame rate.
test.skip(({ viewport }) => (viewport?.width ?? 0) >= 640, 'phone measurement');

const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const ME = { id: 'me', displayName: 'Mat', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };

async function serve(page: Page) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
  await page.route('**/api/gyms/sst/league**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(board({ floor: Number(new URL(r.request().url()).searchParams.get('floor') ?? 5), me: { floor: 5, maxFloor: 5, rank: 6 } })) }));
  await page.route('**/api/me?gym=*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(ME) }));
}

type Go = { __go?: number };

/** Long tasks and frame gaps over `ms`, sampled in the page. */
const sample = (page: Page, ms: number) =>
  page.evaluate(
    (ms) =>
      new Promise<{ longTasks: number[]; frames: number[] }>((resolve) => {
        const longTasks: number[] = [];
        const po = new PerformanceObserver((l) => l.getEntries().forEach((e) => longTasks.push(Math.round(e.duration))));
        po.observe({ type: 'longtask', buffered: false });
        const frames: number[] = [];
        const t0 = performance.now();
        let last = t0;
        const tick = (t: number) => {
          frames.push(t - last);
          last = t;
          if (t - t0 < ms) requestAnimationFrame(tick);
          else {
            po.disconnect();
            resolve({ longTasks, frames: frames.slice(1) });
          }
        };
        requestAnimationFrame(tick);
        (window as unknown as Go).__go = 1;
      }),
    ms,
  );

const report = (label: string, s: { longTasks: number[]; frames: number[] }) => {
  const span = s.frames.reduce((a, b) => a + b, 0);
  const fps = (s.frames.length / span) * 1000;
  const worst = Math.max(...s.frames);
  const dropped = s.frames.filter((f) => f > 25).length;
  console.log(`${label}: long tasks ${JSON.stringify(s.longTasks)} (max ${Math.max(0, ...s.longTasks)} ms), ${fps.toFixed(1)} fps, worst frame ${worst.toFixed(0)} ms, ${dropped}/${s.frames.length} frames over 25 ms`);
  return { fps, maxLong: Math.max(0, ...s.longTasks) };
};

/** Samples `ms` from the next frame, running `act` once the sampler has started. */
async function measure(page: Page, ms: number, act: () => Promise<void>) {
  // Clear the flag first, so the wait below can't see the last sample's.
  await page.evaluate(() => ((window as unknown as Go).__go = 0));
  const sampling = sample(page, ms);
  await page.waitForFunction(() => (window as unknown as Go).__go === 1);
  await act();
  return sampling;
}

test('@perf Divisions opens and animates smoothly on a throttled phone', async ({ page }) => {
  const gymLoaded = page.waitForResponse('**/api/gyms/sst');
  await serve(page);
  await page.goto('/stack');
  await gymLoaded;
  await expect(page.locator('[data-divisions-open]')).toBeVisible();
  await expect(page.locator('figure')).toHaveCount(0);
  await page.waitForTimeout(800);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const open = report('open', await measure(page, 1600, () => page.locator('[data-divisions-open]').click()));
  await expect(page.locator('[data-division-row]')).toHaveCount(9);
  await page.waitForTimeout(800);
  // 2 s covers the sheet closing and the new division's board landing.
  const change = report('change', await measure(page, 2000, () => page.locator('[data-division-row="8"]').click()));
  await expect(page.getByRole('heading', { name: 'Alphane League', exact: true })).toBeVisible();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(open.maxLong).toBeLessThanOrEqual(50);
  expect(open.fps).toBeGreaterThanOrEqual(55);
  expect(change.maxLong).toBeLessThanOrEqual(50);
  expect(change.fps).toBeGreaterThanOrEqual(55);
});
