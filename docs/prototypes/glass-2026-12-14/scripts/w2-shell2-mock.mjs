// The mocked API and page setup for the wave-2 shell stills (w2-shell2-capture.mjs). Copied from all-capture.mjs (the
// merged build's stills): the e2e Silver Street fixture plus the profile, feed and climb data the branch scripts used.
// Anything under /api that is not mocked answers 404 and is listed, so a still that shows an error is caught.
import { createRequire } from 'node:module';
import fs from 'node:fs';

export const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-shell2';
export const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const { MADE_UP_DNA } = await import(`${ROOT}/apps/web/src/profile/dna/fixtures.ts`);

export const SST_TEXT = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
export const SST = JSON.parse(SST_TEXT);
const WALL = new Map(SST.walls.map((w) => [w.id, w.name]));
const NOW = Date.now();
const H = 3_600_000;
const DAY = 24 * H;
const dayIn = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
const ago = (n) => dayIn(NOW - n * DAY);
const monday = (() => {
  const [y, mo, d] = ago(0).split('-').map(Number);
  const t = Date.UTC(y, mo - 1, d);
  return t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
})();
export const graded = SST.climbs.filter((c) => /^V\d+$/.test(c.grade ?? '') && /^#[0-9a-f]{6}$/i.test(c.holdColor));

export const ME = { id: 'u-me', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const PROFILE = { level: 7, xp: 4420, xpToNext: 480, wallMap: true, styles: { SLAB: 27, CRIMP: 12, OVERHANG: 41, COMPRESSION: 6, DYNAMIC: 3 }, titles: [], banners: [], faNames: [], faRights: [], history: [] };
const ROWS = [[6, 3, 0], [5, 14, 2], [4, 38, 9], [3, 71, 22], [2, 84, 27], [1, 62, 18], [0, 40, 10]].map(([grade, sends, flashes]) => ({ grade, sends, flashes }));
const ALL = { sends: 312, flashes: 88, hardest: 6, rows: ROWS };
const at = (day, h, m = 0) => {
  const [y, mo, d] = day.split('-').map(Number);
  return Date.UTC(y, mo - 1, d, h + 6, m);
};
const best = (value, day) => ({ value, previous: value - 1, ascentId: 'x', at: at(day, 19), gym: 'sst', day });
const PROGRESS = {
  pyramid: { d30: { sends: 41, flashes: 12, hardest: 6, rows: ROWS }, d90: ALL, all: ALL },
  bests: { hardestSend: best(6, ago(26)), hardestFlash: best(5, ago(45)), sessionSends: best(17, ago(38)), weekRun: { ...best(11, ago(60)), from: dayIn(monday - 13 * 7 * DAY), to: dayIn(monday - 3 * 7 * DAY) } },
  currentRun: 9,
  wallsSent: SST.walls.map((w) => ({ gym: 'sst', wall: w.name })),
};
const SESSIONS = { sessions: [], weeks: [6, 9, 4, 11, 7, 12, 9, 14].map((sends, i) => ({ weekStart: dayIn(monday - (7 - i) * 7 * DAY), sends })) };
const WEEKS = { goal: null, nextGoal: null, streak: 0, bestStreak: 0, weeks: Array.from({ length: 12 }, (_, i) => ({ weekStart: dayIn(monday - (11 - i) * 7 * DAY), goal: null, sessions: 0, met: false, sessionDays: [], sends: 0, flashes: 0, hardest: null })) };
const PROJECTS = { open: graded.slice(10, 14).map((c, i) => ({ climbId: c.id, gym: 'sst', wallId: c.wallId, wall: WALL.get(c.wallId), grade: c.grade, hold: 'x', holdColor: c.holdColor, setStartedAt: null, tries: 3 + i, sentOnTry: null, sentAt: null, createdAt: 1 })), sent: [], tries: 14 };

/** The climb page the worker would send, from the e2e fixture. */
export function climbPage(id) {
  const c = SST.climbs.find((x) => x.id === id) ?? graded[0];
  return {
    id, gymSlug: 'sst', wallId: c.wallId, wallName: WALL.get(c.wallId), grade: c.grade, gradeNumeric: c.gradeNumeric, kind: 'boulder', holdColor: c.holdColor, holdColor2: c.holdColor2,
    setDate: SST.walls.find((w) => w.id === c.wallId)?.setStartedAt ?? null, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 12, recentSenders: [], youSent: false, youProject: false, live: true,
    rating: { canRate: true, canVoteGrade: true, mine: null, stars: null, grade: null }, crowdStars: { average: 4.2, count: 18 },
  };
}

const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

export const launch = () => pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });

