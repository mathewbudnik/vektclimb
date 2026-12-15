// The mocked climber API and page helpers for the wave-2 integrated build (claude/glass-w2-all): w2-all-tour.mjs and
// w2-all-contracts.mjs use it. The data is copied from the wave-2 area scripts (w2-shell2-mock for the map,
// w2-climb2-capture for the climb sheet and Your take, w2-you-capture for You, sessions and the feed, w2-account2-capture
// for Settings and the inbox). ROOT is the worktree this file is in. Anything under /api no mock answers is a 404 and is
// listed in `missed`, so a still that shows an error is caught.
import { createRequire } from 'node:module';
import fs from 'node:fs';

export const ROOT = new URL('../../../..', import.meta.url).pathname.replace(/\/$/, '');
export const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const { MADE_UP_DNA } = await import(`${ROOT}/apps/web/src/profile/dna/fixtures.ts`);
export const PORT = process.env.PORT ?? '5320';
export const BASE = `http://localhost:${PORT}`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
export const GPU_ARGS = ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'];

// ----- climber data (w2-you-capture, w2-climb2-capture, all-capture, w2-account2-capture) -----
export const SST_TEXT = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
export const SST = JSON.parse(SST_TEXT);
const SHOWN = [['Arch', 1, 3], ['Wave Wall', 4, 5], ['Hummingbird', 6, 12], ['Comp Wall', 13, 18], ['Geo', 19, 22]];
export const shown = (name) => {
  const n = /^Zone (\d+)$/.exec(name)?.[1];
  const hit = n && SHOWN.find(([, from, to]) => +n >= from && +n <= to);
  return hit ? `${hit[0]} ${n}` : /^(Portside|Starboard)$/.test(name) ? `Pearl ${name}` : name;
};
const WALL = new Map(SST.walls.map((w) => [w.id, shown(w.name)]));
export const NOW = Date.now();
const H = 3_600_000;
export const DAY = 24 * H;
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
export const graded = SST.climbs.filter((c) => /^V\d+$/.test(c.grade ?? '') && /^#[0-9a-f]{6}$/i.test(c.holdColor));
const pick = (grades) => grades.map((g, i) => graded.filter((c) => c.grade === g)[i % 3] ?? graded[i]);

export const ME = {
  id: 'u-me', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false },
  kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null }, ink: 'aqua', body: { heightCm: 178, reachCm: 183 },
  showName: true, privateAccount: false, push: { wallTaken: true, newSet: true, crewSend: true, league: true, bounties: true, comment: true, reply: true, respect: true, follow: true, friendGrade: true, quiet: true, devices: 1 },
};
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
const MINE = [
  [1, 9, 3, ['V5', 'V4', 'V4', 'V3', 'V3', 'V3', 'V2', 'V2', 'V1']],
  [3, 5, 1, ['V4', 'V3', 'V3', 'V2', 'V1']],
  [5, 8, 2, ['V5', 'V4', 'V3', 'V3', 'V2', 'V2', 'V2', 'V1']],
  [7, 6, 2, ['V4', 'V4', 'V3', 'V2', 'V2', 'V0']],
  [10, 7, 1, ['V6', 'V4', 'V3', 'V3', 'V2', 'V1', 'V1']],
  [13, 6, 2, ['V4', 'V3', 'V3', 'V2', 'V1', 'V0']],
];
const sessionOf = ([back, sends, flashes, grades]) => {
  const day = ago(back);
  return {
    gym: 'sst', day, start: at(day, 18, 12), end: at(day, 20, 4), sends, flashes, scored: sends, xp: sends * 30, walls: [],
    climbs: pick(grades).map((c, i) => ({ ascentId: `a-${day}-${i}`, at: at(day, 18, 12 + i * 9), grade: c.grade, hold: 'x', wall: WALL.get(c.wallId) ?? 'Wall', flash: i < flashes, scored: true, reason: null })),
    tries: sends + 4,
  };
};
const SESSIONS = { sessions: MINE.map(sessionOf), weeks: [6, 9, 4, 11, 7, 12, 9, 14].map((sends, i) => ({ weekStart: dayIn(monday - (7 - i) * 7 * DAY), sends })) };
const WEEKS = { goal: null, nextGoal: null, streak: 0, bestStreak: 0, weeks: [] };
const PROJECTS = {
  open: graded.slice(10, 14).map((c, i) => ({ climbId: c.id, gym: 'sst', wallId: c.wallId, wall: WALL.get(c.wallId), grade: c.grade, hold: 'x', holdColor: c.holdColor, setStartedAt: null, tries: 3 + i, sentOnTry: null, sentAt: null, createdAt: 1 })),
  sent: graded.slice(20, 22).map((c, i) => ({ climbId: c.id, gym: 'sst', wallId: c.wallId, wall: WALL.get(c.wallId), grade: c.grade, hold: 'x', holdColor: c.holdColor, setStartedAt: null, tries: 6 + i, sentOnTry: 6 + i, sentAt: NOW - (3 + i) * DAY, createdAt: 1 })),
  tries: 26,
};
const MY_DAY = ago(1);
export const MY_ID = `u-me:sst:${MY_DAY}`;
const person = (userId, name, following = false) => ({ userId, name, ink: null, grade: 'V6', followable: userId !== 'u-me', following });
const MY_DETAIL = {
  id: MY_ID, person: person('u-me', 'Mathew'), own: true, private: false, gym: 'sst', day: MY_DAY, startAt: at(MY_DAY, 18, 12), minutes: 112,
  sends: 9, flashes: 3, hardest: 'V5', piecesTaken: [], pieceNames: [], tries: 13,
  climbs: pick(MINE[0][3]).map((c, i) => ({
    ascentId: `${MY_DAY}-${i}`, climbId: c.id, clipId: null, at: at(MY_DAY, 18, 20 + i * 11), grade: c.grade, hold: 'Hold', holdHex: c.holdColor, wall: WALL.get(c.wallId) ?? 'Wall',
    flash: i < 3, scored: i !== 4, reason: i === 4 ? 'stale' : null, sentOnTry: i < 3 ? 1 : 2 + (i % 3), note: i === 2 ? 'Left heel, then the pinch.' : null, canMoveDay: true,
  })),
  reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 6 }, mine: [] }, comments: [],
};
// The feed: all-capture's cards (social-capture's), Lena's session, Sam's milestone, mine, and a together card.
const fperson = (userId, name, grade, following = true) => ({ userId, name, ink: null, grade, followable: true, following });
const tally = (respect, mine = false) => ({ counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: respect }, mine: mine ? ['RESPECT'] : [] });
const HOLD = { '#fc0d1b': 'Red', '#fd9827': 'Orange', '#fffd38': 'Yellow', '#389867': 'Green', '#376bfb': 'Blue', '#7f0f7e': 'Purple', '#fc28fc': 'Pink', '#000000': 'Black', '#ffffff': 'White' };
const climbsOn = (name) => SST.climbs.filter((c) => c.wallId === SST.walls.find((w) => w.name === name)?.id && /^V\d+$/.test(c.grade ?? ''));
const grades = (wall, n) => climbsOn(wall).slice(0, n).map((c) => ({ grade: c.grade, hold: HOLD[c.holdColor.toLowerCase()] ?? 'Grey' }));
const [lena, sam, kai, ana] = [fperson('lena', 'Lena Ortiz', 'V6'), fperson('sam', 'Sam Patel', 'V5'), fperson('kai', 'Kai Moreno', 'V4'), fperson('ana', 'Ana Brooks', 'V3')];
const sid = (p, t) => `${p.userId}:sst:${dayIn(t)}`;
const card = (p, t, over) => ({
  id: sid(p, t), type: 'session', at: t, person: p, gym: 'sst', day: dayIn(t), start: t - 2 * H, end: t, private: false, own: false,
  piecesTaken: [], pieceNames: [], sends: 0, hardest: null, flashes: 0, grades: [], moreGrades: 0, faNames: [], reactions: tally(0), comments: 0, ...over,
});
const FEED = {
  cards: [
    card(lena, NOW - 1.5 * H, { sends: 9, hardest: 'V6', flashes: 2, grades: [...grades('Zone 14', 4), ...grades('Zone 8', 4)], moreGrades: 1, reactions: tally(6), comments: 3 }),
    { id: 'm-sam-v6', type: 'milestone', at: NOW - 3 * H, person: sam, kind: 'grade', value: 'V6', detail: 'Comp Wall 14', congrats: 4, mine: false },
    card(fperson('u-me', 'Mathew', 'V4', false), NOW - 5 * H, { own: true, sends: 5, hardest: 'V4', flashes: 1, grades: grades('Portside', 5), reactions: tally(2), comments: 1 }),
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
/** Someone else's session from the feed (its card's id is `{userId}:sst:{day}`): seven sends, Report and Block in More. */
const otherDetail = (userId, day) => {
  const p = [lena, sam, kai, ana].find((x) => x.userId === userId) ?? fperson(userId, 'Lena Ortiz', 'V6');
  return {
    id: `${userId}:sst:${day}`, person: p, own: false, private: false, gym: 'sst', day, startAt: at(day, 17, 40), minutes: 95, sends: 7, flashes: 2, hardest: 'V6', piecesTaken: [], pieceNames: [],
    climbs: pick(['V6', 'V5', 'V5', 'V4', 'V4', 'V3', 'V2']).map((c, i) => ({ ascentId: `${day}-${i}`, climbId: c.id, clipId: null, at: at(day, 17, 50 + i * 9), grade: c.grade, hold: 'Hold', holdHex: c.holdColor, wall: WALL.get(c.wallId) ?? 'Wall', flash: i < 2, scored: true, reason: null })),
    reactions: tally(6), comments: [],
  };
};
const INBOX_WALL = SST.walls[0];
const INBOX_CLIMB = SST.climbs.find((c) => c.wallId === INBOX_WALL.id && /^V\d+$/.test(c.grade ?? '')) ?? SST.climbs[0];
const INBOX = {
  unread: 3,
  items: [
    { id: 'c1', kind: 'comment', at: NOW - 6 * 60e3, title: 'Lena commented on your session', detail: 'That Pearl finish is so good. Heel hook?', href: `/session/${encodeURIComponent(MY_ID)}` },
    { id: 'f1', kind: 'follow', at: NOW - 40 * 60e3, title: 'Sam followed you', detail: null, href: '/climber/u2' },
    { id: 'w1', kind: 'wall_taken', at: NOW - 2 * H, title: `Ana took ${shown(INBOX_WALL.name)}`, detail: '2 more sends take it back', href: `/?gym=sst&wall=${encodeURIComponent(INBOX_WALL.id)}`, cta: 'Take it back' },
    { id: 'r1', kind: 'respect', at: NOW - 26 * H, title: 'Lena gave you Respect', detail: null, href: `/session/${encodeURIComponent(MY_ID)}` },
    { id: 's1', kind: 'new_set', at: NOW - 2 * DAY, title: `New set on ${shown(INBOX_WALL.name)}`, detail: '6 climbs, V1 to V7', href: `/?gym=sst&wall=${encodeURIComponent(INBOX_WALL.id)}` },
    { id: 'p1', kind: 'reply', at: NOW - 3 * DAY, title: `Jo also commented on ${INBOX_CLIMB.grade} on ${shown(INBOX_WALL.name)}`, detail: 'Left hand pinch, then trust the smear.', href: `/climb/${encodeURIComponent(INBOX_CLIMB.id)}` },
  ],
};
export const COMP = 'sst-c2234288'; // Blue V1, Comp Wall 13 (w2-climb2-capture)
export const others = (n) => Array.from({ length: n }, (_, i) => ({ stars: [4, 5, 4, 3, 5][i % 5], gradeVote: [1, 0, 1, -1, 0, 1][i % 6] }));
const COMMENTS = [
  { id: 'k1', author: person('u2', 'Ana'), body: 'Left hand on the sloper first, then the rest goes.', at: NOW - 3 * H, own: false },
  { id: 'k2', author: person('u3', 'Jo'), body: 'The top is the hard bit.', at: NOW - 26 * H, own: false },
];


// ----- climber pages -----

/**
 * A climber's page at `url`, 390x844 at DPR 2. `me` null = signed out; `welcomed` false shows the welcome poster.
 * `s` keeps what the worker would keep for the climb sheet: sent climb ids and ratings (w2-climb2-capture's state).
 */
export async function open(b, url, { me = ME, gym = 'sst', welcomed = true, st = {}, mapFirst = true, errors = [] } = {}) {
  const s = { sent: [], ratings: {}, posts: [], ...st };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const missed = [];
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript(({ g, welcomed, on }) => {
    if (g) localStorage.setItem('vekt.gym', g);
    if (welcomed) localStorage.setItem('vekt.welcomed', '1');
    if (on) localStorage.setItem('vekt.mapfirst', '1');
    else localStorage.removeItem('vekt.mapfirst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
  }, { g: gym, welcomed, on: mapFirst });
  const ratingOf = (id) => {
    const r = s.ratings[id] ?? { mine: null, others: [] };
    if (!s.sent.includes(id)) return { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null };
    const mine = r.mine && (r.mine.stars !== null || r.mine.gradeVote !== null) ? r.mine : null;
    const n = r.others.filter((o) => o.stars !== null).length;
    return { canRate: true, canVoteGrade: true, mine, stars: mine?.stars ? { othersNeeded: Math.max(0, 3 - n), average: 4.2 } : null, grade: null };
  };
  const crowdOf = (id) => {
    const r = s.ratings[id] ?? { mine: null, others: [] };
    const all = [...r.others.filter((o) => o.stars !== null).map((o) => o.stars), ...(r.mine?.stars ? [r.mine.stars] : [])];
    return all.length >= 3 ? { average: Math.round((all.reduce((a, x) => a + x, 0) / all.length) * 10) / 10, count: all.length } : null;
  };
  const climbPage = (id) => {
    const c = SST.climbs.find((x) => x.id === id) ?? graded[0];
    const w = SST.walls.find((x) => x.id === c.wallId);
    const youSent = s.sent.includes(id);
    return {
      id, gymSlug: 'sst', wallId: c.wallId, wallName: shown(w?.name ?? 'Wall'), grade: c.gradeNumeric === null ? c.grade : `V${c.gradeNumeric}`, gradeNumeric: c.gradeNumeric, kind: 'boulder', holdColor: c.holdColor, holdColor2: c.holdColor2,
      setDate: w?.setStartedAt ?? null, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 12,
      recentSenders: youSent ? [{ id: 'u-me', name: 'Mathew', at: NOW - 60_000, flash: false }] : [], youSent, youProject: false, live: true,
      rating: me ? ratingOf(id) : null, crowdStars: crowdOf(id),
    };
  };
  await page.route('**/api/**', (r) => (missed.push(new URL(r.request().url()).pathname), json(r, { error: 'not mocked' }, 404)));
  await page.route('**/api/gyms/sst', (r) => json(r, SST_TEXT));
  await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
  await page.route('**/api/gyms/*/popularity', (r) => json(r, { since: new Date(NOW - 7 * DAY).toISOString(), climbs: Object.fromEntries(graded.map((c, i) => [c.id, ((i * 7) % 11) + (i % 5 === 0 ? 6 : 0)])) }));
  await page.route('**/api/gyms/*/friends-tonight', (r) => json(r, { climbs: Object.fromEntries(graded.slice(5, 9).map((c) => [c.id, 1])), sends: 4, climbers: 2 }));
  await page.route('**/api/gyms/*/page', (r) => json(r, { gym: { slug: 'sst', name: 'Silver Street' }, home: true, following: true, canPost: false, news: [], newThisWeek: [], newThisWeekTotal: 0, classics: [] }));
  await page.route('**/api/me?gym=*', (r) => (me ? json(r, me) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me/profile', (r) => json(r, PROFILE));
  await page.route('**/api/me/dna', (r) => json(r, MADE_UP_DNA));
  await page.route('**/api/me/progress', (r) => json(r, PROGRESS));
  await page.route('**/api/me/sessions', (r) => json(r, SESSIONS));
  await page.route('**/api/me/weeks', (r) => json(r, WEEKS));
  await page.route('**/api/me/projects', (r) => json(r, PROJECTS));
  await page.route('**/api/me/lists', (r) => json(r, { lists: [] }));
  await page.route('**/api/me/lists?*', (r) => json(r, { lists: [] }));
  await page.route(/\/api\/me\/inbox(\?.*)?$/, (r) => (me ? json(r, INBOX) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me/inbox/seen', (r) => json(r, { ok: true }));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: s.sent, flashedIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.route('**/api/me/following', (r) => json(r, { people: [{ userId: 'u3', name: 'Lena' }, { userId: 'u2', name: 'Sam' }] }));
  await page.route('**/api/me/imports', (r) => json(r, { imports: [] }));
  await page.route('**/api/me/checklist', (r) => json(r, { show: false, done: { notifications: true, follow: true, climb: true, invite: true } }));
  await page.route('**/api/me/reports', (r) => json(r, { reports: [] }));
  await page.route('**/api/reports/mine', (r) => json(r, { player: [], content: [] }));
  await page.route('**/api/blocks', (r) => json(r, { blocked: [] }));
  await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: ago(0) }));
  await page.route('**/api/beta/status', (r) => json(r, { enabled: false }));
  await page.route('**/api/auth/get-session', (r) => json(r, me ? { session: { id: 's' }, user: { id: 'u-me', email: 'climber@example.com', name: 'Mathew' } } : null));
  await page.route('**/api/auth/providers', (r) => json(r, { google: true, magicLink: false, preview: false, apple: true, emailOtp: true, devSignIn: false }));
  await page.route('**/api/setter/me', (r) => json(r, { error: 'unauthorized' }, 401));
  await page.route('**/api/push/key', (r) => json(r, { publicKey: null }));
  await page.route('**/api/feed?*', (r) => json(r, FEED));
  await page.route('**/api/sessions/**', (r) => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname);
    if (p === `/api/sessions/u-me/sst/${MY_DAY}`) return json(r, MY_DETAIL);
    const m = /^\/api\/sessions\/([^/]+)\/sst\/(\d{4}-\d{2}-\d{2})$/.exec(p);
    return m && m[1] !== 'u-me' ? json(r, otherDetail(m[1], m[2])) : json(r, { error: 'not found' }, 404);
  });
  await page.route('**/api/climbs/*', (r) => json(r, climbPage(decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop()))));
  await page.route('**/api/climbs/*/comments', (r) => json(r, { items: COMMENTS, total: COMMENTS.length, nextCursor: null }));
  await page.route('**/api/climbs/*/tries', (r) => json(r, { tries: 1 }));
  await page.route('**/api/climbs/*/rating', async (r) => {
    const id = decodeURIComponent(new URL(r.request().url()).pathname.split('/').at(-2));
    const body = r.request().postDataJSON();
    const cur = s.ratings[id] ?? (s.ratings[id] = { mine: null, others: [] });
    cur.mine = { stars: body.stars ?? cur.mine?.stars ?? null, gradeVote: body.gradeVote ?? cur.mine?.gradeVote ?? null };
    return json(r, ratingOf(id));
  });
  await page.route('**/api/log', (r) => {
    const req = r.request().postDataJSON();
    s.posts.push(req);
    for (const x of req.sends) if (!s.sent.includes(x.climbId)) s.sent.push(x.climbId);
    return json(r, { accepted: req.sends.map((x) => ({ clientId: x.clientId, ascentId: `a-${x.clientId}`, points: 100, kind: 'at', countsForTerritory: true, xp: 30 })), rejected: [], tier: { tier: 'CORE', provisional: false } });
  });
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
  await page.goto(`${BASE}${url}`);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, missed, s };
}
export const mapReady = async (page) => {
  await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]', { timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector('[data-loadin]'), null, { timeout: 10000 });
  await sleep(1300);
};
/** The sheet's scroller: the kit's data-sheet-body, else the sheet's second child (GlassSheet before kit2). */
export const scrollSheet = (page, sheet, to) =>
  page.evaluate(([sheet, to]) => {
    const s = document.querySelector(`[data-sheet="${sheet}"]`);
    const el = s.querySelector('[data-sheet-body]') ?? s.children[1];
    el.scrollTop = to === 'end' ? el.scrollHeight : to;
  }, [sheet, to]);
/** Close in on a zone (a tap on its count), so its marks show. */
export async function zoomIn(page) {
  const count = page.locator('[data-zone-count] [data-count-zone]').first();
  const r = await count.boundingBox();
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  await page.waitForSelector('[data-left-climb]', { timeout: 8000 });
  await sleep(1400);
}
/** A mark with room around it, in the middle of the screen. */
export const roomyMark = (page) =>
  page.locator('[data-left-climb]').evaluateAll((els) =>
    els.flatMap((e) => {
      const r = e.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      return x > 150 && x < innerWidth - 150 && y > 160 && y < innerHeight - 260 && document.elementFromPoint(x, y)?.closest('[data-left-climb]') === e ? [{ x, y }] : [];
    }),
  );

