// Captures for the glass setter pass (setter-a): the gym overview, the setter map on the climber map's renderer (with the
// climber map beside it), a picked wall with its pills and climb cards, the filter sheet, the account menu, a wall, the
// board, the plan map with the switch off, and the desktop overview. 390x844 at DPR 2 (1280x800 at DPR 1 for desktop),
// GPU raster, signed in on invented Silver Street data (setter-a-mock.mjs). Clicks through the taps a setter makes and
// prints a check per tap.
// node setter-a-capture.mjs   (PORT=5307; JPEGs go to docs/prototypes/glass-2026-12-14/setter-a/)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { PINNED, TODAY, WALLS, installSetterApi } from './setter-a-mock.mjs';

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
      faint: [...document.querySelectorAll('[data-map-first] [data-walls] > [data-wall-id]')].filter((el) => parseFloat(getComputedStyle(el).opacity) < 0.5).length,
    }));
    check('walls with climbs up keep full strength', s.faint < 5, `${s.faint} of ${s.walls} receded`);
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

  if (run('strip')) {
    // A short sheet with a footer opens at half height: its button must be on the screen.
    const { ctx, page } = await open('/setter/sst');
    await page.waitForSelector('[data-setter-label]', { timeout: 15000 });
    await sleep(1200);
    await page.click('button[aria-label="More for the map"]');
    await page.waitForSelector('[data-sheet="setter"]');
    await sleep(800);
    const more = await page.evaluate(() => {
      const el = document.querySelector('[data-sheet="setter"]');
      const rows = [...el.querySelectorAll('button')].filter((x) => x.getBoundingClientRect().bottom > innerHeight).length;
      return { detent: el.getAttribute('data-detent'), clipped: rows };
    });
    check('More opens in the kit sheet, nothing below the screen', more.clipped === 0, `${more.detent}, ${more.clipped} clipped`);
    await shot(page, 'more-sheet');
    await page.getByRole('button', { name: 'Strip by colours' }).click();
    await page.waitForSelector('[role="dialog"][aria-label="Strip by colours"] [data-sheet="setter"]');
    await sleep(900);
    const st = await page.evaluate(() => {
      const el = document.querySelector('[role="dialog"][aria-label="Strip by colours"] [data-sheet="setter"]');
      const btn = [...el.querySelectorAll('button')].find((x) => /^Strip /.test(x.textContent ?? ''));
      const r = btn.getBoundingClientRect();
      return { detent: el.getAttribute('data-detent'), bottom: Math.round(r.bottom), top: Math.round(r.top), vh: innerHeight };
    });
    check('Strip by colours: its button is on the screen', st.bottom <= st.vh && st.top >= 0, `${st.detent}, button ${st.top}-${st.bottom} of ${st.vh}`);
    await shot(page, 'strip-sheet');
    await ctx.close();
    // A taller phone: the same sheet fits at half height, and its button follows the colours.
    const tall = await open('/setter/sst', { h: 1300 });
    await tall.page.waitForSelector('[data-setter-label]', { timeout: 15000 });
    await sleep(1200);
    await tall.page.click('button[aria-label="More for the map"]');
    await tall.page.getByRole('button', { name: 'Strip by colours' }).click();
    await tall.page.waitForSelector('[role="dialog"][aria-label="Strip by colours"] [data-sheet="setter"]');
    await sleep(900);
    const half = await tall.page.evaluate(() => {
      const el = document.querySelector('[role="dialog"][aria-label="Strip by colours"] [data-sheet="setter"]');
      const btn = [...el.querySelectorAll('button')].find((x) => /^Strip /.test(x.textContent ?? ''));
      const r = btn.getBoundingClientRect();
      return { detent: el.getAttribute('data-detent'), bottom: Math.round(r.bottom), top: Math.round(r.top), vh: innerHeight };
    });
    check('Strip by colours at half height: its button is on the screen', half.detent === 'half' && half.bottom <= half.vh, `${half.detent}, button ${half.top}-${half.bottom} of ${half.vh}`);
    await shot(tall.page, 'strip-sheet-half');
    await tall.ctx.close();
  }

  if (run('filtered')) {
    // A filter on: the walls it covers are marked on the map.
    const { ctx, page } = await open('/setter/sst');
    await page.waitForSelector('[data-setter-label]', { timeout: 15000 });
    await sleep(1200);
    await page.click('[aria-label^="Filter:"]');
    await page.waitForSelector('[data-sheet="setter"]');
    await sleep(700);
    await page.locator('[data-sheet="setter"] button[aria-pressed]').first().click();
    await sleep(300);
    await page.click('[data-sheet="setter"] [data-control="close"]');
    await sleep(1600);
    const f = await page.evaluate(() => ({
      labels: document.querySelectorAll('[data-setter-label]').length,
      marked: document.querySelectorAll('[data-setter-label][data-picked]').length,
      filter: document.querySelector('[aria-label^="Filter:"]')?.getAttribute('aria-label'),
      count: (() => {
        const el = document.querySelector('[role="status"]');
        return el ? `${el.textContent} ${el.scrollWidth <= el.clientWidth ? 'whole' : 'cut off'}` : 'none';
      })(),
      capsules: [...document.querySelectorAll('[data-setter-label][data-picked] span')].filter((x) => getComputedStyle(x).backgroundColor !== 'rgba(0, 0, 0, 0)').length,
    }));
    check('filter on: covered walls are marked', f.marked > 0, `${f.marked} of ${f.labels} names, ${f.filter}`);
    check('covered names are teal ink, not a wall of capsules', f.capsules === 0, `${f.capsules} filled`);
    check('the bar’s climb count is whole on a phone', /whole$/.test(f.count), f.count);
    await shot(page, 'map-filtered');
    await ctx.close();
  }

  if (run('cold')) {
    // Straight to a picked wall (the way back from a climb): framed, outlined, its pills up.
    const { ctx, page } = await open(`/setter/sst?wall=${PINNED}`);
    await page.waitForSelector(`[data-chip-wall="${PINNED}"]`, { timeout: 15000 });
    await sleep(1800);
    const c = await page.evaluate((id) => {
      const box = document.querySelector('[data-setter-map]').getBoundingClientRect();
      const pills = [...document.querySelectorAll(`[data-chip-wall="${id}"]`)].map((x) => x.getBoundingClientRect());
      const inside = pills.filter((r) => r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom).length;
      return { pills: pills.length, inside, outline: !!document.querySelector(`[data-picked-wall="${id}"] polygon`) };
    }, PINNED);
    check('cold load of a picked wall: framed with its pills', c.pills >= 6 && c.inside === c.pills && c.outline, `${c.inside} of ${c.pills} pills in the map, outline ${c.outline}`);
    await shot(page, 'map-wall-cold');
    await ctx.close();
  }

  // Anything still in the old purple (indigo #7C1FFF, its text tint #B38BFF), the bell's badge aside (not this pass's).
  const purple = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll('body *')]
        .filter((e) => !e.closest('[aria-label^="Notifications"], [aria-label^="Bell"], [data-bell]'))
        .filter((e) => {
          const cs = getComputedStyle(e);
          return [cs.color, cs.backgroundColor, cs.borderTopColor, cs.fill, cs.stroke].some((c) => /rgba?\((124, 31, 255|179, 139, 255)/.test(c));
        })
        .map((e) => `${e.tagName.toLowerCase()} "${(e.textContent ?? '').trim().slice(0, 24)}"`)
        .slice(0, 6),
    );

  if (run('climb')) {
    // A climb's page: its fields, the status button, and its tags as grouped check rows.
    const id = WALLS.find((w) => w.id === PINNED).cur.climbs[0].id;
    const { ctx, page } = await open(`/setter/sst/climb/${id}`);
    await page.waitForSelector('main h1', { timeout: 15000 });
    await sleep(1400);
    await shot(page, 'climb-page');
    const tagsRow = page.getByRole('button', { name: /^Tags/ }).first();
    if (await tagsRow.count()) {
      await tagsRow.click();
      await sleep(600);
    }
    const t = await page.evaluate(() => {
      const legend = [...document.querySelectorAll('main legend')].find((l) => /Movement|Grip|Custom|General/.test(l.textContent ?? ''));
      legend?.scrollIntoView({ block: 'start' });
      const tagSets = [...document.querySelectorAll('main fieldset')].filter((f) => /^(Custom|General|Movement|Grip|Footwork|Style|On this climb)$/.test(f.querySelector('legend')?.textContent ?? ''));
      return { groups: tagSets.length, rows: tagSets.flatMap((f) => [...f.querySelectorAll('button[aria-pressed]')]).length, pills: tagSets.flatMap((f) => [...f.querySelectorAll('button.rounded-full')]).length };
    });
    await sleep(500);
    check('climb page: tags are grouped check rows, not chips', t.rows > 5 && t.pills === 0, `${t.rows} rows in ${t.groups} groups, ${t.pills} chips`);
    const p = await purple(page);
    check('climb page: nothing in the old purple', p.length === 0, p.join(', ') || 'none');
    await shot(page, 'climb-tags');
    await ctx.close();
  }

  if (run('tabs')) {
    // The wall page's other tabs.
    const { ctx, page } = await open(`/setter/sst/wall/${PINNED}`);
    await page.waitForSelector('[role="tab"]', { timeout: 15000 });
    await sleep(1200);
    for (const name of ['Wall', 'Gym', 'Setters', 'Tags', 'Photo']) {
      await page.getByRole('tab', { name, exact: true }).click();
      await sleep(700);
      const on = await page.getByRole('tab', { name, exact: true }).getAttribute('aria-selected');
      const p = await purple(page);
      check(`wall page ${name} tab opens, nothing purple`, on === 'true' && p.length === 0, p.join(', ') || 'clean');
      if (name === 'Setters' || name === 'Tags' || name === 'Wall') {
        await page.evaluate(() => document.getElementById('zone-tab-panel')?.scrollIntoView({ block: 'start' }));
        await sleep(400);
        await shot(page, `wall-tab-${name.toLowerCase()}`);
        await page.evaluate(() => document.querySelector('main')?.scrollTo(0, 0));
      }
    }
    await ctx.close();
  }

  if (run('modes')) {
    // The wall page's select mode, tag mode and ⋮ menu.
    const { ctx, page } = await open(`/setter/sst/wall/${PINNED}`);
    await page.waitForSelector('[aria-label="Select climbs"]', { timeout: 15000 });
    await sleep(1200);
    await page.click('[aria-label="Select climbs"]');
    await sleep(500);
    await page.locator('[data-climb-card] input[type="checkbox"]').first().click();
    await sleep(400);
    await page.evaluate(() => document.querySelector('[data-climb-card]')?.scrollIntoView({ block: 'center' }));
    await sleep(400);
    let p = await purple(page);
    const picked = await page.textContent('[role="toolbar"][aria-label="Selected climbs"] [role="status"]');
    check('select mode: a card’s box picks it, nothing purple', /^1 selected/.test(picked ?? '') && p.length === 0, `${picked}; ${p.join(', ') || 'clean'}`);
    await shot(page, 'wall-select');
    await page.click('[aria-label="Leave select mode"]');
    await sleep(400);
    await page.evaluate(() => document.querySelector('main')?.scrollTo(0, 0));
    await page.click('[aria-label="Tag climbs"]');
    await page.waitForSelector('[role="toolbar"][aria-label="Tag climbs"]');
    await page.locator('[role="toolbar"][aria-label="Tag climbs"] button[aria-pressed]').first().click();
    await sleep(500);
    p = await purple(page);
    check('tag mode: a tag takes the tap, nothing purple', (await page.$$('[role="toolbar"] button[aria-pressed="true"]')).length === 1 && p.length === 0, p.join(', ') || 'clean');
    await shot(page, 'wall-tag-mode');
    await page.click('[aria-label="Leave tag mode"]');
    await sleep(400);
    await page.click('[aria-label="More"]');
    await page.waitForSelector('[data-sheet="setter"]');
    await sleep(800);
    p = await purple(page);
    check('wall ⋮ menu opens in the kit sheet, nothing purple', p.length === 0, p.join(', ') || 'clean');
    await shot(page, 'wall-menu');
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
