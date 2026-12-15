// Captures for the layers menu: the real route (/?mapfirst=1) and the lab mock-up (/lab/halftone-map?v=r9), GPU raster, 390x844 at
// DPR 2 (1280x800 DPR 1 for the desktop), e2e mock data for Silver Street, a signed-in user with sent, flashed and project climbs
// and mocked popularity and friends' sends (the mock-up's own invented numbers: lab-data.json, dumped from lab/halftone-map/data.ts
// by importing it in the page). node layers.mjs <names...>; PREFIX=after; PORT=5299; PNGs go to $OUT (default scratchpad/layers).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/map-port';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5299';
const PREFIX = process.env.PREFIX ?? 'after';
const OUT = process.env.OUT ?? '/private/tmp/claude-501/s/093841890009/scratchpad/layers';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const mem = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/memorial-gym.json`, 'utf8');
const gymJson = JSON.parse(sst);
const lab = JSON.parse(fs.readFileSync(`${OUT}/lab-data.json`, 'utf8'));
const SENT = { climbIds: lab.mine.filter(([, m]) => m !== 'tried').map(([id]) => id), flashedIds: lab.mine.filter(([, m]) => m === 'flashed').map(([id]) => id) };
const POPULARITY = { since: new Date().toISOString(), climbs: Object.fromEntries(lab.week.filter(([, n]) => n > 0)) };
const FRIENDS = { climbs: Object.fromEntries(lab.crew.map((c) => [c.climbId, 1])), sends: lab.crew.length, climbers: 4 };
const PROJECTS = {
  open: lab.projects.map((id, i) => { const c = gymJson.climbs.find((x) => x.id === id); const w = gymJson.walls.find((x) => x.id === c.wallId); return { climbId: id, gym: 'sst', wallId: c.wallId, wall: w.name, grade: c.grade, hold: 'x', holdColor: c.holdColor, setStartedAt: null, tries: 3 + i, sentOnTry: null, sentAt: null, createdAt: 1 }; }),
  sent: [], tries: 14,
};
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
const ME = { id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const errors = [];
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
export async function open(url, { w = 390, h = 844, dpr, signedIn = true, gym = 'sst', reduced = false, popularity = POPULARITY } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr ?? (w < 600 ? 2 : 1), reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const seen = [];
  page.on('request', (r) => /\/api\/(gyms\/\w+\/(popularity|friends-tonight)|me\/projects)/.test(r.url()) && seen.push(new URL(r.url()).pathname));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript((g) => { localStorage.setItem('vekt.gym', g); localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })); }, gym);
  if (!url.startsWith('/lab')) {
    await page.route('**/api/gyms/sst', (r) => json(r, sst));
    await page.route('**/api/gyms/memorial', (r) => json(r, mem));
    await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
    await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
    await page.route('**/api/gyms/*/popularity', (r) => json(r, popularity));
    await page.route('**/api/gyms/*/friends-tonight', (r) => (signedIn ? json(r, FRIENDS) : json(r, { error: 'unauthorized' }, 401)));
    await page.route('**/api/me/projects', (r) => (signedIn ? json(r, PROJECTS) : json(r, { error: 'unauthorized' }, 401)));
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
  return { ctx, page, seen };
}
const REAL = '/?mapfirst=1';
const LAB = '/lab/halftone-map?v=r9&g=2';
// Real: tap the pill, tap a row. Lab: hold the pill (the mock-up opens its menu on a hold), tap a row.
const realMenu = async (p) => { await p.locator('[data-control="layers"]').click(); await sleep(1100); };
const realPick = async (p, id) => { await realMenu(p); await p.locator(`[data-menu-row="${id}"]`).click(); await sleep(1700); };
const labMenu = async (p) => { const bx = await p.locator('[data-control="layers"]').boundingBox(); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await sleep(600); await p.mouse.up(); await sleep(900); };
const labPick = async (p, id) => { await labMenu(p); await p.locator(`[data-menu-item="${id}"]`).click(); await sleep(1700); };
const turn = async (page, n) => { await page.locator('[data-map-viewport]').focus(); for (let i = 0; i < n; i++) { await page.keyboard.press('ArrowLeft'); await sleep(900); } await sleep(1400); };
const zoomReal = async (p) => { await p.locator('[data-zone-count="sst-w4505"] [data-count-zone]').first().click({ force: true }); await sleep(2800); };
const zoomLab = async (p) => { await p.evaluate(() => window.__htmWall('sst-w4505')); await sleep(2800); };
const shots = {
  menu: { real: [REAL], lab: [LAB], act: realMenu, actLab: labMenu },
  popularity: { real: [REAL], lab: [LAB], act: (p) => realPick(p, 'popularity'), actLab: (p) => labPick(p, 'heat') },
  'popularity-zoom': { real: [REAL], lab: [LAB], act: async (p) => { await realPick(p, 'popularity'); await zoomReal(p); }, actLab: async (p) => { await labPick(p, 'heat'); await zoomLab(p); } },
  mine: { real: [REAL], lab: [LAB], act: (p) => realPick(p, 'mine'), actLab: (p) => labPick(p, 'mine') },
  'mine-zoom': { real: [REAL], lab: [LAB], act: async (p) => { await realPick(p, 'mine'); await zoomReal(p); }, actLab: async (p) => { await labPick(p, 'mine'); await zoomLab(p); } },
  projects: { real: [REAL], lab: [LAB], act: (p) => realPick(p, 'projects'), actLab: (p) => labPick(p, 'projects') },
  'projects-zoom': { real: [REAL], lab: [LAB], act: async (p) => { await realPick(p, 'projects'); await zoomReal(p); }, actLab: async (p) => { await labPick(p, 'projects'); await zoomLab(p); } },
  friends: { real: [REAL], lab: [LAB], act: (p) => realPick(p, 'friends'), actLab: (p) => labPick(p, 'crew') },
  'friends-zoom': { real: [REAL], lab: [LAB], act: async (p) => { await realPick(p, 'friends'); await zoomReal(p); }, actLab: async (p) => { await labPick(p, 'crew'); await zoomLab(p); } },
  'popularity-menu': { real: [REAL], lab: [LAB], act: async (p) => { await realPick(p, 'popularity'); await realMenu(p); }, actLab: async (p) => { await labPick(p, 'heat'); await labMenu(p); } },
  'signed-out-menu': { real: [REAL, { signedIn: false }], act: realMenu },
  'popularity-empty': { real: [REAL, { popularity: { since: new Date().toISOString(), climbs: {} } }], act: async (p) => { await realPick(p, 'popularity'); await realMenu(p); } },
  'desktop-menu': { real: [REAL, { w: 1280, h: 800 }], lab: [LAB, { w: 1280, h: 800 }], act: realMenu, actLab: labMenu },
  'popularity-t90': { real: [REAL], act: async (p) => { await realPick(p, 'popularity'); await turn(p, 2); } },
};
if (import.meta.url === `file://${process.argv[1]}`) {
  const want = process.argv.slice(2);
  for (const [name, s] of Object.entries(shots)) {
    if (want.length && !want.includes(name)) continue;
    for (const side of ['real', 'lab']) {
      if (!s[side]) continue;
      const { ctx, page, seen } = await open(...s[side]);
      const act = side === 'real' ? s.act : s.actLab;
      if (act) await act(page);
      await page.screenshot({ path: `${OUT}/${side === 'real' ? PREFIX : 'lab'}-${name}.png` });
      console.log(side, name, 'ok', side === 'real' ? seen.join(' ') : '');
      await ctx.close();
    }
  }
  await b.close();
  console.log(errors.length ? errors.join('\n') : 'console clean');
}
