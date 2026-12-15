// Shared WebKit (iPhone) harness for the map-port phone checks: the e2e mock data, standalone from the shared Playwright config.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const require = createRequire(`${ROOT}/package.json`);
export const pw = require(`${ROOT}/node_modules/playwright`);
export const PORT = process.env.PORT ?? '5299';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const mem = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/memorial-gym.json`, 'utf8');
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
const ME = { id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
export const errors = [];
export async function launch() { return pw.webkit.launch(); }
export async function open(b, url, { signedIn = true, reduced = false, wait = true, device = 'iPhone 15' } = {}) {
  const ctx = await b.newContext({ ...pw.devices[device], reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/Failed to load resource/.test(m.text()) && errors.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`pageerror ${e}`));
  await page.addInitScript(() => { localStorage.setItem('vekt.gym', 'sst'); localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })); });
  if (!url.startsWith('/lab')) {
    await page.route('**/api/gyms/sst', (r) => json(r, sst));
    await page.route('**/api/gyms/memorial', (r) => json(r, mem));
    await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
    await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
    await page.route('**/api/me?gym=*', (r) => (signedIn ? json(r, ME) : json(r, { error: 'unauthorized' }, 401)));
    await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [] }));
    await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
    await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  }
  await page.goto(`http://localhost:${PORT}${url}`);
  if (wait) {
    if (url.startsWith('/lab')) await page.waitForSelector('[data-world-overlay]');
    else await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
  }
  return { ctx, page };
}
