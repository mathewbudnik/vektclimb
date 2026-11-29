/**
 * Navigation speed check: a phone (390×844, 4× CPU throttle, ~6 Mbps / 150 ms) loads the map, then taps
 * through Divisions, Crew, You and back to Map twice (cold, then warm). The API is mocked from the e2e
 * fixtures with a 450 ms delay, so runs are repeatable and offline.
 *
 *   npm run build -w apps/web
 *   npx tsx tools/nav-perf.ts [--dist apps/web/dist] [--runs 5] [--api-delay 450] [--json out.json]
 *
 * It serves `--dist` with `vite preview` on a free port and reports medians over the runs.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { board } from '../apps/web/e2e/fixtures/league';
import { CREW, ME, blendLayers, gymEvents, gymFixture } from '../apps/web/e2e/crew.fixture';
import { PROGRESS } from '../apps/web/e2e/profile.fixture';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1]! : fallback;
};
const DIST = resolve(arg('dist', 'apps/web/dist'));
const RUNS = Number(arg('runs', '5'));
const JSON_OUT = arg('json', '');
const API_DELAY = Number(arg('api-delay', '450')); // the live API's time to first byte is ~200–650 ms (2026-11-28)

const TABS = [
  { label: 'Divisions', title: 'Divisions', marker: 'Kai' },
  { label: 'Crew', title: 'Crew', marker: 'Low Tide' },
  { label: 'You', title: 'You', marker: 'Sunday Drive' },
  { label: 'Map', title: 'Silver Street', marker: null },
] as const;

const freePort = () =>
  new Promise<number>((done) => {
    const s = createServer();
    s.listen(0, () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => done(port));
    });
  });

async function startPreview(port: number) {
  const proc = spawn('npx', ['vite', 'preview', '--outDir', DIST, '--port', String(port), '--strictPort'], { cwd: resolve('apps/web'), stdio: 'pipe' });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://localhost:${port}/`)).ok) return proc;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  proc.kill();
  throw new Error('vite preview did not start');
}

const delay = () => new Promise((r) => setTimeout(r, API_DELAY));
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function mockApi(page: Page) {
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
  await page.route('**/api/**', async (r) => {
    const url = new URL(r.request().url());
    const p = url.pathname;
    await delay();
    if (p === '/api/me' || p === '/api/me/') return r.fulfill(json({ ...ME, crewId: 'crew1' }));
    if (p === '/api/me/profile') return r.fulfill(json(PROGRESS));
    if (p === '/api/gyms/sst') return r.fulfill({ contentType: 'application/json', body: gymFixture });
    if (p === '/api/gyms/sst/state') return r.fulfill(json({ layers: blendLayers(), asOf: Date.now() }));
    if (p === '/api/gyms/sst/league') return r.fulfill(json(board()));
    if (p.startsWith('/api/crews/mine')) return r.fulfill(json(CREW));
    if (p.startsWith('/api/replay')) return r.fulfill(json({ events: gymEvents() }));
    return r.fulfill(json({ error: 'not_mocked' }, 404));
  });
}

/** Long tasks and frame gaps, collected in the page from the first script on. */
const INSTRUMENT = () => {
  const w = window as unknown as { __lt: { start: number; dur: number }[]; __mark: number };
  w.__lt = [];
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) w.__lt.push({ start: e.startTime, dur: e.duration });
  }).observe({ type: 'longtask', buffered: true });
  // When the map's walls are first in the DOM (drawn, before the load-in animation runs).
  const m = window as unknown as { __wallsAt?: number };
  const mo = new MutationObserver(() => {
    if (document.querySelector('[data-layer="base"] [data-walls] [data-wall-id]')) {
      m.__wallsAt = performance.now();
      mo.disconnect();
    }
  });
  mo.observe(document, { childList: true, subtree: true });
};

type Phase = { ms: number; tabMs?: number; firstFrameMs?: number; blankFrames?: number; longTasks: number; longTaskMs: number; worstTask: number };

async function longTasksSince(page: Page, since: number) {
  const lt = await page.evaluate((t) => (window as unknown as { __lt: { start: number; dur: number }[] }).__lt.filter((e) => e.start >= t), since);
  return { longTasks: lt.length, longTaskMs: Math.round(lt.reduce((a, e) => a + e.dur, 0)), worstTask: Math.round(Math.max(0, ...lt.map((e) => e.dur))) };
}

const mapReady = () => {
  const walls = document.querySelector('[data-layer="base"] [data-walls]');
  return !!walls && !!walls.querySelector('[data-wall-id]') && !document.querySelector('[data-loadin]') && !/visibility/.test(walls.getAttribute('style') ?? '');
};

