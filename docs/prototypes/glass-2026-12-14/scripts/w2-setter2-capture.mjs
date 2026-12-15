// Stills of the setter side for wave 2 (w2-setter2, 2026-12-15): 390x844 at DPR 2 (desktop 1280x800 at DPR 1), GPU
// raster, the setter API mocked (w2-setter2-mock.mjs), signed in as an admin at Silver Street. Copied from
// setter-b-capture.mjs (same swarm, wave 1) and changed: this worktree, port 5404, a map-first flag per shot, the
// setter-a shots (map, wall, cards) folded in, a subject each shot must find, 5 s timeouts, and checks on every shot.
// node w2-setter2-capture.mjs <names...>   (PORT=5404; JPEGs to docs/prototypes/glass-2026-12-14/w2-setter2/<name>.jpg)
// Prints, per shot: its subject found or not, endpoints that weren't mocked, a "didn't load" note, console errors,
// controls past the right edge, indigo/purple paint from styles (not from a hold colour), each table's fit (the page
// never scrolls sideways, the first column stays put when the table is scrolled to its end, no cell cuts its text),
// how many close controls an open sheet has, and the shot's own check.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { ENTRY_CLIMB, PINNED, TODAY, installSetterApi } from './w2-setter2-mock.mjs';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-w2-setter2';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5404';
const OUT = process.env.OUT ?? `${ROOT}/docs/prototypes/glass-2026-12-14/w2-setter2`;
fs.mkdirSync(OUT, { recursive: true });
const T = 5000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const click = (sel) => async (p) => { await p.locator(sel).first().click({ timeout: T }); await sleep(800); };
const seq = (...acts) => async (p) => { for (const a of acts) await a(p); };
/** Scrolls a scroller (the setter shell's <main>, or a sheet's body) to y. */
const scroll = (y, sel = 'main') => async (p) => { await p.locator(sel).first().evaluate((m, y) => m.scrollTo(0, y), y, { timeout: T }); await sleep(600); };
const scrollTo = (sel) => async (p) => { await p.locator(sel).first().scrollIntoViewIfNeeded({ timeout: T }); await sleep(600); };
const PLANNED_WALL = 'sst-w4505';
const PLANNED_SET = `set-${PLANNED_WALL}-new`;
const ENTRY = `/setter/sst/wall/${PLANNED_WALL}?set=${PLANNED_SET}`;
// The one-sheet entry opens for a slot still "Not set" in the planned set (WallScreen's quick rule): the mock's
// sixth slot (status 1). ENTRY_CLIMB (status 3) opens the full editor instead, which the climb shots use.
const ENTRY_SLOT = ENTRY_CLIMB.replace(/-3$/, '-5');
const openEntry = click(`[data-climb-card="${ENTRY_SLOT}"] button`);
const colourRow = (scope = 'main') => click(`${scope} button[aria-expanded="false"]:has-text(", V"), ${scope} button[aria-expanded="false"]:has-text("Undecided")`);
const SHEET = '[data-sheet="setter"]';
const SHEET_BODY = `${SHEET} > div.overflow-y-auto`;

