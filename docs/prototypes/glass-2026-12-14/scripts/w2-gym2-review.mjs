// The gym2 reviewer's captures (wave 2, 2026-12-15): what the review changed, with the switch on. Reports in the glass
// form (problem, someone's comment, someone's list: Send, the thanks line, Done), the spray leaderboard with the segmented
// period and kit rows (and with the switch off, unchanged), and the gym sheet's wall rows when the host passes onWall (the
// dev preview /lab/preview/gym), and Back from a cold link to a spray wall landing on the map, and the editors moved onto glass (your own list's rename,
// order and delete; staff foot rules, retire, wall edit and hold use; the gym's new list and new circuit; the filter's Pick a hold). Mock data and the photo stand-in are the builder's (w2-gym2-capture.mjs), with a haptics
// spy and stateful log/like/save/vote mocks. Starts its own vite on 5403 (VEKT_VITE_CACHE set), captures, stops it.
// Chromium with GPU raster, 390x844 at DPR 2, JPEG under 400 KB into docs/prototypes/glass-2026-12-14/w2-gym2/.
// node docs/prototypes/glass-2026-12-14/scripts/w2-gym2-review.mjs [fixes|gymWalls|wallBack|editors|pickHold]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-gym2';
const pw = createRequire(`${ROOT}/package.json`)('playwright');
const PORT = 5403;
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/w2-gym2`;
const CACHE = '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/vite-w2-gym2';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv.slice(2);
// ----- mock data -----
const sst = JSON.parse(fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8'));
const DAY = 86_400_000;
const NOW = Date.now();
const WALL = '11111111-1111-4111-8111-111111111111';
const WALL2 = '22222222-2222-4222-8222-222222222222';
const PHOTO = '33333333-3333-4333-8333-333333333333';
const OLD = '44444444-4444-4444-8444-444444444444';
const LIST = '55555555-5555-4555-8555-555555555555';
const W = 1600;
const H = 1200;
const ME = { id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const COLOURS = ['#d8402f', '#2f6fd8', '#e2b62b', '#3aa457', '#8a4fd1', '#ef7d2a', '#f2f2f2', '#1f1f22', '#e05ca0', '#2bb5c4'];
const HOLDS = [];
for (let r = 0; r < 9; r++)
  for (let c = 0; c < 12; c++) {
    const cx = 0.06 + c * 0.08 + (rnd() - 0.5) * 0.04;
    const cy = 0.07 + r * 0.105 + (rnd() - 0.5) * 0.04;
    const rx = 0.012 + rnd() * 0.016;
    const ry = rx * (0.7 + rnd() * 0.5) * (W / H);
    const n = 9;
    const points = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const k = 0.8 + rnd() * 0.35;
      return [+(cx + Math.cos(a) * rx * k).toFixed(4), +(cy + Math.sin(a) * ry * k).toFixed(4)];
    });
    HOLDS.push({ id: `00000000-0000-4000-8000-${String(HOLDS.length + 1).padStart(12, '0')}`, points, colour: COLOURS[Math.floor(rnd() * COLOURS.length)], cx, cy });
  }
const holdsBody = (photoId, editable) => ({ photoId, width: W, height: H, version: 1, editable, holds: HOLDS.map(({ id, points }) => ({ id, points })) });

const PEOPLE = ['Sam Ortiz', 'Priya N', 'Jonah', 'Mat', 'Lena K', 'Diego R'];
const NAMES = ['Quiet Otter', 'Open Heron', 'Pinch Theory', 'Low Tide', 'The Long Reach', 'Crimp Season', 'Side Door', 'Night Shift', 'Paper Moon', 'Slow Burn', 'Copper Line', 'Tension Test'];
const PROBLEM_HOLDS = NAMES.map((_, i) => {
  const base = (i * 7) % 60;
  return { start: [base + 12, base + 14], hand: [base + 26, base + 29, base + 37, base + 41, base + 50], foot: [base + 1, base + 3], finish: [Math.min(107, base + 62)] };
});
const cardHolds = (p) => [...p.start.map((i) => `s${HOLDS[i].id}`), ...p.hand.map((i) => `h${HOLDS[i].id}`), ...p.foot.map((i) => `f${HOLDS[i].id}`), ...p.finish.map((i) => `t${HOLDS[i].id}`)].join(',');
const pid = (i) => `aaaaaaaa-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
/** pid(3) is the climber's own problem (Edit, Hide, Delete in its ⋯). */
const OWN = 3;
const card = (i) => ({
  id: pid(i), name: NAMES[i], grade: [3, 4, 2, 5, 6, 4, 3, 7, 5, 4, 6, 2][i], footRule: { key: i % 3 ? 'marked' : 'any', text: null }, tags: [], status: 'published', hidden: false, own: i === OWN,
  setter: i === OWN ? { userId: 'u1', name: 'Mathew' } : { userId: `s${i % PEOPLE.length}`, name: PEOPLE[i % PEOPLE.length] }, publishedAt: NOW - (i + 1) * 2.3 * DAY, updatedAt: NOW - (i + 1) * 2.3 * DAY,
  holds: cardHolds(PROBLEM_HOLDS[i]), gone: 0, sends: [14, 9, 22, 0, 3, 11, 17, 1, 5, 8, 2, 19][i], likes: [6, 2, 9, 0, 0, 4, 7, 0, 2, 3, 1, 5][i], comments: [2, 0, 5, 0, 0, 2, 0, 0, 1, 0, 0, 2][i], sent: i === 1 || i === 4, liked: i === 1, benchmark: i === 2,
});
const problemOf = (i) => {
  const c = card(i);
  const p = PROBLEM_HOLDS[i];
  const holds = [...p.start.map((h) => [h, 'start']), ...p.hand.map((h) => [h, 'hand']), ...p.foot.map((h) => [h, 'foot']), ...p.finish.map((h) => [h, 'finish'])].map(([h, role]) => ({ id: HOLDS[h].id, role, points: HOLDS[h].points, removed: false }));
  const own = i === OWN;
  return {
    id: c.id, version: 1, name: c.name, grade: c.grade, footRule: c.footRule, description: 'Start matched on the two blue edges. No heel on the arete.', tags: ['holds-crimp', 'movement-dyno'], status: 'published',
    createdAt: c.publishedAt, updatedAt: c.updatedAt, publishedAt: c.publishedAt,
    wall: { id: WALL, name: '40° wall', angleDeg: 40 }, gym: { slug: 'sst', name: 'Silver Street' }, photo: { id: PHOTO, width: W, height: H, version: 2, current: true, replacedAt: null },
    setter: c.setter, own, canEdit: own, canEditHolds: own, canHide: own, canDelete: own, hidden: false, benchmark: c.benchmark, holds,
  };
};
const wallOf = (id, name, angleDeg) => ({ id, name, angleDeg, symmetric: false, status: 'published', photo: { id: PHOTO, width: W, height: H, version: 2 } });
const wallPage = (staff) => ({ gym: { slug: 'sst', name: 'Silver Street' }, wall: wallOf(WALL, '40° wall', 40), canEdit: staff, draftPhoto: null, angleLocked: true, pastCount: 1, reset: null });
const realWalls = sst.walls.filter((w) => w.setStartedAt).slice(0, 4);
const GYM_PAGE = {
  gym: { slug: 'sst', name: 'Silver Street' },
  canPost: false,
  news: realWalls.slice(0, 3).map((w, i) => ({ kind: 'set', id: `set:${w.id}`, at: w.setStartedAt, wallId: w.id, wallName: w.name, climbs: [12, 8, 15][i] })),
  newThisWeek: [],
  newThisWeekTotal: 27,
  classics: [],
  following: true,
  home: false,
  hours: { timezone: 'America/Chicago', days: { mon: ['06:00', '23:00'], tue: ['06:00', '23:00'], wed: ['06:00', '23:00'], thu: ['06:00', '23:00'], fri: ['06:00', '23:00'], sat: ['08:00', '22:00'], sun: ['08:00', '20:00'] } },
};
const sprayList = (staff) => ({ canEdit: staff, canAdd: staff, walls: [{ ...wallOf(WALL, '40° wall', 40), problemCount: 12 }, { ...wallOf(WALL2, '25° kids wall', 25), problemCount: 4 }] });
const SOCIAL = { you: { logs: [], sent: false, flashed: false, liked: false, vote: null, canVote: true }, sends: 14, likes: 6, comments: 2, crowd: { grade: 3, votes: 5, spread: null }, history: [{ grade: 4, at: NOW - 12 * DAY }, { grade: 3, at: NOW - 9 * DAY }] };
const COMMENTS = {
  items: [
    { id: 'c1', author: { userId: 's1', name: 'Priya N' }, body: 'Left heel on the big volume makes the crux way easier.', at: NOW - 2 * DAY, editedAt: null, own: false },
    { id: 'c2', author: { userId: 's2', name: 'Jonah' }, body: 'Feels more like V4 for short people.', at: NOW - 0.3 * DAY, editedAt: null, own: false },
  ],
  total: 2,
  nextCursor: null,
};
/** pid(MINE) is one the climber has logged twice, voted V4 on and commented on (their logs, vote and comment pages). */
const MINE = 1;
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
const SOCIAL_MINE = {
  ...SOCIAL,
  you: {
    logs: [
      { id: 'l1', clientId: 'k1', result: 'send', tries: 3, day: dayOf(NOW - DAY), at: NOW - DAY, note: 'Left heel on the volume.' },
      { id: 'l2', clientId: 'k2', result: 'attempt', tries: 2, day: dayOf(NOW - 4 * DAY), at: NOW - 4 * DAY, note: null },
    ],
    sent: true,
    flashed: false,
    liked: true,
    vote: 4,
    canVote: true,
  },
  comments: 3,
};
const COMMENTS_MINE = {
  items: [{ id: 'c0', author: { userId: 'u1', name: 'Mathew' }, body: 'Matching the sloper is the whole problem.', at: NOW - 0.1 * DAY, editedAt: NOW - 0.05 * DAY, own: true }, ...COMMENTS.items],
  total: 3,
  nextCursor: null,
};
const ACTIVITY = {
  items: [
    { id: 'a1', person: { userId: 's1', name: 'Priya N' }, result: 'flash', tries: null, day: new Date(NOW - DAY).toISOString().slice(0, 10), first: true },
    { id: 'a2', person: { userId: 's3', name: 'Mat' }, result: 'send', tries: 4, day: new Date(NOW - 3 * DAY).toISOString().slice(0, 10), first: false },
  ],
  nextCursor: null,
};
const summary = (id, kind, name, count) => ({ id, kind, name, color: null, public: kind !== 'personal', count, sent: 1, pastCount: 0, updatedAt: NOW - DAY });
const WALL_LISTS = { canEdit: false, gym: [summary(LIST, 'official', 'Tuesday circuit', 6)], saved: { count: 2, sent: 1, onPhoto: 2 }, mine: [summary('66666666-6666-4666-8666-666666666666', 'personal', 'Project list', 3)] };
const listItem = (i, over = {}) => ({ id: pid(i), name: NAMES[i], grade: card(i).grade, footRule: card(i).footRule, sent: i === 1, benchmark: i === 2, current: true, hidden: false, addedAt: NOW - i * DAY, ...over });
const listPage = (id, kind, name) => ({ id, kind, name, description: kind === 'saved' ? null : 'Six to warm up on, easiest first.', color: null, public: kind !== 'saved', own: false, canEdit: false, owner: null, wall: { id: WALL, name: '40° wall', angleDeg: 40 }, items: [0, 1, 2, 4].map((i) => listItem(i)), count: 4, sent: 1, updatedAt: NOW - DAY });
const HISTORY = {
  photos: [
    { id: PHOTO, version: 2, width: W, height: H, publishedAt: NOW - 20 * DAY, replacedAt: null, current: true, problemCount: 12 },
    { id: OLD, version: 1, width: W, height: H, publishedAt: NOW - 200 * DAY, replacedAt: NOW - 20 * DAY, current: false, problemCount: 1 },
  ],
};
const BOARD = { rows: [{ rank: 1, userId: 's1', name: 'Priya N', ink: null, sends: 41, hardest: 9, you: false }, { rank: 2, userId: 'u1', name: 'Mathew', ink: null, sends: 19, hardest: 7, you: true }, { rank: 3, userId: 's3', name: 'Mat', ink: null, sends: 12, hardest: 6, you: false }] };

