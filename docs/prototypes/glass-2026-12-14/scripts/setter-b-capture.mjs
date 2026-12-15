// Stills of the setter forms, sheets and secondary screens in glass (setter-b): 390x844 at DPR 2, GPU raster, the setter
// API mocked (setter-b-mock.mjs), signed in as an admin at Silver Street. The setter side has no mock-up counterpart in
// lab/halftone-map, so each still is the build alone.
// node setter-b-capture.mjs <names...>   (PORT=5308; JPEGs to docs/prototypes/glass-2026-12-14/setter-b/<name>.jpg)
// Prints, per shot: endpoints that weren't mocked, a "didn't load" / "no access" note if one shows, console errors.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { ENTRY_CLIMB, TODAY, installSetterApi } from './setter-b-mock.mjs';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-setter-b';
const pw = createRequire(`${ROOT}/package.json`)(`${ROOT}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5308';
const OUT = process.env.OUT ?? `${ROOT}/docs/prototypes/glass-2026-12-14/setter-b`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const click = (sel) => async (p) => { await p.locator(sel).first().click({ timeout: 8000 }); await sleep(700); };
const seq = (...acts) => async (p) => { for (const a of acts) await a(p); };
const scroll = (y) => async (p) => { await p.evaluate((y) => { const el = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)); (el ?? document.scrollingElement).scrollTo(0, y); }, y); await sleep(500); };

const SHOTS = {
  kit: { url: '/lab/preview/setter-b?s=kit' },
  'kit-open': { url: '/lab/preview/setter-b?s=kit', act: click('[aria-expanded="false"]') },
  entry: { url: `/lab/preview/setter-b?s=entry&c=${ENTRY_CLIMB}` },
  tags: { url: '/lab/preview/setter-b?s=tags' },
  swap: { url: `/lab/preview/setter-b?s=swap&c=${ENTRY_CLIMB}&d=${TODAY}` },
  change: { url: `/lab/preview/setter-b?s=change&c=${ENTRY_CLIMB}&d=${TODAY}` },
  'change-colour': { url: `/lab/preview/setter-b?s=change&c=${ENTRY_CLIMB}&d=${TODAY}`, act: click('[aria-expanded="false"]') },
  manage: { url: '/setter/sst/manage' },
  tasks: { url: '/setter/sst/tasks' },
  'tasks-add': { url: '/setter/sst/tasks', act: click('button:has-text("Add a task")') },
  plan: { url: `/setter/sst/plan?date=${TODAY}` },
  'plan-list': { url: `/setter/sst/plan?date=${TODAY}`, act: seq(click('[role="tab"]:has-text("Walls")'), click('button[aria-pressed="false"]:has-text("List")')) },
  reset: { url: '/setter/sst/wall/sst-w4497/reset' },
  assignment: { url: `/setter/sst/assignment?date=${TODAY}` },
  calendar: { url: '/setter/sst/calendar' },
  targets: { url: '/setter/sst/targets' },
  reports: { url: '/setter/sst/reports' },
  'reports-spread': { url: '/setter/sst/reports?tab=spread' },
  'reports-climbs': { url: '/setter/sst/reports?tab=climbs' },
  'reports-feedback': { url: '/setter/sst/reports?tab=feedback' },
  'reports-engagement': { url: '/setter/sst/reports?tab=engagement' },
  colours: { url: '/setter/sst/colors' },
  users: { url: '/setter/sst/users' },
  'tag-list': { url: '/setter/sst/tags' },
  walls: { url: '/setter/sst/walls' },
  'new-wall': { url: '/setter/sst/walls/new' },
  settings: { url: '/setter/sst/settings' },
  setters: { url: '/setter/sst/setters' },
  cards: { url: '/setter/sst/cards?wall=sst-w4497&set=current' },
  'cards-layout': { url: '/setter/sst/cards?wall=sst-w4497&set=current', act: async (p) => { await p.locator('[aria-label="Layout"]').first().scrollIntoViewIfNeeded(); await sleep(500); } },
  notices: { url: '/setter/sst/tasks', act: click('button[aria-label^="Notices"]') },
  export: { url: '/setter/sst/export' },
  'climber-view': { url: '/setter/sst/climber-view' },
  'gym-menu': { url: '/setter/sst/gym-menu' },
  contacts: { url: '/setter/sst/contacts' },
  'auto-reports': { url: '/setter/sst/auto-reports' },
  fix: { url: `/setter/sst/fix/${TODAY}` },
  // the edit sheets that replaced the nested in-card forms
  'targets-wall': { url: '/setter/sst/targets', act: click('button[aria-label^="Edit "]') },
  'colours-edit': { url: '/setter/sst/colors', act: click('button[aria-label^="Edit "]') },
  'tag-edit': { url: '/setter/sst/tags', act: click('button[aria-label^="Edit "]') },
  'walls-actions': { url: '/setter/sst/walls', act: click('button[aria-label$=": actions"]') },
  // desktop width, one DPR
  'reports-wide': { url: '/setter/sst/reports', w: 1280, h: 800 },
  'calendar-wide': { url: '/setter/sst/calendar', w: 1280, h: 800 },
  'colours-edit-wide': { url: '/setter/sst/colors', act: click('button[aria-label^="Edit "]'), w: 1280, h: 800 },
};

const want = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  for (const [name, s] of Object.entries(SHOTS)) {
    if (want.length && !want.includes(name)) continue;
    const ctx = await b.newContext({ viewport: { width: s.w ?? 390, height: s.h ?? 844 }, deviceScaleFactor: s.w > 600 ? 1 : 2 });
    const page = await ctx.newPage();
    const errors = [];
    const missed = [];
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    page.on('pageerror', (e) => errors.push(`pageerror ${String(e).slice(0, 200)}`));
    await installSetterApi(page, missed);
    await page.goto(`http://localhost:${PORT}${s.url}`);
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    await sleep(1200);
    if (s.act) await s.act(page).catch((e) => errors.push(`act failed: ${String(e).split('\n')[0].slice(0, 160)}`));
    await sleep(500);
    // Controls past the page's right edge, outside a row that scrolls sideways on purpose.
    const over = await page.evaluate(() => [...document.querySelectorAll('button, [role="group"], input, select, a')]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1; })
      .filter((el) => { for (let e = el.parentElement; e; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowX)) return false; return true; })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}"`));
    if (over.length) errors.push(`past the right edge: ${over.slice(0, 4).join(', ')}`);
    const note = await page.evaluate(() => (document.body.innerText.match(/[^\n]*(didn.t load|don.t have access|doesn.t exist|No preview)[^\n]*/) ?? [''])[0]);
    const file = `${OUT}/${name}.jpg`;
    await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
    const kb = Math.round(fs.statSync(file).size / 1024);
    console.log(`${name}: ${kb} KB${missed.length ? ` | not mocked: ${[...new Set(missed)].join(' ')}` : ''}${note ? ` | note: ${note}` : ''}${errors.length ? ` | errors: ${errors.join(' / ')}` : ''}`);
    await ctx.close();
  }
} finally {
  await b.close();
}
