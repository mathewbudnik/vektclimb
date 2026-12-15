// The wave-2 integrated build (claude/glass-w2-all), toured as a climber and a setter use it: 22 stills for
// docs/prototypes/glass-2026-12-14/tour, 390x844 at DPR 2 (the setter desktop at 1280x800, DPR 1), Chromium with GPU
// raster, the map-first switch on, the API mocked by route interception. The climber data is w2-all-mock.mjs (shared with
// w2-all-contracts.mjs and gathered from the wave-2 area scripts); the spray wall's is copied here from w2-gym2-capture;
// the setter side uses w2-setter2-mock.mjs. Every sheet is opened the way a climber opens it. ROOT is the worktree this
// file is in. Each still gets the /api paths it asked for that no mock answered, and the script prints console errors.
//   node w2-all-tour.mjs [name prefixes...]      needs a server of this worktree on PORT (5320)
import fs from 'node:fs';
import { ENTRY_CLIMB, installSetterApi } from './w2-setter2-mock.mjs';
import { BASE, COMP, GPU_ARGS, ME, MY_ID, NOW, DAY, ROOT, SST_TEXT, json, mapReady, open as openPage, others, pw, roomyMark, scrollSheet, sleep, zoomIn } from './w2-all-mock.mjs';

const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/tour`;
fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.argv.slice(2);
const want = (name) => !ONLY.length || ONLY.some((o) => name.startsWith(o));
const errors = [];
const checks = [];
const check = (name, ok, got) => checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);
const b = await pw.chromium.launch({ args: GPU_ARGS });
const notMocked = {};
const open = (url, opts = {}) => openPage(b, url, { ...opts, errors });
async function shot(page, name, missed) {
  if (!want(name)) return;
  const file = `${OUT}/${name}.jpg`;
  for (const quality of [82, 74, 66, 58]) {
    await page.screenshot({ path: file, type: 'jpeg', quality });
    if (fs.statSync(file).size < 400 * 1024) break;
  }
  const kb = Math.round(fs.statSync(file).size / 1024);
  check(`${name}.jpg under 400 KB`, kb < 400, `${kb} KB`);
  if (missed) notMocked[name] = [...new Set(missed.splice(0))];
}
// ----- spray (w2-gym2-capture's photo, holds and problems) -----
const SPRAY_WALL = '11111111-1111-4111-8111-111111111111';
const SPRAY_WALL2 = '22222222-2222-4222-8222-222222222222';
const PHOTO = '33333333-3333-4333-8333-333333333333';
const LIST = '55555555-5555-4555-8555-555555555555';
const PW = 1600;
const PH = 1200;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const COLOURS = ['#d8402f', '#2f6fd8', '#e2b62b', '#3aa457', '#8a4fd1', '#ef7d2a', '#f2f2f2', '#1f1f22', '#e05ca0', '#2bb5c4'];
const HOLDS = [];
for (let r = 0; r < 9; r++)
  for (let c = 0; c < 12; c++) {
    const cx = 0.06 + c * 0.08 + (rnd() - 0.5) * 0.04;
    const cy = 0.07 + r * 0.105 + (rnd() - 0.5) * 0.04;
    const rx = 0.012 + rnd() * 0.016;
    const ry = rx * (0.7 + rnd() * 0.5) * (PW / PH);
    const points = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2;
      const k = 0.8 + rnd() * 0.35;
      return [+(cx + Math.cos(a) * rx * k).toFixed(4), +(cy + Math.sin(a) * ry * k).toFixed(4)];
    });
    HOLDS.push({ id: `00000000-0000-4000-8000-${String(HOLDS.length + 1).padStart(12, '0')}`, points, colour: COLOURS[Math.floor(rnd() * COLOURS.length)], cx, cy });
  }
const PEOPLE = ['Sam Ortiz', 'Priya N', 'Jonah', 'Mat', 'Lena K', 'Diego R'];
const NAMES = ['Quiet Otter', 'Open Heron', 'Pinch Theory', 'Low Tide', 'The Long Reach', 'Crimp Season', 'Side Door', 'Night Shift', 'Paper Moon', 'Slow Burn', 'Copper Line', 'Tension Test'];
const PROBLEM_HOLDS = NAMES.map((_, i) => {
  const base = (i * 7) % 60;
  return { start: [base + 12, base + 14], hand: [base + 26, base + 29, base + 37, base + 41, base + 50], foot: [base + 1, base + 3], finish: [Math.min(107, base + 62)] };
});
const pid = (i) => `aaaaaaaa-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
const sprayCard = (i) => ({
  id: pid(i), name: NAMES[i], grade: [3, 4, 2, 5, 6, 4, 3, 7, 5, 4, 6, 2][i], footRule: { key: i % 3 ? 'marked' : 'any', text: null }, tags: [], status: 'published', hidden: false, own: false,
  setter: { userId: `s${i % PEOPLE.length}`, name: PEOPLE[i % PEOPLE.length] }, publishedAt: NOW - (i + 1) * 2.3 * DAY, updatedAt: NOW - (i + 1) * 2.3 * DAY,
  holds: [...PROBLEM_HOLDS[i].start.map((h) => `s${HOLDS[h].id}`), ...PROBLEM_HOLDS[i].hand.map((h) => `h${HOLDS[h].id}`), ...PROBLEM_HOLDS[i].foot.map((h) => `f${HOLDS[h].id}`), ...PROBLEM_HOLDS[i].finish.map((h) => `t${HOLDS[h].id}`)].join(','),
  gone: 0, sends: [14, 9, 22, 0, 3, 11, 17, 1, 5, 8, 2, 19][i], likes: [6, 2, 9, 0, 0, 4, 7, 0, 2, 3, 1, 5][i], comments: [2, 0, 5, 0, 0, 2, 0, 0, 1, 0, 0, 2][i], sent: i === 1 || i === 4, liked: i === 1, benchmark: i === 2,
});
const problemOf = (i) => {
  const c = sprayCard(i);
  const p = PROBLEM_HOLDS[i];
  const holds = [...p.start.map((h) => [h, 'start']), ...p.hand.map((h) => [h, 'hand']), ...p.foot.map((h) => [h, 'foot']), ...p.finish.map((h) => [h, 'finish'])].map(([h, role]) => ({ id: HOLDS[h].id, role, points: HOLDS[h].points, removed: false }));
  return {
    id: c.id, version: 1, name: c.name, grade: c.grade, footRule: c.footRule, description: 'Start matched on the two blue edges. No heel on the arete.', tags: ['holds-crimp', 'movement-dyno'], status: 'published',
    createdAt: c.publishedAt, updatedAt: c.updatedAt, publishedAt: c.publishedAt,
    wall: { id: SPRAY_WALL, name: '40° wall', angleDeg: 40 }, gym: { slug: 'sst', name: 'Silver Street' }, photo: { id: PHOTO, width: PW, height: PH, version: 2, current: true, replacedAt: null },
    setter: c.setter, own: false, canEdit: false, canEditHolds: false, canHide: false, canDelete: false, hidden: false, benchmark: c.benchmark, holds,
  };
};
const sprayWallOf = (id, name, angleDeg) => ({ id, name, angleDeg, symmetric: false, status: 'published', photo: { id: PHOTO, width: PW, height: PH, version: 2 } });
const SPRAY_SOCIAL = { you: { logs: [], sent: false, flashed: false, liked: false, vote: null, canVote: true }, sends: 14, likes: 6, comments: 2, crowd: { grade: 3, votes: 5, spread: null }, history: [{ grade: 4, at: NOW - 12 * DAY }, { grade: 3, at: NOW - 9 * DAY }] };
const SPRAY_COMMENTS = {
  items: [
    { id: 'c1', author: { userId: 's1', name: 'Priya N' }, body: 'Left heel on the big volume makes the crux way easier.', at: NOW - 2 * DAY, editedAt: null, own: false },
    { id: 'c2', author: { userId: 's2', name: 'Jonah' }, body: 'Feels more like V4 for short people.', at: NOW - 0.3 * DAY, editedAt: null, own: false },
  ],
  total: 2,
  nextCursor: null,
};
const SPRAY_ACTIVITY = {
  items: [
    { id: 'a1', person: { userId: 's1', name: 'Priya N' }, result: 'flash', tries: null, day: new Date(NOW - DAY).toISOString().slice(0, 10), first: true },
    { id: 'a2', person: { userId: 's3', name: 'Mat' }, result: 'send', tries: 4, day: new Date(NOW - 3 * DAY).toISOString().slice(0, 10), first: false },
  ],
  nextCursor: null,
};
let sprayJpeg = null;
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
  }, { w: PW, h: PH, holds: HOLDS });
  return Buffer.from(url.split(',')[1], 'base64');
}
async function openSpray(url) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const missed = [];
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript(() => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.mapfirst', '1');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
  });
  if (!sprayJpeg) sprayJpeg = await photoJpeg(page);
  await page.route('**/api/**', async (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === '/api/me') return json(r, { ...ME, id: 'u1' });
    if (path === '/api/gyms/sst') return json(r, SST_TEXT);
    if (path === '/api/gyms/sst/spray-walls') return json(r, { canEdit: false, canAdd: false, walls: [{ ...sprayWallOf(SPRAY_WALL, '40° wall', 40), problemCount: 12 }, { ...sprayWallOf(SPRAY_WALL2, '25° kids wall', 25), problemCount: 4 }] });
    if (!path.startsWith('/api/spray/')) return (missed.push(path), json(r, { error: 'not_found' }, 404));
    const p = path.replace('/api/spray/', '');
    if (p === `walls/${SPRAY_WALL}`) return json(r, { gym: { slug: 'sst', name: 'Silver Street' }, wall: sprayWallOf(SPRAY_WALL, '40° wall', 40), canEdit: false, draftPhoto: null, angleLocked: true, pastCount: 1, reset: null });
    if (p === `photos/${PHOTO}`) return r.fulfill({ status: 200, contentType: 'image/jpeg', body: sprayJpeg });
    if (p === `photos/${PHOTO}/holds`) return json(r, { photoId: PHOTO, width: PW, height: PH, version: 1, editable: false, holds: HOLDS.map(({ id, points }) => ({ id, points })) });
    if (/^photos\/[^/]+\/hold-use$/.test(p)) return json(r, { photoId: PHOTO, problems: 0, holds: [] });
    if (p === `walls/${SPRAY_WALL}/foot-rules`) return json(r, { canEdit: false, presets: [] });
    if (p === `walls/${SPRAY_WALL}/lists`) return json(r, { canEdit: false, gym: [], saved: { count: 0, sent: 0, onPhoto: 0 }, mine: [] });
    if (p === `photos/${PHOTO}/problems`) {
      const items = NAMES.map((_, i) => sprayCard(i));
      return json(r, { items, nextCursor: null, total: items.length });
    }
    const pm = /^problems\/([^/]+)(?:\/(social|activity|comments|lists))?$/.exec(p);
    if (pm) {
      const i = Math.max(0, NAMES.findIndex((_, k) => pid(k) === pm[1]));
      if (!pm[2]) return json(r, problemOf(i));
      if (pm[2] === 'social') return json(r, SPRAY_SOCIAL);
      if (pm[2] === 'activity') return json(r, SPRAY_ACTIVITY);
      if (pm[2] === 'comments') return json(r, SPRAY_COMMENTS);
      if (pm[2] === 'lists') return json(r, { saved: false, benchmark: false, canBenchmark: false, lists: [{ id: LIST, kind: 'official', name: 'Tuesday circuit', has: false }] });
    }
    missed.push(path);
    return json(r, { error: 'not_found' }, 404);
  });
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
  await page.goto(`${BASE}${url}`);
  return { ctx, page, missed };
}