// ----- the photo stand-in: plywood with the holds above drawn on it -----
async function photoJpeg(page) {
  const url = await page.evaluate(({ w, h, holds }) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#a88e68');
    grd.addColorStop(1, '#8c7556');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(40,30,20,0.55)';
    for (let y = 0.04; y < 1; y += 0.0525) for (let x = 0.03; x < 1; x += 0.04) g.fillRect(x * w - 2, y * h - 2, 4, 4);
    for (const hd of holds) {
      g.beginPath();
      hd.points.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)));
      g.closePath();
      g.fillStyle = hd.colour;
      g.shadowColor = 'rgba(0,0,0,0.45)';
      g.shadowBlur = 10;
      g.shadowOffsetY = 5;
      g.fill();
      g.shadowColor = 'transparent';
    }
    return c.toDataURL('image/jpeg', 0.86);
  }, { w: W, h: H, holds: HOLDS });
  return Buffer.from(url.split(',')[1], 'base64');
}

const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
let jpeg = null;

async function mock(page, { staff = false, me = ME } = {}) {
  await page.route('**/api/**', async (r) => {
    const url = new URL(r.request().url());
    const path = url.pathname;
    const m = r.request().method();
    if (path === '/api/me') return json(r, me);
    if (path === '/api/gyms/sst') return json(r, sst);
    if (path === '/api/gyms/sst/page') return json(r, GYM_PAGE);
    if (path === '/api/gyms/sst/spray-walls') return json(r, sprayList(staff));
    if (path === '/api/gyms/sst/spray-leaderboard') return json(r, BOARD);
    if (path === '/api/gyms/sst/follow') return json(r, { following: m === 'PUT' });
    if (!path.startsWith('/api/spray/')) return json(r, { error: 'not_found' }, 404);
    const p = path.replace('/api/spray/', '');
    if (p === `walls/${WALL}`) return json(r, wallPage(staff));
    if (p === `walls/${WALL}/photos`) return json(r, HISTORY);
    if (p === `walls/${WALL}/saved`) return json(r, listPage(null, 'saved', 'Saved'));
    if (p === `lists/${LIST}`) return json(r, listPage(LIST, 'official', 'Tuesday circuit'));
    if (p === `photos/${PHOTO}` || p === `photos/${OLD}`) return r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg });
    if (p === `photos/${PHOTO}/holds` || p === `photos/${OLD}/holds`) return json(r, holdsBody(p.split('/')[1], staff));
    if (/^photos\/[^/]+\/hold-use$/.test(p)) return json(r, { photoId: p.split('/')[1], problems: 0, holds: [] });
    if (p === `walls/${WALL}/foot-rules`) return json(r, { canEdit: staff, presets: [] });
    if (p === `walls/${WALL}/lists`) return json(r, WALL_LISTS);
    if (p === `photos/${PHOTO}/problems`) {
      const items = NAMES.map((_, i) => card(i));
      return json(r, { items, nextCursor: null, total: items.length });
    }
    if (p === `photos/${OLD}/problems`) return json(r, { items: [card(7)], nextCursor: null, total: 1 });
    const pm = /^problems\/([^/]+)(?:\/(social|activity|comments|lists))?$/.exec(p);
    if (pm) {
      const i = Math.max(0, NAMES.findIndex((_, k) => pid(k) === pm[1]));
      if (!pm[2]) return json(r, problemOf(i));
      if (pm[2] === 'social' && i === MINE) return json(r, SOCIAL_MINE);
      if (pm[2] === 'comments' && i === MINE) return json(r, COMMENTS_MINE);
      if (pm[2] === 'social') return json(r, i === OWN ? { ...SOCIAL, sends: 0, comments: 0, crowd: { grade: null, votes: 0, spread: null }, you: { ...SOCIAL.you, canVote: false } } : SOCIAL);
      if (pm[2] === 'activity') return json(r, ACTIVITY);
      if (pm[2] === 'comments') return json(r, COMMENTS);
      if (pm[2] === 'lists') return json(r, { saved: false, benchmark: false, canBenchmark: false, lists: [{ id: LIST, kind: 'official', name: 'Tuesday circuit', has: false }, { id: '66666666-6666-4666-8666-666666666666', kind: 'personal', name: 'Project list', has: true }] });
    }
    return json(r, { error: 'not_found' }, 404);
  });
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
}

