// Captures for wave 2's gym2 agent (2026-12-15), adapted from gym-shots.mjs: the spray problem sheet in the climb sheet's
// layout and each of its pages, its ⋯ menu, the filter rows, the wall sheet at full with its controls above it, the gym
// sheet's fact rows, the add-a-spray-wall form, a new problem's details and check steps, the first-run gym question, every
// spray route with the switch on (glass back, no tab bar), a few switch-off stills, and the mock-up's climb sheet beside
// the problem sheet. Starts its own vite on 5403 (VEKT_VITE_CACHE set), captures, stops it. Chromium with GPU raster,
// 390x844 at DPR 2 (desktop 1280x800 at DPR 1), JPEG under 400 KB into docs/prototypes/glass-2026-12-14/w2-gym2/.
// The API is mocked with route interception, signed in. The wall photo is a stand-in drawn in the page, as the spray e2e
// specs do. node docs/prototypes/glass-2026-12-14/scripts/w2-gym2-capture.mjs [names...]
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

// ----- the dev server -----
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
const notes = [];
async function shoot(page, name) {
  const file = `${OUT}/${name}.jpg`;
  for (const quality of [82, 72, 62, 52]) {
    await page.screenshot({ path: file, type: 'jpeg', quality });
    if (fs.statSync(file).size < 400_000) break;
  }
  console.log(`${name}.jpg ${Math.round(fs.statSync(file).size / 1024)} KB`);
}

async function open(browser, url, opts = {}) {
  const { w = 390, h = 844, gym = true, mapfirst = true } = opts;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('console', (msg) => msg.type() === 'error' && !/Failed to load resource/.test(msg.text()) && errors.push(`${url}: ${msg.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e.message}`));
  await page.addInitScript(({ gym, mapfirst }) => {
    if (gym) localStorage.setItem('vekt.gym', 'sst');
    if (mapfirst) localStorage.setItem('vekt.mapfirst', '1');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
  }, { gym, mapfirst });
  await mock(page, opts);
  await page.goto(`http://localhost:${PORT}${url}`);
  return { ctx, page };
}

const photoBox = async (page) => page.locator('[data-spray-photo]').first().boundingBox();
async function tapHold(page, i) {
  const b = await photoBox(page);
  const hd = HOLDS[i];
  await page.mouse.click(b.x + b.width * hd.cx, b.y + b.height * hd.cy);
  await sleep(120);
}
/** Drags a sheet's grabber to the top: the full stop. */
async function toFull(page, sheet) {
  const handle = await page.locator(`[data-sheet="${sheet}"] [data-sheet-handle]`).boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + 8);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, 30, { steps: 8 });
  await page.mouse.up();
  await sleep(900);
}
async function openProblem(page, i = 0) {
  await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
  await page.locator(`[data-problem-card="${pid(i)}"] button`).first().click();
  await page.waitForSelector(`[data-sheet="problem"] [data-problem-page="${pid(i)}"]`);
  await page.waitForFunction(() => document.querySelector('[data-spray-photo]')?.complete);
  await sleep(1200);
}
const inSheet = (page, sel) => page.locator(`[data-sheet="problem"] ${sel}`).first();
const back = async (page) => {
  await inSheet(page, '[data-control="back"]').click();
  await sleep(700);
};
const menu = async (page, item) => {
  await inSheet(page, '[data-control="more"]').click();
  await page.waitForSelector('[data-problem-menu]');
  await sleep(500);
  await page.getByRole('menuitem', { name: item }).click();
  await sleep(900);
};