async function switchTab(page: Page, tab: (typeof TABS)[number]): Promise<Phase> {
  const t0 = await page.evaluate(() => performance.now());
  // Every frame from the tap: when the tab lights up, when the new screen's title paints, when its data
  // is in, and how many frames showed an empty main (no screen title at all).
  const probe = page.evaluate(
    ({ title, label, marker, t0 }) =>
      new Promise<{ tab: number; first: number; done: number; blank: number }>((done) => {
        let tabAt = 0;
        let first = 0;
        let blank = 0;
        const check = () => {
          const now = performance.now();
          const link = [...document.querySelectorAll('nav[aria-label="Main"] a')].find((a) => a.textContent?.trim() === label);
          if (!tabAt && link?.getAttribute('aria-current') === 'page') tabAt = now;
          const h1 = document.querySelector('main h1')?.textContent?.trim();
          if (!h1) blank++;
          if (!first && h1 === title) first = now;
          const ready = marker
            ? (document.querySelector('main')?.textContent ?? '').includes(marker)
            : !!first &&
              (() => {
                const walls = document.querySelector('[data-layer="base"] [data-walls]');
                return !!walls?.querySelector('[data-wall-id]') && !/visibility/.test(walls.getAttribute('style') ?? '');
              })();
          if (first && ready) return done({ tab: tabAt - t0, first: first - t0, done: now - t0, blank });
          if (now - t0 > 20000) return done({ tab: -1, first: first ? first - t0 : -1, done: -1, blank });
          requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      }),
    { title: tab.title, label: tab.label, marker: tab.marker, t0 },
  );
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: tab.label, exact: true }).tap();
  const r = await probe;
  return { ms: Math.round(r.done), tabMs: Math.round(r.tab), firstFrameMs: Math.round(r.first), blankFrames: r.blank, ...(await longTasksSince(page, t0)) };
}

