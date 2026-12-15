// The real route `/` with the map-first switch, captured at phone and desktop size with the e2e mock data
// (apps/web/e2e/map-zones.spec.ts sets the same routes). MODE=sw|gpu picks the rasteriser. node mp-real.mjs [names...]
// Also captures the lab mock-up (/lab/halftone-map?v=r9) in the same states, for the side-by-sides.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const require = createRequire(`${ROOT}/package.json`);
const pw = require(`${ROOT}/node_modules/playwright`);
const MODE = process.env.MODE ?? 'sw';
const PORT = process.env.PORT ?? '5299';
const OUT = `/private/tmp/claude-501/s/093841890009/scratchpad/mp/real-${MODE}`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const mem = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/memorial-gym.json`, 'utf8');
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
const ME = { id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const errors = [];
const b = await pw.chromium.launch(MODE === 'gpu' ? { args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] } : {});
async function open(url, { w = 390, h = 844, signedIn = true, gym = 'sst', gameOff = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript((g) => { localStorage.setItem('vekt.gym', g); localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })); }, gym);
  if (!url.startsWith('/lab')) {
    await page.route('**/api/gyms/sst', (r) => json(r, gameOff ? { ...JSON.parse(sst), gym: { ...JSON.parse(sst).gym, game: false } } : sst));
    await page.route('**/api/gyms/memorial', (r) => json(r, mem));
    await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
    await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
    await page.route('**/api/me?gym=*', (r) => (signedIn ? json(r, ME) : json(r, { error: 'unauthorized' }, 401)));
    await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [] }));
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
const centre = async (page, sel) => { const r = await page.locator(sel).first().boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
const aClimb = (page) => page.evaluate(() => {
  for (const el of document.querySelectorAll('[data-chip-wall]')) {
    const r = (el.querySelector('[data-mark]') ?? el).getBoundingClientRect(); const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    if (x > 60 && x < innerWidth - 60 && y > 160 && y < innerHeight - 200 && document.elementFromPoint(x, y)?.closest('[data-climb-id]') === el) return [x, y];
  }
  return null;
});
const holdClimb = async (page) => { const at = await aClimb(page); console.log('hold at', at); await page.mouse.move(...at); await page.mouse.down(); await sleep(650); };
const REAL = '/?mapfirst=1';
const LAB = '/lab/halftone-map?v=r9&g=2';
const shots = {
  'rest': { real: [REAL], lab: [LAB] },
  'rest-desktop': { real: [REAL, { w: 1280, h: 800 }], lab: [LAB, { w: 1280, h: 800 }] },
  'rest-memorial': { real: [REAL, { gym: 'memorial' }], lab: null },
  'rest-signedout': { real: [REAL, { signedIn: false }], lab: null },
  'rest-off': { real: ['/?view=individual'], lab: null },
  'rest-gameoff': { real: [REAL, { gameOff: true }], lab: null },
  'zoom-comp': {
    real: [REAL], lab: [LAB],
    // The wheel zooms about the cursor: the Comp Wall 17 count is the spot.
    actReal: async (page) => { const [x, y] = await centre(page, '[data-zone-count="sst-w4505"]'); await page.mouse.move(x, y + 28); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -300); await sleep(60); } await sleep(1500); await page.mouse.move(200, 900); await page.mouse.down(); await page.mouse.move(200, 520, { steps: 12 }); await page.mouse.up(); await sleep(1500); },
    actLab: async (page) => { await page.evaluate(() => window.__htmWall('sst-w4505')); await sleep(2600); },
  },
};
shots.flick = { ...shots['zoom-comp'], actReal: async (page) => { await shots['zoom-comp'].actReal(page); await holdClimb(page); }, actLab: async (page) => { await shots['zoom-comp'].actLab(page); await holdClimb(page); } };
const want = process.argv.slice(2);
for (const [name, s] of Object.entries(shots)) {
  if (want.length && !want.includes(name)) continue;
  for (const side of ['real', 'lab']) {
    if (!s[side]) continue;
    const { ctx, page } = await open(...s[side]);
    const act = side === 'real' ? s.actReal : s.actLab;
    if (act) await act(page);
    await page.screenshot({ path: `${OUT}/${side === 'real' ? (process.env.PREFIX ?? 'real') : side}-${name}.png` });
    console.log(side, name, 'ok');
    await ctx.close();
  }
}
await b.close();
console.log(errors.length ? errors.join('\n') : 'console clean');