// ----- stateful mutations, haptics spy, helpers -----
const STATE = { social: new Map(), saved: new Map() };
const socialOf = (id, i) => {
  if (!STATE.social.has(id)) {
    const base = i === MINE ? SOCIAL_MINE : i === OWN ? { ...SOCIAL, sends: 0, comments: 0, crowd: { grade: null, votes: 0, spread: null }, you: { ...SOCIAL.you, canVote: false } } : SOCIAL;
    STATE.social.set(id, JSON.parse(JSON.stringify(base)));
  }
  return STATE.social.get(id);
};
async function mutations(page) {
  await page.route('**/api/spray/**', async (r) => {
    const url = new URL(r.request().url());
    const path = url.pathname.replace('/api/spray/', '');
    const m = r.request().method();
    const pm = /^problems\/([^/]+)\/(social|logs|like|vote|save|lists)$/.exec(path);
    if (!pm) return r.fallback();
    const id = pm[1];
    const i = Math.max(0, NAMES.findIndex((_, k) => pid(k) === id));
    const s = socialOf(id, i);
    if (pm[2] === 'social' && m === 'GET') return json(r, s);
    if (pm[2] === 'logs' && m === 'POST') {
      const b = JSON.parse(r.request().postData() || '{}');
      const log = { id: `l${Date.now()}`, clientId: b.clientId, result: b.result, tries: b.tries ?? null, day: b.day ?? new Date().toISOString().slice(0, 10), at: Date.now(), note: b.note ?? null };
      s.you.logs.unshift(log);
      if (b.result !== 'attempt') {
        s.you.sent = true;
        s.you.flashed = b.result === 'flash';
        s.sends += 1;
      }
      return json(r, { log, sends: s.sends });
    }
    if (pm[2] === 'like') {
      s.you.liked = m === 'PUT';
      s.likes += m === 'PUT' ? 1 : -1;
      return json(r, { liked: s.you.liked, likes: s.likes });
    }
    if (pm[2] === 'vote' && m === 'PUT') {
      const b = JSON.parse(r.request().postData() || '{}');
      s.you.vote = b.grade;
      return json(r, { vote: b.grade, crowd: s.crowd });
    }
    if (pm[2] === 'save') {
      STATE.saved.set(id, m === 'PUT');
      return json(r, { saved: m === 'PUT' });
    }
    if (pm[2] === 'lists' && m === 'GET')
      return json(r, { saved: STATE.saved.get(id) ?? false, benchmark: false, canBenchmark: false, lists: [{ id: LIST, kind: 'official', name: 'Tuesday circuit', has: false }, { id: '66666666-6666-4666-8666-666666666666', kind: 'personal', name: 'Project list', has: true }] });
    return r.fallback();
  });
}

