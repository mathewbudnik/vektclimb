// Stills of the map-first shell (claude/glass-shell) for docs/prototypes/glass-2026-12-14/shell: 390x844 at DPR 2, GPU raster,
// the e2e data for Silver Street mocked by route interception, signed in (the mock-up's own name, Mathew, level 7).
// Needs a vite dev server on PORT (5301) and checks what each still shows; JPEGs under 400 KB.
//   node shell-capture.mjs                  the switch-on stills, the mock-up compare, the switch-off PNGs to $SCRATCH/off-shell
//   MODE=off TAG=base node shell-capture.mjs  the switch-off PNGs only, to $SCRATCH/off-base (run against claude/glass-base)
//   MODE=compare node shell-capture.mjs      off-base against off-shell pixel by pixel, and the labelled pairs
//   MODE=off TAG=shell2, then MODE=compare A=shell B=shell2: the same branch twice, the GPU raster's own noise
//   PAGES=feed B=shell2 PAIR=1: the pair for one page from a given run
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-shell';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5301';
const MODE = process.env.MODE ?? 'all';
const TAG = process.env.TAG ?? 'shell';
// MODE=compare: which two switch-off runs (A=base B=shell is the compare against claude/glass-base; two runs of one
// branch give the noise floor of the GPU raster).
const [A, B] = [process.env.A ?? 'base', process.env.B ?? 'shell'];
const PAGES = (process.env.PAGES ?? 'profile,feed').split(',');
// The GPU raster is not the same from one launch to the next (one branch against itself: up to ~36,000 pixels, steps of
// 1 to 16), so a page is shown from the run of this branch that matched; PAIR=1 writes the labelled pair.
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/shell`;
const SCRATCH = process.env.SCRATCH ?? '/private/tmp/claude-501/s/093841890009/scratchpad/shell-capture';
const BASE = `http://localhost:${PORT}`;
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(SCRATCH, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const checks = [];
const check = (name, ok, got) => checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);

