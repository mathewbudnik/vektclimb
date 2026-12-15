// Captures for the gym agent's glass pass (2026-12-14): the map-first gym sheet (/lab/preview/gym) and the spray wall
// screens on their real routes with ?mapfirst=1: the wall list, a problem, a new problem (holds and details) and the hold
// editor as staff, the wall and a problem at 1280x800 (DPR 1), and the wall with the switch off. Starts its own vite dev
// server on 5306 (VEKT_VITE_CACHE set), captures, stops it. Chromium with GPU raster, 390x844 at DPR 2, JPEG under 400 KB
// into docs/prototypes/glass-2026-12-14/gym/. The API is mocked with route
// interception, signed in (the e2e fixtures: sst-gym.json for the gym; spray shapes as in e2e/spray-social.spec.ts).
// The wall photo is a stand-in drawn in the page (no wall photo is committed), as the spray e2e specs do.
// node docs/prototypes/glass-2026-12-14/scripts/gym-shots.mjs [names...]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-gym';
const pw = createRequire(`${ROOT}/package.json`)('playwright');
const PORT = 5306;
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/gym`;
const CACHE = '/private/tmp/claude-501/s/093841890009/scratchpad/swarm/vite-gym';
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
const W = 1600;
const H = 1200;
const ME = { id: 'u1', displayName: 'Mathew', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };

// Holds on a seeded grid with jitter: the photo stand-in draws a blob at each, so the outlines sit on visible holds.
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
const holdsBody = (editable) => ({ photoId: PHOTO, width: W, height: H, version: 1, editable, holds: HOLDS.map(({ id, points }) => ({ id, points })) });
const pick = (idx) => idx.map((i) => HOLDS[i].id);

const PEOPLE = ['Sam Ortiz', 'Priya N', 'Jonah', 'Mat', 'Lena K', 'Diego R'];
const NAMES = ['Quiet Otter', 'Open Heron', 'Pinch Theory', 'Low Tide', 'The Long Reach', 'Crimp Season', 'Side Door', 'Night Shift', 'Paper Moon', 'Slow Burn', 'Copper Line', 'Tension Test'];
const PROBLEM_HOLDS = NAMES.map((_, i) => {
  const base = (i * 7) % 60;
  return { start: [base + 12, base + 14], hand: [base + 26, base + 29, base + 37, base + 41, base + 50], foot: [base + 1, base + 3], finish: [Math.min(107, base + 62)] };
});
const cardHolds = (p) => [...p.start.map((i) => `s${HOLDS[i].id}`), ...p.hand.map((i) => `h${HOLDS[i].id}`), ...p.foot.map((i) => `f${HOLDS[i].id}`), ...p.finish.map((i) => `t${HOLDS[i].id}`)].join(',');
const pid = (i) => `aaaaaaaa-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
const card = (i) => ({
  id: pid(i), name: NAMES[i], grade: [3, 4, 2, 5, 6, 4, 3, 7, 5, 4, 6, 2][i], footRule: { key: i % 3 ? 'marked' : 'open', text: null }, tags: [], status: 'published', hidden: false, own: false,
  setter: { userId: `s${i % PEOPLE.length}`, name: PEOPLE[i % PEOPLE.length] }, publishedAt: NOW - (i + 1) * 2.3 * DAY, updatedAt: NOW - (i + 1) * 2.3 * DAY,
  holds: cardHolds(PROBLEM_HOLDS[i]), gone: 0, sends: [14, 9, 22, 6, 3, 11, 17, 1, 5, 8, 2, 19][i], likes: [6, 2, 9, 1, 0, 4, 7, 0, 2, 3, 1, 5][i], comments: [3, 0, 5, 1, 0, 2, 0, 0, 1, 0, 0, 2][i], sent: i === 1 || i === 4, liked: i === 1, benchmark: i === 2,
});
const problemOf = (i) => {
  const c = card(i);
  const p = PROBLEM_HOLDS[i];
  const holds = [...p.start.map((h) => [h, 'start']), ...p.hand.map((h) => [h, 'hand']), ...p.foot.map((h) => [h, 'foot']), ...p.finish.map((h) => [h, 'finish'])].map(([h, role]) => ({ id: HOLDS[h].id, role, points: HOLDS[h].points, removed: false }));
  return {
    id: c.id, version: 1, name: c.name, grade: c.grade, footRule: c.footRule, description: 'Start matched on the two blue edges. No heel on the arete.', tags: ['holds-crimp', 'style-power'], status: 'published',
    createdAt: c.publishedAt, updatedAt: c.updatedAt, publishedAt: c.publishedAt,
    wall: { id: WALL, name: '40° wall', angleDeg: 40 }, gym: { slug: 'sst', name: 'Silver Street' }, photo: { id: PHOTO, width: W, height: H, version: 1, current: true, replacedAt: null },
    setter: c.setter, own: false, canEdit: false, canEditHolds: false, canHide: false, canDelete: false, hidden: false, benchmark: c.benchmark, holds,
  };
};
const wallOf = (id, name, angleDeg) => ({ id, name, angleDeg, symmetric: false, status: 'published', photo: { id: PHOTO, width: W, height: H, version: 1 } });
const wallPage = (staff) => ({ gym: { slug: 'sst', name: 'Silver Street' }, wall: wallOf(WALL, '40° wall', 40), canEdit: staff, draftPhoto: null, angleLocked: true, pastCount: 2, reset: null });