/** name: { url, subject: a selector the still must show, map?: map-first on, act?, w?, h?, check?: (page) => string } */
const SHOTS = {
  overview: { url: '/setter/sst?view=list', subject: '[data-setter-tab="gym"][aria-current="page"]' },
  'overview-walls': { url: '/setter/sst?view=list', subject: '[data-setter-tab]', act: scroll(700) },
  map: { url: '/setter/sst', map: true, subject: '[data-setter-label]', act: () => sleep(1800) },
  'map-wall': { url: `/setter/sst?wall=${PINNED}`, map: true, subject: `[data-chip-wall="${PINNED}"]`, act: () => sleep(1600) },
  'map-switch-off': { url: '/setter/sst', subject: '[data-label]', act: () => sleep(1200) },
  wall: { url: `/setter/sst/wall/${PINNED}`, subject: '[data-climb-card]' },
  'climb-card': { url: `/setter/sst/wall/${PINNED}`, subject: '[data-climb-card]', act: scrollTo('[data-climb-card] >> nth=1') },
  // The same wall after one Turn left: compare with wall.jpg for the way the drawing turns against the glyph.
  'wall-turn': { url: `/setter/sst/wall/${PINNED}`, subject: '[aria-label="Turn the wall left"]', act: seq(click('[aria-label="Turn the wall left"]'), () => sleep(900)) },
  'wall-filter': { url: `/setter/sst/wall/${PINNED}`, subject: SHEET, act: click('[aria-label^="Filter:"]') },
  'wall-menu': { url: `/setter/sst/wall/${PINNED}`, subject: SHEET, act: click('[aria-label="More"], [aria-label^="More"]') },
  'wall-select': { url: `/setter/sst/wall/${PINNED}`, subject: '[role="toolbar"][aria-label="Selected climbs"]', act: click('[aria-label="Select climbs"], [aria-label^="Select"]') },
  board: { url: `/setter/sst/day/${TODAY}`, subject: 'main h1' },
  entry: { url: ENTRY, subject: '[role="dialog"][aria-label="Finish climb"] [data-sheet="setter"]', act: openEntry },
  'entry-colour': { url: ENTRY, subject: '[role="group"][aria-label="Colour"]', act: seq(openEntry, colourRow(SHEET)) },
  'entry-location': { url: ENTRY, subject: `${SHEET} [aria-label^="Turn the wall"]`, act: seq(openEntry, click(`${SHEET} button:has-text("Location")`)) },
  'entry-end': { url: ENTRY, subject: SHEET, act: seq(openEntry, scroll(2000, SHEET_BODY)) },
  'add-climb': { url: `/setter/sst/wall/${PLANNED_WALL}?set=${PLANNED_SET}`, subject: '[role="group"][aria-label="Colour"]', act: click('[aria-label="Add a climb"], [aria-label^="Add"]') },
  tags: { url: '/lab/preview/setter-b?s=tags', subject: SHEET },
  climb: { url: `/setter/sst/climb/${ENTRY_CLIMB}`, subject: 'main h1' },
  'climb-colour': { url: `/setter/sst/climb/${ENTRY_CLIMB}`, subject: '[role="group"][aria-label="Colour"]', act: colourRow() },
  plan: { url: `/setter/sst/plan?date=${TODAY}`, subject: '[role="tablist"][aria-label="Walls being reset"]' },
  'plan-walls': { url: `/setter/sst/plan?date=${TODAY}`, subject: '[aria-label="Pick walls"]', act: click('[role="tab"]:has-text("Walls")') },
  'plan-walls-map': { url: `/setter/sst/plan?date=${TODAY}`, map: true, subject: '[aria-label="Pick walls"]', act: seq(click('[role="tab"]:has-text("Walls")'), () => sleep(1500)) },
  'plan-list': { url: `/setter/sst/plan?date=${TODAY}`, subject: '[aria-label="Pick walls"] label', act: seq(click('[role="tab"]:has-text("Walls")'), click('[aria-label="Pick walls on"] button:has-text("List")')) },
  'plan-day': { url: `/setter/sst/plan?date=${TODAY}`, subject: '[aria-label="Warnings"], details[open]', act: seq(click('details summary'), scroll(5000)) },
  reset: { url: '/setter/sst/wall/sst-w4497/reset', subject: 'main h1' },
  assignment: { url: `/setter/sst/assignment?date=${TODAY}`, subject: 'main h1' },
  calendar: { url: '/setter/sst/calendar', subject: 'main h1' },
  tasks: { url: '/setter/sst/tasks', subject: 'main h1' },
  // Adding a task is an inline form above the list (not a sheet).
  'tasks-add': { url: '/setter/sst/tasks', subject: 'main h2:has-text("Add a task")', act: click('button:has-text("Add a task")') },
  targets: { url: '/setter/sst/targets', subject: 'main h1' },
  'targets-wall': { url: '/setter/sst/targets', subject: SHEET, act: click('button[aria-label^="Edit "]') },
  reports: { url: '/setter/sst/reports', subject: 'main h1' },
  'reports-spread': { url: '/setter/sst/reports?tab=spread', subject: 'main h2' },
  'reports-climbs': { url: '/setter/sst/reports?tab=climbs', subject: 'table', act: scrollTo('table') },
  'reports-climbs-end': { url: '/setter/sst/reports?tab=climbs', subject: 'table', act: seq(scrollTo('table'), async (p) => { await p.locator('table').first().evaluate((t) => { const s = t.parentElement; s.scrollLeft = s.scrollWidth; }); await sleep(500); }) },
  'reports-by-wall': { url: '/setter/sst/reports?tab=climbs', subject: 'table', act: seq(click('[role="group"][aria-label="Show"] button:has-text("By wall")'), scrollTo('table')) },
  'reports-by-setter': { url: '/setter/sst/reports?tab=climbs', subject: 'table', act: seq(click('[role="group"][aria-label="Show"] button:has-text("By setter")'), scrollTo('table')) },
  'reports-feedback': { url: '/setter/sst/reports?tab=feedback', subject: 'table', act: scrollTo('table') },
  'reports-engagement': { url: '/setter/sst/reports?tab=engagement', subject: 'table', act: scrollTo('table') },
  colours: { url: '/setter/sst/colors', subject: 'main h1' },
  'colours-edit': { url: '/setter/sst/colors', subject: SHEET, act: click('button[aria-label^="Edit "]') },
  users: { url: '/setter/sst/users', subject: 'main h1' },
  'users-edit': { url: '/setter/sst/users', subject: SHEET, act: click('button[aria-label="Edit Juliana"]') },
  manage: { url: '/setter/sst/manage', subject: 'main h1' },
  contacts: { url: '/setter/sst/contacts', subject: 'main h1' },
  'contacts-edit': { url: '/setter/sst/contacts', subject: SHEET, act: click('[data-row^="contact-"]') },
  'auto-reports': { url: '/setter/sst/auto-reports', subject: 'main h1' },
  'auto-reports-edit': { url: '/setter/sst/auto-reports', subject: SHEET, act: click('[data-row^="auto-report-"]') },
  'gym-menu': { url: '/setter/sst/gym-menu', subject: 'main h1' },
  'gym-menu-edit': { url: '/setter/sst/gym-menu', subject: SHEET, act: click('[data-row^="menu-item-"]') },
  fix: { url: `/setter/sst/fix/${TODAY}`, subject: 'main h1' },
  notices: { url: '/setter/sst/tasks', subject: SHEET, act: click('button[aria-label^="Notices"]') },
  walls: { url: '/setter/sst/walls', subject: 'main h1' },
  'walls-actions': { url: '/setter/sst/walls', subject: SHEET, act: click('button[aria-label$=": actions"]') },
  setters: { url: '/setter/sst/setters', subject: 'main h1' },
  'tag-list': { url: '/setter/sst/tags', subject: 'main h1' },
  'tag-edit': { url: '/setter/sst/tags', subject: SHEET, act: click('button[aria-label^="Edit "]') },
  cards: { url: '/setter/sst/cards?wall=sst-w4497&set=current', subject: 'main h1' },
  export: { url: '/setter/sst/export', subject: 'main h1' },
  'climber-view': { url: '/setter/sst/climber-view', subject: 'main h1' },
  settings: { url: '/setter/sst/settings', subject: 'main h1' },
  // desktop width, one DPR: a sheet beside the rail, never over it
  'desktop-sheet': { url: '/setter/sst/colors', subject: SHEET, act: click('button[aria-label^="Edit "]'), w: 1280, h: 800, check: async (p) => {
    const r = await p.evaluate(() => {
      const rail = document.querySelector('aside')?.getBoundingClientRect();
      const sheet = document.querySelector('[data-sheet="setter"]')?.getBoundingClientRect();
      return rail && sheet ? { railRight: Math.round(rail.right), sheetLeft: Math.round(sheet.left) } : null;
    });
    return r ? `${r.sheetLeft >= r.railRight ? 'ok  ' : 'FAIL'} sheet left ${r.sheetLeft} >= rail right ${r.railRight}` : 'FAIL no rail or sheet';
  } },
  'desktop-filter': { url: `/setter/sst/wall/${PINNED}`, subject: SHEET, act: click('[aria-label^="Filter:"]'), w: 1280, h: 800 },
  'desktop-reports': { url: '/setter/sst/reports?tab=climbs', subject: 'table', w: 1280, h: 800 },
};

