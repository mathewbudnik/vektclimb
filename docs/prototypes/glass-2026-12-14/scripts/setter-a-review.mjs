// Review captures for the glass setter pass (setter-a), on the same invented Silver Street data (setter-a-mock.mjs):
// the entry sheet keeping itself up when a close would lose unsaved taps, and the climb page's Setter row open.
// 390x844 at DPR 2, GPU raster. Prints a check per tap.
// node setter-a-review.mjs [entry] [setter] [states] [add] [off]   (PORT=5307; JPEGs go to docs/prototypes/glass-2026-12-14/setter-a/)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { PINNED, WALLS, installSetterApi } from './setter-a-mock.mjs';

const ROOT = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-setter-a';
const PW = '/Users/mathewbudnik/vektclimb/.claude/worktrees/glass-base';
const pw = createRequire(`${PW}/package.json`)(`${PW}/node_modules/playwright`);
const PORT = process.env.PORT ?? '5307';
const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/setter-a`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const missed = [];
const checks = [];
const check = (name, ok, got) => checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);
const want = process.argv.slice(2);
const run = (name) => !want.length || want.includes(name);

const b = await pw.chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
async function open(path) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${path}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${path}: pageerror ${e}`));
  await page.addInitScript(() => {
    localStorage.setItem('vekt.gym', 'sst');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
    localStorage.setItem('vekt.mapfirst', '1');
  });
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

