// Stills of the glass profile and session sheets (/lab/preview/profile) and the mock-up's You sheet
// (/lab/halftone-map?v=r9&g=2&s=you) beside the build: 390x844 at DPR 2, GPU raster, the API mocked (signed in as Mathew
// at Silver Street with the game on, the DNA from profile/dna/fixtures.ts). Also clicks through: a session row opens the
// session inside the sheet and Back returns to the same scroll, Follow and Fist bump take their taps, Close closes.
// node profile-capture.mjs   (PORT=5303; JPEGs to docs/prototypes/glass-2026-12-14/profile)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-profile';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const { MADE_UP_DNA } = await import(`${ROOT}/apps/web/src/profile/dna/fixtures.ts`);
const PORT = process.env.PORT ?? '5303';
const BASE = `http://localhost:${PORT}`;
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/profile`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const checks = [];
const check = (name, ok, got) => checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);

// ----- data -----
const SST_TEXT = fs.readFileSync(`${ROOT}/apps/web/e2e/fixtures/sst-gym.json`, 'utf8');
const SST = JSON.parse(SST_TEXT);
const WALL = new Map(SST.walls.map((w) => [w.id, w.name]));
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
// Real Silver Street climbs from the e2e fixture, so the squircles carry real hold colours.
const graded = SST.climbs.filter((c) => /^V\d+$/.test(c.grade) && /^#[0-9a-f]{6}$/i.test(c.holdColor));
const pick = (grades) => grades.map((g, i) => graded.filter((c) => c.grade === g)[i % 3] ?? graded[i]);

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
// [days back, sends, flashes, grades of its climbs]
const MINE = [
  [1, 9, 3, ['V5', 'V4', 'V4', 'V3', 'V3', 'V3', 'V2', 'V2', 'V1']],
  [3, 5, 1, ['V4', 'V3', 'V3', 'V2', 'V1']],
  [5, 8, 2, ['V5', 'V4', 'V3', 'V3', 'V2', 'V2', 'V2', 'V1']],
  [7, 6, 2, ['V4', 'V4', 'V3', 'V2', 'V2', 'V0']],
  [10, 7, 1, ['V6', 'V4', 'V3', 'V3', 'V2', 'V1', 'V1']],
  [13, 6, 2, ['V4', 'V3', 'V3', 'V2', 'V1', 'V0']],
  [17, 8, 2, ['V5', 'V4', 'V3', 'V3', 'V2', 'V2', 'V1', 'V0']],
  [20, 4, 0, ['V3', 'V2', 'V2', 'V1']],
  [24, 7, 3, ['V4', 'V4', 'V3', 'V2', 'V2', 'V1', 'V0']],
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

const MY_DAY = ago(1);
const MY_ID = `u-me:sst:${MY_DAY}`;
const LENA_DAY = ago(2);
const LENA_ID = `u-lena:sst:${LENA_DAY}`;
const person = (userId, name, following = false) => ({ userId, name, ink: null, grade: null, followable: true, following });
const climbsOf = (day, grades, flashes, own) =>
  pick(grades).map((c, i) => ({
    ascentId: `${day}-${i}`, climbId: c.id, clipId: null, at: at(day, 18, 20 + i * 11), grade: c.grade, hold: 'Hold', holdHex: c.holdColor, wall: WALL.get(c.wallId) ?? 'Wall',
    flash: i < flashes, scored: true, reason: null, ...(own ? { sentOnTry: i < flashes ? 1 : 2 + (i % 3), note: i === 2 ? 'Left heel, then the pinch.' : null } : {}),
  }));
const MY_DETAIL = {
  id: MY_ID, person: person('u-me', 'Mathew'), own: true, private: false, gym: 'sst', day: MY_DAY, startAt: at(MY_DAY, 18, 12), minutes: 112,
  sends: 9, flashes: 3, hardest: 'V5', piecesTaken: [], pieceNames: [], climbs: climbsOf(MY_DAY, MINE[0][3], 3, true), tries: 13,
  reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 6 }, mine: [] }, comments: [],
};
const LENA_GRADES = ['V6', 'V5', 'V5', 'V4', 'V4', 'V3', 'V2'];
const lenaDetail = (s) => ({
  id: LENA_ID, person: person('u-lena', 'Lena K.', s.following), own: false, private: false, gym: 'sst', day: LENA_DAY, startAt: at(LENA_DAY, 17, 40), minutes: 95,
  sends: 7, flashes: 2, hardest: 'V6', piecesTaken: [], pieceNames: [], climbs: climbsOf(LENA_DAY, LENA_GRADES, 2, false),
  reactions: { counts: { SEND: 1, BURL: 0, CLEAN: 0, RESPECT: 7 + (s.bumped ? 1 : 0) }, mine: s.bumped ? ['RESPECT'] : [] }, comments: [],
});
const lenaRows = [[6, 9, 3, 'V5'], [8, 6, 1, 'V4'], [13, 8, 2, 'V5'], [16, 5, 0, 'V4']].map(([back, sends, flashes, hardest]) => ({ id: `u-lena:sst:${ago(back)}`, gym: 'sst', day: ago(back), sends, flashes, hardest }));
const lena = (s) => ({
  userId: 'u-lena', name: 'Lena K.', own: false, privateAccount: false, followable: true, following: s.following,
  climbing: {
    hardest: 6, hardestFlash: 4,
    pyramid: { d30: ALL, d90: ALL, all: { sends: 164, flashes: 41, hardest: 6, rows: [[6, 2, 0], [5, 11, 2], [4, 29, 6], [3, 44, 13], [2, 41, 12], [1, 25, 6], [0, 12, 2]].map(([grade, sends, flashes]) => ({ grade, sends, flashes })) } },
    sessions: [{ id: LENA_ID, gym: 'sst', day: LENA_DAY, sends: 7, flashes: 2, hardest: 'V6' }, ...lenaRows],
  },
});

// ----- browser -----
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });

async function open(url, { signedIn = true, viewport = { width: 390, height: 844 }, reducedMotion = 'no-preference' } = {}) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 2, reducedMotion });
  const page = await ctx.newPage();
  const state = { following: false, bumped: false };
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${url}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${url}: pageerror ${e}`));
  await page.addInitScript(() => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
  });
  await page.route('**/api/**', (r) => json(r, { error: 'not mocked' }, 404));
  await page.route('**/api/gyms/sst', (r) => json(r, SST_TEXT));
  await page.route('**/api/me?gym=*', (r) => (signedIn ? json(r, ME) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: ago(0) }));
  await page.route('**/api/me/profile', (r) => json(r, PROFILE));
  await page.route('**/api/me/dna', (r) => json(r, MADE_UP_DNA));
  await page.route('**/api/me/progress', (r) => json(r, PROGRESS));
  await page.route('**/api/me/sessions', (r) => json(r, SESSIONS));
  await page.route('**/api/climbers/u-lena', (r) => json(r, lena(state)));
  await page.route('**/api/sessions/**', (r) => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname);
    if (p === `/api/sessions/u-me/sst/${MY_DAY}`) return json(r, MY_DETAIL);
    if (p === `/api/sessions/u-lena/sst/${LENA_DAY}`) return json(r, lenaDetail(state));
    return json(r, { error: 'not found' }, 404);
  });
  await page.route('**/api/follows/u-lena', (r) => {
    state.following = r.request().method() === 'POST';
    return json(r, { ok: true });
  });
  await page.route('**/api/feed/reactions', (r) => {
    state.bumped = !state.bumped;
    return json(r, { ok: true });
  });
  await page.goto(`${BASE}${url}`);
  return { ctx, page, state };
}