async function startVite() {
  const proc = spawn(`${ROOT}/node_modules/.bin/vite`, ['--port', String(PORT), '--strictPort'], { cwd: `${ROOT}/apps/web`, env: { ...process.env, VEKT_VITE_CACHE: CACHE, BROWSER: 'none' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  proc.stdout.on('data', (d) => (log += d));
  proc.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`http://localhost:${PORT}/`);
      if (res.ok) return proc;
    } catch {}
    await sleep(500);
  }
  proc.kill('SIGTERM');
  throw new Error(`vite did not start:\n${log}`);
}

const errors = [];
const say = (...a) => console.log(...a);
async function shoot(page, name) {
  const file = `${OUT}/${name}.jpg`;
  for (const quality of [82, 72, 62, 52]) {
    await page.screenshot({ path: file, type: 'jpeg', quality });
    if (fs.statSync(file).size < 400_000) break;
  }
  say(`  [shot] ${name}.jpg ${Math.round(fs.statSync(file).size / 1024)} KB`);
}

async function open(browser, url, opts = {}) {
  const { w = 390, h = 844, gym = true, mapfirst = true } = opts;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1, hasTouch: false });
  const page = await ctx.newPage();
  page.on('console', (msg) => msg.type() === 'error' && !/Failed to load resource/.test(msg.text()) && errors.push(`${url}: ${msg.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e.message}`));
  await page.addInitScript(({ gym, mapfirst }) => {
    if (gym) localStorage.setItem('vekt.gym', 'sst');
    if (mapfirst) localStorage.setItem('vekt.mapfirst', '1');
    else localStorage.removeItem('vekt.mapfirst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
    window.__vib = [];
    Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: (p) => (window.__vib.push(p), true) });
  }, { gym, mapfirst });
  await mock(page, opts);
  await mutations(page);
  await page.goto(`http://localhost:${PORT}${url}`);
  return { ctx, page };
}
const vib = (page) => page.evaluate(() => window.__vib.splice(0));

