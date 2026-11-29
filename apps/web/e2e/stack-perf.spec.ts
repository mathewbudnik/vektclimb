import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { board } from './fixtures/league';

// DIVISIONS on a slow phone: 4x CPU throttle at 390x844. Opening the stack must not block the main
// thread for long, and the fan-open and a floor change must hold the frame rate.
test.skip(({ viewport }) => (viewport?.width ?? 0) >= 640, 'phone measurement');

const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const ME = { id: 'me', displayName: 'Mat', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };

/** Serves everything, but holds the gym back until `release` so the stack mounts on a settled page. */
async function serve(page: Page) {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/api/gyms/sst', async (r) => {
    await held;
    await r.fulfill({ contentType: 'application/json', body: fixture });
  });
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
  await page.route('**/api/gyms/sst/league**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(board({ floor: 5, me: { floor: 5, maxFloor: 5, rank: 6 } })) }));
  await page.route('**/api/me?gym=*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(ME) }));
  return release;
}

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
        (window as unknown as { __go?: number }).__go = 1;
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

test('@perf Divisions opens and animates smoothly on a throttled phone', async ({ page }) => {
  const release = await serve(page);
  await page.goto('/stack');
  await expect(page.getByText('Drawing the floors.')).toBeVisible();
  await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const opening = sample(page, 1600);
  await page.waitForFunction(() => (window as unknown as { __go?: number }).__go === 1);
  release();
  const open = report('open', await opening);
  await expect(page.locator('[data-plane]')).toHaveCount(9);
  await page.waitForTimeout(800);
  const changing = sample(page, 900);
  await page.waitForFunction(() => (window as unknown as { __go?: number }).__go === 1);
  await page.locator('[data-floor-pick="8"]').click();
  const change = report('change', await changing);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(open.maxLong).toBeLessThanOrEqual(50);
  expect(change.maxLong).toBeLessThanOrEqual(50);
  expect(change.fps).toBeGreaterThanOrEqual(55);
});