try {
  if (run('entry')) {
    // A pending set's open slot opens the entry sheet; a tag tap makes it unsaved; Close then asks first.
    const wall = WALLS.find((w) => w.planned);
    const slot = wall.planned.climbs.find((c) => c.status === 1 && !c.claimedBy);
    const { ctx, page } = await open(`/setter/sst/wall/${wall.id}?set=${wall.planned.id}`);
    const card = `[data-climb-card="${slot.id}"]`;
    await page.waitForSelector(card, { timeout: 15000 });
    await sleep(900);
    await page.locator(`${card} button`).first().click();
    const sheet = '[role="dialog"][aria-label="Finish climb"]';
    await page.waitForSelector(`${sheet} [data-sheet="setter"]`, { timeout: 8000 });
    await sleep(900);
    const closes = await page.locator(`${sheet} button[aria-label="Close"]:not([data-sheet-scrim])`).count();
    check('entry sheet: one Close (the header’s), not a second × in the top line', closes === 1, `${closes}`);
    await shot(page, 'entry-sheet');
    await page.locator(`${sheet} fieldset button[aria-pressed="false"]`).first().click();
    await sleep(300);
    await page.click(`${sheet} [data-control="close"]`);
    await sleep(1400);
    const s = await page.evaluate(() => ({
      up: !!document.querySelector('[role="dialog"][aria-label="Finish climb"] [data-sheet="setter"]'),
      lock: document.body.style.overflow,
    }));
    const asks = await page.getByText('Close without saving?').isVisible().catch(() => false);
    check('Close with an unsaved tap: the sheet comes back up asking first', s.up && asks, `sheet ${s.up ? 'up' : 'gone'}, question ${asks ? 'shown' : 'hidden'}`);
    await shot(page, 'entry-keep');
    await page.locator(`${sheet} [role="alert"] button`, { hasText: 'Close' }).click();
    await sleep(700);
    const after = await page.evaluate(() => ({ up: !!document.querySelector('[role="dialog"][aria-label="Finish climb"]'), lock: document.body.style.overflow }));
    check('its Close then closes it and frees the page', !after.up && after.lock !== 'hidden', `sheet ${after.up ? 'up' : 'gone'}, overflow "${after.lock}"`);
    await ctx.close();
  }

  if (run('setter')) {
    // The climb page with its Setter row open: Solo | Collab and the setters as rows with a check.
    const id = WALLS.find((w) => w.id === PINNED).cur.climbs[0].id;
    const { ctx, page } = await open(`/setter/sst/climb/${id}`);
    await page.waitForSelector('main h1', { timeout: 15000 });
    await sleep(1000);
    const top = await page.evaluate(() => ({
      upper: [...document.querySelectorAll('main *')].filter((e) => e.childElementCount === 0 && e.textContent?.trim() && getComputedStyle(e).textTransform === 'uppercase').map((e) => e.textContent.trim()),
      switches: document.querySelectorAll('main input[role="switch"]').length,
      close: document.querySelectorAll('main button[aria-label="Close"]').length,
      groups: document.querySelectorAll('main .rounded-\\[14px\\]').length,
      page: document.scrollingElement.scrollHeight - innerHeight,
    }));
    check('climb page: the page itself does not scroll (only its content does)', top.page <= 0, `${top.page}px over`);
    check('climb page: no uppercase labels', top.upper.length === 0, top.upper.join(', ') || 'none');
    check('climb page: Benchmark and Gem are switches', top.switches === 2, `${top.switches}`);
    check('climb page: no × beside the back button', top.close === 0, `${top.close}`);
    await page.getByRole('button', { name: /^Setter/ }).first().click();
    await sleep(600);
    const seg = page.locator('[role="group"][aria-label="Solo or collab"]');
    const rows = await page.locator('main button[aria-pressed]').count();
    check('Setter row opens Solo | Collab and the setters as rows', (await seg.count()) === 1 && rows >= 4, `${rows} pressable rows`);
    await page.getByRole('button', { name: 'Collab', exact: true }).click();
    await sleep(500);
    check('Collab takes the pill', (await page.getByRole('button', { name: 'Collab', exact: true }).getAttribute('aria-pressed')) === 'true');
    await page.evaluate(() => document.querySelector('[role="group"][aria-label="Solo or collab"]')?.scrollIntoView({ block: 'center' }));
    await sleep(400);
    await shot(page, 'climb-setter');
    await ctx.close();
  }
  if (run('states')) {
    // The climb page's other states: the status menu, and the Colour, Wall and Location rows open, then the page's end.
    const id = WALLS.find((w) => w.id === PINNED).cur.climbs[0].id;
    const { ctx, page } = await open(`/setter/sst/climb/${id}`);
    await page.waitForSelector('main h1', { timeout: 15000 });
    await sleep(1000);
    await page.click('main button[aria-label^="Status:"]');
    await sleep(500);
    const menu = await page.evaluate(() => {
      const m = document.querySelector('main [role="menu"]');
      const r = m?.getBoundingClientRect();
      return m ? { items: m.querySelectorAll('[role="menuitem"]').length, inside: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, bg: getComputedStyle(m).backgroundColor, blur: getComputedStyle(m).backdropFilter } : null;
    });
    check('status menu opens on the kit’s menu glass, on screen', !!menu && menu.items > 0 && menu.inside && menu.blur !== 'none', menu ? `${menu.items} items, ${menu.bg}, ${menu.blur}` : 'no menu');
    await shot(page, 'climb-status-menu');
    await page.click('button[aria-label="Close the menu"]');
    await sleep(300);
    const openRow = async (name, file) => {
      const head = page.locator('main button[aria-expanded]', { hasText: name }).first();
      await head.click();
      await sleep(700);
      await head.evaluate((e) => e.scrollIntoView({ block: 'start' }));
      await page.locator('main').evaluate((m) => m.scrollBy(0, -12));
      await sleep(400);
      check(`${name} row opens`, (await head.getAttribute('aria-expanded')) === 'true');
      await shot(page, file);
    };
    await openRow('Blue', 'climb-colour');
    await openRow('Wall', 'climb-wall');
    await openRow('Location', 'climb-location');
    await page.locator('main').evaluate((m) => m.scrollTo(0, m.scrollHeight));
    await sleep(500);
    await shot(page, 'climb-bottom');
    await ctx.close();
  }
  if (run('add')) {
    // The wall page's + opens Add climb; OK makes the climb (the POST answered with a copy of the wall's first climb),
    // then the placing step shows the short 3D wall with its turn buttons under it and Skip / Done below.
    const w = WALLS.find((x) => x.id === PINNED);
    const { ctx, page } = await open(`/setter/sst/wall/${w.id}`);
    const made = { ...w.cur.climbs[0], id: 'cl-review-made', pin: null };
    await page.route('**/api/setter/climbs', (r) =>
      r.request().method() === 'POST' ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(made) }) : r.fallback(),
    );
    await page.waitForSelector('button[aria-label="Add one climb"]', { timeout: 15000 });
    await sleep(900);
    await page.click('button[aria-label="Add one climb"]');
    const pick = '[role="dialog"][aria-label="Select colour & grade"]';
    await page.waitForSelector(pick, { timeout: 8000 });
    await sleep(800);
    await shot(page, 'add-pick');
    await page.locator(`${pick} button`, { hasText: /^OK$/ }).click();
    const place = '[role="dialog"][aria-label="Place the climb"]';
    await page.waitForSelector(`${place} button[aria-label="Turn the wall left"]`, { timeout: 8000 });
    await sleep(900);
    const fit = await page.evaluate((sel) => {
      const d = document.querySelector(sel);
      const r = (q) => d.querySelector(q)?.getBoundingClientRect();
      const svg = r('svg[data-turn]');
      const turn = r('button[aria-label="Turn the wall left"]');
      const done = [...d.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Done')?.getBoundingClientRect();
      return { under: !!svg && !!turn && turn.top >= svg.bottom - 1, inside: !!turn && turn.right <= innerWidth && turn.left >= 0, done: !!done && done.bottom <= innerHeight && done.top >= 0 };
    }, place);
    check('Add climb: turn buttons under the short wall, on screen, Done in reach', fit.under && fit.inside && fit.done, JSON.stringify(fit));
    await shot(page, 'add-place');
    await ctx.close();
  }
  if (run('off')) {
    // The switch off (?mapfirst=0): the old setter map draws its own walls; the picked wall's faces take the teal edge.
    const { ctx, page } = await open(`/setter/sst?mapfirst=0&wall=${PINNED}`);
    await page.waitForSelector('[data-picked-wall]:not([display="none"])', { timeout: 15000 });
    await sleep(1500);
    const edge = await page.$eval('[data-picked-wall]:not([display="none"]) polygon[stroke-width="1.6"]', (e) => e.getAttribute('stroke'));
    check('switch off: the picked wall’s edge is the teal, not the old mark', edge === '#79C1B4', edge);
    check('switch off: no map-first layer', (await page.locator('[data-map-first]').count()) === 0);
    await shot(page, 'off-map-wall');
    await ctx.close();
  }
} finally {
  await b.close();
}
console.log(checks.join('\n'));
console.log(errors.length ? `console errors:\n${[...new Set(errors)].join('\n')}` : 'console errors: none');
console.log(missed.length ? `not mocked: ${[...new Set(missed)].join(' ')}` : 'not mocked: none');