// ----- data (the e2e fixtures' shapes) -----
const sst = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const gym = JSON.parse(sst);
const graded = gym.climbs.filter((c) => c.gradeNumeric !== null);
const ME = { id: 'me', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const T = Date.UTC(2026, 10, 12);
const PROFILE = {
  level: 7, xp: 3120, wallMap: true, xpToNext: 480,
  styles: { SLAB: 27, CRIMP: 12, OVERHANG: 41, COMPRESSION: 6, DYNAMIC: 3 },
  titles: ['SLAB II', 'CRIMP I', 'OVERHANG II'],
  banners: [{ setId: 's3', wall: 'Arch', tier: 'CORE', champion: true, at: T }],
  faNames: [], faRights: [],
  history: [{ setId: 's3', wall: 'Arch', tier: 'CORE', xp: 340, champion: true, recap: true, at: T }],
};
const PROJECTS = {
  open: graded.slice(10, 14).map((c, i) => ({ climbId: c.id, gym: 'sst', wallId: c.wallId, wall: gym.walls.find((w) => w.id === c.wallId).name, grade: c.grade, hold: 'x', holdColor: c.holdColor, setStartedAt: null, tries: 3 + i, sentOnTry: null, sentAt: null, createdAt: 1 })),
  sent: [], tries: 14,
};
const MONDAYS = (() => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 12 }, (_, i) => {
    const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * (11 - i));
    return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`;
  });
})();
const WEEKS = { goal: null, nextGoal: null, streak: 0, bestStreak: 0, weeks: MONDAYS.map((weekStart) => ({ weekStart, goal: null, sessions: 0, met: false, sessionDays: [], sends: 0, flashes: 0, hardest: null })) };
const EMPTY = { sends: 0, flashes: 0, hardest: null, rows: [] };
const NO_DNA = { state: 'no_cap', cap: null, taggedSends: 0, style: null, top: [], skills: [], links: [], halves: [] };
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });

async function waitForServer() {
  for (let i = 0; i < 90; i++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {}
    await sleep(1000);
  }
  throw new Error(`no server on ${BASE}`);
}

async function open(url, { mapFirst = true, reduced = false, w = 390, h = 844, dpr = 2 } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript((on) => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
    if (on) localStorage.setItem('vekt.mapfirst', '1');
    else localStorage.removeItem('vekt.mapfirst');
  }, mapFirst);
  // Anything not mocked below answers 404 (the last route registered wins).
  await page.route('**/api/**', (r) => json(r, { error: 'not mocked' }, 404));
  await page.route('**/api/gyms/sst', (r) => json(r, sst));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/me?gym=*', (r) => json(r, ME));
  await page.route('**/api/me/profile', (r) => json(r, PROFILE));
  await page.route('**/api/me/dna', (r) => json(r, NO_DNA));
  await page.route('**/api/me/projects', (r) => json(r, PROJECTS));
  await page.route('**/api/me/inbox*', (r) => json(r, { items: [], unread: 2 }));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: graded.slice(0, 5).map((c) => c.id), flashedIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.route('**/api/me/lists', (r) => json(r, { lists: [] }));
  await page.route('**/api/me/weeks', (r) => json(r, WEEKS));
  await page.route('**/api/me/progress', (r) => json(r, { pyramid: { d30: EMPTY, d90: EMPTY, all: EMPTY }, bests: { hardestSend: null, hardestFlash: null, sessionSends: null, weekRun: null }, currentRun: 0 }));
  await page.route('**/api/me/sessions', (r) => json(r, { sessions: [], weeks: MONDAYS.slice(4).map((weekStart) => ({ weekStart, sends: 0 })) }));
  await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: '2026-12-15' }));
  await page.route('**/api/beta/status', (r) => json(r, { enabled: false }));
  await page.route('**/api/setter/me', (r) => json(r, { email: 'climber@example.com', gyms: [] }));
  await page.route('**/api/feed?*', (r) => json(r, { cards: [], nextBefore: null, caughtUp: true, suggestions: [] }));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  await page.goto(`${BASE}${url}`);
  return { ctx, page };
}
const mapReady = async (page) => {
  await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
  await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 });
  await page.evaluate(() => document.fonts.ready);
};
const path = (page) => new URL(page.url()).pathname;
async function jpeg(page, name, quality = 80) {
  const file = `${OUT}/${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality });
  const kb = Math.round(fs.statSync(file).size / 1024);
  check(`${name}.jpg under 400 KB`, kb < 400, `${kb} KB`);
}
const png = async (page) => (await page.screenshot({ type: 'png' })).toString('base64');