/**
 * A signed-in page at `url` (390x844 at DPR 2). `mapFirst` sets the switch; `game` turns the gym's game on or off;
 * `posts` collects POST /api/log bodies; `logStatus` answers them (200; 401 for "Sign in to sync"; 400 for a refused send;
 * 0 drops the connection, so the send waits in the queue). `touch`: a touch phone (trusted touches through CDP for a pinch).
 */
export async function open(b, base, url, { mapFirst = true, game = true, errors = [], posts = [], logStatus = 200, me = ME, viewport = { width: 390, height: 844 }, touch = false } = {}) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const missed = [];
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript((on) => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
    if (on) localStorage.setItem('vekt.mapfirst', '1');
    else localStorage.removeItem('vekt.mapfirst');
  }, mapFirst);
  await page.route('**/api/**', (r) => (missed.push(new URL(r.request().url()).pathname), json(r, { error: 'not mocked' }, 404)));
  await page.route('**/api/gyms/sst', (r) => json(r, game ? SST_TEXT : { ...SST, gym: { ...SST.gym, game: false } }));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/gyms/*/popularity', (r) => json(r, { since: new Date(NOW - 7 * DAY).toISOString(), climbs: Object.fromEntries(graded.slice(0, 40).map((c, i) => [c.id, (i % 7) + 1])) }));
  await page.route('**/api/gyms/*/friends-tonight', (r) => json(r, { climbs: Object.fromEntries(graded.slice(5, 9).map((c) => [c.id, 1])), sends: 4, climbers: 2 }));
  await page.route('**/api/me?gym=*', (r) => json(r, me));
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
  await page.route('**/api/me/following', (r) => json(r, { people: [] }));
  await page.route('**/api/me/imports', (r) => json(r, { imports: [] }));
  await page.route('**/api/me/reports', (r) => json(r, { reports: [] }));
  await page.route('**/api/reports/mine', (r) => json(r, { player: [], content: [] }));
  await page.route('**/api/blocks', (r) => json(r, { blocked: [] }));
  await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: ago(0) }));
  await page.route('**/api/beta/status', (r) => json(r, { enabled: false }));
  await page.route('**/api/auth/get-session', (r) => json(r, { session: { id: 's' }, user: { id: 'u-me', email: 'climber@example.com', name: 'Mathew' } }));
  await page.route('**/api/auth/providers', (r) => json(r, { google: true, magicLink: false, preview: false, apple: false, emailOtp: true, devSignIn: false }));
  await page.route('**/api/setter/me', (r) => json(r, { error: 'unauthorized' }, 401));
  await page.route('**/api/push/key', (r) => json(r, { publicKey: null }));
  await page.route('**/api/feed?*', (r) => json(r, { cards: [], nextBefore: null, caughtUp: true, suggestions: null }));
  await page.route('**/api/climbs/*', (r) => json(r, climbPage(new URL(r.request().url()).pathname.split('/').pop())));
  await page.route('**/api/climbs/*/comments', (r) => json(r, { items: [], total: 0, nextCursor: null }));
  await page.route('**/api/climbs/*/tries', (r) => json(r, { tries: 1 }));
  await page.route('**/api/gyms/*/page', (r) => json(r, { gym: { slug: 'sst', name: 'Silver Street' }, home: true, following: true, canPost: false, news: [], newThisWeek: [], newThisWeekTotal: 0, classics: [] }));
  await page.route('**/api/log', (r) => {
    const body = r.request().postDataJSON();
    posts.push(body);
    if (logStatus === 0) return r.abort('internetdisconnected');
    if (logStatus !== 200) return json(r, { error: 'nope' }, logStatus);
    return json(r, { accepted: body.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at', countsForTerritory: true, xp: 30 })), rejected: [], tier: { tier: 'CORE', provisional: false } });
  });
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  await page.goto(`${base}${url}`);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, missed };
}

export const mapReady = async (page) => {
  await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]', { timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 10000 });
};
