// Item 4: frames of the map-first load-in at 0.3 s, 1 s and 2 s after navigation, WebKit at iPhone size. TAG=before|after OUT=dir
import fs from 'node:fs';
import { launch, open, sleep, pw } from './wk-lib.mjs';
const OUT = process.env.OUT ?? '/private/tmp/claude-501/s/093841890009/scratchpad/wk';
const tag = process.env.TAG ?? 'after';
fs.mkdirSync(OUT, { recursive: true });
const b = await launch();
// Warm run: the dev server's first request compiles; the frames are of a warm load.
const warm = await open(b, '/?mapfirst=1', { device: 'iPhone 13' });
await sleep(2500);
await warm.ctx.close();
const ctx = await b.newContext({ ...pw.devices['iPhone 13'] });
const p = await ctx.newPage();
await p.addInitScript(() => { localStorage.setItem('vekt.gym', 'sst'); localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })); });
const { readFileSync } = await import('node:fs');
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const sst = readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const j = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
await p.route('**/api/gyms/sst', (r) => j(r, sst));
await p.route('**/api/gyms/*/state', (r) => j(r, { layers: [], asOf: Date.now() }));
await p.route('**/api/me?gym=*', (r) => j(r, { error: 'unauthorized' }, 401));
await p.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
const t0 = Date.now();
const nav = p.goto('http://localhost:5299/?mapfirst=1');
const log = [];
const probe = () => p.evaluate(() => {
  const ws = [...document.querySelectorAll('[data-layer="base"] [data-walls] > [data-wall-id]')];
  const g = document.querySelector('[data-layer="base"] [data-walls]');
  return { walls: ws.length, vis: g && getComputedStyle(g).visibility !== 'hidden' ? ws.filter((w) => Number(getComputedStyle(w).opacity) > 0.99).length : 0 };
}).catch(() => ({ walls: -1, vis: -1 }));
for (const at of [300, 1000, 2000]) {
  while (Date.now() - t0 < at) await sleep(10);
  const s = await probe();
  const shot = p.screenshot({ path: `${OUT}/loadin-${tag}-${at}.png` });
  console.log(at, 'ms: shot taken at', Date.now() - t0, JSON.stringify(s));
  await shot;
}
// When is every wall fully shown? Poll fast.
let full = null;
while (Date.now() - t0 < 6000) { const s = await probe(); if (s.walls > 0 && s.vis === s.walls) { full = Date.now() - t0; break; } await sleep(30); }
console.log('every wall fully shown at', full, 'ms from navigation');
await nav.catch(() => {});
await b.close();