async function openProblem(page, i = 0) {
  await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
  await page.locator(`[data-problem-card="${pid(i)}"] button`).first().click();
  await page.waitForSelector(`[data-sheet="problem"] [data-problem-page="${pid(i)}"]`);
  await page.waitForFunction(() => document.querySelector('[data-spray-photo]')?.complete);
  await sleep(1000);
}
const inSheet = (page, sel) => page.locator(`[data-sheet="problem"] ${sel}`).first();
async function back(page) {
  await inSheet(page, '[data-control="back"]').click();
  await sleep(600);
}
async function toFull(page, sheet) {
  const handle = await page.locator(`[data-sheet="${sheet}"] [data-sheet-handle]`).first().boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + 8);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, 30, { steps: 8 });
  await page.mouse.up();
  await sleep(900);
}
/** Font facts of the first match. */
const font = (page, sel) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { text: el.textContent.trim().slice(0, 60), family: cs.fontFamily.split(',')[0], weight: cs.fontWeight, size: cs.fontSize, color: cs.color, bg: cs.backgroundColor };
  }, sel);
/** What a finger at (x, y) would hit. */
const hit = (page, x, y) =>
  page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const own = (sel) => Boolean(el.closest(sel));
    return { tag: el.tagName, glass: own('[data-spray-glass]'), sheet: el.closest('[data-sheet]')?.getAttribute('data-sheet') ?? null, tab: own('[data-tab]') || own('.vekt-shell-tabs'), text: (el.textContent || '').trim().slice(0, 40) };
  }, [x, y]);

const P = {};

