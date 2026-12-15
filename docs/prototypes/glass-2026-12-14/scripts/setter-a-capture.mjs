// Captures for the glass setter pass (setter-a): the gym overview, the setter map on the climber map's renderer (with the
// climber map beside it), a picked wall with its pills and climb cards, the filter sheet, the account menu, a wall, the
// board, the plan map with the switch off, and the desktop overview. 390x844 at DPR 2 (1280x800 at DPR 1 for desktop),
// GPU raster, signed in on invented Silver Street data (setter-a-mock.mjs). Clicks through the taps a setter makes and
// prints a check per tap.
// node setter-a-capture.mjs   (PORT=5307; JPEGs go to docs/prototypes/glass-2026-12-14/setter-a/)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { PINNED, TODAY, installSetterApi } from './setter-a-mock.mjs';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-setter-a';
const PW = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-base';
const pw = createRequire(`${PW}/package.json`)(`${PW}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5307';
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/setter-a`;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const missed = [];
const checks = [];
const check = (name, ok, got) => checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);
const want = process.argv.slice(2);

const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
async function open(path, { w = 390, h = 844, first = true } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${path}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${path}: pageerror ${e}`));
  await page.addInitScript((on) => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
    if (on) localStorage.setItem('vekt.mapfirst', '1');
    else localStorage.removeItem('vekt.mapfirst');
  }, first);
  await installSetterApi(page, missed);
  await page.goto(`http://127.0.0.1:${PORT}${path}`);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}
const shot = async (page, name) => {
  const path = `${OUT}/${name}.jpg`;
  await page.screenshot({ path, type: 'jpeg', quality: 80 });
  console.log(`${name}.jpg ${Math.round(fs.statSync(path).size / 1024)} KB`);
};
const run = (name) => !want.length || want.includes(name);

try {
  if (run('overview')) {
    const { ctx, page } = await open('/setter/sst?view=list');
    await page.waitForSelector('[data-setter-tab]');
    await page.waitForSelector('text=Walls');
    await sleep(900);
    const s = await page.evaluate(() => {
      const h1 = document.querySelector('main h1');
      return {
        h1: h1 && getComputedStyle(h1).fontWeight,
        family: h1 && getComputedStyle(h1).fontFamily,
        tabs: [...document.querySelectorAll('[data-setter-tab]')].map((t) => `${t.getAttribute('data-setter-tab')}${t.getAttribute('aria-current') ? '*' : ''}`).join(' '),
        capsule: !!document.querySelector('[data-setter-account]'),
        tabGlass: getComputedStyle(document.querySelector('[data-setter-tab]').closest('ul')).backdropFilter,
      };
    });
    check('overview title at 800 in Bricolage', s.h1 === '800' && /Bricolage/.test(s.family), `${s.h1} ${s.family?.slice(0, 22)}`);
    check('four tabs, Gym current', /^gym\* map setters assignment$/.test(s.tabs), s.tabs);
    check('gym capsule in the header', s.capsule);
    check('tab bar is glass', s.tabGlass !== 'none', s.tabGlass);
    await shot(page, 'overview');
    await page.locator('main').evaluate((m) => m.scrollBy(0, 760));
    await sleep(500);
    await shot(page, 'overview-walls');
    await page.click('[data-setter-account]');
    await sleep(700);
    check('gym capsule opens the account menu', (await page.$('[data-menu-row="back"]')) !== null);
    await shot(page, 'account-menu');
    await ctx.close();
  }

  if (run('map')) {
    const { ctx, page } = await open('/setter/sst');
    await page.waitForSelector('[data-map-first] [data-walls] > [data-wall-id]', { timeout: 15000 });
    await page.waitForSelector('[data-setter-label]');
    await sleep(2200);
    const s = await page.evaluate(() => ({
      walls: document.querySelectorAll('[data-map-first] [data-walls] > [data-wall-id]').length,
      labels: document.querySelectorAll('[data-setter-label]').length,
      tops: document.querySelectorAll('[data-map-first] [data-wall-top], [data-map-first] [data-zone-top]').length,
      h1: getComputedStyle(document.querySelector('main h1')).position,
      bar: document.querySelector('[aria-label^="Filter:"]')?.className.includes('vekt-glass'),
    }));
    check('setter map draws the climber map’s walls', s.walls === 25, s.walls);
    check('setter labels over the map', s.labels >= 8, s.labels);
    check('map view has no page title on screen', s.h1 === 'absolute', s.h1);
    check('Filter is glass', s.bar);
    await shot(page, 'map');
    // First tap on a wall's name picks it, as on Plastic's map.
    await page.click(`[data-setter-label="${PINNED}"]`);
    await page.waitForURL(/wall=sst-w4494/);
    await page.waitForSelector(`[data-chip-wall="${PINNED}"]`);
    await sleep(1600);
    const p = await page.evaluate((id) => ({
      pills: document.querySelectorAll(`[data-chip-wall="${id}"]`).length,
      outline: !!document.querySelector(`[data-picked-wall="${id}"] polygon`),
      cards: document.querySelectorAll('[data-climb-card]').length,
    }), PINNED);
    check('a tap on a wall name picks the wall', true, 'url ?wall=sst-w4494');
    check('the picked wall’s climbs show as pills', p.pills >= 6, p.pills);
    check('the picked wall is outlined', p.outline);
    await page.waitForSelector('[data-climb-card]');
    await shot(page, 'map-wall');
    await page.locator('main').evaluate((m) => m.scrollBy(0, 520));
    await sleep(600);
    check('climb cards under the map', (await page.$$('[data-climb-card]')).length >= 6, (await page.$$('[data-climb-card]')).length);
    await shot(page, 'climb-cards');
    await page.locator('main').evaluate((m) => m.scrollTo(0, 0));
    await sleep(500);
    // A tap on a pill of the picked wall opens the wall, as a second tap on that wall does (and did on the plan map).
    await page.locator(`[data-chip-wall="${PINNED}"]`).first().click({ force: true });
    await page.waitForURL(/\/setter\/sst\/wall\/sst-w4494/, { timeout: 5000 }).then(
      () => check('a tap on a pill opens its wall', true),
      () => check('a tap on a pill opens its wall', false, page.url()),
    );
    await sleep(1400);
    await shot(page, 'wall');
    await ctx.close();
  }

  if (run('sheet')) {
    const { ctx, page } = await open('/setter/sst');
    await page.waitForSelector('[data-setter-label]', { timeout: 15000 });
    await sleep(1200);
    await page.click('[aria-label^="Filter:"]');
    await page.waitForSelector('[data-sheet="setter"]');
    await sleep(900);
    const s = await page.evaluate(() => {
      const el = document.querySelector('[data-sheet="setter"]');
      return { detent: el.getAttribute('data-detent'), bg: getComputedStyle(el).backgroundColor, rows: el.querySelectorAll('button[aria-pressed]').length, close: !!el.querySelector('[data-control="close"]') };
    });
    check('filter opens in the kit sheet', !!s.detent, `${s.detent}, ${s.bg}`);
    check('choices are check rows', s.rows > 10, s.rows);
    check('glass Close in the header', s.close);
    await shot(page, 'sheet');
    await page.locator('[data-sheet="setter"] button[aria-pressed]').nth(1).click();
    await sleep(300);
    check('a check row takes its tap', (await page.locator('[data-sheet="setter"] button[aria-pressed]').nth(1).getAttribute('aria-pressed')) === 'true');
    await shot(page, 'sheet-picked');
    await page.click('[data-sheet="setter"] [data-control="close"]');
    await sleep(700);
    check('Close slides the sheet away', (await page.$('[data-sheet="setter"]')) === null);
    await ctx.close();
  }

  if (run('board')) {
    const { ctx, page } = await open(`/setter/sst/day/${TODAY}`);
    await page.waitForSelector('[data-wall]', { timeout: 15000 });
    await sleep(1200);
    await shot(page, 'board');
    await ctx.close();
  }

  if (run('plan')) {
    const { ctx, page } = await open('/setter/sst?mapfirst=0', { first: false });
    await page.waitForSelector('[data-setter-map] svg[role="img"]', { timeout: 15000 });
    await sleep(1500);
    check('switch off: the plan map, as before', (await page.$('[data-map-first]')) === null);
    await shot(page, 'plan-map-switch-off');
    await ctx.close();
  }

  if (run('plan-screen')) {
    // Plan a day draws the same map: a tap on a wall's name adds it to the day, and it shows as picked.
    // Tomorrow: nothing planned yet, so the screen opens on its map.
    const next = new Date(`${TODAY}T12:00:00`);
    next.setDate(next.getDate() + 1);
    const tomorrow = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
    const { ctx, page } = await open(`/setter/sst/plan?date=${tomorrow}`);
    await page.waitForSelector('[data-map-first] [data-setter-label]', { timeout: 15000 });
    await sleep(1800);
    const before = await page.$$eval('[data-setter-label][data-picked]', (els) => els.length);
    // Whichever names found room at this size: tap the first one that isn't picked yet.
    const id = await page.$eval('[data-setter-label]:not([data-picked])', (e) => e.getAttribute('data-setter-label'));
    await page.click(`[data-setter-label="${id}"]`);
    await sleep(900);
    const after = await page.$$eval('[data-setter-label][data-picked]', (els) => els.map((e) => e.getAttribute('data-setter-label')));
    check('Plan a day: a tap on a wall name picks it on the map', after.includes(id), `${id}: ${before} picked before, ${after.length} after`);
    await shot(page, 'plan-screen');
    await ctx.close();
  }

  if (run('climber')) {
    const { ctx, page } = await open('/?mapfirst=1');
    await page.waitForSelector('[data-layer="base"] [data-walls] > [data-wall-id]', { timeout: 15000 });
    await sleep(2500);
    await shot(page, 'climber-map');
    await ctx.close();
  }

  if (run('desktop')) {
    const { ctx, page } = await open('/setter/sst?view=list', { w: 1280, h: 800 });
    await page.waitForSelector('text=Walls');
    await sleep(900);
    await shot(page, 'desktop-overview');
    await ctx.close();
    const m = await open('/setter/sst', { w: 1280, h: 800 });
    await m.page.waitForSelector('[data-setter-label]', { timeout: 15000 });
    await sleep(1500);
    await m.page.click('[aria-label^="Filter:"]');
    await m.page.waitForSelector('[data-sheet="setter"]');
    await sleep(900);
    await shot(m.page, 'desktop-map-sheet');
    await m.ctx.close();
  }

  // The climber map beside the setter map, one image.
  if (run('pair') && fs.existsSync(`${OUT}/climber-map.jpg`) && fs.existsSync(`${OUT}/map.jpg`)) {
    const ctx = await b.newContext({ viewport: { width: 812, height: 870 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const img = (f) => `data:image/jpeg;base64,${fs.readFileSync(`${OUT}/${f}`).toString('base64')}`;
    await page.setContent(`<body style="margin:0;background:#121214;color:#9A99A2;font:13px system-ui;display:flex;gap:16px;padding:8px">
      <figure style="margin:0"><img src="${img('climber-map.jpg')}" width="390"><figcaption>Climber map, /?mapfirst=1</figcaption></figure>
      <figure style="margin:0"><img src="${img('map.jpg')}" width="390"><figcaption>Setter map, /setter/sst (switch on)</figcaption></figure></body>`);
    await sleep(300);
    await shot(page, 'pair-climber-setter-map');
    await ctx.close();
  }
} finally {
  await b.close();
}
console.log(checks.join('\n'));
console.log(errors.length ? `console errors:\n${[...new Set(errors)].join('\n')}` : 'console errors: none');
console.log(missed.length ? `not mocked: ${[...new Set(missed)].join(' ')}` : 'not mocked: none');