// Recent sets on real Silver Street walls, from the gym fixture.
const realWalls = sst.walls.filter((w) => w.setStartedAt).slice(0, 4);
const GYM_PAGE = {
  gym: { slug: 'sst', name: 'Silver Street' },
  canPost: false,
  news: [
    { kind: 'post', id: 'p1', at: NOW - 0.4 * DAY, body: 'Comp wall closed Saturday morning for the youth team.', author: 'Silver Street', fromGym: true, canDelete: false },
    // Each set on its wall's own set date, so Recent sets and Last reset agree.
    ...realWalls.slice(0, 3).map((w, i) => ({ kind: 'set', id: `set:${w.id}`, at: w.setStartedAt, wallId: w.id, wallName: w.name, climbs: [12, 8, 15][i] })),
  ],
  newThisWeek: [],
  newThisWeekTotal: 27,
  classics: [],
  following: true,
  home: false,
  hours: { timezone: 'America/Chicago', days: { mon: ['06:00', '23:00'], tue: ['06:00', '23:00'], wed: ['06:00', '23:00'], thu: ['06:00', '23:00'], fri: ['06:00', '23:00'], sat: ['08:00', '22:00'], sun: ['08:00', '20:00'] } },
};
const SPRAY_LIST = { canEdit: false, canAdd: false, walls: [{ ...wallOf(WALL, '40° wall', 40), problemCount: 12 }, { ...wallOf(WALL2, '25° kids wall', 25), problemCount: 4 }] };
const SOCIAL = { you: { logs: [], sent: false, flashed: false, liked: false, vote: null, canVote: false }, sends: 14, likes: 6, comments: 3, crowd: { grade: 3, votes: 5, spread: null }, history: [{ grade: 3, at: NOW - 9 * DAY }] };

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