/** In the page: paint in the indigo/purple family that comes from a style rule (not an inline hold colour or an SVG
 *  fill/stroke attribute, which are data). Returns up to 5 "tag.class: prop rgb" lines. */
function purpleScan() {
  const hue = (r, g, b) => {
    const max = Math.max(r, g, b) / 255;
    const min = Math.min(r, g, b) / 255;
    const l = (max + min) / 2;
    const d = max - min;
    if (d < 0.08) return null;
    const s = d / (1 - Math.abs(2 * l - 1));
    if (s < 0.35 || l < 0.18 || l > 0.92) return null;
    const [R, G, B] = [r / 255, g / 255, b / 255];
    let h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h *= 60;
    return h < 0 ? h + 360 : h;
  };
  const props = ['color', 'background-color', 'border-top-color', 'border-bottom-color', 'outline-color', 'accent-color', 'fill', 'stroke', 'text-decoration-color'];
  const hits = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden') continue;
    for (const p of props) {
      if (p === 'border-top-color' && parseFloat(cs.borderTopWidth) === 0) continue;
      if (p === 'border-bottom-color' && parseFloat(cs.borderBottomWidth) === 0) continue;
      if (p === 'outline-color' && (cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) === 0)) continue;
      if (p === 'accent-color' && !(el instanceof HTMLInputElement)) continue;
      if ((p === 'fill' || p === 'stroke') && (!(el instanceof SVGElement) || el.hasAttribute(p))) continue;
      if (p === 'text-decoration-color' && !cs.textDecorationLine.includes('underline')) continue;
      if (el instanceof HTMLElement && (el.style.background || el.style.backgroundColor || el.style.color || el.style.borderColor)) continue;
      const m = cs.getPropertyValue(p).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
      if (!m || (m[4] !== undefined && parseFloat(m[4]) < 0.12)) continue;
      const h = hue(+m[1], +m[2], +m[3]);
      if (h !== null && h >= 250 && h <= 300) hits.push(`${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(' ').slice(0, 3).join('.')}: ${p} ${m[0]}`);
    }
    if (hits.length >= 5) break;
  }
  return hits;
}