const SHOTS = {
  // The problem sheet: half, full, its ⋯ menu.
  problem: async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`);
    await openProblem(page);
    if (await page.locator('[data-tab]').count()) errors.push('problem: the tab bar shows');
    if (await page.locator('[data-sheet="problem"] [role="tablist"]').count()) errors.push('problem: underline tabs in the sheet');
    await shoot(page, 'problem-half');
    await toFull(page, 'problem');
    await shoot(page, 'problem-full');
    await inSheet(page, '[data-control="more"]').click();
    await page.waitForSelector('[data-problem-menu]');
    await sleep(700);
    await shoot(page, 'problem-menu');
    await ctx.close();
  },
  // Each page of the sheet, opened as a climber would.
  'problem-pages': async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`);
    await openProblem(page);
    await toFull(page, 'problem');
    const row = async (data, name) => {
      await inSheet(page, `[data-row="${data}"]`).click();
      await sleep(900);
      await shoot(page, name);
      await back(page);
    };
    await inSheet(page, '[data-control="log"]').click();
    await sleep(900);
    await shoot(page, 'page-log');
    await back(page);
    // The log page's Day row opened: the check list with Another day.
    await inSheet(page, '[data-control="log"]').click();
    await sleep(700);
    await inSheet(page, '[data-row="log-when"]').click();
    await sleep(700);
    await shoot(page, 'page-log-day');
    await back(page);
    await row('grade', 'page-grade');
    // The vote step: the grade capsules.
    await inSheet(page, '[data-row="grade"]').click();
    await sleep(700);
    await inSheet(page, '[data-vote-open]').click();
    await sleep(700);
    await shoot(page, 'page-grade-vote');
    await back(page);
    await row('comments', 'page-comments');
    // A comment's ⋯: Report in the kit's menu.
    await inSheet(page, '[data-row="comments"]').click();
    await sleep(700);
    await inSheet(page, '[data-comment-menu]').first().click();
    await page.waitForSelector('[data-comment-actions]');
    await sleep(600);
    await shoot(page, 'page-comments-menu');
    await page.keyboard.press('Escape');
    await sleep(400);
    await back(page);
    await row('activity', 'page-activity');
    await row('logs', 'page-logs');
    await row('other-problems', 'page-others');
    await menu(page, /^Add to list/);
    await shoot(page, 'page-lists');
    await back(page);
    await menu(page, /^What the marks mean/);
    await shoot(page, 'page-marks');
    await back(page);
    await menu(page, /^Report/);
    await shoot(page, 'page-report');
    await back(page);
    // Dim: a check row in the menu, then the menu shows it checked.
    await menu(page, /^Dim the wall/);
    await inSheet(page, '[data-control="more"]').click();
    await page.waitForSelector('[data-problem-menu]');
    await sleep(600);
    await shoot(page, 'problem-menu-dimmed');
    await page.keyboard.press('Escape');
    await ctx.close();
  },
  // A problem the climber has logged, voted on and commented on: the logs with Edit and Undo, the edit form, the red undo
  // confirm, the picked vote, and their own comment's ⋯ (Edit, Delete), its edit form and its red delete confirm.
  'problem-mine': async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`);
    await openProblem(page, MINE);
    await toFull(page, 'problem');
    await inSheet(page, '[data-row="logs"]').click();
    await page.waitForSelector('[data-sheet="problem"] [data-edit-for="l1"]');
    await sleep(700);
    await shoot(page, 'mine-logs');
    await inSheet(page, '[data-edit-for="l1"]').click();
    await page.waitForSelector('[data-sheet="problem"] [data-log-edit]');
    await sleep(700);
    await shoot(page, 'mine-log-edit');
    await inSheet(page, '[data-control="cancel-log"]').click();
    await sleep(500);
    await inSheet(page, '[data-your-logs] button:has-text("Undo")').click();
    await page.waitForSelector('[data-glass-confirm]');
    await sleep(800);
    await shoot(page, 'mine-log-undo');
    await page.locator('[data-glass-confirm] [data-control="confirm-no"]').click();
    await sleep(600);
    await back(page);
    await inSheet(page, '[data-row="grade"]').click();
    await sleep(700);
    await inSheet(page, '[data-vote-open]').click();
    await sleep(700);
    await shoot(page, 'mine-vote-picked');
    await back(page);
    await inSheet(page, '[data-row="comments"]').click();
    await page.waitForSelector('[data-sheet="problem"] [data-comment-menu="c0"]');
    await sleep(600);
    await inSheet(page, '[data-comment-menu="c0"]').click();
    await page.waitForSelector('[data-comment-actions]');
    await sleep(600);
    await shoot(page, 'mine-comment-menu');
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await page.waitForSelector('[data-spray-comment-edit]');
    await sleep(700);
    await shoot(page, 'mine-comment-edit');
    await page.locator('[data-control="cancel-comment"]').click();
    await sleep(500);
    await inSheet(page, '[data-comment-menu="c0"]').click();
    await page.waitForSelector('[data-comment-actions]');
    await sleep(500);
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.waitForSelector('[data-glass-confirm]');
    await sleep(800);
    await shoot(page, 'mine-comment-delete');
    await ctx.close();
  },
  // The climber's own problem: Edit, Hide and Delete in ⋯; Delete is a page with the red confirm.
  'problem-own': async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`);
    await openProblem(page, OWN);
    await inSheet(page, '[data-control="more"]').click();
    await page.waitForSelector('[data-problem-menu]');
    await sleep(700);
    await shoot(page, 'problem-own-menu');
    await page.getByRole('menuitem', { name: /^Delete/ }).click();
    await sleep(1000);
    await shoot(page, 'page-delete');
    await ctx.close();
  },
  // The mock-up's climb sheet (R7, v=r9) beside the problem sheet. Run after 'problem'.
  'side-by-side': async (b) => {
    const { ctx, page } = await open(b, '/lab/halftone-map?v=r9');
    await sleep(2500);
    await page.locator('[data-wall-id]').nth(3).click({ force: true });
    await sleep(1800);
    const chip = page.locator('[data-chip-wall]').first();
    await chip.waitFor({ timeout: 8000 });
    await chip.click({ force: true });
    await page.waitForSelector('[data-r7-sheet]', { timeout: 8000 });
    await sleep(1200);
    const climb = await page.screenshot({ type: 'jpeg', quality: 82 });
    await ctx.close();
    const pair = await b.newPage({ viewport: { width: 780, height: 880 }, deviceScaleFactor: 2 });
    const src = (buf) => `data:image/jpeg;base64,${buf.toString('base64')}`;
    await pair.setContent(`<body style="margin:0;background:#0b0b0d;font:600 15px system-ui;color:#c9c8ce;display:flex">
      ${[[climb, 'Mock-up: climb sheet (R7, v=r9)'], [fs.readFileSync(`${OUT}/problem-half.jpg`), 'Build: spray problem sheet']].map(([img, label]) => `<figure style="margin:0;width:390px"><figcaption style="height:36px;display:grid;place-items:center">${label}</figcaption><img src="${src(img)}" style="display:block;width:390px;height:844px"></figure>`).join('')}</body>`);
    await sleep(300);
    await shoot(pair, 'side-by-side-problem');
    await pair.close();
  },
  // Filters: rows with a summary; a row opens its check list.
  filter: async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`);
    await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
    await page.waitForFunction(() => document.querySelector('[data-spray-photo]')?.complete);
    await page.locator('[data-open-filters]').first().click();
    await page.waitForSelector('[data-filter-rows]');
    await sleep(900);
    await shoot(page, 'filter');
    await page.locator('[data-filter-rows] [data-row="style"]').click();
    await sleep(500);
    for (const t of ['holds-crimp', 'movement-dyno']) await page.locator(`[data-filter-rows] [data-style="${t}"]`).click();
    await page.locator('[data-filter-rows] [data-row="style"]').scrollIntoViewIfNeeded();
    await sleep(600);
    await shoot(page, 'filter-style-open');
    await page.locator('[data-filter-rows] [data-row="grade"]').click();
    await sleep(600);
    await shoot(page, 'filter-grade-open');
    await ctx.close();
  },
  // The wall's sheet at full: back, Filter, add and ⋯ stay above it and in reach. 'notch' pads the controls as an
  // iPhone's status bar does (env(safe-area-inset-top) is 0 in desktop Chromium).
  'wall-full': async (b) => {
    for (const [name, h, notch] of [['wall-full', 844, false], ['wall-full-667', 667, false], ['wall-full-notch', 844, true]]) {
      const { ctx, page } = await open(b, `/spray/${WALL}`, { h });
      await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
      if (notch) await page.addStyleTag({ content: '[data-wall-controls]{padding-top:59px!important}' });
      await sleep(900);
      await toFull(page, 'spray-wall');
      await sleep(400);
      const ctl = await page.locator('[data-wall-controls]').boundingBox();
      const sheet = await page.locator('[data-sheet="spray-wall"]').boundingBox();
      const top = await page.evaluate(() => document.querySelector('[data-sheet="spray-wall"]').getBoundingClientRect().top);
      notes.push(`${name}: controls end at ${Math.round(ctl.y + ctl.height)} px, sheet top at ${Math.round(top)} px (box ${Math.round(sheet.y)})`);
      if (top < ctl.y + ctl.height) errors.push(`${name}: the sheet covers the controls`);
      // The controls still answer a tap at full.
      await page.locator('[data-open-filters]').first().click();
      if (!(await page.locator('[data-filter-rows]').count())) errors.push(`${name}: Filter did not open at full`);
      await page.keyboard.press('Escape');
      await sleep(500);
      await shoot(page, name);
      await ctx.close();
    }
  },
  // The gym sheet on the map (the real host: no glide, so sets and walls are facts) and its add-a-spray-wall form.
  gym: async (b) => {
    const { ctx, page } = await open(b, '/gym/sst', { staff: true });
    await page.waitForSelector('[data-sheet="gym"] [data-gym-numbers]');
    await page.waitForSelector('[data-row="hours-0"]');
    await sleep(1200);
    await shoot(page, 'gym-sheet');
    await toFull(page, 'gym');
    await page.locator('[data-row="hours-0"]').scrollIntoViewIfNeeded();
    await sleep(600);
    await shoot(page, 'gym-sheet-facts');
    await page.locator('[data-row^="wall-"]').last().scrollIntoViewIfNeeded();
    await sleep(600);
    await shoot(page, 'gym-sheet-walls');
    const tappable = await page.locator('button[data-row^="hours-"], button[data-row^="wall-"], button[data-row^="set-"]').count();
    if (tappable) errors.push(`gym: ${tappable} fact rows are buttons`);
    await page.locator('[data-row="add-spray-wall"]').scrollIntoViewIfNeeded();
    await page.locator('[data-row="add-spray-wall"]').click();
    await page.waitForSelector('[data-control="save-wall"]');
    await page.locator('input[type="text"]').last().fill('Moon board');
    await sleep(900);
    await shoot(page, 'add-wall');
    await ctx.close();
  },
  // A new problem: holds, then the details (rows that open a check list), then check with I sent it.
  'new-problem': async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}/new`);
    await page.waitForSelector('[data-holds] [data-spray-photo]');
    await page.waitForFunction(() => document.querySelector('[data-spray-photo]')?.complete);
    await sleep(900);
    await page.getByRole('radio', { name: /^Start/ }).click();
    await tapHold(page, 38);
    await tapHold(page, 40);
    await page.getByRole('radio', { name: /^Hand/ }).click();
    for (const i of [51, 53, 64, 66, 77]) await tapHold(page, i);
    await page.getByRole('radio', { name: /^Foot/ }).click();
    for (const i of [26, 28]) await tapHold(page, i);
    await page.getByRole('radio', { name: /^Finish/ }).click();
    await tapHold(page, 89);
    await page.locator('[data-next]').first().click();
    await page.waitForSelector('[data-details]');
    await sleep(900);
    await shoot(page, 'new-details');
    await page.locator('[data-details] [data-row="style"]').click();
    await page.locator('[data-details] [data-style="holds-crimp"]').click();
    await page.locator('[data-details] [data-row="style"]').scrollIntoViewIfNeeded();
    await sleep(600);
    await shoot(page, 'new-details-style');
    await page.locator('[data-details] input[type="text"]').first().fill('Moon Otter');
    await page.locator('[data-details] [data-next]').click();
    await page.waitForSelector('[data-check]');
    await sleep(900);
    await page.locator('[data-row="sent-it"]').scrollIntoViewIfNeeded();
    await sleep(400);
    await shoot(page, 'new-check');
    await ctx.close();
  },
  // First run: which gym (no gym remembered on this phone, none on the account).
  'first-run': async (b) => {
    const { ctx, page } = await open(b, '/', { gym: false });
    await page.waitForSelector('#gym-ask', { timeout: 15000 });
    await sleep(1200);
    await shoot(page, 'first-run-gym');
    await ctx.close();
  },
  // Every spray route with the switch on: a glass back, no tab bar.
  routes: async (b) => {
    const ROUTES = [
      ['route-wall', `/spray/${WALL}`, {}],
      ['route-holds', `/spray/${WALL}/holds`, { staff: true }],
      ['route-new', `/spray/${WALL}/new`, {}],
      ['route-past', `/spray/${WALL}/past`, {}],
      ['route-past-photo', `/spray/${WALL}/past/${OLD}`, {}],
      ['route-saved', `/spray/${WALL}/saved`, {}],
      ['route-list', `/spray/list/${LIST}`, {}],
      ['route-problem', `/spray/problem/${pid(0)}`, {}],
      ['route-edit', `/spray/problem/${pid(OWN)}/edit`, {}],
      ['route-gym-climbs', '/spray/gym/sst/climbs?show=liked', {}],
      ['route-gym-lists', '/spray/gym/sst/lists', {}],
      ['route-gym-leaderboard', '/spray/gym/sst/leaderboard', {}],
    ];
    for (const [name, url, opts] of ROUTES) {
      const { ctx, page } = await open(b, url, opts);
      await page.waitForSelector('[data-spray-glass]', { timeout: 15000 }).catch(() => errors.push(`${name}: no glass layer`));
      await sleep(1600);
      const tabs = await page.locator('[data-tab]').count();
      const backs = await page.locator('[data-glass-back], [data-sheet="problem"] [data-control="close"]').count();
      notes.push(`${name} ${url}: tab bar ${tabs ? 'SHOWN' : 'none'}, glass back/close ${backs ? 'yes' : 'NO'}`);
      if (tabs) errors.push(`${name}: tab bar shows`);
      if (!backs) errors.push(`${name}: no glass back`);
      await shoot(page, name);
      await ctx.close();
    }
  },
  desktop: async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`, { w: 1280, h: 800 });
    await openProblem(page, 2);
    await shoot(page, 'problem-desktop');
    await ctx.close();
  },
  // The switch off: the old problem page and the old filter sheet, as before.
  'switch-off': async (b) => {
    {
      const { ctx, page } = await open(b, `/spray/problem/${pid(0)}?mapfirst=0`, { mapfirst: false });
      await page.waitForSelector(`[data-problem-page="${pid(0)}"]`);
      await sleep(1200);
      if (await page.locator('[data-spray-glass]').count()) errors.push('switch-off problem: glass shows');
      await shoot(page, 'switch-off-problem');
      await ctx.close();
    }
    {
      const { ctx, page } = await open(b, `/spray/${WALL}?mapfirst=0`, { mapfirst: false });
      await page.waitForSelector('[data-problem-list]');
      await page.locator('[data-open-filters]').first().click();
      await sleep(900);
      if (await page.locator('[data-filter-rows]').count()) errors.push('switch-off filter: the glass rows show');
      await shoot(page, 'switch-off-filter');
      await ctx.close();
    }
  },
};

const vite = await startVite();
const browser = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  {
    const p = await browser.newPage();
    jpeg = await photoJpeg(p);
    await p.close();
  }
  for (const [name, run] of Object.entries(SHOTS)) {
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
console.log(notes.join('\n'));
console.log(errors.length ? `errors:\n${errors.join('\n')}` : 'console clean');