const settle = async (page, extra = 900) => {
  await page.evaluate(() => document.fonts.ready);
  await sleep(extra);
};
const shot = async (page, name, quality = 82) => {
  const path = `${OUT}/${name}.jpg`;
  await page.screenshot({ path, type: 'jpeg', quality });
  return path;
};
/** The sheet's scrolling box (GlassSheet's body). */
const scroller = (sheet) => `[data-sheet="${sheet}"] > div:nth-child(2)`;
const scrollTo = async (page, sheet, y) => {
  await page.$eval(scroller(sheet), (el, top) => (el.scrollTop = top), y);
  await sleep(450);
};
const scrollToEl = async (page, sheet, sel, offset = 12) => {
  await page.$eval(
    scroller(sheet),
    (el, [s, o]) => {
      const t = el.querySelector(s);
      el.scrollTop += t.getBoundingClientRect().top - el.getBoundingClientRect().top - o;
    },
    [sel, offset],
  );
  await sleep(450);
};
/**
 * A stand-in for the shell's sheet host (mapfirst/SheetHost.tsx), which the preview does not have: it closes the sheet
 * on an Escape that reaches the window not taken (defaultPrevented) and with no glass menu open. Counts those.
 */
const hostStandIn = (page) =>
  page.evaluate(() => {
    window.__hostCloses = 0;
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[data-menu-scrim]')) window.__hostCloses++;
    });
  });