// ----- reviewer fixes: glass reports (problem, comment, list), leaderboard in glass, gym rows that open a wall -----
const THEIR_LIST = '77777777-7777-4777-8777-777777777777';
async function extra(page) {
  const sentReports = [];
  await page.route('**/api/reports', async (r) => {
    sentReports.push(JSON.parse(r.request().postData() || '{}'));
    return r.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
  });
  await page.route(`**/api/spray/lists/${THEIR_LIST}`, (r) =>
    json(r, { ...listPage(THEIR_LIST, 'personal', 'Priya’s projects'), public: true, own: false, owner: { id: 's1', name: 'Priya N' } }),
  );
  return sentReports;
}
P.fixes = async (b) => {
  // 1. Comment report: someone's comment, ⋯, Report: the glass form, not the safety sheet.
  {
    const { ctx, page } = await open(b, `/spray/${WALL}`);
    const sent = await extra(page);
    await openProblem(page, 0);
    await toFull(page, 'problem');
    await inSheet(page, '[data-row="comments"]').click();
    await page.waitForSelector('[data-comment-menu="c1"]');
    await sleep(500);
    await page.locator('[data-comment-menu="c1"]').click();
    await sleep(500);
    await page.locator('[data-comment-actions] [role="menuitem"]', { hasText: 'Report' }).first().click();
    await page.waitForSelector('[data-report-form="spray_comment"]');
    await sleep(700);
    say('fix comment report: old radios', await page.locator('[role="radiogroup"][aria-label="Why are you reporting this?"]').count(), 'underline', await page.locator('[data-spray-sheet] .underline').count());
    await shoot(page, 'review-comment-report');
    await vib(page);
    await page.locator('[data-spray-sheet] [data-row="reason-spam"]').click();
    await sleep(300);
    say('  reason tap vibrate', JSON.stringify(await vib(page)));
    await page.locator('[data-spray-sheet] [data-control="report-send"]').click();
    await page.waitForSelector('[data-spray-sheet] [data-report-sent]');
    await sleep(500);
    say('  sent', JSON.stringify(sent), 'vibrate', JSON.stringify(await vib(page)));
    await shoot(page, 'review-comment-report-sent');
    await page.locator('[data-spray-sheet] [data-control="report-done"]').click();
    await sleep(800);
    say('  after Done: report sheets', await page.locator('[data-spray-sheet]').count(), 'comments page still', await page.locator('[data-comment-menu="c1"]').count());
    await ctx.close();
  }
  // 2. List report: someone else's list, Report: the glass form; Done goes to the wall.
  {
    const { ctx, page } = await open(b, `/spray/list/${THEIR_LIST}`);
    const sent = await extra(page);
    await page.waitForSelector('[data-list-item]');
    await sleep(800);
    await page.getByRole('button', { name: 'Report' }).click();
    await page.waitForSelector('[data-report-form="spray_list"]');
    await sleep(700);
    say('fix list report: old radios', await page.locator('[role="radiogroup"][aria-label="Why are you reporting this?"]').count());
    await shoot(page, 'review-list-report');
    await page.locator('[data-spray-sheet] [data-row="reason-other"]').click();
    await page.locator('[data-spray-sheet] textarea').fill('Copied from my list.');
    await sleep(300);
    await shoot(page, 'review-list-report-note');
    await page.locator('[data-spray-sheet] [data-control="report-send"]').click();
    await page.waitForSelector('[data-spray-sheet] [data-report-sent]');
    await sleep(500);
    say('  sent', JSON.stringify(sent), 'url still', page.url());
    await shoot(page, 'review-list-report-sent');
    await page.locator('[data-spray-sheet] [data-control="report-done"]').click();
    await sleep(1200);
    say('  after Done url', page.url());
    await ctx.close();
  }
  // 2b. List report, closed with X after sending: still goes to the wall.
  {
    const { ctx, page } = await open(b, `/spray/list/${THEIR_LIST}`);
    await extra(page);
    await page.waitForSelector('[data-list-item]');
    await sleep(600);
    await page.getByRole('button', { name: 'Report' }).click();
    await page.waitForSelector('[data-report-form="spray_list"]');
    await page.locator('[data-spray-sheet] [data-row="reason-spam"]').click();
    await page.locator('[data-spray-sheet] [data-control="report-send"]').click();
    await page.waitForSelector('[data-spray-sheet] [data-report-sent]');
    await sleep(400);
    await page.locator('[data-spray-sheet] [data-control="close"]').first().click();
    await sleep(1200);
    say('fix list report closed with X after send: url', page.url());
    await ctx.close();
  }
  // 3. Problem report: Send, thanks, Done goes to the wall.
  {
    const { ctx, page } = await open(b, `/spray/${WALL}`);
    const sent = await extra(page);
    await openProblem(page, 0);
    await inSheet(page, '[data-control="more"]').click();
    await sleep(500);
    await page.locator('[data-problem-menu] [role="menuitem"]', { hasText: 'Report' }).first().click();
    await page.waitForSelector('[data-report-form="spray_problem"]');
    await inSheet(page, '[data-row="reason-hate"]').click();
    await inSheet(page, '[data-control="report-send"]').click();
    await page.waitForSelector('[data-sheet="problem"] [data-report-sent]');
    await sleep(500);
    say('fix problem report: sent', JSON.stringify(sent));
    await shoot(page, 'review-problem-report-sent');
    await inSheet(page, '[data-control="report-done"]').click();
    await sleep(1200);
    say('  after Done url', page.url(), 'detent', await page.locator('[data-sheet="spray-wall"]').getAttribute('data-detent').catch(() => 'none'));
    await ctx.close();
  }
  // 4. Leaderboard: the segmented period, rows in the kit's card, All time switches.
  {
    const { ctx, page } = await open(b, '/spray/gym/sst/leaderboard');
    await page.waitForSelector('[data-board-row]');
    await sleep(800);
    say('fix leaderboard: tablists', await page.locator('[role="tablist"]').count(), 'radiogroup', await page.locator('[role="radiogroup"][aria-label="Period"]').count(), 'you row bg', await page.evaluate(() => getComputedStyle(document.querySelector('[data-you]')).backgroundColor));
    await shoot(page, 'review-leaderboard');
    await shoot(page, 'route-gym-leaderboard');
    await vib(page);
    await page.getByRole('radio', { name: 'All time' }).click();
    await sleep(800);
    say('  All time picked', await page.getByRole('radio', { name: 'All time' }).getAttribute('aria-checked'), 'vibrate', JSON.stringify(await vib(page)));
    await shoot(page, 'review-leaderboard-all');
    await page.locator('[data-glass-back]').first().click();
    await sleep(1000);
    say('  back from a cold deep link ->', page.url());
    await ctx.close();
  }
  // 4b. Switch off: the old underlined tabs stay.
  {
    const { ctx, page } = await open(b, '/spray/gym/sst/leaderboard', { mapfirst: false });
    await page.waitForSelector('[data-board-row]');
    await sleep(600);
    say('fix leaderboard off: tablists', await page.locator('[role="tablist"]').count(), 'tint', await page.locator('.bg-yours-tint').count(), 'glass', await page.locator('[data-spray-glass]').count());
    await shoot(page, 'review-leaderboard-off');
    await ctx.close();
  }
};
P.gymWalls = async (b) => {
  // Item 6, the branch map2's host turns on: GymSheet with onWall, through the dev preview.
  const { ctx, page } = await open(b, '/lab/preview/gym?slug=sst');
  await page.waitForSelector('[data-sheet="gym"] [data-row^="wall-"]', { timeout: 20000 });
  await sleep(900);
  await toFull(page, 'gym');
  const rows = await page.evaluate(() => [...document.querySelectorAll('[data-sheet="gym"] [data-row^="wall-"]')].slice(0, 4).map((e) => `${e.tagName}:${e.getAttribute('data-row')}:${e.textContent.trim().slice(0, 40)}`));
  say('gym walls with onWall', JSON.stringify(rows));
  const first = page.locator('[data-sheet="gym"] [data-row^="wall-"]').first();
  await first.scrollIntoViewIfNeeded();
  await sleep(400);
  await shoot(page, 'review-gym-walls-tappable');
  await vib(page);
  await first.click();
  await sleep(500);
  say('  tapped wall ->', await page.locator('[data-gym-preview]').getAttribute('data-gym-wall'), 'vibrate', JSON.stringify(await vib(page)));
  await ctx.close();
};