async function mock(page, { staff = false, slow = new Set() } = {}) {
  await page.route('**/api/**', async (r) => {
    const url = new URL(r.request().url());
    const path = url.pathname;
    const m = r.request().method();
    if (path === '/api/me') return json(r, ME);
    if (path === '/api/gyms/sst') return json(r, sst);
    if (path === '/api/gyms/sst/page') return json(r, GYM_PAGE);
    if (path === '/api/gyms/sst/spray-walls') return json(r, SPRAY_LIST);
    if (path === '/api/gyms/sst/follow') return json(r, { following: m === 'PUT' });
    if (!path.startsWith('/api/spray/')) return json(r, { error: 'not_found' }, 404);
    const p = path.replace('/api/spray/', '');
    if (p === `walls/${WALL}`) return json(r, wallPage(staff));
    if (p === `photos/${PHOTO}`) return r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg });
    if (p === `photos/${PHOTO}/holds`) return json(r, holdsBody(staff));
    if (p === `walls/${WALL}/foot-rules`) return json(r, { canEdit: staff, presets: [] });
    if (p === `walls/${WALL}/lists`) return json(r, { canEdit: false, gym: [], saved: { count: 0, sent: 0, onPhoto: 0 }, mine: [] });
    if (p === `photos/${PHOTO}/problems`) {
      const items = NAMES.map((_, i) => card(i));
      return json(r, { items, nextCursor: null, total: items.length });
    }
    const pm = /^problems\/([^/]+)(?:\/(social|activity|comments|lists))?$/.exec(p);
    if (pm) {
      const i = Math.max(0, NAMES.findIndex((_, k) => pid(k) === pm[1]));
      if (!pm[2]) {
        if (slow.has(pm[1])) await sleep(2500);
        return json(r, problemOf(i));
      }
      if (pm[2] === 'social') return json(r, SOCIAL);
      if (pm[2] === 'activity') return json(r, { items: [], nextCursor: null });
      if (pm[2] === 'comments') return json(r, { items: [], total: 0, nextCursor: null });
      if (pm[2] === 'lists') return json(r, { saved: false, benchmark: false, canBenchmark: false, lists: [] });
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
async function shoot(page, name) {
  const file = `${OUT}/${name}.jpg`;
  for (const quality of [82, 72, 62, 52]) {
    await page.screenshot({ path: file, type: 'jpeg', quality });
    if (fs.statSync(file).size < 400_000) break;
  }
  console.log(`${name}.jpg ${Math.round(fs.statSync(file).size / 1024)} KB`);
}

async function open(browser, url, opts = {}) {
  const { w = 390, h = 844 } = opts;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('console', (msg) => msg.type() === 'error' && !/Failed to load resource/.test(msg.text()) && errors.push(`${url}: ${msg.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e.message}`));
  await page.addInitScript(() => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.mapfirst', '1');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
  });
  await mock(page, opts);
  await page.goto(`http://localhost:${PORT}${url}`);
  return { ctx, page };
}

const photoBox = async (page) => page.locator('[data-spray-photo]').first().boundingBox();
async function tapHold(page, i) {
  const b = await photoBox(page);
  const h = HOLDS[i];
  await page.mouse.click(b.x + b.width * h.cx, b.y + b.height * h.cy);
  await sleep(120);
}

const SHOTS = {
  'gym-sheet': async (b) => {
    const { ctx, page } = await open(b, '/lab/preview/gym');
    await page.waitForSelector('[data-sheet="gym"] [data-gym-numbers]');
    await page.waitForSelector('[data-row="hours-0"]');
    await sleep(900);
    await shoot(page, 'gym-sheet');
    // Drag the handle up to the full stop and scroll to the walls' last reset.
    const handle = await page.locator('[data-sheet-handle]').boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + 12);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2, 80, { steps: 8 });
    await page.mouse.up();
    await sleep(900);
    await shoot(page, 'gym-sheet-full');
    await page.locator('[data-row^="wall-"]').first().scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('[data-sheet="gym"] .overflow-y-auto')?.scrollBy(0, -120));
    await sleep(500);
    await shoot(page, 'gym-sheet-walls');
    await ctx.close();
  },
  'spray-wall': async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`);
    await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
    await page.waitForFunction(() => document.querySelector('[data-spray-photo]')?.complete);
    await sleep(1200);
    await shoot(page, 'spray-wall');
    await page.locator('[data-more]').click();
    await page.waitForSelector('[data-wall-menu]');
    await sleep(700);
    await shoot(page, 'spray-wall-menu');
    await page.keyboard.press('Escape');
    await sleep(500);
    await page.locator('[data-open-filters]').click();
    await sleep(700);
    await shoot(page, 'spray-wall-filter');
    await ctx.close();
  },
  problem: async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`);
    await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
    await page.locator(`[data-problem-card="${pid(0)}"] button`).click();
    await page.waitForSelector('[data-sheet="problem"] [data-problem-page]');
    await page.waitForFunction(() => document.querySelector('[data-spray-photo]')?.complete);
    await sleep(1400);
    await shoot(page, 'problem');
    await page.locator('[data-more]').click();
    await sleep(700);
    await shoot(page, 'problem-more');
    await ctx.close();
  },
  'new-problem': async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`);
    await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
    await page.locator('[data-set-problem]').click();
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
    await sleep(600);
    await shoot(page, 'new-problem-holds');
    await page.locator('[data-next]').first().click();
    await sleep(900);
    await shoot(page, 'new-problem-details');
    await ctx.close();
  },
  // The problem's own sheets with the switch on: each is a glass sheet, never the old one (data-person-sheet).
  'problem-flow': async (b) => {
    const slow = new Set([pid(1)]);
    const { ctx, page } = await open(b, `/spray/${WALL}`, { slow });
    const noOld = async (step) => {
      if (await page.locator('[data-person-sheet]').count()) errors.push(`problem-flow ${step}: the old sheet is open`);
    };
    await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
    await page.locator(`[data-problem-card="${pid(0)}"] button`).click();
    await page.waitForSelector('[data-sheet="problem"] [data-problem-page]');
    await page.waitForFunction(() => document.querySelector('[data-spray-photo]')?.complete);
    await sleep(1000);
    await page.locator('[data-tick]').click();
    await page.waitForSelector('[data-sheet="spray-sheet"]');
    await sleep(900);
    await noOld('log');
    if (!(await page.getByRole('dialog', { name: 'Log this problem' }).isVisible())) errors.push('problem-flow log: the glass sheet does not read as a visible dialog');
    await shoot(page, 'problem-log-sheet');
    await page.keyboard.press('Escape');
    await sleep(500);
    await page.locator('button[data-grade]').click();
    await page.waitForSelector('[data-sheet="spray-sheet"]');
    await sleep(900);
    await noOld('grade');
    await shoot(page, 'problem-grade-sheet');
    await page.keyboard.press('Escape');
    await sleep(500);
    await page.locator('[data-list-actions] button[aria-haspopup="dialog"]').click();
    await page.waitForSelector('[data-sheet="spray-sheet"]');
    await sleep(900);
    await noOld('add to list');
    await shoot(page, 'problem-add-to-list');
    await page.keyboard.press('Escape');
    await sleep(500);
    // Next while the next problem is held back: the same glass screen with the list card's stand-in, no old page.
    await page.getByRole('button', { name: 'Next problem' }).click();
    await page.waitForSelector(`[data-problem-placeholder="${pid(1)}"]`);
    await sleep(500);
    if (await page.locator('[data-spray-glass="page"], [data-spray-glass] header').count()) errors.push('problem-flow next: an old page header showed while loading');
    await shoot(page, 'problem-next-loading');
    await page.waitForSelector(`[data-problem-page="${pid(1)}"]`);
    await sleep(900);
    await shoot(page, 'problem-next');
    await ctx.close();
  },
  // A short phone: the problem sheet pulled to its full stop.
  'problem-full-667': async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`, { h: 667 });
    await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
    await page.locator(`[data-problem-card="${pid(0)}"] button`).click();
    await page.waitForSelector('[data-sheet="problem"] [data-problem-page]');
    await sleep(1000);
    const handle = await page.locator('[data-sheet="problem"] [data-sheet-handle]').boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + 8);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2, 40, { steps: 8 });
    await page.mouse.up();
    await sleep(900);
    await shoot(page, 'problem-full-667');
    await ctx.close();
  },
  // The wall's sheet pulled to its full stop on a short phone: Filter, add and ⋯ stay over the photo's top.
  'wall-full-667': async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`, { h: 667 });
    await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
    await sleep(1000);
    const handle = await page.locator('[data-sheet="spray-wall"] [data-sheet-handle]').boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + 8);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2, 40, { steps: 8 });
    await page.mouse.up();
    await sleep(900);
    await shoot(page, 'wall-full-667');
    await ctx.close();
  },
  // The gym page with the switch on: opened directly, and from the Gym tab of a page that still has the tab bar.
  'gym-page': async (b) => {
    const { ctx, page } = await open(b, '/gym/sst');
    await page.waitForSelector('[data-spray-glass]');
    await sleep(1200);
    await shoot(page, 'gym-page');
    await page.goto(`http://localhost:${PORT}/no-such-page`);
    await page.getByRole('link', { name: 'Gym' }).first().click();
    await page.waitForSelector('[data-spray-glass]');
    await sleep(1200);
    if (!(await page.locator('[data-glass-back]').count())) errors.push('gym-page from the tab: no glass back');
    await shoot(page, 'gym-page-from-tab');
    await ctx.close();
  },
  'hold-editor': async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}/holds`, { staff: true });
    await page.waitForSelector('[data-spray-photo]');
    await page.waitForFunction(() => document.querySelector('[data-spray-photo]')?.complete);
    await sleep(1400);
    await shoot(page, 'hold-editor');
    await ctx.close();
  },
  desktop: async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}`, { w: 1280, h: 800 });
    await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]');
    await page.waitForFunction(() => document.querySelector('[data-spray-photo]')?.complete);
    await sleep(1200);
    await shoot(page, 'spray-wall-desktop');
    await page.locator(`[data-problem-card="${pid(2)}"] button`).click();
    await page.waitForSelector('[data-sheet="problem"] [data-problem-page]');
    await sleep(1400);
    await shoot(page, 'problem-desktop');
    await ctx.close();
  },
  // The mock-up's nearest screens beside the build (the mock-up has no gym or spray screens): its climb sheet beside
  // the problem, its You sheet beside the gym sheet. Run after 'problem' and 'gym-sheet' (it reads their images).
  'side-by-side': async (b) => {
    const mock = async (s, ready) => {
      const { ctx, page } = await open(b, `/lab/halftone-map?v=r9${s}`);
      await sleep(2500);
      await ready(page);
      await sleep(1200);
      const buf = await page.screenshot({ type: 'jpeg', quality: 82 });
      await ctx.close();
      return buf;
    };
    const climb = await mock('', async (page) => {
      // A wall zooms in; its climbs then show as chips, and a chip opens the climb sheet.
      await page.locator('[data-wall-id]').nth(3).click({ force: true });
      await sleep(1800);
      const chip = page.locator('[data-chip-wall]').first();
      await chip.waitFor({ timeout: 8000 });
      await chip.click({ force: true });
      await page.waitForSelector('[data-r7-sheet]', { timeout: 8000 });
    });
    const you = await mock('&s=you', async (page) => {
      await page.locator('[data-control="you"]').first().click();
      await page.waitForSelector('[data-r7-sheet]', { timeout: 8000 });
    });
    const pair = async (left, right, name, a, z) => {
      const page = await b.newPage({ viewport: { width: 780, height: 880 }, deviceScaleFactor: 2 });
      const src = (buf) => `data:image/jpeg;base64,${buf.toString('base64')}`;
      await page.setContent(`<body style="margin:0;background:#0b0b0d;font:600 15px system-ui;color:#c9c8ce;display:flex">
        ${[[left, a], [right, z]].map(([img, label]) => `<figure style="margin:0;width:390px"><figcaption style="height:36px;display:grid;place-items:center">${label}</figcaption><img src="${src(img)}" style="display:block;width:390px;height:844px"></figure>`).join('')}</body>`);
      await sleep(300);
      await shoot(page, name);
      await page.close();
    };
    await pair(climb, fs.readFileSync(`${OUT}/problem.jpg`), 'side-by-side-problem', 'Mock-up: climb sheet (R7, v=r9)', 'Build: spray problem');
    await pair(you, fs.readFileSync(`${OUT}/gym-sheet.jpg`), 'side-by-side-gym-sheet', 'Mock-up: You sheet (R7, v=r9)', 'Build: gym sheet');
  },
  'switch-off': async (b) => {
    const { ctx, page } = await open(b, `/spray/${WALL}?mapfirst=0`);
    await page.waitForSelector('[data-problem-list]');
    await page.waitForFunction(() => document.querySelector('[data-spray-photo]')?.complete ?? true);
    await sleep(900);
    await shoot(page, 'spray-wall-switch-off');
    await ctx.close();
  },
};

const vite = await startVite();
const browser = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  {
    // The photo stand-in, drawn once.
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
console.log(errors.length ? `errors:\n${errors.join('\n')}` : 'console clean');