/** In the page: every table's fit. */
async function tableScan(page) {
  const tables = await page.locator('table').count();
  const out = [];
  for (let i = 0; i < tables; i++) {
    const t = page.locator('table').nth(i);
    if (!(await t.isVisible())) continue;
    const r = await t.evaluate(async (table) => {
      const wait = () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      let sc = table.parentElement;
      while (sc && !/auto|scroll/.test(getComputedStyle(sc).overflowX)) sc = sc.parentElement;
      const page = document.scrollingElement;
      const main = document.querySelector('main');
      const pageWide = page.scrollWidth > innerWidth + 1 || (main && main.scrollWidth > main.clientWidth + 1);
      const clipped = [...table.querySelectorAll('th, td')].filter((c) => c.scrollWidth > c.clientWidth + 1 || [...c.querySelectorAll('*')].some((k) => getComputedStyle(k).textOverflow === 'ellipsis' && k.scrollWidth > k.clientWidth + 1)).map((c) => c.textContent.trim().slice(0, 24));
      let sticky = 'no scroller';
      if (sc) {
        const first = table.querySelector('tbody tr th, tbody tr td');
        const x0 = first.getBoundingClientRect().left;
        const was = sc.scrollLeft;
        sc.scrollLeft = sc.scrollWidth;
        await wait();
        const moved = sc.scrollLeft;
        const x1 = first.getBoundingClientRect().left;
        sc.scrollLeft = was;
        await wait();
        sticky = moved === 0 ? 'fits (no scroll)' : Math.abs(x1 - x0) < 1 ? `first column stays (scrolls ${moved}px)` : `FIRST COLUMN MOVES ${Math.round(x0 - x1)}px`;
      }
      return { pageWide, clipped, sticky, label: table.closest('[aria-label]')?.getAttribute('aria-label') ?? '' };
    });
    out.push(`table "${r.label}": ${r.pageWide ? 'PAGE SCROLLS SIDEWAYS, ' : ''}${r.sticky}${r.clipped.length ? `, CLIPPED: ${r.clipped.slice(0, 3).join(' | ')}` : ', no cell clipped'}`);
  }
  return out;
}

