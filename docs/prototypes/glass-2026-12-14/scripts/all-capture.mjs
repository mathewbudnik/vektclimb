// Stills of the integrated glass build (claude/glass-all) for docs/prototypes/glass-2026-12-14/all: the map at rest, a
// climb sheet over it, You, a profile, the feed, Settings, the setter overview, and the map with the switch off.
// 390x844 at DPR 2, GPU raster, signed in, the API mocked by route interception (the e2e Silver Street fixture plus
// the data the branch capture scripts used: profile-capture, social-capture, account-shots, climb-capture, and
// setter-a-mock.mjs for the setter). Every sheet is opened the way a climber opens it (dock, You rows, a mark tap),
// and each still gets checks of what it shows, and a list of the /api paths it asked for that no mock answered.
// JPEGs under 400 KB. setter-a-mock.mjs reads its fixtures from the claude/glass-setter-a worktree.
//   node all-capture.mjs        needs a vite server on PORT (5320)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { installSetterApi } from './setter-a-mock.mjs';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-all';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const { MADE_UP_DNA } = await import(`${ROOT}/apps/web/src/profile/dna/fixtures.ts`);
const PORT = process.env.PORT ?? '5320';
const BASE = `http://localhost:${PORT}`;
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/all`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const checks = [];
const check = (name, ok, got) => checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);

// ----- data -----
const SST_TEXT = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const SST = JSON.parse(SST_TEXT);
const WALL = new Map(SST.walls.map((w) => [w.id, w.name]));
const NOW = Date.now();
const H = 3_600_000;
const DAY = 24 * H;
const dayIn = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
const ago = (n) => dayIn(NOW - n * DAY);
const at = (day, h, m = 0) => {
  const [y, mo, d] = day.split('-').map(Number);
  return Date.UTC(y, mo - 1, d, h + 6, m);
};
const monday = (() => {
  const [y, mo, d] = ago(0).split('-').map(Number);
  const t = Date.UTC(y, mo - 1, d);
  return t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
})();
const graded = SST.climbs.filter((c) => /^V\d+$/.test(c.grade ?? '') && /^#[0-9a-f]{6}$/i.test(c.holdColor));
const pickGrades = (grades) => grades.map((g, i) => graded.filter((c) => c.grade === g)[i % 3] ?? graded[i]);

const ME = { id: 'u-me', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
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
const MINE = [[1, 9, 3, ['V5', 'V4', 'V4', 'V3', 'V3', 'V3', 'V2', 'V2', 'V1']], [3, 5, 1, ['V4', 'V3', 'V3', 'V2', 'V1']], [5, 8, 2, ['V5', 'V4', 'V3', 'V3', 'V2', 'V2', 'V2', 'V1']], [7, 6, 2, ['V4', 'V4', 'V3', 'V2', 'V2', 'V0']], [10, 7, 1, ['V6', 'V4', 'V3', 'V3', 'V2', 'V1', 'V1']]];
const SESSIONS = {
  sessions: MINE.map(([back, sends, flashes, grades]) => {
    const day = ago(back);
    return {
      gym: 'sst', day, start: at(day, 18, 12), end: at(day, 20, 4), sends, flashes, scored: sends, xp: sends * 30, walls: [],
      climbs: pickGrades(grades).map((c, i) => ({ ascentId: `a-${day}-${i}`, at: at(day, 18, 12 + i * 9), grade: c.grade, hold: 'x', wall: WALL.get(c.wallId) ?? 'Wall', flash: i < flashes, scored: true, reason: null })),
      tries: sends + 4,
    };
  }),
  weeks: [6, 9, 4, 11, 7, 12, 9, 14].map((sends, i) => ({ weekStart: dayIn(monday - (7 - i) * 7 * DAY), sends })),
};
const WEEKS = { goal: null, nextGoal: null, streak: 0, bestStreak: 0, weeks: Array.from({ length: 12 }, (_, i) => ({ weekStart: dayIn(monday - (11 - i) * 7 * DAY), goal: null, sessions: 0, met: false, sessionDays: [], sends: 0, flashes: 0, hardest: null })) };

// The feed (social-capture's cards).
const person = (userId, name, grade, following = true) => ({ userId, name, ink: null, grade, followable: true, following });
const tally = (respect, mine = false) => ({ counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: respect }, mine: mine ? ['RESPECT'] : [] });
const HOLD = { '#fc0d1b': 'Red', '#fd9827': 'Orange', '#fffd38': 'Yellow', '#389867': 'Green', '#376bfb': 'Blue', '#7f0f7e': 'Purple', '#fc28fc': 'Pink', '#000000': 'Black', '#ffffff': 'White' };
const climbsOn = (name) => SST.climbs.filter((c) => c.wallId === SST.walls.find((w) => w.name === name).id && /^V\d+$/.test(c.grade ?? ''));
const grades = (wall, n) => climbsOn(wall).slice(0, n).map((c) => ({ grade: c.grade, hold: HOLD[c.holdColor.toLowerCase()] ?? 'Grey' }));
const [lena, sam, kai, ana] = [person('lena', 'Lena Ortiz', 'V6'), person('sam', 'Sam Patel', 'V5'), person('kai', 'Kai Moreno', 'V4'), person('ana', 'Ana Brooks', 'V3')];
const sid = (p, t) => `${p.userId}:sst:${dayIn(t)}`;
const session = (p, t, over) => ({
  id: sid(p, t), type: 'session', at: t, person: p, gym: 'sst', day: dayIn(t), start: t - 2 * H, end: t, private: false, own: false,
  piecesTaken: [], pieceNames: [], sends: 0, hardest: null, flashes: 0, grades: [], moreGrades: 0, faNames: [], reactions: tally(0), comments: 0, ...over,
});
const FEED = {
  cards: [
    session(lena, NOW - 1.5 * H, { sends: 9, hardest: 'V6', flashes: 2, grades: [...grades('Zone 14', 4), ...grades('Zone 8', 4)], moreGrades: 1, reactions: tally(6), comments: 3 }),
    { id: 'm-sam-v6', type: 'milestone', at: NOW - 3 * H, person: sam, kind: 'grade', value: 'V6', detail: 'Comp Wall 14', congrats: 4, mine: false },
    session(person('u-me', 'Mathew', 'V4', false), NOW - 5 * H, { own: true, sends: 5, hardest: 'V4', flashes: 1, grades: grades('Portside', 5), reactions: tally(2), comments: 1 }),
    {
      id: 'tog-1', type: 'together', at: NOW - DAY - 2 * H, gym: 'sst', day: dayIn(NOW - DAY - 2 * H), start: NOW - DAY - 4 * H, end: NOW - DAY - 2 * H, pieceNames: [],
      people: [
        { person: kai, sessionId: sid(kai, NOW - DAY - 2 * H), sends: 6, hardest: 'V4', piecesTaken: [], reactions: tally(2, true) },
        { person: ana, sessionId: sid(ana, NOW - DAY - 2 * H), sends: 4, hardest: 'V3', piecesTaken: [], reactions: tally(1) },
      ],
    },
  ],
  nextBefore: null, caughtUp: true, suggestions: null,
};
const PROJECTS = { open: graded.slice(10, 14).map((c, i) => ({ climbId: c.id, gym: 'sst', wallId: c.wallId, wall: WALL.get(c.wallId), grade: c.grade, hold: 'x', holdColor: c.holdColor, setStartedAt: null, tries: 3 + i, sentOnTry: null, sentAt: null, createdAt: 1 })), sent: [], tries: 14 };

/** The climb page the worker would send, from the e2e fixture (climb-capture's climbPage). */
function climbPage(id) {
  const c = SST.climbs.find((x) => x.id === id) ?? graded[0];
  return {
    id, gymSlug: 'sst', wallId: c.wallId, wallName: WALL.get(c.wallId), grade: c.grade, gradeNumeric: c.gradeNumeric, kind: 'boulder', holdColor: c.holdColor, holdColor2: c.holdColor2,
    setDate: SST.walls.find((w) => w.id === c.wallId)?.setStartedAt ?? null, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 12, recentSenders: [], youSent: false, youProject: false, live: true,
    rating: { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null }, crowdStars: { average: 4.2, count: 18 },
  };
}
const COMMENTS = { items: [{ id: 'k1', author: person('u2', 'Ana', null, false), body: 'Left hand on the sloper first, then the rest goes.', at: NOW - 3 * H, own: false }], total: 1, nextCursor: null };

const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });

async function open(url, { mapFirst = true, setter = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  // Every /api path that got the catch-all 404, so a still showing an error or empty body is caught.
  const missed = [];
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript((on) => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
    if (on) localStorage.setItem('vekt.mapfirst', '1');
    else localStorage.removeItem('vekt.mapfirst');
  }, mapFirst);
  if (setter) {
    await installSetterApi(page, missed);
  } else {
    // Anything not mocked below answers 404 (the newest route is tried first).
    await page.route('**/api/**', (r) => (missed.push(new URL(r.request().url()).pathname), json(r, { error: 'not mocked' }, 404)));
    await page.route('**/api/gyms/sst', (r) => json(r, SST_TEXT));
    await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
    await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
    await page.route('**/api/gyms/*/popularity', (r) => json(r, { since: new Date(NOW - 7 * DAY).toISOString(), climbs: {} }));
    await page.route('**/api/gyms/*/friends-tonight', (r) => json(r, { climbs: {}, sends: 0, climbers: 0 }));
    await page.route('**/api/me?gym=*', (r) => json(r, ME));
    await page.route('**/api/me/profile', (r) => json(r, PROFILE));
    await page.route('**/api/me/dna', (r) => json(r, MADE_UP_DNA));
    await page.route('**/api/me/progress', (r) => json(r, PROGRESS));
    await page.route('**/api/me/sessions', (r) => json(r, SESSIONS));
    await page.route('**/api/me/weeks', (r) => json(r, WEEKS));
    await page.route('**/api/me/projects', (r) => json(r, PROJECTS));
    await page.route('**/api/me/lists', (r) => json(r, { lists: [] }));
    await page.route('**/api/me/lists?*', (r) => json(r, { lists: [] }));
    await page.route('**/api/me/inbox*', (r) => json(r, { items: [], unread: 2 }));
    await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: graded.slice(0, 5).map((c) => c.id), flashedIds: [] }));
    await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
    await page.route('**/api/me/following', (r) => json(r, { people: [{ userId: 'u3', name: 'Lena' }, { userId: 'u2', name: 'Sam' }] }));
    await page.route('**/api/me/imports', (r) => json(r, { imports: [] }));
    await page.route('**/api/blocks', (r) => json(r, { blocked: [] }));
    await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: ago(0) }));
    await page.route('**/api/beta/status', (r) => json(r, { enabled: false }));
    await page.route('**/api/auth/get-session', (r) => json(r, { session: { id: 's' }, user: { id: 'u-me', email: 'climber@example.com', name: 'Mathew' } }));
    await page.route('**/api/auth/providers', (r) => json(r, { google: true, magicLink: false, preview: false, apple: false, emailOtp: true, devSignIn: false }));
    await page.route('**/api/setter/me', (r) => json(r, { error: 'unauthorized' }, 401));
    await page.route('**/api/push/key', (r) => json(r, { publicKey: null }));
    await page.route('**/api/feed?*', (r) => json(r, FEED));
    await page.route('**/api/climbs/*', (r) => json(r, climbPage(new URL(r.request().url()).pathname.split('/').pop())));
    await page.route('**/api/climbs/*/comments', (r) => json(r, COMMENTS));
    await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  }
  await page.goto(`${BASE}${url}`);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, missed };
}
/** The 404'd paths since the last still, printed under its name. */
const notMocked = {};
const took = (name, missed) => {
  notMocked[name] = [...new Set(missed.splice(0))];
};
const mapReady = async (page) => {
  await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]', { timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 10000 });
};
const path = (page) => new URL(page.url()).pathname;
async function jpeg(page, name) {
  const file = `${OUT}/${name}.jpg`;
  for (const quality of [80, 70, 60]) {
    await page.screenshot({ path: file, type: 'jpeg', quality });
    if (fs.statSync(file).size < 400 * 1024) break;
  }
  const kb = Math.round(fs.statSync(file).size / 1024);
  check(`${name}.jpg under 400 KB`, kb < 400, `${kb} KB`);
}
/** The map under a glass sheet stays live: not inert, its HUD mounted. */
const mapLive = (page) => page.evaluate(() => ({ inert: !!document.querySelector('[data-map-region][inert], [inert] [data-map-viewport]'), hud: !!document.querySelector('[data-map-first-hud]'), dock: !!document.querySelector('[data-dock-bar]') }));
async function closeSheet(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[data-sheet]') && location.pathname === '/', null, { timeout: 5000 });
  await sleep(600);
}
async function fromYou(page, row, sheet) {
  await page.click('[data-control="you"]');
  await page.waitForSelector('[data-sheet="you"]');
  await sleep(700);
  if (!row) return;
  await page.click(`[data-row="${row}"]`);
  await page.waitForSelector(`[data-sheet="${sheet}"]`);
}

try {
  // 01 to 06: one page, the way a climber goes through it.
  const { ctx, page, missed } = await open('/');
  await mapReady(page);
  await sleep(1500);
  const rest = await page.evaluate(() => ({ hud: !!document.querySelector('[data-map-first-hud]'), dock: getComputedStyle(document.querySelector('[data-dock-bar]')).opacity, sheets: document.querySelectorAll('[data-sheet]').length, tabBar: !!document.querySelector('nav[aria-label="Main"]') }));
  check('01 rest: map-first HUD, dock shown, no sheet, no tab bar', rest.hud && rest.dock === '1' && rest.sheets === 0 && !rest.tabBar, JSON.stringify(rest));
  await jpeg(page, '01-rest');
  took('01-rest', missed);

  // A tap on a zone's count closes in on it; a tap on a mark opens its climb sheet.
  const count = page.locator('[data-zone-count] [data-count-zone]').first();
  const box = await count.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForSelector('[data-left-climb]', { timeout: 8000 });
  await sleep(1200);
  const marks = await page.locator('[data-left-climb]').evaluateAll((els) =>
    els.flatMap((e) => {
      const r = e.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      return x > 40 && x < innerWidth - 40 && y > 80 && y < innerHeight * 0.42 && document.elementFromPoint(x, y)?.closest('[data-left-climb]') === e ? [{ id: e.getAttribute('data-climb-id'), x, y }] : [];
    }),
  );
  check('02 marks in the top of the screen to tap', marks.length > 0, marks.length);
  const mark = marks[0];
  await page.mouse.click(mark.x, mark.y);
  await page.waitForSelector('[data-sheet="climb"]');
  await sleep(1600);
  const live2 = await mapLive(page);
  check('02 climb sheet at /climb/<id>, the map live under it', path(page) === `/climb/${mark.id}` && !live2.inert && live2.hud && live2.dock, `${path(page)} ${JSON.stringify(live2)}`);
  await jpeg(page, '02-climb-sheet');
  took('02-climb-sheet', missed);
  await closeSheet(page);

  await fromYou(page);
  const you = await page.evaluate(() => [...document.querySelectorAll('[data-sheet="you"] [data-row]')].map((r) => r.getAttribute('data-row')).join(' '));
  check('03 You sheet with its rows', /you-profile/.test(you) && /you-settings/.test(you), you);
  await jpeg(page, '03-you');
  took('03-you', missed);
  await closeSheet(page);

  await fromYou(page, 'you-profile', 'profile');
  await sleep(2500);
  const live4 = await mapLive(page);
  check('04 profile sheet at /profile, the map live under it', path(page) === '/profile' && !live4.inert && live4.hud, `${path(page)} ${JSON.stringify(live4)}`);
  await jpeg(page, '04-profile');
  took('04-profile', missed);
  await closeSheet(page);

  await fromYou(page, 'you-feed', 'feed');
  await sleep(1800);
  const cards = await page.locator('[data-sheet="feed"]').innerText();
  check('05 feed sheet with the cards', path(page) === '/feed' && /Lena Ortiz/.test(cards), path(page));
  await jpeg(page, '05-feed');
  took('05-feed', missed);
  await closeSheet(page);

  await fromYou(page, 'you-settings', 'settings');
  await sleep(1400);
  check('06 settings sheet', path(page) === '/settings', path(page));
  await jpeg(page, '06-settings');
  took('06-settings', missed);
  await closeSheet(page);
  await ctx.close();

  // 07: the setter side, signed in as an admin of Silver Street.
  {
    const { ctx: c7, page: p7, missed: m7 } = await open('/setter/sst?view=list', { setter: true });
    await p7.waitForSelector('[data-setter-tab]');
    await p7.waitForSelector('text=Walls');
    await sleep(1200);
    const tabs = await p7.evaluate(() => [...document.querySelectorAll('[data-setter-tab]')].map((t) => `${t.getAttribute('data-setter-tab')}${t.getAttribute('aria-current') ? '*' : ''}`).join(' '));
    check('07 setter overview with its tabs, Gym current', /gym\*/.test(tabs), tabs);
    await jpeg(p7, '07-setter-overview');
    took('07-setter-overview', m7);
    await c7.close();
  }

  // 08: the switch off: the map as it was, with the tab bar.
  {
    const { ctx: c8, page: p8, missed: m8 } = await open('/', { mapFirst: false });
    await mapReady(p8);
    await p8.waitForSelector('nav[aria-label="Main"]');
    await sleep(1500);
    const off = await p8.evaluate(() => ({ tabBar: !!document.querySelector('nav[aria-label="Main"]'), hud: !!document.querySelector('[data-map-first-hud]'), sheets: document.querySelectorAll('[data-sheet]').length }));
    check('08 switch off: tab bar, no map-first HUD, no sheet', off.tabBar && !off.hud && off.sheets === 0, JSON.stringify(off));
    await jpeg(p8, '08-switch-off-map');
    took('08-switch-off-map', m8);
    await c8.close();
  }
} finally {
  await b.close();
  console.log(checks.join('\n'));
  for (const [name, paths] of Object.entries(notMocked)) console.log(`${name}: not mocked (404): ${paths.length ? paths.join(' ') : 'none'}`);
  console.log(errors.length ? `console errors (${errors.length}):\n${[...new Set(errors)].join('\n')}` : 'no console errors');
}