const hostCloses = (page) => page.evaluate(() => window.__hostCloses);
const depthOf = (page) => page.$eval('[data-sheet-page]', (el) => el.getAttribute('data-sheet-page'));

try {
  // 1. My profile, full, then half, then scrolled down to the stats and grades and to the sessions.
  {
    const { ctx, page } = await open('/lab/preview/profile');
    await page.waitForSelector('[data-sheet="profile"] [data-profile-stats]');
    await page.waitForSelector('[data-dna-helix] canvas', { timeout: 15000 }).catch(() => check('helix canvas drawn', false));
    await settle(page, 1600);
    const s = await page.evaluate(() => {
      const cs = (sel) => getComputedStyle(document.querySelector(sel));
      const sheet = document.querySelector('[data-sheet="profile"]');
      const bar = document.querySelector('[data-profile-level] [role="progressbar"]');
      return {
        detent: sheet.getAttribute('data-detent'),
        top: Math.round(sheet.getBoundingClientRect().top),
        title: `${cs('[data-sheet="profile"] h2').fontSize} ${cs('[data-sheet="profile"] h2').fontWeight}`,
        titleFamily: cs('[data-sheet="profile"] h2').fontFamily,
        numberWeight: cs('[data-profile-stat] .type-number').fontWeight,
        numbers: [...document.querySelectorAll('[data-profile-stat] .type-number')].map((e) => e.textContent).join(' '),
        level: document.querySelector('[data-profile-level]')?.textContent,
        bar: bar ? Math.round((bar.firstElementChild.getBoundingClientRect().width / bar.getBoundingClientRect().width) * 100) : null,
        canvas: !!document.querySelector('[data-helix-frame] [data-dna-helix] canvas'),
        parked: /Trophies|Divisions|Crew/.test(sheet.textContent),
        oldChrome: !!document.querySelector('nav[aria-label="Tabs"], [data-tabbar]'),
      };
    });
    check('profile opens full', s.detent === 'full' && Math.abs(s.top - 844 * 0.07) < 4, `${s.detent}, top ${s.top}`);
    // The You sheet's header (R7 YouSheet, the shell's mapfirst/YouSheet.tsx): the name as a title, type-title at 20 px (800).
    check("name set as the You sheet's header: 20px, 800, Bricolage", s.title === '20px 800' && /Bricolage/.test(s.titleFamily), `${s.title}, ${s.titleFamily.slice(0, 24)}`);
    check('big numbers weight 800', s.numberWeight === '800', s.numberWeight);
    check('three numbers', s.numbers.split(' ').length === 3, s.numbers);
    check('level and XP row', /Level 7/.test(s.level ?? '') && /480 XP to level 8/.test(s.level ?? ''), s.level);
    check('XP bar 63% (820 of 1,300)', s.bar !== null && Math.abs(s.bar - 63) <= 1, `${s.bar}%`);
    check('3D helix canvas in the frame', s.canvas);
    check('nothing parked shows', !s.parked);
    check('no old tab bar', !s.oldChrome);
    await shot(page, 'me-full');
    // The helix in its frame: the whole frame, then a tap unravels it into bars with a skill's next step, a tap winds
    // it back (not Escape: under the shell's host, Escape closes the sheet).
    await scrollToEl(page, 'profile', '[data-helix-frame]', 10);
    await sleep(700);
    const frame = await page.$eval('[data-helix-frame]', (f) => {
      const r = f.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width) };
    });
    check('the whole helix frame on screen', frame.top >= 0 && frame.bottom <= 844, `${frame.w}x${frame.h}, ${frame.top} to ${frame.bottom}`);
    await shot(page, 'me-helix');
    await page.click('[data-helix-frame] [data-dna-helix]');
    await page.waitForSelector('[data-helix-frame] [data-climber-dna][data-dna-view="bars"]');
    await sleep(800);
    const bars = await page.$$eval('[data-helix-frame] [data-dna-bar]', (els) => els.length);
    await page.click('[data-dna-bar="holds-crimp"]');
    await sleep(500);
    const card = (await page.$eval('[data-dna-card]', (e) => e.textContent)) ?? '';
    check("a tap unravels 18 bars; a bar names a skill's next step", bars === 18 && card.includes('2 of 3 V5 sends to reach Crimp V5'), `${bars} bars; "${card.slice(0, 90)}"`);
    const spill = await page.evaluate(() => {
      const f = document.querySelector('[data-helix-frame]').getBoundingClientRect();
      return [...document.querySelectorAll('[data-helix-frame] *')]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && (r.left < f.left - 0.5 || r.right > f.right + 0.5);
        })
        .map((e) => `${e.tagName.toLowerCase()}${[...e.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}]`).join('')}`);
    });
    check('nothing spills out of the helix frame sideways', spill.length === 0, spill.slice(0, 4).join(' ') || 'none');
    await scrollToEl(page, 'profile', '[data-dna-card]', 330);
    await shot(page, 'me-helix-bars');
    await page.click('[data-dna-wind]');
    await page.waitForSelector('[data-helix-frame] [data-climber-dna][data-dna-view="helix"]');
    check('a tap on wind puts the helix back', true);
    // Escape with the DNA unravelled winds it up (the DNA's own key) and the sheet stays open under the host.
    await hostStandIn(page);
    await page.click('[data-helix-frame] [data-dna-helix]');
    await page.waitForSelector('[data-helix-frame] [data-climber-dna][data-dna-view="bars"]');
    await sleep(400);
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-helix-frame] [data-climber-dna][data-dna-view="helix"]');
    check('Escape on the unravelled DNA winds it up; the host would not close the sheet', (await hostCloses(page)) === 0, `host closes ${await hostCloses(page)}`);
    await scrollToEl(page, 'profile', '[data-row="stat-sends"]', 70);
    check('level row folds away on scroll', (await page.$('[data-profile-level][data-collapsed]')) !== null);
    await shot(page, 'me-stats');
    await scrollToEl(page, 'profile', '[data-row^="session-"]', 120);
    await shot(page, 'me-sessions');
    // A session row opens the session inside the same sheet, with Back; Back returns to the same scroll.
    const before = await page.$eval(scroller('profile'), (el) => el.scrollTop);
    await page.click(`[data-row="session-${MY_ID}"]`);
    await page.waitForSelector('[data-sheet-page="2"] [data-session-sheet]');
    await settle(page, 700);
    const pushed = await page.evaluate(() => ({
      sheets: document.querySelectorAll('[data-sheet]').length,
      back: !!document.querySelector('[data-sheet="profile"] [data-control="back"]'),
      title: document.querySelector('[data-sheet="profile"] h2.type-title')?.textContent,
      rows: document.querySelectorAll('[data-sheet-climb]').length,
      top: document.querySelector('[data-sheet="profile"] > div:nth-child(2)').scrollTop,
    }));
    check('session opens inside the one sheet (no sheet over a sheet)', pushed.sheets === 1 && pushed.back, `${pushed.sheets} sheet, back ${pushed.back}`);
    check('pushed session starts at its top', pushed.top === 0, pushed.top);
    check('session climbs as rows', pushed.rows === 9, `${pushed.rows} rows, title ${pushed.title}`);
    await shot(page, 'me-pushed-session');
    await page.click('[data-sheet="profile"] [data-control="back"]');
    await page.waitForSelector('[data-sheet-page="1"] [data-profile-stats]');
    await sleep(500);
    const after = await page.$eval(scroller('profile'), (el) => el.scrollTop);
    check('Back returns to the same scroll', Math.abs(after - before) <= 2, `${before} -> ${after}`);
    await page.click('[data-row="sessions-all"]');
    await sleep(400);
    const all = await page.evaluate(() => ({ rows: document.querySelectorAll('[data-row^="session-"]').length, more: !!document.querySelector('[data-row="sessions-all"]') }));
    check('Show all lists all 9 sessions', all.rows === 9 && !all.more, `${all.rows} rows, Show all ${all.more ? 'still there' : 'gone'}`);
    // Show all, then a session below the fifth, then Back: the list is still open and the scroll comes back. (Only
    // the newest session is mocked: this one's page says it isn't available, which is enough to go and come back.)
    const eighth = await page.$$eval('[data-row^="session-"]', (els) => els[7].getAttribute('data-row'));
    await scrollToEl(page, 'profile', `[data-row="${eighth}"]`, 300);
    const before8 = await page.$eval(scroller('profile'), (el) => el.scrollTop);
    await page.click(`[data-row="${eighth}"]`);
    await page.waitForSelector('[data-sheet-page="2"]');
    await sleep(600);
    await page.click('[data-sheet="profile"] [data-control="back"]');
    await page.waitForSelector('[data-sheet-page="1"] [data-profile-stats]');
    await sleep(600);
    const back8 = await page.evaluate(() => ({
      top: document.querySelector('[data-sheet="profile"] > div:nth-child(2)').scrollTop,
      rows: document.querySelectorAll('[data-row^="session-"]').length,
      more: !!document.querySelector('[data-row="sessions-all"]'),
    }));
    check('Show all is still open after Back, at the same scroll', back8.rows === 9 && !back8.more && Math.abs(back8.top - before8) <= 2, `${back8.rows} rows, scroll ${before8} -> ${back8.top}`);
    // A double tap on a session row opens it once.
    await scrollToEl(page, 'profile', `[data-row="session-${MY_ID}"]`, 300);
    await page.dblclick(`[data-row="session-${MY_ID}"]`);
    await page.waitForSelector('[data-sheet-page="2"] [data-session-sheet]');
    await sleep(600);
    check('a double tap on a session row pushes one page', (await depthOf(page)) === '2', `depth ${await depthOf(page)}`);
    // Escape on a pushed page steps back inside the sheet; on the first page it is left to the host, which closes.
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-sheet-page="1"] [data-profile-stats]');
    await sleep(400);
    check('Escape on a pushed page steps back; the host would not close the sheet', (await hostCloses(page)) === 0, `depth ${await depthOf(page)}, host closes ${await hostCloses(page)}`);
    await page.keyboard.press('Escape');
    await sleep(300);
    check('Escape on the first page is left to the host (it closes the sheet)', (await hostCloses(page)) === 1, `host closes ${await hostCloses(page)}`);
    await page.click('[data-sheet="profile"] [data-control="close"]');
    await sleep(700);
    check('Close closes the sheet', (await page.$('[data-profile-preview][data-closed]')) !== null && (await page.$('[data-sheet]')) === null);
    await ctx.close();
  }
  {
    const { ctx, page } = await open('/lab/preview/profile?d=half');
    await page.waitForSelector('[data-sheet="profile"] [data-profile-stats]');
    await settle(page, 1400);
    const top = await page.$eval('[data-sheet="profile"]', (el) => Math.round(el.getBoundingClientRect().top));
    check('half detent', Math.abs(top - 844 * 0.48) < 4, `top ${top}`);
    await shot(page, 'me-half');
    await ctx.close();
  }
  // Desktop, 1280x800: the same sheet (the kit sets its width), the helix frame at its taller lg height.
  {
    const { ctx, page } = await open('/lab/preview/profile', { viewport: { width: 1280, height: 800 } });
    await page.waitForSelector('[data-sheet="profile"] [data-profile-stats]');
    await page.waitForSelector('[data-dna-helix] canvas', { timeout: 15000 }).catch(() => check('desktop: helix canvas drawn', false));
    await settle(page, 1600);
    const d = await page.evaluate(() => {
      const sheet = document.querySelector('[data-sheet="profile"]').getBoundingClientRect();
      const f = document.querySelector('[data-helix-frame]').getBoundingClientRect();
      return { sheet: `${Math.round(sheet.left)} to ${Math.round(sheet.right)}`, frame: Math.round(f.height) };
    });
    check('desktop: the helix frame at its lg height (520)', d.frame >= 520, `sheet x ${d.sheet}, frame ${d.frame}px`);
    await shot(page, 'me-desktop', 70);
    await ctx.close();
  }
  // Reduced motion: a pushed page fades in place, with no slide.
  {
    const { ctx, page } = await open('/lab/preview/profile', { reducedMotion: 'reduce' });
    await page.waitForSelector(`[data-row="session-${MY_ID}"]`);
    await settle(page, 600);
    await scrollToEl(page, 'profile', `[data-row="session-${MY_ID}"]`, 200);
    await page.click(`[data-row="session-${MY_ID}"]`);
    const xs = [];
    for (let i = 0; i < 14; i++) {
      xs.push(
        await page.evaluate(() => {
          const el = document.querySelector('[data-sheet-page="2"]');
          if (!el) return null;
          const t = getComputedStyle(el).transform;
          return t === 'none' ? 0 : new DOMMatrix(t).m41;
        }),
      );
      await sleep(20);
    }
    const seen = xs.filter((x) => x !== null);
    check('reduced motion: the pushed page does not slide', seen.length > 0 && seen.every((x) => Math.abs(x) < 0.5), `x ${seen.map((x) => x.toFixed(1)).join(' ')}`);
    await page.waitForSelector('[data-sheet-page="2"] [data-session-sheet]');
    await ctx.close();
  }
  // 2. Another climber: Follow, then Following.
  {
    const { ctx, page } = await open('/lab/preview/profile?user=u-lena');
    await page.waitForSelector('[data-sheet="profile"] [data-control="follow"]');
    await settle(page);
    await shot(page, 'other');
    const noLevel = (await page.$('[data-profile-level]')) === null && (await page.$('[data-helix-frame]')) === null;
    check("another climber has no level or DNA (the endpoint has none)", noLevel);
    await page.click('[data-control="follow"]');
    await sleep(900);
    const label = await page.$eval('[data-control="follow"]', (el) => `${el.textContent} ${el.className.includes('vekt-glass-fill') ? 'filled' : 'glass'}`);
    check('Follow turns into Following (plain glass)', /^Following glass$/.test(label), label);
    await scrollToEl(page, 'profile', '[data-row^="session-"]', 120);
    await page.click(`[data-row="session-${LENA_ID}"]`);
    await page.waitForSelector('[data-sheet-page="2"] [data-control="fist-bump"]');
    await settle(page, 600);
    await shot(page, 'other-pushed-session');
    await ctx.close();
  }
  // 3. A session on its own (as the feed would open it): half, then full; Fist bump; the climber's row opens their profile.
  {
    const { ctx, page } = await open(`/lab/preview/profile?session=${encodeURIComponent(LENA_ID)}`);
    await page.waitForSelector('[data-sheet="session"] [data-session-sheet]');
    await settle(page);
    const top = await page.$eval('[data-sheet="session"]', (el) => Math.round(el.getBoundingClientRect().top));
    check('session sheet opens half', Math.abs(top - 844 * 0.48) < 4, `top ${top}`);
    const st = await page.$eval('[data-sheet="session"] h2', (e) => `${getComputedStyle(e).fontSize} ${getComputedStyle(e).fontWeight}`);
    check('session title is a sheet title (type-title, 28px 800)', st === '28px 800', st);
    const clipped = await page.$$eval('[data-session-stats] .type-caption', (els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
    check('no stat label cut off', clipped.length === 0, clipped.join(', ') || 'none');
    await shot(page, 'session-half');
    await page.click('[data-control="fist-bump"]');
    await sleep(900);
    const bump = await page.evaluate(() => ({ text: document.querySelector('[data-control="fist-bump"]').textContent, stats: document.querySelector('[data-session-stats]').textContent }));
    check('Fist bump turns into Fist bumped and counts', bump.text === 'Fist bumped' && /Fist bumps9/.test(bump.stats), `${bump.text}; ${bump.stats}`);
    // The worker refuses the next tap (taking it back): the button flips back and a line says so.
    await page.route('**/api/feed/reactions', (r) => json(r, { error: 'down' }, 503), { times: 1 });
    await page.click('[data-control="fist-bump"]');
    await sleep(900);
    const failed = await page.evaluate(() => ({
      text: document.querySelector('[data-control="fist-bump"]').textContent,
      alert: document.querySelector('[data-session-sheet] [role="alert"]')?.textContent ?? null,
    }));
    check('a refused fist bump flips back and says so', failed.text === 'Fist bumped' && /Couldn’t save your fist bump/.test(failed.alert ?? ''), `${failed.text}; ${failed.alert}`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(`/lab/preview/profile?d=full&session=${encodeURIComponent(LENA_ID)}`);
    await page.waitForSelector('[data-sheet="session"] [data-session-sheet]');
    await settle(page);
    await shot(page, 'session-full');
    await page.click('[data-row="person"]');
    await page.waitForSelector('[data-sheet-page="2"] [data-profile-page="u-lena"]');
    await settle(page, 600);
    check("the climber's row opens their profile in the same sheet", (await page.$$('[data-sheet]')).length === 1);
    await ctx.close();
  }
  // 4. Signed out.
  {
    const { ctx, page } = await open('/lab/preview/profile', { signedIn: false });
    await page.waitForSelector('[data-profile-signed-out]');
    await settle(page);
    check('signed out: the person icon, not a letter', (await page.$('[data-sheet-header] span.rounded-full svg')) !== null);
    await shot(page, 'signed-out');
    await ctx.close();
  }
  // 5. The mock-up's You sheet (R7, round 9, glass g=2; s=you opens it at full once You is tapped) beside the build.
  {
    const { ctx, page } = await open('/lab/halftone-map?v=r9&g=2&s=you');
    await page.waitForSelector('[data-control="you"]', { timeout: 15000 });
    await sleep(1500);
    await page.click('[data-control="you"]');
    await page.waitForSelector('[data-r7-sheet="you"]', { timeout: 15000 });
    await settle(page, 1400);
    await shot(page, 'mockup-you');
    await ctx.close();
  }
  {
    const page = await (await b.newContext({ viewport: { width: 828, height: 900 }, deviceScaleFactor: 2 })).newPage();
    const img = (name) => `data:image/jpeg;base64,${fs.readFileSync(`${OUT}/${name}.jpg`).toString('base64')}`;
    const fig = (name, label) =>
      `<figure style="margin:0"><figcaption style="padding:0 2px 10px">${label}</figcaption><img src="${img(name)}" style="display:block;width:390px;height:844px;border-radius:8px"></figure>`;
    await page.setContent(
      `<body style="margin:0;padding:14px 16px 16px;background:#0b0b0d;color:#d9d8de;font:600 14px -apple-system,system-ui,sans-serif"><div style="display:flex;gap:16px">${fig('mockup-you', 'Mock-up: R7 You sheet (v=r9, g=2), invented data')}${fig('me-full', 'Build: ProfileSheet, mocked API')}</div></body>`,
    );
    await sleep(300);
    await page.screenshot({ path: `${OUT}/compare-you.jpg`, type: 'jpeg', quality: 74, fullPage: true });
    fs.rmSync(`${OUT}/mockup-you.jpg`);
  }
} finally {
  await b.close();
}
console.log(checks.join('\n'));
console.log(errors.length ? `console errors:\n${[...new Set(errors)].join('\n')}` : 'console errors: none');
for (const f of fs.readdirSync(OUT).sort()) console.log(`${f} ${Math.round(fs.statSync(`${OUT}/${f}`).size / 1024)} KB`);