const want = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  for (const [name, s] of Object.entries(SHOTS)) {
    if (want.length && !want.includes(name)) continue;
    const ctx = await b.newContext({ viewport: { width: s.w ?? 390, height: s.h ?? 844 }, deviceScaleFactor: s.w > 600 ? 1 : 2 });
    ctx.setDefaultTimeout(T);
    const page = await ctx.newPage();
    const errors = [];
    const missed = [];
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    page.on('pageerror', (e) => errors.push(`pageerror ${String(e).slice(0, 200)}`));
    await page.addInitScript((on) => {
      localStorage.setItem('vekt.gym', 'sst');
      localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
      if (on) localStorage.setItem('vekt.mapfirst', '1');
      else localStorage.removeItem('vekt.mapfirst');
    }, Boolean(s.map));
    await installSetterApi(page, missed);
    await page.goto(`http://127.0.0.1:${PORT}${s.url}`);
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    await sleep(1000);
    if (s.act) await s.act(page).catch((e) => errors.push(`act failed: ${String(e).split('\n')[0].slice(0, 160)}`));
    await sleep(500);
    const found = await page.locator(s.subject).first().waitFor({ state: 'visible', timeout: T }).then(() => true, () => false);
    // Controls past the page's right edge, outside a row that scrolls sideways on purpose.
    const over = await page.evaluate(() => [...document.querySelectorAll('button, [role="group"], input, select, a, table')]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1; })
      .filter((el) => { for (let e = el.parentElement; e; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowX)) return false; return true; })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}"`));
    if (over.length) errors.push(`past the right edge: ${over.slice(0, 4).join(', ')}`);
    const note = await page.evaluate(() => (document.body.innerText.match(/[^\n]*(didn.t load|don.t have access|doesn.t exist|No preview)[^\n]*/) ?? [''])[0]);
    const purple = await page.evaluate(purpleScan);
    const tables = await tableScan(page);
    // Close controls in an open sheet: buttons named Close / Cancel / Done, the header's [data-control="close"] counted once.
    const closes = await page.evaluate(() => {
      const sheet = [...document.querySelectorAll('[data-sheet="setter"]')].at(-1);
      if (!sheet) return null;
      return [...sheet.querySelectorAll('button, a')].filter((el) => {
        if (el.closest('[role="alert"]')) return false;
        const n = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();
        return /^(close|cancel|done|×)$/i.test(n);
      }).map((el) => (el.getAttribute('aria-label') ?? el.textContent).trim());
    });
    const checked = s.check ? await s.check(page).catch((e) => `FAIL check threw ${String(e).slice(0, 120)}`) : '';
    const file = `${OUT}/${name}.jpg`;
    await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
    const kb = Math.round(fs.statSync(file).size / 1024);
    const parts = [
      `${name}: ${kb} KB`,
      found ? 'subject ok' : `SUBJECT MISSING (${s.subject})`,
      checked,
      closes ? `sheet closers: ${closes.length ? closes.join(', ') : 'none'}` : '',
      purple.length ? `PURPLE: ${purple.join(' ; ')}` : '',
      ...tables,
      missed.length ? `not mocked: ${[...new Set(missed)].join(' ')}` : '',
      note ? `note: ${note}` : '',
      errors.length ? `errors: ${errors.join(' / ')}` : '',
    ].filter(Boolean);
    console.log(parts.join(' | '));
    await ctx.close();
  }
} finally {
  await b.close();
}