// ----- setter pages (w2-setter2-capture's setup) -----
async function openSetter(url, { w = 390, h = 844 } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w > 600 ? 1 : 2 });
  const page = await ctx.newPage();
  const missed = [];
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript(() => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
    localStorage.removeItem('vekt.mapfirst');
  });
  await installSetterApi(page, missed);
  await page.goto(`${BASE}${url}`);
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await sleep(900);
  return { ctx, page, missed };
}

// ----- the tour -----
const steps = {
  async map() {
    // 01 at rest, 02 Thermal on, 03 the layers menu (opened over Thermal), then 04 a zone's count tapped: closed in, the marks with their grades.
    const { ctx, page, missed } = await open('/');
    await mapReady(page);
    const floor = await page.evaluate(() => !!document.querySelector('[data-layer="base"] [data-hybrid-floor]'));
    check('01: the hybrid floor is drawn', floor);
    await shot(page, '01-map-rest', missed);
    await page.click('[data-control="layers"]');
    await page.waitForSelector('[data-layers-menu]');
    await sleep(600);
    await shot(page, '03-layers-menu', missed);
    await page.locator('[data-layers-menu] [data-menu-row]').filter({ hasText: 'Thermal' }).click();
    await page.waitForSelector('[data-heat-canvas]', { timeout: 8000 }).catch(() => errors.push('02: no heat canvas'));
    // Closed by a tap on empty floor, as a thumb does (Escape would leave the white keyboard-focus ring on the pill).
    if (await page.locator('[data-layers-menu]').count()) await page.mouse.click(195, 120);
    await sleep(1600);
    await shot(page, '02-thermal-on', missed);
    await ctx.close();
    const z = await open('/');
    await mapReady(z.page);
    // A zone's count tap closes in on that zone (DESIGN_HANDOFF section 6): the marks show their grades.
    await zoomIn(z.page);
    const chips = await z.page.evaluate(() => document.querySelectorAll('[data-climbs-left] [data-left-climb]').length);
    check('04: grade marks show on the wall', chips > 0, `${chips} marks`);
    await shot(z.page, '04-wall-grades', z.missed);
    await z.ctx.close();
  },
  async flick() {
    // 05 a mark held: the radial flick open; 06 let go on Send: the LogBar where the dock was.
    const { ctx, page, missed } = await open('/');
    await mapReady(page);
    await zoomIn(page);
    const [m] = await roomyMark(page);
    await page.mouse.move(m.x, m.y);
    await page.mouse.down();
    await sleep(650);
    check('05: the petals are open', (await page.locator('[data-petal="send"]').count()) === 1);
    await shot(page, '05-flick-open', missed);
    const at = await page.locator('[data-petal="send"] [data-petal-label]').boundingBox();
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2, { steps: 6 });
    await sleep(200);
    await page.mouse.up();
    await page.waitForSelector('[data-log-bar]', { timeout: 5000 }).catch(() => errors.push('06: no LogBar'));
    await sleep(700);
    await shot(page, '06-logbar', missed);
    await ctx.close();
  },
  async climb() {
    // 07 the climb sheet before a send; 08 after Log a send, the Rate this climb row; 09 Your take.
    const { ctx, page, missed, s } = await open(`/climb/${COMP}`, { st: { ratings: { [COMP]: { mine: null, others: others(17) } } } });
    await page.waitForSelector('[data-sheet="climb"] [data-climb-sheet]', { timeout: 20000 });
    await sleep(1500);
    await shot(page, '07-climb-sheet', missed);
    await page.click('[data-sheet="climb"] [data-control="log"]');
    await page.waitForSelector('[data-sheet="climb"] [data-row="take"]', { timeout: 4000 }).catch(() => errors.push('08: no Rate this climb row'));
    await sleep(7000); // past the 6 s Undo: posted and saved
    check('08: the send reached /api/log', s.posts.length === 1, s.posts.length);
    await shot(page, '08-climb-sent-rate', missed);
    await page.click('[data-sheet="climb"] [data-row="take"]');
    await page.waitForSelector('[data-sheet="climb"] [data-take="open"]', { timeout: 6000 }).catch(() => errors.push('09: Your take did not open'));
    await sleep(900);
    await page.click('[data-sheet="climb"] [data-star="4"]');
    await sleep(900);
    await shot(page, '09-your-take', missed);
    await ctx.close();
  },
  async zone() {
    // 10 a zone count held: its card.
    const { ctx, page, missed } = await open('/');
    await mapReady(page);
    const count = page.locator('[data-zone-count]').first();
    const wallId = await count.getAttribute('data-zone-count');
    const r = await count.boundingBox();
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.mouse.down();
    await sleep(600);
    await page.mouse.up();
    await page.waitForSelector(`[data-zone-card="${wallId}"]`, { timeout: 5000 }).catch(() => errors.push('10: no zone card'));
    await sleep(500);
    await shot(page, '10-zone-card', missed);
    await ctx.close();
  },
  async you() {
    // 11 the dock's You: the sheet's top; 12 its rows; 13 Sessions, then a session of mine.
    const { ctx, page, missed } = await open('/');
    await mapReady(page);
    await page.click('[data-control="you"]');
    await page.waitForSelector('[data-sheet="you"] [data-you-stats]', { timeout: 8000 }).catch(() => errors.push('11: no You stats'));
    await sleep(1600);
    await shot(page, '11-you-top', missed);
    await scrollSheet(page, 'you', 'end');
    await sleep(700);
    await shot(page, '12-you-rows', missed);
    await page.click('[data-row="you-sessions"]');
    await page.waitForSelector('[data-you-sessions]');
    await sleep(600);
    await page.click(`[data-row="session-${MY_ID}"]`);
    await page.waitForSelector(`[data-glass-session="${MY_ID}"]`, { timeout: 6000 }).catch(() => errors.push('13: the session did not open'));
    await sleep(900);
    await shot(page, '13-session', missed);
    await ctx.close();
  },
  async sheets() {
    // 14 the feed, 15 projects, 16 settings, 17 the inbox: each from the You sheet's row, as a climber gets there.
    for (const [name, row, sheet, ready] of [
      ['14-feed', 'you-feed', 'feed', '[data-feed-post-id]'],
      ['15-projects', 'you-projects', 'projects', '[data-sheet="projects"] [data-row], [data-sheet="projects"] button'],
      ['16-settings', 'you-settings', 'settings', '[data-sheet="settings"] [data-row]'],
      ['17-inbox', 'you-inbox', 'inbox', '[data-sheet="inbox"] [data-inbox-item], [data-sheet="inbox"] [data-row]'],
    ]) {
      if (!want(name)) continue;
      const { ctx, page, missed } = await open('/');
      await mapReady(page);
      await page.click('[data-control="you"]');
      await page.waitForSelector('[data-sheet="you"]');
      await sleep(800);
      await scrollSheet(page, 'you', 'end');
      await sleep(400);
      await page.click(`[data-row="${row}"]`);
      await page.waitForSelector(`[data-sheet="${sheet}"]`, { timeout: 6000 }).catch(() => errors.push(`${name}: no ${sheet} sheet`));
      await page.waitForSelector(ready, { timeout: 6000 }).catch(() => errors.push(`${name}: ${ready} not found`));
      await sleep(1300);
      await shot(page, name, missed);
      await ctx.close();
    }
  },
  async welcome() {
    // 18 the welcome poster: signed out, no gym picked, never welcomed.
    const { ctx, page, missed } = await open('/welcome', { me: null, gym: null, welcomed: false });
    await page.waitForSelector('[data-welcome]', { timeout: 10000 }).catch(() => errors.push('18: no welcome poster'));
    await sleep(1500);
    await shot(page, '18-welcome', missed);
    await ctx.close();
  },
  async spray() {
    // 19 a spray problem from the wall's list: the problem sheet at half.
    const { ctx, page, missed } = await openSpray(`/spray/${SPRAY_WALL}`);
    await page.waitForSelector('[data-sheet="spray-wall"] [data-problem-list]', { timeout: 15000 });
    await page.locator(`[data-problem-card="${pid(0)}"] button`).first().click();
    await page.waitForSelector(`[data-sheet="problem"] [data-problem-page="${pid(0)}"]`, { timeout: 8000 });
    await page.waitForFunction(() => document.querySelector('[data-spray-photo]')?.complete);
    await sleep(1400);
    await shot(page, '19-spray-problem', missed);
    await ctx.close();
  },
  async setter() {
    // 20 the setter Gym tab (phone), 21 the one-sheet entry for a slot not set yet, 22 the desktop with its rail.
    {
      const { ctx, page, missed } = await openSetter('/setter/sst?view=list');
      await page.waitForSelector('[data-setter-tab="gym"][aria-current="page"]', { timeout: 8000 }).catch(() => errors.push('20: no Gym tab'));
      await shot(page, '20-setter-gym', missed);
      await ctx.close();
    }
    {
      const wall = 'sst-w4505';
      const { ctx, page, missed } = await openSetter(`/setter/sst/wall/${wall}?set=set-${wall}-new`);
      await page.locator(`[data-climb-card="${ENTRY_CLIMB.replace(/-3$/, '-5')}"] button`).first().click({ timeout: 6000 });
      await page.waitForSelector('[role="dialog"][aria-label="Finish climb"] [data-sheet="setter"]', { timeout: 6000 }).catch(() => errors.push('21: no entry sheet'));
      await sleep(900);
      await shot(page, '21-setter-entry', missed);
      await ctx.close();
    }
    {
      const { ctx, page, missed } = await openSetter('/setter/sst?view=list', { w: 1280, h: 800 });
      const rail = await page.evaluate(() => !!document.querySelector('aside'));
      check('22: the desktop rail is up', rail);
      await shot(page, '22-setter-desktop', missed);
      await ctx.close();
    }
  },
};

try {
  for (const [name, run] of Object.entries(steps)) {
    const prefixes = { map: ['01', '02', '03', '04'], flick: ['05', '06'], climb: ['07', '08', '09'], zone: ['10'], you: ['11', '12', '13'], sheets: ['14', '15', '16', '17'], welcome: ['18'], spray: ['19'], setter: ['20', '21', '22'] }[name];
    if (ONLY.length && !prefixes.some((p) => want(p))) continue;
    try {
      await run();
    } catch (e) {
      errors.push(`${name}: threw ${e.message.split('\n')[0]}`);
    }
  }
} finally {
  await b.close();
}
console.log(checks.join('\n'));
for (const [k, v] of Object.entries(notMocked)) if (v.length) console.log(`not mocked under ${k}: ${v.join(', ')}`);
console.log(errors.length ? `errors:\n${errors.join('\n')}` : 'no console errors');
