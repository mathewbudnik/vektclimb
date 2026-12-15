// Shared set-up for the w2-map2 scripts (wave 2, map renderer): this worktree, port 5405, the API mocked by route
// interception (the e2e Silver Street fixture, signed in, nothing unmocked reaches a server), and the map opened with
// the map-first switch on. Copied from glass-all's all-missed-lift.mjs and all-fuzz.mjs set-up, with ROOT and PORT changed.
import { createRequire } from 'node:module';
import fs from 'node:fs';

export const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-map2';
export const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
export const PORT = process.env.PORT ?? '5405';
export const BASE = `http://localhost:${PORT}`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const SST_TEXT = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
export const SST = JSON.parse(SST_TEXT);
export const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
export const ME = { id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
/** The capture rules (brief.md): GPU raster, or the glass looks wrong. */
export const GPU_ARGS = ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'];

export async function launch(engine = 'chromium', { gpu = false } = {}) {
  return engine === 'webkit' ? pw.webkit.launch() : pw.chromium.launch(gpu ? { args: GPU_ARGS } : {});
}

/** An iPhone 13 context (390x844, DPR 3) or, for stills, 390x844 at DPR 2 with touch. */
export async function context(browser, { still = false } = {}) {
  return still
    ? browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
    : browser.newContext({ ...pw.devices['iPhone 13'] });
}

/** The routes every map script needs; `popularity`: the Thermal layer's sends per climb (an object of id to count). */
export async function mock(page, { popularity = null, sent = [] } = {}) {
  await page.addInitScript(() => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
  });
  await page.route('**/api/**', (r) => json(r, { error: 'not mocked' }, 404));
  await page.route('**/api/gyms/sst', (r) => json(r, SST_TEXT));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/me?gym=*', (r) => json(r, ME));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: sent, flashedIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.route('**/api/me/projects', (r) => json(r, { open: [], sent: [], tries: 0 }));
  await page.route('**/api/me/inbox*', (r) => json(r, { items: [], unread: 0 }));
  await page.route('**/api/gyms/sst/friends-tonight', (r) => json(r, { climbs: {}, sends: 0, climbers: 0 }));
  if (popularity) await page.route('**/api/gyms/sst/popularity', (r) => json(r, { since: new Date().toISOString(), climbs: popularity }));
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
}

/** Open the map and wait until its load-in is over. */
export async function openMap(page, path = '/?mapfirst=1') {
  await page.goto(`${BASE}${path}`);
  await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
  await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 });
  await sleep(1500);
}

/** The HUD as the integrator's scripts read it: data-calm and the dock's opacity. */
export const hud = (page) => page.evaluate(() => `calm ${document.querySelector('[data-map-first-hud]')?.getAttribute('data-calm')}, dock ${getComputedStyle(document.querySelector('[data-dock-bar]')).opacity}`);
export const wallLeft = (page) => page.evaluate(() => document.querySelector('[data-layer="base"] [data-walls] > [data-wall-id]').getBoundingClientRect().left);
