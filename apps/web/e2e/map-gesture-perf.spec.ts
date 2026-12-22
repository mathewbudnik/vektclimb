import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// The map under a finger on a slow phone: 4x CPU throttle at 390x844. A one-finger pan, a pinch that
// twists a little (as real pinches do) and a fling must hold the frame rate, and letting go must not
// block the main thread for long.
test.skip(({ viewport }) => (viewport?.width ?? 0) >= 640, 'phone measurement');

const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');

async function serve(page: Page) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
}

type Sample = { longTasks: number[]; frames: number[] };

/** Starts sampling frame gaps and long tasks in the page; resolves after `ms`. */
const sample = (page: Page, ms: number) =>
  page.evaluate(
    (ms) =>
      new Promise<Sample>((resolve) => {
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
      }),
    ms,
  );

const report = (label: string, s: Sample) => {
  const span = s.frames.reduce((a, b) => a + b, 0);
  const fps = (s.frames.length / span) * 1000;
  const worst = Math.max(...s.frames);
  const dropped = s.frames.filter((f) => f > 25).length;
  console.log(`${label}: ${fps.toFixed(1)} fps, worst frame ${worst.toFixed(0)} ms, ${dropped}/${s.frames.length} frames over 25 ms, long tasks ${JSON.stringify(s.longTasks)}`);
  return { fps, worst, maxLong: Math.max(0, ...s.longTasks) };
};

type P = { x: number; y: number };
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', pts: P[]) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: p.x, y: p.y, id })) });

/** Moves fingers along `path(t)` for `steps` frames-worth of events, 16 ms apart. */
async function gesture(page: Page, cdp: CDPSession, steps: number, path: (t: number) => P[]) {
  await touch(cdp, 'touchStart', path(0));
  for (let i = 1; i <= steps; i++) {
    await touch(cdp, 'touchMove', path(i / steps));
    await page.waitForTimeout(16);
  }
  await touch(cdp, 'touchEnd', []);
}

/** Pan, pinch, pan zoomed and fling on the map at `path`, each held to 55 fps with no long task over 60 ms. */
async function panPinchFling(page: Page, path: string, still?: string) {
  await serve(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await page.goto(path);
  await expect(page.locator('[data-map-viewport] [data-fk]').first()).toBeAttached();
  await page.waitForTimeout(1200);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  const run = async (label: string, ms: number, act: () => Promise<void>) => {
    const s = sample(page, ms);
    await act();
    return report(label, await s);
  };

  const pan = await run('pan', 1800, () => gesture(page, cdp, 40, (t) => [{ x: 120 + 160 * t, y: 300 + 120 * t }]));
  await page.waitForTimeout(600);
  // A real pinch twists a few degrees: two fingers spread apart while the line between them turns ~6°.
  const pinch = await run('pinch', 1800, () =>
    gesture(page, cdp, 40, (t) => {
      const r = 60 + 70 * t;
      const a = 0.1 * t;
      return [
        { x: 195 - r * Math.cos(a), y: 380 - r * Math.sin(a) },
        { x: 195 + r * Math.cos(a), y: 380 + r * Math.sin(a) },
      ];
    }),
  );
  await page.waitForTimeout(600);
  const pan2 = await run('pan zoomed', 1800, () => gesture(page, cdp, 40, (t) => [{ x: 300 - 200 * t, y: 250 + 80 * t }]));

  await page.waitForTimeout(600);
  // A quick flick: the map glides on after the finger lifts.
  const fling = await run('fling', 1800, () => gesture(page, cdp, 8, (t) => [{ x: 120 + 180 * t, y: 420 - 60 * t }]));

  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log(JSON.stringify({ pan, pinch, pan2, fling }));
  await page.waitForTimeout(800);
  if (still && process.env.SHOTS) await page.screenshot({ path: still });
  // Phones run at 60 fps or better; no long task while a finger is on the map or right after it lifts.
  for (const r of [pan, pinch, pan2, fling]) {
    expect(r.fps).toBeGreaterThan(55);
    expect(r.maxLong).toBeLessThan(60);
  }
}

/** A quarter-circle two-finger twist on the map at `path`, held to 52 fps with no long task over 100 ms. */
async function twistQuarter(page: Page, path: string) {
  await serve(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await page.goto(path);
  await expect(page.locator('[data-map-viewport] [data-fk]').first()).toBeAttached();
  await page.waitForTimeout(1200);
  const vp = page.locator('[data-map-viewport]');
  const from = await vp.getAttribute('data-angle');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  // Two fingers 140 px apart turn a quarter circle about the middle of the map.
  const s = sample(page, 2200);
  await gesture(page, cdp, 60, (t) => {
    const a = (Math.PI / 2) * t;
    return [
      { x: 195 - 70 * Math.cos(a), y: 420 - 70 * Math.sin(a) },
      { x: 195 + 70 * Math.cos(a), y: 420 + 70 * Math.sin(a) },
    ];
  });
  const twist = report('twist', await s);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await expect(vp).not.toHaveAttribute('data-angle', from!);
  expect(twist.fps).toBeGreaterThan(52);
  expect(twist.maxLong).toBeLessThan(100);
}

test('@perf the map pans, pinches and settles smoothly on a throttled phone', async ({ page }) => {
  test.setTimeout(90_000);
  await panPinchFling(page, '/', 'docs/screenshots/map-polish/gestures-after-pinch-and-fling-390.png');
});

test('@perf a two-finger twist turns the map smoothly on a throttled phone', async ({ page }) => {
  test.setTimeout(90_000);
  await twistQuarter(page, '/?view=individual');
});

// The switch on: the map-first map draws its own floor under the walls (map/HybridFloor.tsx), redrawn on every frame of
// a turn. The same budgets hold there.
test('@perf the map-first map pans, pinches and settles smoothly on a throttled phone', async ({ page }) => {
  test.setTimeout(90_000);
  await panPinchFling(page, '/?mapfirst=1');
});

test('@perf a two-finger twist turns the map-first map smoothly on a throttled phone', async ({ page }) => {
  test.setTimeout(90_000);
  await twistQuarter(page, '/?mapfirst=1');
});