P.wallBack = async (b) => {
  // A cold link to a spray wall (a shared link in a tab that had other pages): Back goes to the map, not out of the app.
  const { ctx, page } = await open(b, `/spray/${WALL}`);
  await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
  await sleep(1000);
  await page.locator('[data-glass-back]').first().click();
  await sleep(2500);
  say('wall back from a cold link ->', page.url());
  await shoot(page, 'review-wall-back-cold');
  await ctx.close();
};

// Controls not on the glass kit in what is on screen: anything pressable outside a glass surface. The kit's text field
// (settings/rows fieldInput) and switch (SwitchRow) are listed too; they are the kit's own and expected.
const OFFKIT = () =>
  [...document.querySelectorAll('button, a[href], [role=tab], [role=radio], [role=switch], input, textarea, select')]
    .filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden], [aria-hidden="true"]');
    })
    .filter((e) => !e.closest('.vekt-glass, .vekt-glass-row, .vekt-glass-fill, .vekt-glass-menu'))
    .map((e) => `${e.tagName.toLowerCase()}${e.getAttribute('role') ? `[${e.getAttribute('role')}]` : ''} "${(e.getAttribute('aria-label') || e.value || e.textContent || '').trim().slice(0, 28)}"`);
const offkit = async (page, label) => say(`  off the kit, ${label}: ${JSON.stringify(await page.evaluate(OFFKIT))}`);
const OWN_LIST = '88888888-8888-4888-8888-888888888888';
const ownList = (page) =>
  page.route(`**/api/spray/lists/${OWN_LIST}`, (r) =>
    r.request().method() === 'GET'
      ? json(r, { ...listPage(OWN_LIST, 'personal', 'My projects'), public: false, own: true, canEdit: true, owner: { id: 'u1', name: 'Mathew' } })
      : json(r, {}),
  );

