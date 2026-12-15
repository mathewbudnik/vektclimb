// Stills of the glass You sheet (claude/glass-w2-you) for docs/prototypes/glass-2026-12-14/w2-you: 390x844 at DPR 2, GPU
// raster, the API mocked by route interception, signed in as Mathew at Silver Street with the game on (the DNA from
// profile/dna/fixtures.ts, the month and the 8 weeks set to the mock-up's numbers). The mock-up's You sheet
// (lab/halftone-map?v=r7, You) beside the build's /you over the map, top and bottom; then the DNA unravelled, Sessions,
// a session of mine with its Edit / Delete menu and the delete question, the DNA as it was after Back, signed out and an
// unfinished profile at half height, the Feed sheet's kit rows, a session from the feed and its climber's own sheet,
// /session/$id at full height with Report and Block (and on a desktop), a climber's link for an unfinished profile,
// Projects, and the You sheet on a desktop. Each still is checked as it is taken. ONLY=name,name writes just those
// stills (the review re-took session-more and added climber-unfinished and session-desktop this way). Copied from profile-capture.mjs and shell-capture.mjs (wave 1),
// adapted.
// Needs a vite dev server on PORT (5401), started from apps/web with VEKT_VITE_CACHE set:
//   VEKT_VITE_CACHE=/private/tmp/claude-501/s/093841890009/scratchpad/swarm/vite-w2-you npx vite --port 5401 --strictPort
//   node docs/prototypes/glass-2026-12-14/scripts/w2-you-capture.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-you';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const { MADE_UP_DNA } = await import(`${ROOT}/apps/web/src/profile/dna/fixtures.ts`);
const PORT = process.env.PORT ?? '5401';
const BASE = `http://localhost:${PORT}`;
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/w2-you`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const errors = [];
const checks = [];
const check = (name, ok, got) => checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);

// ----- data -----
const SST_TEXT = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const SST = JSON.parse(SST_TEXT);
// Plastic's zone names as the app shows them (packages/shared/src/wallTable.ts), so the rows read as they do live.
const SHOWN = [['Arch', 1, 3], ['Wave Wall', 4, 5], ['Hummingbird', 6, 12], ['Comp Wall', 13, 18], ['Geo', 19, 22]];
const shown = (name) => {
  const n = /^Zone (\d+)$/.exec(name)?.[1];
  const hit = n && SHOWN.find(([, from, to]) => +n >= from && +n <= to);
  return hit ? `${hit[0]} ${n}` : /^(Portside|Starboard)$/.test(name) ? `Pearl ${name}` : name;
};
const WALL = new Map(SST.walls.map((w) => [w.id, shown(w.name)]));
const DAY = 864e5;
const dayIn = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
const ago = (n) => dayIn(Date.now() - n * DAY);
/** h:m on a gym day in Houston (UTC-6 in winter), as ms. */
const at = (day, h, m = 0) => {
  const [y, mo, d] = day.split('-').map(Number);
  return Date.UTC(y, mo - 1, d, h + 6, m);
};
const monday = (() => {
  const [y, mo, d] = ago(0).split('-').map(Number);
  const t = Date.UTC(y, mo - 1, d);
  return t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
})();
// Real Silver Street climbs from the e2e fixture, so the grade chips carry real hold colours.
const graded = SST.climbs.filter((c) => /^V\d+$/.test(c.grade) && /^#[0-9a-f]{6}$/i.test(c.holdColor));
const pick = (grades) => grades.map((g, i) => graded.filter((c) => c.grade === g)[i % 3] ?? graded[i]);

const ME = { id: 'u-me', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const UNFINISHED = { ...ME, displayName: '', birthYear: null, profileComplete: false };
const PROFILE = { level: 7, xp: 4420, xpToNext: 480, wallMap: true, styles: { SLAB: 27, CRIMP: 12, OVERHANG: 41, COMPRESSION: 6, DYNAMIC: 3 }, titles: ['SLAB II', 'CRIMP I'], banners: [], faNames: [], faRights: [], history: [] };
const ROWS = [[6, 3, 0], [5, 14, 2], [4, 38, 9], [3, 71, 22], [2, 84, 27], [1, 62, 18], [0, 40, 10]].map(([grade, sends, flashes]) => ({ grade, sends, flashes }));
const ALL = { sends: 312, flashes: 88, hardest: 6, rows: ROWS };
const best = (value, day) => ({ value, previous: value - 1, ascentId: 'x', at: at(day, 19), gym: 'sst', day });
const PROGRESS = {
  pyramid: { d30: { sends: 41, flashes: 12, hardest: 6, rows: ROWS.map((r) => ({ ...r, sends: Math.round(r.sends / 7), flashes: Math.round(r.flashes / 7) })) }, d90: ALL, all: ALL },
  bests: { hardestSend: best(6, ago(26)), hardestFlash: best(5, ago(45)), sessionSends: best(17, ago(38)), weekRun: { ...best(11, ago(60)), from: dayIn(monday - 13 * 7 * DAY), to: dayIn(monday - 3 * 7 * DAY) } },
  currentRun: 9,
  wallsSent: SST.walls.map((w) => ({ gym: 'sst', wall: w.name })),
};
// [days back, sends, flashes, grades of its climbs]. The first six fall in this month: 41 sends, the mock-up's number.
const MINE = [
  [1, 9, 3, ['V5', 'V4', 'V4', 'V3', 'V3', 'V3', 'V2', 'V2', 'V1']],
  [3, 5, 1, ['V4', 'V3', 'V3', 'V2', 'V1']],
  [5, 8, 2, ['V5', 'V4', 'V3', 'V3', 'V2', 'V2', 'V2', 'V1']],
  [7, 6, 2, ['V4', 'V4', 'V3', 'V2', 'V2', 'V0']],
  [10, 7, 1, ['V6', 'V4', 'V3', 'V3', 'V2', 'V1', 'V1']],
  [13, 6, 2, ['V4', 'V3', 'V3', 'V2', 'V1', 'V0']],
  [17, 8, 2, ['V5', 'V4', 'V3', 'V3', 'V2', 'V2', 'V1', 'V0']],
  [20, 4, 0, ['V3', 'V2', 'V2', 'V1']],
];
const sessionOf = ([back, sends, flashes, grades]) => {
  const day = ago(back);
  return {
    gym: 'sst', day, start: at(day, 18, 12), end: at(day, 20, 4), sends, flashes, scored: sends, xp: sends * 30, walls: [],
    climbs: pick(grades).map((c, i) => ({ ascentId: `a-${day}-${i}`, at: at(day, 18, 12 + i * 9), grade: c.grade, hold: 'x', wall: WALL.get(c.wallId) ?? 'Wall', flash: i < flashes, scored: true, reason: null })),
    tries: sends + 4,
  };
};
// The mock-up's 8 weeks (lab/halftone-map/data.ts ME.weeks).
const SESSIONS = { sessions: MINE.map(sessionOf), weeks: [6, 9, 4, 11, 7, 12, 9, 14].map((sends, i) => ({ weekStart: dayIn(monday - (7 - i) * 7 * DAY), sends })) };
const PROJECTS = {
  open: graded.slice(10, 13).map((c, i) => ({ climbId: c.id, gym: 'sst', wallId: c.wallId, wall: WALL.get(c.wallId), grade: c.grade, hold: 'x', holdColor: c.holdColor, setStartedAt: null, tries: 3 + i, sentOnTry: null, sentAt: null, createdAt: 1 })),
  sent: [], tries: 12,
};
const WEEKS = { goal: null, nextGoal: null, streak: 0, bestStreak: 0, weeks: [] };

const MY_DAY = ago(1);
const MY_ID = `u-me:sst:${MY_DAY}`;
const LENA_DAY = ago(2);
const LENA_ID = `u-lena:sst:${LENA_DAY}`;
const person = (userId, name, following = false) => ({ userId, name, ink: null, grade: 'V6', followable: userId !== 'u-me', following });
const climbsOf = (day, grades, flashes, own) =>
  pick(grades).map((c, i) => ({
    ascentId: `${day}-${i}`, climbId: c.id, clipId: null, at: at(day, 18, 20 + i * 11), grade: c.grade, hold: 'Hold', holdHex: c.holdColor, wall: WALL.get(c.wallId) ?? 'Wall',
    flash: i < flashes, scored: i !== 4, reason: i === 4 ? 'stale' : null, ...(own ? { sentOnTry: i < flashes ? 1 : 2 + (i % 3), note: i === 2 ? 'Left heel, then the pinch.' : null, canMoveDay: true } : {}),
  }));
const MY_DETAIL = {
  id: MY_ID, person: person('u-me', 'Mathew'), own: true, private: false, gym: 'sst', day: MY_DAY, startAt: at(MY_DAY, 18, 12), minutes: 112,
  sends: 9, flashes: 3, hardest: 'V5', piecesTaken: [], pieceNames: [], climbs: climbsOf(MY_DAY, MINE[0][3], 3, true), tries: 13,
  reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 6 }, mine: [] }, comments: [],
};
const LENA_GRADES = ['V6', 'V5', 'V5', 'V4', 'V4', 'V3', 'V2'];
const LENA_DETAIL = {
  id: LENA_ID, person: person('u-lena', 'Lena K.', true), own: false, private: false, gym: 'sst', day: LENA_DAY, startAt: at(LENA_DAY, 17, 40), minutes: 95,
  sends: 7, flashes: 2, hardest: 'V6', piecesTaken: [], pieceNames: [], climbs: climbsOf(LENA_DAY, LENA_GRADES, 2, false),
  reactions: { counts: { SEND: 1, BURL: 0, CLEAN: 0, RESPECT: 7 }, mine: [] }, comments: [],
};
const LENA = {
  userId: 'u-lena', name: 'Lena K.', own: false, privateAccount: false, followable: true, following: true,
  climbing: {
    hardest: 6, hardestFlash: 4,
    pyramid: { d30: ALL, d90: ALL, all: ALL },
    sessions: [{ id: LENA_ID, gym: 'sst', day: LENA_DAY, sends: 7, flashes: 2, hardest: 'V6' }, ...[[6, 9, 3, 'V5'], [8, 6, 1, 'V4']].map(([back, sends, flashes, hardest]) => ({ id: `u-lena:sst:${ago(back)}`, gym: 'sst', day: ago(back), sends, flashes, hardest }))],
  },
};
const FEED_CARD = {
  id: LENA_ID, type: 'session', at: at(LENA_DAY, 19, 15), person: person('u-lena', 'Lena K.', true), gym: 'sst', day: LENA_DAY, start: at(LENA_DAY, 17, 40), end: at(LENA_DAY, 19, 15),
  private: false, own: false, piecesTaken: [], pieceNames: [], sends: 7, hardest: 'V6', flashes: 2,
  grades: pick(LENA_GRADES).slice(0, 5).map((c) => ({ grade: c.grade, hold: c.holdColor })), moreGrades: 2, faNames: [],
  reactions: { counts: { SEND: 1, BURL: 0, CLEAN: 0, RESPECT: 7 }, mine: [] }, comments: 2,
};

// ----- browser -----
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

async function open(url, { me = ME, w = 390, h = 844 } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const sent = [];
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript(() => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.mapfirst', '1');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
  });
  // Anything not mocked below answers 404 (the last route registered wins).
  await page.route('**/api/**', (r) => json(r, { error: 'not mocked' }, 404));
  await page.route('**/api/gyms/sst', (r) => json(r, SST_TEXT));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/me?gym=*', (r) => (me ? json(r, me) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: ago(0) }));
  await page.route('**/api/me/profile', (r) => json(r, PROFILE));
  await page.route('**/api/me/dna', (r) => json(r, MADE_UP_DNA));
  await page.route('**/api/me/progress', (r) => json(r, PROGRESS));
  await page.route('**/api/me/sessions', (r) => json(r, SESSIONS));
  await page.route('**/api/me/weeks', (r) => json(r, WEEKS));
  await page.route('**/api/me/projects', (r) => json(r, PROJECTS));
  await page.route('**/api/me/lists', (r) => json(r, { lists: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [], flashedIds: [] }));
  await page.route('**/api/me/inbox*', (r) => json(r, { items: [], unread: 2 }));
  await page.route('**/api/me/checklist', (r) => json(r, { show: false, done: { notifications: true, follow: true, climb: true, invite: true } }));
  await page.route('**/api/beta/status', (r) => json(r, { enabled: false }));
  await page.route('**/api/setter/me', (r) => json(r, { email: 'climber@example.com', gyms: [] }));
  await page.route('**/api/feed?*', (r) => json(r, { cards: [FEED_CARD], nextBefore: null, caughtUp: true, suggestions: null }));
  // As the worker answers: 401 with no player, 403 profile_incomplete while the profile has no birth year.
  await page.route('**/api/climbers/u-lena', (r) => (!me ? json(r, { error: 'unauthorized' }, 401) : me.birthYear == null ? json(r, { error: 'profile_incomplete' }, 403) : json(r, LENA)));
  await page.route('**/api/sessions/**', (r) => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname);
    if (p === `/api/sessions/u-me/sst/${MY_DAY}`) return json(r, MY_DETAIL);
    if (p === `/api/sessions/u-lena/sst/${LENA_DAY}`) return json(r, LENA_DETAIL);
    return json(r, { error: 'not found' }, 404);
  });
  await page.route('**/api/me/ascents/*', (r) => {
    sent.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`);
    return json(r, { ok: true });
  });
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  await page.goto(`${BASE}${url}`);
  return { ctx, page, sent };
}
const mapReady = async (page) => {
  await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]');
  await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 8000 });
  await page.evaluate(() => document.fonts.ready);
};
const path = (page) => new URL(page.url()).pathname;
async function jpeg(page, name, quality = 80) {
  if (ONLY && !ONLY.includes(name)) return;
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
/** A sheet's scrolling box (the kit's GlassSheet and the mock-up's Sheet: the second child). */
const scrollBox = (sel) => `${sel} > div:nth-child(2)`;
const scrollToEnd = async (page, sel) => {
  await page.$eval(scrollBox(sel), (el) => (el.scrollTop = el.scrollHeight));
  await sleep(500);
};
const scrollToEl = async (page, sel, target, offset = 12) => {
  await page.$eval(
    scrollBox(sel),
    (el, [s, o]) => {
      const t = el.querySelector(s);
      el.scrollTop += t.getBoundingClientRect().top - el.getBoundingClientRect().top - o;
    },
    [target, offset],
  );
  await sleep(500);
};
const openYou = async (page) => {
  await mapReady(page);
  await sleep(900);
  await page.click('[data-control="you"]');
  await page.waitForSelector('[data-sheet="you"]');
};

async function stills() {
  // 1. The mock-up's You sheet, top and bottom.
  const { ctx: mctx, page: mock } = await open('/lab/halftone-map?v=r7');
  await mock.waitForSelector('[data-control="you"]');
  await sleep(2000);
  await mock.click('[data-control="you"]');
  await mock.waitForSelector('[data-r7-sheet="you"]');
  await sleep(1400);
  const mockTop = await png(mock);
  await scrollToEnd(mock, '[data-r7-sheet="you"]');
  const mockEnd = await png(mock);
  await mctx.close();

  // 2. The build: /you over the map, top and bottom, then the DNA, Sessions, a session, Back.
  const { ctx, page, sent } = await open('/');
  await openYou(page);
  await page.waitForSelector('[data-sheet="you"] [data-you-stats]');
  await page.waitForSelector('[data-you-helix] [data-dna-helix] canvas', { timeout: 15000 }).catch(() => check('helix canvas drawn', false));
  await sleep(1600);
  const s = await page.evaluate(() => {
    const cs = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e) : null; };
    const sheet = document.querySelector('[data-sheet="you"]');
    return {
      path: location.pathname,
      detent: sheet.getAttribute('data-detent'),
      name: document.querySelector('[data-you-header] h2')?.textContent,
      nameLook: `${cs('[data-you-header] h2')?.fontSize} ${cs('[data-you-header] h2')?.fontWeight} ${cs('[data-you-header] h2')?.fontFamily.slice(0, 20)}`,
      header: document.querySelector('[data-you-header]')?.textContent,
      levels: (sheet.textContent.match(/Level \d/g) ?? []).length,
      numbers: [...document.querySelectorAll('[data-you-stat]')].map((e) => `${e.getAttribute('data-you-stat')}=${e.querySelector('.type-number')?.textContent}`).join(' '),
      numberWeight: cs('[data-you-stat] .type-number')?.fontWeight,
      bars: [...document.querySelectorAll('[data-you-bar]')].map((e) => e.getAttribute('data-sends')).join(','),
      current: cs('[data-you-bar][data-current]')?.backgroundColor,
      style: `${document.querySelector('[data-dna-style]')?.textContent} ${cs('[data-dna-style]')?.fontWeight}`,
      rows: [...sheet.querySelectorAll('[data-row]')].map((r) => r.getAttribute('data-row')).join(' '),
      rowText: [...sheet.querySelectorAll('[data-row]')].map((r) => r.textContent.trim()).join(' | '),
      hudUp: document.querySelector('[data-map-first-hud]')?.getAttribute('data-sheet-up'),
    };
  });
  check('You: /you, full height', s.path === '/you' && s.detent === 'full', `${s.path} ${s.detent}`);
  check('You: header Mathew at Silver Street, name 20px 800 Bricolage', s.name === 'Mathew' && /Silver Street/.test(s.header) && /^20px 800 .*Bricolage/.test(s.nameLook), `${s.name}, ${s.nameLook}`);
  check('You: level shows once', s.levels === 1, `${s.levels}`);
  check("You: the mock-up's three numbers (41, V6, walls)", /month=41/.test(s.numbers) && /hardest=V6/.test(s.numbers) && s.numberWeight === '800', `${s.numbers}, ${s.numberWeight}`);
  check("You: the mock-up's 8 weeks, this week turquoise", s.bars === '6,9,4,11,7,12,9,14' && s.current === 'rgb(121, 193, 180)', `${s.bars}; ${s.current}`);
  check('You: DNA style name at 800', s.style === 'Undertow 800', s.style);
  check('You: rows Projects, Sessions, Feed, Inbox, then Settings; no Profile', s.rows === 'you-projects you-sessions you-feed you-inbox you-settings', s.rowText);
  check('You: the map controls step aside', s.hudUp === 'true', s.hudUp);
  const buildTop = await png(page);
  await pair(
    'you-vs-mockup',
    ['Mock-up: lab/halftone-map?v=r7, You', mockTop],
    ['Build: /you over the map', buildTop],
    "Same order: header, numbers, 8 weeks, DNA. The build adds the level and XP under the name and draws the real 3D helix where the mock-up has a placeholder. Walls climbed counts Silver Street's 6 named walls.",
  );
  await jpeg(page, 'you-top');
  await scrollToEnd(page, '[data-sheet="you"]');
  const buildEnd = await png(page);
  await pair('you-vs-mockup-rows', ['Mock-up: the rows', mockEnd], ['Build: the rows', buildEnd], 'Lists opens in Projects and Crew is parked (owner 2026-12-14); Sessions and Feed take their places. Settings in its own group in both.');

  // The DNA unravelled in its frame: the style name, the bars, a skill's card and Wind it up as a glass pill.
  await scrollToEl(page, '[data-sheet="you"]', '[data-you-helix]', 10);
  await page.click('[data-you-helix] [data-dna-helix]');
  await page.waitForSelector('[data-you-helix] [data-climber-dna][data-dna-view="bars"]');
  await sleep(600);
  await page.click('[data-dna-bar="holds-crimp"]');
  await sleep(500);
  const wind = await page.$eval('[data-dna-wind]', (e) => {
    const c = getComputedStyle(e);
    return { line: c.textDecorationLine, radius: c.borderTopLeftRadius, fill: c.backgroundColor, blur: c.backdropFilter || c.webkitBackdropFilter, h: Math.round(e.getBoundingClientRect().height) };
  });
  check('Wind it up: a glass pill, not underlined', wind.line === 'none' && parseFloat(wind.radius) >= 18 && wind.fill !== 'rgba(0, 0, 0, 0)' && /blur/.test(wind.blur), `${wind.line}, radius ${wind.radius}, ${wind.fill}, ${wind.blur}, ${wind.h}px`);
  await scrollToEl(page, '[data-sheet="you"]', '[data-you-helix]', 10);
  await jpeg(page, 'you-dna-bars');

  // Sessions, pushed inside the sheet.
  await page.click('[data-row="you-sessions"]');
  await page.waitForSelector('[data-you-sessions]');
  await sleep(700);
  const sess = await page.evaluate(() => ({
    title: document.querySelector('[data-sheet="you"] [data-sheet-handle] h2')?.textContent,
    rows: document.querySelectorAll('[data-you-sessions] [data-row^="session-"]').length,
    back: document.querySelector('[data-sheet="you"] [data-control="back"]')?.getAttribute('aria-label'),
  }));
  check('Sessions: pushed, every session, Back to your profile', sess.title === 'Sessions' && sess.rows === MINE.length && sess.back === 'Back to your profile', `${sess.title}, ${sess.rows} rows, ${sess.back}`);
  await jpeg(page, 'you-sessions');

  // A session of mine: the one session screen, with Edit and Delete on my sends.
  await page.click(`[data-row="session-${MY_ID}"]`);
  await page.waitForSelector(`[data-glass-session="${MY_ID}"]`);
  await sleep(800);
  const one = await page.evaluate((id) => ({
    title: document.querySelector('[data-sheet="you"] [data-sheet-handle] h2')?.textContent,
    sub: document.querySelector('[data-sheet="you"] [data-sheet-handle] p')?.textContent,
    menus: document.querySelectorAll(`[data-glass-session="${id}"] [data-ascent-menu]`).length,
    notScored: document.querySelector(`[data-glass-session="${id}"] [data-scored="false"]`)?.textContent,
    note: document.querySelector(`[data-glass-session="${id}"] [data-session-note]`)?.textContent,
    back: document.querySelector('[data-sheet="you"] [data-control="back"]')?.getAttribute('aria-label'),
  }), MY_ID);
  check('Session: titled with the day, the gym and time under it', /, /.test(one.title ?? '') && /Silver Street · 6:12 PM · 1h 52m/.test((one.sub ?? '').replace(/\s/g, ' ')), `${one.title} / ${one.sub}`);
  check('Session: Edit / Delete on each of my sends, a note, a Not scored send', one.menus === 9 && /Not scored/.test(one.notScored ?? '') && one.note === 'Left heel, then the pinch.', `${one.menus} menus; ${one.notScored}; ${one.note}`);
  check('Session: Back to your sessions', one.back === 'Back to your sessions', one.back);
  await jpeg(page, 'you-session');
  await page.click(`[data-ascent-menu="${MY_DAY}-2"] button`);
  await page.waitForSelector('[data-ascent-actions]');
  await sleep(450);
  await jpeg(page, 'you-session-menu');
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.waitForSelector('[data-ascent-confirm]');
  await sleep(450);
  const del = await page.$eval('[data-ascent-confirm]', (e) => ({ text: e.textContent, red: getComputedStyle(e.querySelector('[data-control="send-delete"]')).color }));
  check('Delete asks first, in red, and sends nothing yet', /Delete this send\? This can.t be undone\./.test(del.text) && del.red === 'rgb(241, 80, 96)' && sent.length === 0, `${del.red}; ${sent.length} sent`);
  await page.$eval('[data-ascent-confirm]', (e) => e.scrollIntoView({ block: 'center' }));
  await sleep(300);
  await jpeg(page, 'you-session-delete');
  await page.click('[data-ascent-confirm] [data-control="send-delete-cancel"]');
  await sleep(300);

  // Back twice: the DNA is as it was (bars, the crimp card) and where it was scrolled.
  await page.click('[data-sheet="you"] [data-control="back"]');
  await page.waitForSelector('[data-you-sessions]');
  await sleep(500);
  await page.click('[data-sheet="you"] [data-control="back"]');
  await page.waitForSelector('[data-you-stats]');
  await sleep(700);
  const kept = await page.evaluate(() => ({
    view: document.querySelector('[data-climber-dna]')?.getAttribute('data-dna-view'),
    card: document.querySelector('[data-dna-card]')?.textContent ?? '',
    path: location.pathname,
  }));
  check('After Back: the DNA still unravelled, the crimp card still open', kept.view === 'bars' && /Crimp V4/.test(kept.card), `${kept.view}; ${kept.card.slice(0, 50)}`);
  await jpeg(page, 'you-dna-after-back');
  // Escape winds the DNA up and leaves the sheet open; a second Escape closes it.
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-climber-dna][data-dna-view="helix"]', { timeout: 8000 }).catch(() => {});
  const afterEsc = await page.evaluate(() => ({ view: document.querySelector('[data-climber-dna]')?.getAttribute('data-dna-view'), sheet: !!document.querySelector('[data-sheet="you"]') }));
  check('Escape winds the DNA up, the sheet stays', afterEsc.view === 'helix' && afterEsc.sheet, JSON.stringify(afterEsc));
  await ctx.close();

  // 3. Signed out and an unfinished profile: half height, one line, one pill, then Settings.
  for (const [name, me, line, cta] of [
    ['you-signed-out', null, 'Sign in to see your sends, your weeks and your Climber DNA.', 'Sign in'],
    ['you-unfinished', UNFINISHED, 'Finish your profile to see your sends.', 'Finish profile'],
  ]) {
    const { ctx: c, page: p } = await open('/', { me });
    await openYou(p);
    await p.waitForSelector(`[data-sheet="you"] [data-${name === 'you-signed-out' ? 'you-signed-out' : 'you-unfinished'}]`);
    await sleep(1400);
    const o = await p.evaluate(() => {
      const sheet = document.querySelector('[data-sheet="you"]');
      const settings = document.querySelector('[data-row="you-settings"]')?.getBoundingClientRect();
      const pill = [...sheet.querySelectorAll('button')].find((b) => /Sign in|Finish profile/.test(b.textContent));
      const pc = pill ? getComputedStyle(pill) : null;
      return {
        detent: sheet.getAttribute('data-detent'),
        text: sheet.textContent,
        rows: [...sheet.querySelectorAll('[data-row]')].map((r) => r.getAttribute('data-row')).join(' '),
        settingsBottom: settings ? Math.round(settings.bottom) : null,
        pill: pc ? `${pc.borderTopLeftRadius} ${pc.textDecorationLine}` : null,
        empty: !!document.querySelector('[data-you-stats], [data-you-chart], [data-you-helix]'),
      };
    });
    check(`${name}: half height, the line, the ${cta} pill, then Settings in view, nothing empty`, o.detent === 'half' && o.text.includes(line) && o.text.includes(cta) && o.rows === 'you-settings' && o.settingsBottom !== null && o.settingsBottom < 844 && !o.empty, `${o.detent}; rows ${o.rows}; settings bottom ${o.settingsBottom}; pill ${o.pill}`);
    await jpeg(p, name);
    await c.close();
  }

  // 4. The Feed sheet's rows on the kit, a session from it, and its climber's own sheet.
  {
    const { ctx: c, page: p } = await open('/feed');
    await p.waitForSelector(`[data-sheet="feed"] [data-feed-post-id="${LENA_ID}"]`);
    await sleep(1200);
    const f = await p.evaluate((id) => ({
      rows: document.querySelectorAll(`[data-feed-post-id="${id}"] .vekt-glass-row`).length,
      person: document.querySelector('[data-person="u-lena"]')?.getAttribute('aria-label'),
    }), LENA_ID);
    check('Feed: the post is kit rows, the initial opens the climber', f.rows >= 1 && f.person === "Open Lena K.'s profile", `${f.rows} rows; ${f.person}`);
    await jpeg(p, 'feed');
    await p.click(`[data-feed-post-id="${LENA_ID}"] button.vekt-glass-row`);
    await p.waitForSelector(`[data-glass-session="${LENA_ID}"]`);
    await sleep(900);
    const fs2 = await p.evaluate(() => ({
      back: document.querySelector('[data-sheet="feed"] [data-control="back"]')?.getAttribute('aria-label'),
      person: document.querySelector('[data-row="person"]')?.textContent,
      menus: document.querySelectorAll('[data-ascent-menu]').length,
    }));
    check("Feed session: Back to the feed, the climber's row, no Edit / Delete on someone else's sends", fs2.back === 'Back to the feed' && /Lena K\./.test(fs2.person ?? '') && fs2.menus === 0, `${fs2.back}; ${fs2.person}; ${fs2.menus}`);
    await jpeg(p, 'feed-session');
    await p.click('[data-row="person"]');
    await p.waitForSelector('[data-sheet="profile"] [data-profile-page="u-lena"]');
    await sleep(1200);
    check('The climber row goes to /climber/$id, their own sheet', path(p) === '/climber/u-lena', path(p));
    await jpeg(p, 'climber-from-feed');
    await c.close();
  }

  // 5. /session/$id: the same screen as a sheet of its own, at full height; More has Report and Block.
  {
    const { ctx: c, page: p } = await open(`/session/${LENA_ID}`);
    await p.waitForSelector(`[data-sheet="session"] [data-glass-session="${LENA_ID}"]`);
    await sleep(1200);
    const detent = await p.$eval('[data-sheet="session"]', (e) => e.getAttribute('data-detent'));
    check('Session sheet: full height', detent === 'full', detent);
    await p.click('[data-sheet="session"] [data-control="more"]');
    await sleep(500);
    const items = await p.$$eval('[role="menuitem"]', (els) => els.map((e) => e.textContent.trim()));
    check('Session sheet: More has Report and Block', items.some((t) => /^Report Lena K\./.test(t)) && items.some((t) => /^Block Lena K\./.test(t)), items.join(' | '));
    await jpeg(p, 'session-more');
    await c.close();
  }

  // 5a. The same on a desktop: the session sheet at full height in its left column.
  {
    const { ctx: c, page: p } = await open(`/session/${LENA_ID}`, { w: 1280, h: 800 });
    await p.waitForSelector(`[data-sheet="session"] [data-glass-session="${LENA_ID}"]`);
    await sleep(1600);
    const o = await p.$eval('[data-sheet="session"]', (e) => {
      const r = e.getBoundingClientRect();
      return { detent: e.getAttribute('data-detent'), left: Math.round(r.left), width: Math.round(r.width) };
    });
    check('Session sheet, desktop: full height, a left column', o.detent === 'full' && o.width < 640, `${o.detent}; left ${o.left}, width ${o.width}`);
    await jpeg(p, 'session-desktop', 72);
    await c.close();
  }

  // 5b. A climber's link with the profile unfinished: told to finish it, at half height (the worker answers 403).
  {
    const { ctx: c, page: p } = await open('/climber/u-lena', { me: UNFINISHED });
    await p.waitForSelector('[data-sheet="profile"] [data-control="sign-in"]');
    await sleep(1400);
    const o = await p.$eval('[data-sheet="profile"]', (e) => ({ detent: e.getAttribute('data-detent'), text: e.textContent }));
    check('Climber, unfinished: half height, told to finish the profile, no load error', o.detent === 'half' && o.text.includes('Finish your profile to see this climber.') && o.text.includes('Finish profile') && !/Couldn.t load/.test(o.text), `${o.detent}; ${o.text}`);
    await jpeg(p, 'climber-unfinished');
    await c.close();
  }

  // 6. Projects: the New list row on the kit.
  {
    const { ctx: c, page: p } = await open('/projects');
    await p.waitForSelector('[data-sheet="projects"] [data-new-list]');
    await sleep(1200);
    const n = await p.$eval('[data-new-list]', (e) => `${e.tagName} ${e.className.includes('vekt-glass-row')}`);
    check('Projects: New list is a kit row', n === 'BUTTON true', n);
    await jpeg(p, 'projects');
    await c.close();
  }

  // 7. A desktop: the You sheet in its left column.
  {
    const { ctx: c, page: p } = await open('/', { w: 1280, h: 800 });
    await openYou(p);
    await p.waitForSelector('[data-you-stats]');
    await sleep(1600);
    await jpeg(p, 'desktop-you', 72);
    await c.close();
  }
}

try {
  await waitForServer();
  await stills();
} finally {
  await b.close();
}
console.log(checks.join('\n'));
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'console errors: none');