/** Frame gaps over a gesture on the map: a one-finger pan and a two-finger pinch (touch), and a mouse drag (which turns the map). */
async function mapGesture(page: Page, kind: 'pan' | 'pinch' | 'turn') {
  const box = (await page.locator('[data-layer="base"]').first().boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __on: boolean };
    w.__frames = [];
    w.__on = true;
    let last = performance.now();
    const tick = (t: number) => {
      w.__frames.push(t - last);
      last = t;
      if (w.__on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const wallBox = () =>
    page.evaluate(() => {
      const r = document.querySelector('[data-layer="base"] [data-wall-id]')!.getBoundingClientRect();
      return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`;
    });
  const before = await wallBox();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: { x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...p, id })) });
  if (kind === 'pan') {
    await touch('touchStart', [{ x: cx, y: cy }]);
    for (let i = 1; i <= 30; i++) {
      await touch('touchMove', [{ x: cx - i * 5, y: cy - i * 3 }]);
      await page.waitForTimeout(16);
    }
    await touch('touchEnd', []);
  } else if (kind === 'pinch') {
    await touch('touchStart', [{ x: cx - 40, y: cy }, { x: cx + 40, y: cy }]);
    for (let i = 1; i <= 30; i++) {
      await touch('touchMove', [{ x: cx - 40 - i * 3, y: cy - i * 0.3 }, { x: cx + 40 + i * 3, y: cy + i * 0.3 }]);
      await page.waitForTimeout(16);
    }
    await touch('touchEnd', []);
  } else {
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let i = 1; i <= 30; i++) await page.mouse.move(cx - i * 5, cy);
    await page.mouse.up();
  }
  await cdp.detach();
  await page.waitForTimeout(600);
  const frames = await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __on: boolean };
    w.__on = false;
    return w.__frames.slice(1);
  });
  if ((await wallBox()) === before) throw new Error(`the ${kind} did not move the map`);
  return { worstFrame: Math.round(Math.max(...frames)), slowFrames: frames.filter((f) => f > 34).length };
}

async function oneRun(port: number) {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${port}`, localStorage: [{ name: 'vekt.gym', value: 'sst' }] }] },
  });
  try {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (6 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript('globalThis.__name = (f) => f;'); // tsx's keepNames helper, for functions passed to the page
  await page.addInitScript(INSTRUMENT);
  await mockApi(page);

  await page.goto(`http://localhost:${port}/`);
  await page.waitForFunction(mapReady, null, { timeout: 30000, polling: 50 });
  const loadMs = await page.evaluate(() => Math.round(performance.now()));
  const wallsAt = await page.evaluate(() => Math.round((window as unknown as { __wallsAt: number }).__wallsAt));
  const load: Phase = { ms: loadMs, firstFrameMs: wallsAt, ...(await longTasksSince(page, 0)) };
  const resources = () =>
    page.evaluate(() =>
      (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map((e) => ({
        name: e.name.replace(location.origin, ''),
        start: Math.round(e.startTime),
        end: Math.round(e.responseEnd),
        bytes: e.encodedBodySize,
      })),
    );
  const atMap = await resources();
  if (process.env.WATERFALL) console.error(atMap.map((e) => `${e.start}-${e.end} ${e.name}`).join('\n'), `\nwalls drawn ${wallsAt}`);
  const jsBytes = atMap.filter((e) => e.name.endsWith('.js')).reduce((a, e) => a + e.bytes, 0);
  const apiStarts = atMap.filter((e) => e.name.startsWith('/api/gyms/')).map((e) => e.start);
  const apiStart = apiStarts.length ? Math.min(...apiStarts) : -1;

  await page.waitForTimeout(3000); // idle: let any background preload finish
  const chunk = (n: string) => n.replace(/^\/assets\//, '').replace(/-[\w-]{8}\.js$/, '');
  // Every lazy screen chunk the page loaded by now, with when it started (ms); the first-load chunks are left out.
  const FIRST_LOAD = /^(index|rolldown-runtime|react|tanstack|motion|gsap|zod|src|session|icons|preload-helper|jsx-runtime|with-selector|useInbox)$/;
  const idleChunks = (await resources())
    .filter((e) => e.name.endsWith('.js') && !FIRST_LOAD.test(chunk(e.name)))
    .map((e) => `${chunk(e.name)}@${e.start}`)
    .sort();

  const pan = await mapGesture(page, 'pan');
  const pinch = await mapGesture(page, 'pinch');
  const turn = await mapGesture(page, 'turn');
  await page.waitForTimeout(500);

  const tabs: Record<string, Phase> = {};
  for (const round of ['cold', 'warm'] as const) {
    for (const tab of TABS) {
      tabs[`${round} ${tab.label}`] = await switchTab(page, tab);
      await page.waitForTimeout(1500);
    }
  }
  return { load, apiStart, jsBytesAtMap: jsBytes, idleChunks, gestures: { pan, pinch, turn }, tabs };
  } finally {
    await browser.close();
  }
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

async function main() {
  const port = await freePort();
  const preview = await startPreview(port);
  try {
    const runs: Awaited<ReturnType<typeof oneRun>>[] = [];
    for (let i = 0; i < RUNS; i++) {
      runs.push(await oneRun(port));
      process.stderr.write(`run ${i + 1}/${RUNS} done\n`);
    }
    const m = (f: (r: (typeof runs)[number]) => number) => median(runs.map(f));
    const summary = {
      dist: DIST,
      runs: RUNS,
      firstLoadWallsDrawnMs: m((r) => r.load.firstFrameMs ?? -1),
      firstLoadToMapMs: m((r) => r.load.ms),
      firstLoadLongTasks: m((r) => r.load.longTasks),
      firstLoadLongTaskMs: m((r) => r.load.longTaskMs),
      jsKBAtMap: Math.round(m((r) => r.jsBytesAtMap) / 1024),
      apiStartMs: m((r) => r.apiStart),
      idleChunks: runs[0]!.idleChunks,
      gestures: Object.fromEntries(
        (['pan', 'pinch', 'turn'] as const).map((g) => [g, { worstFrameMs: m((r) => r.gestures[g].worstFrame), slowFrames: m((r) => r.gestures[g].slowFrames) }]),
      ),
      tabs: Object.fromEntries(
        Object.keys(runs[0]!.tabs).map((k) => [
          k,
          {
            tabLitMs: m((r) => r.tabs[k]!.tabMs ?? -1),
            screenMs: m((r) => r.tabs[k]!.firstFrameMs ?? -1),
            blankFrames: Math.max(...runs.map((r) => r.tabs[k]!.blankFrames ?? 0)),
            contentMs: m((r) => r.tabs[k]!.ms),
            longTasks: m((r) => r.tabs[k]!.longTasks),
            longTaskMs: m((r) => r.tabs[k]!.longTaskMs),
            worstTaskMs: m((r) => r.tabs[k]!.worstTask),
          },
        ]),
      ),
    };
    console.log(JSON.stringify(summary, null, 2));
    if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ summary, runs }, null, 2));
  } finally {
    preview.kill();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