/** Two stills side by side, each under its label, as one JPEG. */
async function pair(name, left, right, note = '') {
  const ctx = await b.newContext({ viewport: { width: 816, height: 896 + (note ? 52 : 0) }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const panel = ([label, data]) => `<figure><figcaption>${label}</figcaption><img src="data:image/png;base64,${data}"></figure>`;
  await page.setContent(`<!doctype html><style>
    body{margin:0;background:#0b0b0d;color:#f2f2f3;font:600 15px -apple-system,system-ui,sans-serif}
    main{display:flex;gap:12px;padding:12px}figure{margin:0}figcaption{height:28px;line-height:28px}
    img{width:390px;height:844px;display:block;border-radius:6px}p{margin:0 12px;color:#9a99a2;font-weight:500;line-height:1.35}
  </style><main>${panel(left)}${panel(right)}</main>${note ? `<p>${note}</p>` : ''}`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  await jpeg(page, name, 70);
  await ctx.close();
}

// ----- the switch-off pages, for the pixel compare against claude/glass-base -----
async function offPngs(tag) {
  const dir = `${SCRATCH}/off-${tag}`;
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, url] of [['profile', '/profile'], ['feed', '/feed']]) {
    const { ctx, page } = await open(url, { mapFirst: false, reduced: true });
    await page.waitForSelector('nav[aria-label="Main"]');
    await page.evaluate(() => document.fonts.ready);
    await sleep(2500);
    check(`switch off ${url}: tab bar, no sheet, no map`, (await page.$('nav[aria-label="Main"]')) !== null && (await page.$('[data-sheet]')) === null && (await page.$('[data-map-root]')) === null);
    // Kept once two shots a second apart are the same: anything still moving would make the compare mean nothing.
    let a = await page.screenshot({ type: 'png' });
    let tries = 1;
    for (; tries < 10; tries++) {
      await sleep(1000);
      const c = await page.screenshot({ type: 'png' });
      if (a.equals(c)) break;
      a = c;
    }
    check(`switch off ${url}: settled`, tries < 10, `${tries} shot${tries > 1 ? 's' : ''} before two matched`);
    fs.writeFileSync(`${dir}/${name}.png`, a);
    await ctx.close();
  }
}

async function compare() {
  const ctx = await b.newContext({ viewport: { width: 400, height: 400 } });
  const page = await ctx.newPage();
  for (const name of PAGES) {
    const base = fs.readFileSync(`${SCRATCH}/off-${A}/${name}.png`).toString('base64');
    const shell = fs.readFileSync(`${SCRATCH}/off-${B}/${name}.png`).toString('base64');
    const diff = await page.evaluate(async ([x, y]) => {
      const load = (d) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = `data:image/png;base64,${d}`; });
      const [a, c] = await Promise.all([load(x), load(y)]);
      if (a.width !== c.width || a.height !== c.height) return { size: `${a.width}x${a.height} vs ${c.width}x${c.height}`, px: -1 };
      const read = (img) => { const cv = new OffscreenCanvas(img.width, img.height); const g = cv.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height).data; };
      const [p, q] = [read(a), read(c)];
      let px = 0;
      let max = 0;
      const box = [Infinity, Infinity, -1, -1];
      for (let i = 0; i < p.length; i += 4) {
        const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]), Math.abs(p[i + 3] - q[i + 3]));
        if (!d) continue;
        px++;
        max = Math.max(max, d);
        const x = (i / 4) % a.width;
        const y = Math.floor(i / 4 / a.width);
        box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
      }
      return { size: `${a.width}x${a.height}`, px, max, box: px ? box.join(',') : '' };
    }, [base, shell]);
    if (diff.px) console.log(`/${name}: ${diff.px} pixels differ inside x0,y0,x1,y1 = ${diff.box} (device px), largest channel step ${diff.max}`);
    check(`switch off /${name}: ${B} pixel-identical to ${A}`, diff.px === 0, `${diff.px} of ${diff.size} pixels differ`);
    if (process.env.PAIR !== '1') continue;
    await pair(`off-${name}`, [`claude/glass-base, switch off`, base], [`claude/glass-shell, switch off (run ${B})`, shell], `/${name} with the switch off: ${diff.px} pixels differ (${diff.size}, DPR 2, reduced motion)`);
  }
  await ctx.close();
}