P.editors = async (b) => {
  // A. Your own list: Rename, Change order (a move), Delete list (the red glass confirm).
  {
    const { ctx, page } = await open(b, `/spray/list/${OWN_LIST}`);
    await ownList(page);
    await page.reload();
    await page.waitForSelector('[data-list-item]');
    await sleep(800);
    await page.getByRole('button', { name: 'Rename' }).click();
    await sleep(500);
    await offkit(page, 'own list rename');
    await shoot(page, 'review-own-list-rename');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await sleep(400);
    await page.getByRole('button', { name: 'Change order' }).click();
    await sleep(500);
    vib(page);
    await page.getByRole('button', { name: 'Move Quiet Otter down' }).click();
    await sleep(300);
    say('  Move down vibrate', JSON.stringify(await vib(page)));
    await offkit(page, 'own list order');
    await shoot(page, 'review-own-list-order');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await sleep(400);
    await page.getByRole('button', { name: 'Delete list' }).click();
    await sleep(600);
    say('  Delete', JSON.stringify(await font(page, '[data-glass-confirm] [data-control="confirm-yes"]')));
    await offkit(page, 'own list delete');
    await shoot(page, 'review-own-list-delete');
    await ctx.close();
  }
  // B. Staff on a wall: Manage wall with a foot rule (Remove asks in red), Retire (red), Edit name or angle; hold use.
  {
    const { ctx, page } = await open(b, `/spray/${WALL}`, { staff: true });
    await page.route(`**/api/spray/walls/${WALL}/foot-rules`, (r) => json(r, { canEdit: true, presets: [{ id: 'fr1', label: 'Red feet only' }] }));
    await page.reload();
    await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
    await sleep(900);
    await page.locator('[data-more]').first().click();
    await page.waitForSelector('[data-wall-menu]');
    await sleep(400);
    await page.locator('[data-wall-menu] [role="menuitem"]', { hasText: 'Manage wall' }).click();
    await sleep(900);
    await toFull(page, 'spray-wall');
    await sleep(400);
    await offkit(page, 'manage wall');
    await shoot(page, 'review-staff-manage');
    await page.getByRole('button', { name: 'Remove Red feet only' }).click();
    await sleep(600);
    await shoot(page, 'review-staff-foot-remove');
    await page.locator('[data-foot-presets] [data-control="confirm-no"]').click();
    await sleep(400);
    await page.getByRole('button', { name: 'Retire this wall' }).click();
    await sleep(600);
    await page.locator('[role="group"][aria-label="Retire this wall"]').scrollIntoViewIfNeeded();
    await sleep(300);
    say('  Retire', JSON.stringify(await font(page, '[role="group"][aria-label="Retire this wall"] [data-control="confirm-yes"]')));
    await shoot(page, 'review-staff-retire');
    await page.locator('[role="group"][aria-label="Retire this wall"] [data-control="confirm-no"]').click();
    await sleep(400);
    await page.getByRole('button', { name: 'Edit name or angle' }).click();
    await sleep(900);
    await offkit(page, 'edit name or angle');
    await shoot(page, 'review-staff-edit-wall');
    await page.keyboard.press('Escape');
    await sleep(700);
    await page.locator('[data-more]').first().click();
    await page.waitForSelector('[data-wall-menu]');
    await sleep(400);
    await page.locator('[data-wall-menu] [role="menuitem"]', { hasText: 'Wall photo' }).click();
    await sleep(900);
    vib(page);
    await page.getByRole('button', { name: 'Show hold use' }).click();
    await sleep(700);
    say('  Show hold use vibrate', JSON.stringify(await vib(page)));
    await offkit(page, 'hold use');
    await shoot(page, 'review-staff-hold-use');
    await ctx.close();
  }
  // C. Staff on the gym's lists: New list, New circuit (the colour a check list).
  {
    const { ctx, page } = await open(b, '/spray/gym/sst/lists', { staff: true });
    await page.route(`**/api/spray/walls/${WALL}/lists`, (r) => json(r, { ...WALL_LISTS, canEdit: true }));
    await page.reload();
    await page.waitForSelector('[data-wall-lists]');
    await sleep(900);
    await page.getByRole('button', { name: 'New list' }).first().click();
    await sleep(600);
    await offkit(page, 'new list');
    await shoot(page, 'review-new-list');
    await page.getByRole('button', { name: 'Cancel' }).first().click();
    await sleep(400);
    await page.getByRole('button', { name: /New circuit/ }).first().click();
    await sleep(600);
    await page.locator('[data-new-list="circuit"] input').first().fill('Tuesday reds');
    vib(page);
    await page.locator('[data-new-list="circuit"] [role="radio"]').nth(1).click();
    await sleep(400);
    say('  colour rows', await page.locator('[data-new-list="circuit"] [role="radio"]').count(), 'picked', JSON.stringify(await page.locator('[data-new-list="circuit"] [role="radio"][aria-checked="true"]').allTextContents()), 'vibrate', JSON.stringify(await vib(page)));
    await offkit(page, 'new circuit');
    await shoot(page, 'review-new-circuit');
    await ctx.close();
  }
};

P.pickHold = async (b) => {
  // The filter's Pick a hold: the hold list, Show problems and Cancel as glass pills; the hold list's pick vibrates.
  const { ctx, page } = await open(b, `/spray/${WALL}`);
  await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
  await page.locator('[data-open-filters]').first().click();
  await page.waitForSelector('[data-filter-rows]');
  await sleep(800);
  await page.locator('[data-filter-rows] [data-row="pick-hold"]').click();
  await page.waitForSelector('[data-hold-picker-body]');
  await sleep(1200);
  await page.locator('[data-hold-select]').selectOption({ index: 2 });
  await sleep(500);
  await offkit(page, 'filter, pick a hold');
  say('  Show problems', JSON.stringify(await font(page, '[data-pick-hold]')));
  await page.locator('[data-pick-hold]').scrollIntoViewIfNeeded();
  await sleep(300);
  await shoot(page, 'review-filter-pick-hold');
  await ctx.close();
};

// ----- run -----
const vite = await startVite();
const browser = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  {
    const p = await browser.newPage();
    jpeg = await photoJpeg(p);
    await p.close();
  }
  for (const [name, run] of Object.entries(P)) {
    if (only.length && !only.includes(name)) continue;
    try {
      await run(browser);
    } catch (e) {
      errors.push(`${name}: ${e.message.split('\n')[0]}`);
    }
  }
} finally {
  await browser.close();
  vite.kill('SIGTERM');
  await sleep(800);
  if (!vite.killed) vite.kill('SIGKILL');
}
console.log(errors.length ? `errors:\n${errors.join('\n')}` : 'console clean');
