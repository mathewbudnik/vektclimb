// Captures for the wall-tops work: the real route (/?mapfirst=1) and the lab mock-up (/lab/halftone-map?v=r9), GPU raster,
// 390x844 at DPR 2 (DPR 3 for the crops), e2e mock data for Silver Street, a signed-in user with sent and flashed climbs
// (the mock-up's own logged climbs: lab-data.json, dumped from lab/halftone-map/data.ts MINE, less its 'tried' ones).
// node tops.mjs <names...>; PREFIX=before|after; PORT=5299. PNGs go to $OUT (default scratchpad/tops).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5299';
const PREFIX = process.env.PREFIX ?? 'after';
const OUT = process.env.OUT ?? '/private/tmp/claude-501/s/093841890009/scratchpad/tops';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const mem = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/memorial-gym.json`, 'utf8');
const labData = JSON.parse(fs.readFileSync(`${OUT}/lab-data.json`, 'utf8'));
const SENT = { climbIds: labData.mine.filter(([, m]) => m !== 'tried').map(([id]) => id), flashedIds: labData.mine.filter(([, m]) => m === 'flashed').map(([id]) => id) };
const STRUCT = {};
for (const [id, n] of labData.structure) (STRUCT[n] ??= []).push(id);
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
const ME = { id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const errors = [];
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
export async function open(url, { w = 390, h = 844, dpr, signedIn = true, gym = 'sst', reduced = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr ?? (w < 600 ? 2 : 1), reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript((g) => { localStorage.setItem('vekt.gym', g); localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })); }, gym);
  if (!url.startsWith('/lab')) {
    await page.route('**/api/gyms/sst', (r) => json(r, sst));
    await page.route('**/api/gyms/memorial', (r) => json(r, mem));
    await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
    await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
    await page.route('**/api/me?gym=*', (r) => (signedIn ? json(r, ME) : json(r, { error: 'unauthorized' }, 401)));
    await page.route('**/api/me/sent?*', (r) => json(r, signedIn ? SENT : { climbIds: [], flashedIds: [] }));
    await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
    await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  }
  await page.goto(`http://localhost:${PORT}${url}`);
  if (url.startsWith('/lab')) await page.waitForSelector('[data-world-overlay]');
  else {
    await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
    await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 });
  }
  await sleep(2000);
  return { ctx, page };
}
const box = (page, ids) => page.evaluate((ids) => {
  const rs = ids.map((id) => document.querySelector(`[data-layer="base"] [data-wall-id="${id}"] [data-faces]`)?.getBoundingClientRect()).filter(Boolean);
  const x0 = Math.min(...rs.map((r) => r.left)), y0 = Math.min(...rs.map((r) => r.top)), x1 = Math.max(...rs.map((r) => r.right)), y1 = Math.max(...rs.map((r) => r.bottom));
  return { x: Math.max(0, x0 - 14), y: Math.max(0, y0 - 14), width: x1 - x0 + 28, height: y1 - y0 + 28 };
}, ids);
const REAL = '/?mapfirst=1';
const LAB = '/lab/halftone-map?v=r9&g=2';
const turn = async (page, n) => { await page.locator('[data-map-viewport]').focus(); for (let i = 0; i < n; i++) { await page.keyboard.press('ArrowLeft'); await sleep(900); } await sleep(1400); };
const tapCount = async (page, id) => { await page.locator(`[data-zone-count="${id}"] [data-count-zone]`).first().click({ force: true }); await sleep(2800); };
const shots = {
  rest: { real: [REAL], lab: [LAB] },
  hum3: { real: [REAL, { dpr: 3 }], crop: 'Hummingbird' },
  geo3: { real: [REAL, { dpr: 3 }], crop: 'Geo' },
  pearl3: { real: [REAL, { dpr: 3 }], crop: 'Pearl' },
  arch3: { real: [REAL, { dpr: 3 }], crop: 'Arch' },
  wave3: { real: [REAL, { dpr: 3 }], crop: 'Wave Wall' },
  comp3: { real: [REAL, { dpr: 3 }], crop: 'Comp Wall' },
  turn0: { real: [REAL] },
  turn90: { real: [REAL], act: (p) => turn(p, 2) },
  turn180: { real: [REAL], act: (p) => turn(p, 4) },
  turn270: { real: [REAL], act: (p) => turn(p, 6) },
  'zoom-comp': { real: [REAL], lab: [LAB], act: (p) => tapCount(p, 'sst-w4505'), actLab: async (p) => { await p.evaluate(() => window.__htmWall('sst-w4505')); await sleep(2800); } },
  'zoom-pearl': {
    real: [REAL], lab: [LAB],
    act: async (p) => { await p.locator('[data-structure="Pearl"]').first().click({ force: true }); await sleep(2800); },
    actLab: async (p) => { await p.evaluate(() => window.__htmStructure('Pearl', 0)); await sleep(2800); },
  },
  memorial: { real: [REAL, { gym: 'memorial' }] },
  desktop: { real: [REAL, { w: 1280, h: 800 }], lab: [LAB, { w: 1280, h: 800 }] },
  'zoom-comp-t180': { real: [REAL], act: async (p) => { await turn(p, 4); await tapCount(p, 'sst-w4505'); } },
};
if (import.meta.url === `file://${process.argv[1]}`) {
  const want = process.argv.slice(2);
  for (const [name, s] of Object.entries(shots)) {
    if (want.length && !want.includes(name)) continue;
    for (const side of ['real', 'lab']) {
      if (!s[side]) continue;
      const { ctx, page } = await open(...s[side]);
      const act = side === 'real' ? s.act : s.actLab;
      if (act) await act(page);
      const file = `${OUT}/${side === 'real' ? PREFIX : 'lab'}-${name}.png`;
      if (s.crop && side === 'real') await page.screenshot({ path: file, clip: await box(page, STRUCT[s.crop]) });
      else await page.screenshot({ path: file });
      console.log(side, name, 'ok');
      await ctx.close();
    }
  }
  await b.close();
  console.log(errors.length ? errors.join('\n') : 'console clean');
}