// ----- the switch-on stills -----
async function onStills() {
  // Rest: the map, the gym pill and the dock, nothing else.
  {
    const { ctx, page } = await open('/');
    await mapReady(page);
    await sleep(1500);
    const s = await page.evaluate(() => ({
      tabs: document.querySelectorAll('nav[aria-label="Main"], [data-tab]').length,
      dock: !!document.querySelector('[data-dock-bar]'),
      gym: document.querySelector('[data-control="gym"]')?.textContent?.trim(),
      old: document.querySelectorAll('[data-log-bar], [data-today-capsule], [data-checkin], [data-wall-sheet], [data-gym-sheet]').length,
    }));
    check('rest: no tab bar', s.tabs === 0, s.tabs);
    check('rest: dock and gym pill', s.dock && !!s.gym, s.gym);
    check('rest: none of the old bars or sheets', s.old === 0, s.old);
    await jpeg(page, 'rest');
    await ctx.close();
  }

  // The You sheet: the mock-up's (R7, round 9, glass 2) beside the build.
  {
    const { ctx, page } = await open('/lab/halftone-map?v=r9&g=2');
    await page.waitForSelector('[data-world-overlay]');
    await sleep(2000);
    await page.click('[data-control="you"]');
    await page.waitForSelector('[data-r7-sheet="you"]');
    await sleep(1400);
    const mock = await png(page);
    await ctx.close();
    const { ctx: c2, page: p2 } = await open('/');
    await mapReady(p2);
    await sleep(1200);
    await p2.click('[data-control="you"]');
    await p2.waitForSelector('[data-sheet="you"]');
    await sleep(1400);
    const s = await p2.evaluate(() => {
      const cs = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e) : null; };
      return {
        path: location.pathname,
        detent: document.querySelector('[data-sheet="you"]').getAttribute('data-detent'),
        name: document.querySelector('[data-you-header] h2')?.textContent,
        nameWeight: cs('[data-you-header] h2')?.fontWeight,
        family: cs('[data-you-header] h2')?.fontFamily,
        level: document.querySelector('[data-you-level] .type-number')?.textContent,
        levelWeight: cs('[data-you-level] .type-number')?.fontWeight,
        bar: document.querySelector('[data-you-level] [role="progressbar"]')?.getAttribute('aria-valuenow'),
        rows: [...document.querySelectorAll('[data-sheet="you"] [data-row]')].map((r) => r.textContent.trim()),
        hudUp: document.querySelector('[data-map-first-hud]')?.getAttribute('data-sheet-up'),
      };
    });
    check('You: /you, full height', s.path === '/you' && s.detent === 'full', `${s.path} ${s.detent}`);
    check('You: name in Bricolage at 800', s.name === 'Mathew' && s.nameWeight === '800' && /Bricolage/.test(s.family), `${s.name} ${s.nameWeight}`);
    check('You: level 7 at 800 and its bar', s.level === '7' && s.levelWeight === '800' && s.bar !== undefined, `level ${s.level}, ${s.bar}%`);
    check('You: rows Profile, Feed, Projects 4, Inbox 2, Settings', JSON.stringify(s.rows) === JSON.stringify(['Profile', 'Feed', 'Projects4', 'Inbox2', 'Settings']), s.rows.join(' | '));
    check('You: the map controls step aside', s.hudUp === 'true', s.hudUp);
    const build = await png(p2);
    await pair('you-vs-mockup', ['Mock-up: lab/halftone-map?v=r9&g=2', mock], ['Build: /you over the map', build], 'Per the shell task: header, level and XP, then the rows. The mock-up\'s numbers, chart and DNA are left to the Profile sheet (its own branch); Lists opens in Projects; Crew is parked.');
    await jpeg(p2, 'you');
    // Each registry sheet from its You row.
    for (const [row, sheet] of [['you-profile', 'profile'], ['you-feed', 'feed'], ['you-projects', 'projects'], ['you-inbox', 'inbox'], ['you-settings', 'settings']]) {
      if (!(await p2.$('[data-sheet="you"]'))) {
        await p2.click('[data-control="you"]');
        await p2.waitForSelector('[data-sheet="you"]');
        await sleep(900);
      }
      await p2.click(`[data-row="${row}"]`);
      await p2.waitForSelector(`[data-sheet="${sheet}"]`);
      await sleep(1000);
      check(`${row} opens the ${sheet} sheet in place of You`, path(p2) === `/${sheet}` && (await p2.$('[data-sheet="you"]')) === null, path(p2));
      await jpeg(p2, `sheet-${sheet}`);
      await p2.click(`[data-sheet="${sheet}"] [data-control="close"]`);
      await p2.waitForFunction(() => location.pathname === '/' && !document.querySelector('[data-sheet]'));
      await sleep(400);
    }
    check('closing each lands on the map', path(p2) === '/', path(p2));
    await c2.close();
  }

  // A link straight to /profile, then Back.
  {
    const { ctx, page } = await open('/profile');
    await mapReady(page);
    await page.waitForSelector('[data-sheet="profile"]');
    await sleep(1400);
    const linked = await png(page);
    await page.goBack();
    await page.waitForFunction(() => location.pathname === '/' && !document.querySelector('[data-sheet]'));
    await sleep(1000);
    check('link to /profile, then Back: the map, no sheet', path(page) === '/' && (await page.$('[data-dock-bar]')) !== null);
    const back = await png(page);
    await pair('deeplink-back', ['Opened at /profile (a link)', linked], ['After Back: the map', back]);
    await ctx.close();
  }

  // The gym pill's menu.
  {
    const { ctx, page } = await open('/');
    await mapReady(page);
    await sleep(1200);
    await page.click('[data-control="gym"]');
    await page.waitForSelector('[data-gym-menu]');
    await sleep(700);
    const rows = await page.$$eval('[data-gym-menu] [data-menu-row]', (r) => r.map((e) => e.textContent.trim()));
    check('gym menu: the gyms, then About this gym', rows.at(-1) === 'About this gym' && rows.length >= 3, rows.join(' | '));
    await jpeg(page, 'gym-menu');
    await page.click('[data-gym-menu] [data-menu-row]:has-text("About this gym")');
    await page.waitForSelector('[data-sheet="gym"]');
    await sleep(1000);
    check('About this gym opens /gym/sst', path(page) === '/gym/sst', path(page));
    await jpeg(page, 'sheet-gym');
    await ctx.close();
  }

  // A hold on a wall's count: the zone card.
  {
    const { ctx, page } = await open('/');
    await mapReady(page);
    await sleep(1200);
    const box = await page.locator('[data-zone-count]').nth(3).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await sleep(520);
    await page.mouse.up();
    await page.waitForSelector('[data-zone-card]');
    await sleep(700);
    check('zone hold: the card, and no tap (still /)', path(page) === '/' && (await page.$('[data-zone-card]')) !== null, path(page));
    await jpeg(page, 'zone-hold');
    await ctx.close();
  }

  // A tap on a climb mark: the climb sheet, the camera where it was.
  {
    const { ctx, page } = await open('/');
    await mapReady(page);
    await sleep(800);
    await page.mouse.move(195, 422);
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -400);
    await page.waitForSelector('[data-left-climb]');
    await sleep(1000);
    const marks = await page.locator('[data-left-climb]').evaluateAll((els) =>
      els.flatMap((e) => {
        const r = e.getBoundingClientRect();
        const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
        return x > 40 && x < innerWidth - 40 && y > 90 && y < innerHeight * 0.4 && document.elementFromPoint(x, y)?.closest('[data-left-climb]') === e ? [{ id: e.getAttribute('data-climb-id'), x, y }] : [];
      }),
    );
    const m = marks[0];
    await page.mouse.click(m.x, m.y);
    await page.waitForSelector('[data-sheet="climb"]');
    await sleep(1000);
    const after = await page.locator(`[data-left-climb][data-climb-id="${m.id}"]`).boundingBox();
    check('climb tap: /climb/$id, the mark has not moved', path(page) === `/climb/${m.id}` && Math.abs(after.x + after.width / 2 - m.x) < 0.5 && Math.abs(after.y + after.height / 2 - m.y) < 0.5, path(page));
    await jpeg(page, 'climb-tap');
    await ctx.close();
  }

  // Desktop: the You sheet at 1440 wide.
  {
    const { ctx, page } = await open('/', { w: 1440, h: 900, dpr: 1 });
    await mapReady(page);
    await sleep(1200);
    await page.click('[data-control="you"]');
    await page.waitForSelector('[data-sheet="you"]');
    await sleep(1400);
    await jpeg(page, 'desktop-you');
    await ctx.close();
  }
}

try {
  if (MODE !== 'compare') await waitForServer();
  if (MODE === 'all') {
    await onStills();
    await offPngs('shell');
  } else if (MODE === 'off') await offPngs(TAG);
  else if (MODE === 'compare') await compare();
} finally {
  await b.close();
}
console.log(checks.join('\n'));
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'console errors: none');
