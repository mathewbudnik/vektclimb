// Stills of the wave-2 shell work (claude/glass-w2-shell2), switch on unless a label says otherwise: the Layers menu and
// the zone card beside the mock-up, the zone card's and gym sheet's glide to a wall, ?wall, the log bar in the dock's
// place, the queue pill, the addresses that open a sheet, the log-when picker in the spray log flow, and the dock and
// gym pill coming back after a sheet, a flick and a pinch. JPEGs (390x844 at DPR 2, pairs 816 wide) go to
// docs/prototypes/glass-2026-12-14/w2-shell2/.
//   VEKT_VITE_CACHE=... API_PROXY=http://localhost:9 npx vite --port 5408 --strictPort apps/web   (then)
//   node docs/prototypes/glass-2026-12-14/scripts/w2-shell2-capture.mjs [name ...]
// The API is mocked (w2-shell2-mock.mjs); every check prints ok or FAIL, and console errors are listed at the end.
import fs from 'node:fs';

const M = await import('./w2-shell2-mock.mjs');
const BASE = `http://localhost:${process.env.PORT ?? 5408}`;
const OUT = `${M.ROOT}/docs/prototypes/glass-2026-12-14/w2-shell2`;
fs.mkdirSync(OUT, { recursive: true });
const only = new Set(process.argv.slice(2));
const want = (name) => only.size === 0 || only.has(name);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`);
};
const b = await M.launch();

async function jpeg(page, name, quality = 80) {
  const file = `${OUT}/${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality });
  const kb = Math.round(fs.statSync(file).size / 1024);
  check(`${name}.jpg under 400 KB`, kb < 400, `${kb} KB`);
}
const png = async (page) => (await page.screenshot({ type: 'png' })).toString('base64');

/** Two stills side by side, each under its label, as one JPEG (copied from shell-capture.mjs). */
async function pair(name, left, right, note = '') {
  const ctx = await b.newContext({ viewport: { width: 816, height: 896 + (note ? 52 : 0) }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const panel = ([label, data]) => `<figure><figcaption>${label}</figcaption><img src="data:image/png;base64,${data}"></figure>`;
  await page.setContent(`<!doctype html><style>
    body{margin:0;background:#0b0b0d;color:#f2f2f3;font:600 15px -apple-system,system-ui,sans-serif}
    main{display:flex;gap:12px;padding:12px}figure{margin:0}figcaption{height:28px;line-height:28px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:390px}
    img{width:390px;height:844px;display:block;border-radius:6px}p{margin:0 12px;color:#9a99a2;font-weight:500;line-height:1.35}
  </style><main>${panel(left)}${panel(right)}</main>${note ? `<p>${note}</p>` : ''}`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  await jpeg(page, name, 70);
  await ctx.close();
}

/** The dock's and the gym pill's strength (opacity down the tree) and whether the HUD says calm. */
const hud = (page) =>
  page.evaluate(() => {
    const strength = (el) => {
      if (!el) return null;
      let o = 1;
      for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
      return Math.round(o * 100) / 100;
    };
    return { dock: strength(document.querySelector('[data-dock-bar]')), gym: strength(document.querySelector('[data-control="gym"]')), calm: document.querySelector('[data-map-first-hud]')?.getAttribute('data-calm') };
  });
const hudBack = async (page, what) => {
  const h = await hud(page);
  check(`${what}: the dock and gym pill are back`, h.dock === 1 && h.gym === 1 && h.calm === 'true', JSON.stringify(h));
};
const wallLeft = (page) => page.evaluate(() => document.querySelector('[data-layer="base"] [data-walls] > [data-wall-id]').getBoundingClientRect().left);
const box = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }, sel);

async function atRest(url = '/', opts = {}) {
  const o = await M.open(b, BASE, url, { errors, ...opts });
  await M.mapReady(o.page);
  await sleep(1300); // the load-in has drawn
  return o;
}
/** Hold a zone count on the build until its card is up. */
async function holdCount(page) {
  const count = page.locator('[data-zone-count]').first();
  const wallId = await count.getAttribute('data-zone-count');
  const r = await count.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await sleep(600);
  await page.mouse.up();
  await page.waitForSelector(`[data-zone-card="${wallId}"]`);
  await sleep(450);
  return wallId;
}
/** Close in on the first zone (a tap on its count), then hold a mark with room around it and let go on Send. */
async function zoomIn(page) {
  const count = page.locator('[data-zone-count] [data-count-zone]').first();
  const r = await count.boundingBox();
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  await page.waitForSelector('[data-left-climb]', { timeout: 8000 });
  await sleep(1400);
}
async function flick(page) {
  const marks = await page.locator('[data-left-climb]').evaluateAll((els) =>
    els.flatMap((e) => {
      const r = e.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      return x > 150 && x < innerWidth - 150 && y > 160 && y < innerHeight - 260 && document.elementFromPoint(x, y)?.closest('[data-left-climb]') === e ? [{ x, y }] : [];
    }),
  );
  const m = marks[0];
  await page.mouse.move(m.x, m.y);
  await page.mouse.down();
  await sleep(500);
  const at = await page.locator('[data-petal="send"] [data-petal-label]').boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2, { steps: 6 });
  await sleep(200);
  await page.mouse.up();
}

try {
  if (want('rest')) {
    const { ctx, page } = await atRest();
    await hudBack(page, 'at rest');
    await jpeg(page, '00-rest');
    await ctx.close();
  }

  if (want('layers')) {
    const mock = await M.open(b, BASE, '/lab/halftone-map?v=r9&s=hold', { errors });
    await mock.page.waitForSelector('[role="menu"], [data-glass-menu], [data-menu]', { timeout: 10000 }).catch(() => {});
    await sleep(2500);
    const left = await png(mock.page);
    await mock.ctx.close();
    const { ctx, page } = await atRest();
    await page.locator('[data-control="layers"]').click();
    await page.waitForSelector('[data-layers-menu]');
    await sleep(700);
    const menu = await box(page, '[data-layers-menu]');
    check('Layers menu 272 px wide', menu?.[2] === 272, JSON.stringify(menu));
    const cut = await page.evaluate(() => [...document.querySelectorAll('[data-layers-menu] *')].filter((e) => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    check('no Layers label cut short', cut.length === 0, cut.join(', '));
    await pair('01-layers-vs-mockup', ['Mock-up: lab/halftone-map?v=r9&s=hold', left], ['Build: the Layers menu', await png(page)], 'The mock-up\'s menu width and rows (R7, round 9). Thermal has the fire icon, Friends tonight the group icon; details are a bare count so every label fits.');
    await ctx.close();
  }

  if (want('zone')) {
    // The mock-up's card: hold a zone name on the r9 map.
    const mock = await M.open(b, BASE, '/lab/halftone-map?v=r9', { errors });
    await mock.page.waitForSelector('[data-zone-hold]', { timeout: 15000 });
    await sleep(2200);
    const holdable = await mock.page.locator('[data-zone-hold]').evaluateAll((els) =>
      els.flatMap((e) => {
        const r = e.getBoundingClientRect();
        const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
        return x > 60 && x < innerWidth - 60 && y > 200 && y < innerHeight - 260 && document.elementFromPoint(x, y)?.closest('[data-zone-hold]') === e ? [{ x, y }] : [];
      }),
    );
    let left = null;
    if (holdable[0]) {
      await mock.page.mouse.move(holdable[0].x, holdable[0].y);
      await mock.page.mouse.down();
      await sleep(600);
      await mock.page.mouse.up();
      await mock.page.waitForSelector('[data-zone-card]', { timeout: 5000 }).catch(() => {});
      await sleep(500);
      left = await png(mock.page);
    }
    check('the mock-up\'s zone card opened', left !== null);
    await mock.ctx.close();

    const { ctx, page } = await atRest();
    const before = await page.evaluate(() => history.length);
    const wallId = await holdCount(page);
    check('the zone card has a history entry of its own', (await page.evaluate(() => history.length)) === before + 1);
    const card = await png(page);
    if (left) await pair('02-zone-card-vs-mockup', ['Mock-up: lab/halftone-map?v=r9, a held zone', left], ['Build: a held zone count', card]);
    const w0 = await wallLeft(page);
    await page.locator(`[data-zone-card="${wallId}"] button`).filter({ hasText: 'Show its climbs' }).click();
    await sleep(1900);
    check('"Show its climbs": the card closed', (await page.locator('[data-zone-card]').count()) === 0);
    check('"Show its climbs": the camera glided to the wall', Math.abs((await wallLeft(page)) - w0) > 40, `walls moved ${Math.round((await wallLeft(page)) - w0)} px`);
    check('"Show its climbs": Whole gym shows', (await page.locator('[data-control="back"]').count()) === 1);
    await hudBack(page, 'after "Show its climbs"');
    await pair('03-zone-card-glide', ['Build: the zone card', card], ['After "Show its climbs": on that wall', await png(page)], '"Show its climbs" closes the card and glides the camera to the wall; its climbs are drawn there. Back and Escape close the card.');
    // Back closes a card.
    await page.locator('[data-control="back"]').click();
    await sleep(1500);
    await holdCount(page);
    await page.goBack();
    await sleep(500);
    check('Back closes the zone card, and the address stays /', (await page.locator('[data-zone-card]').count()) === 0 && new URL(page.url()).pathname === '/');
    await ctx.close();
  }

  if (want('gym')) {
    const { ctx, page } = await atRest('/gym/sst');
    await page.waitForSelector('[data-sheet="gym"] [data-row^="wall-"]');
    await sleep(900);
    await page.locator('[data-sheet="gym"] [data-row^="wall-"]').nth(2).evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await sleep(500);
    const sheet = await png(page);
    const w0 = await wallLeft(page);
    await page.locator('[data-sheet="gym"] [data-row^="wall-"]').nth(2).click();
    await sleep(2000);
    check('a gym sheet wall row: the sheet closed and the address is /', (await page.locator('[data-sheet]').count()) === 0 && new URL(page.url()).pathname === '/');
    check('a gym sheet wall row: the camera glided', Math.abs((await wallLeft(page)) - w0) > 40, `walls moved ${Math.round((await wallLeft(page)) - w0)} px`);
    await hudBack(page, 'after a gym sheet wall row');
    await pair('04-gym-sheet-glide', ['Build: /gym/sst, the walls under Last reset', sheet], ['After a tap on a wall: the sheet closed, on that wall', await png(page)]);
    await ctx.close();
  }

  if (want('wall')) {
    const id = 'sst-w4492';
    const off = await M.open(b, BASE, `/?wall=${id}`, { errors, mapFirst: false });
    await M.mapReady(off.page);
    await sleep(1800);
    const left = await png(off.page);
    await off.ctx.close();
    const { ctx, page } = await atRest(`/?wall=${id}`);
    await sleep(1200);
    check('?wall: no wall sheet, the param is gone', (await page.locator('[data-wall-sheet]').count()) === 0 && !new URL(page.url()).searchParams.has('wall'));
    check('?wall: the camera is on the wall (Whole gym shows)', (await page.locator('[data-control="back"]').count()) === 1);
    await hudBack(page, 'after ?wall');
    await pair('05-wall-param', [`Switch off: /?wall=${id}, the old wall sheet`, left], [`Switch on: /?wall=${id} glides to the wall`, await png(page)]);
    await ctx.close();
  }

  if (want('flick')) {
    const { ctx, page } = await atRest();
    await zoomIn(page);
    const before = await png(page);
    const dock = await box(page, '[data-dock-bar]');
    await flick(page);
    await sleep(800);
    const bar = await box(page, '[data-log-bar]');
    const h = await hud(page);
    check('the bar is where the dock was (same bottom edge)', bar && dock && bar[1] + bar[3] === dock[1] + dock[3], `bar ${JSON.stringify(bar)}, dock ${JSON.stringify(dock)}`);
    check('the dock stepped away while the bar shows; the gym pill stays', h.dock === 0 && h.gym === 1, JSON.stringify(h));
    const shown = await png(page);
    await pair('06-flick-bar', ['Zoomed in: the dock', before], ['After a flick: the bar in the dock\'s place', shown], 'The dock fades and drops away, and the bar sits where it was, so it never covers it. Add details opens the climb at its rating (/climb/$id#rate).');
    await page.waitForSelector('[data-log-bar]', { state: 'detached', timeout: 16000 });
    await sleep(900);
    await hudBack(page, 'after the bar went');
    await pair('07-flick-dock-back', ['After a flick: the bar', shown], ['When the bar goes: the dock is back', await png(page)]);
    await ctx.close();
  }

  if (want('queue')) {
    const shots = {};
    for (const [key, logStatus, text] of [['waiting', 0, 'waiting to sync'], ['signin', 401, 'Sign in to sync'], ['refused', 400, 'not saved. Log it again.']]) {
      const { ctx, page } = await atRest('/', { logStatus });
      await zoomIn(page);
      await flick(page);
      await page.waitForSelector('[data-queue-pill]', { timeout: 15000 }).catch(() => {});
      await sleep(700);
      const t = await page.evaluate(() => document.querySelector('[data-queue-pill]')?.textContent ?? null);
      check(`queue pill (${key}) reads "${text}"`, !!t && t.includes(text), t ?? 'no pill');
      const [p, barBox] = [await box(page, '[data-queue-pill]'), await box(page, '[data-log-bar]')];
      if (p && barBox) check(`queue pill (${key}) is clear of the bar`, p[1] + p[3] <= barBox[1], `pill ${JSON.stringify(p)}, bar ${JSON.stringify(barBox)}`);
      shots[key] = await png(page);
      if (key === 'waiting') {
        await page.waitForSelector('[data-log-bar]', { state: 'detached', timeout: 16000 });
        await sleep(900);
        const [p2, d2] = [await box(page, '[data-queue-pill]'), await box(page, '[data-dock-bar]')];
        check('queue pill sits above the dock once the bar is gone', p2 && d2 && p2[1] + p2[3] <= d2[1], `pill ${JSON.stringify(p2)}, dock ${JSON.stringify(d2)}`);
        shots.later = await png(page);
      }
      await ctx.close();
    }
    await pair('08-queue-waiting-signin', ['No connection: "1 send waiting to sync"', shots.waiting], ['Signed out (401): "Sign in to sync"', shots.signin], 'A glass pill above the dock, only while there is something to say; with the bar up it rises above the bar.');
    await pair('09-queue-refused-later', ['A refused send (400): what to do, and Dismiss', shots.refused], ['Later, the bar gone: the pill above the dock', shots.later]);
  }

  if (want('routes')) {
    const shots = {};
    for (const u of ['/stack', '/settings/delete', '/feed?view=crew', '/feed?view=gym']) {
      const { ctx, page } = await M.open(b, BASE, u, { errors });
      await M.mapReady(page);
      await sleep(u === '/stack' ? 1500 : 1300);
      const sheet = await page.evaluate(() => document.querySelector('[data-sheet]')?.getAttribute('data-sheet') ?? null);
      const path = new URL(page.url()).pathname;
      const expected = u === '/stack' ? null : u.startsWith('/feed') ? 'feed' : 'settings';
      check(`${u}: ${expected ? `the ${expected} sheet over the map` : 'the bare map at /'}`, sheet === expected && (u !== '/stack' || path === '/'), `sheet ${sheet}, at ${path}`);
      shots[u] = await png(page);
      await ctx.close();
    }
    await pair('10-routes-stack-settings', ['/stack: the map (Divisions are parked)', shots['/stack']], ['/settings/delete: the Settings sheet', shots['/settings/delete']]);
    await pair('11-routes-feed', ['/feed?view=crew: the Feed sheet', shots['/feed?view=crew']], ['/feed?view=gym: the Feed sheet', shots['/feed?view=gym']]);
  }

  if (want('when')) {
    const shots = {};
    for (const on of [false, true]) {
      const { ctx, page } = await M.open(b, BASE, `/lab/preview/w2-shell2?mapfirst=${on ? 1 : 0}`, { errors, mapFirst: on });
      await page.waitForSelector('[data-tick]');
      await page.locator('[data-tick]').click();
      await page.waitForSelector('[data-log-when="today"]');
      await sleep(700);
      const glass = await page.evaluate(() => document.querySelector('[data-log-when="today"]')?.className.includes('vekt-glass') ?? false);
      check(`log-when picker, switch ${on ? 'on: kit glass pills' : 'off: the old pills'}`, glass === on);
      // The date chip: one row with Today and Yesterday, and a tap anywhere on it lands on the (transparent) date input.
      const chip = await page.evaluate(() => {
        const input = document.querySelector('[data-log-when="pick"]');
        const r = input.parentElement.getBoundingClientRect();
        const today = document.querySelector('[data-log-when="today"]').getBoundingClientRect();
        return { w: Math.round(r.width), sameRow: Math.abs(r.top - today.top) < 2, hit: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === input && document.elementFromPoint(r.left + 8, r.top + r.height / 2) === input };
      });
      check(`log-when picker, switch ${on ? 'on' : 'off'}: the date chip sits beside Today and taps open the date input`, chip.sameRow && chip.hit && chip.w < 160, JSON.stringify(chip));
      shots[on ? 'on' : 'off'] = await png(page);
      await ctx.close();
    }
    await pair('12-when-picker-spray', ['Switch off: the spray log sheet as before', shots.off], ['Switch on: Today / Yesterday / date on the kit', shots.on], 'The real spray SendBar and log sheet (lab/preview/w2-shell2.tsx, a made-up problem): the shared picker (log/LogWhenPicker.tsx).');
  }

  if (want('back')) {
    const { ctx, page } = await atRest();
    await page.locator('[data-control="you"]').click();
    await page.waitForSelector('[data-sheet="you"]');
    await sleep(900);
    await page.keyboard.press('Escape');
    await sleep(1000);
    check('a sheet closed: no sheet, the address is /', (await page.locator('[data-sheet]').count()) === 0 && new URL(page.url()).pathname === '/');
    await hudBack(page, 'after a sheet closed');
    const sheetClosed = await png(page);
    await ctx.close();

    const t = await atRest('/', { touch: true });
    const cdp = await t.ctx.newCDPSession(t.page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) });
    await touch('touchStart', [[160, 420], [230, 420]]);
    for (let i = 1; i <= 12; i++) {
      await touch('touchMove', [[160 - i * 6, 420 - i * 3], [230 + i * 6, 420 + i * 3]]);
      await sleep(16);
    }
    const mid = await hud(t.page);
    check('mid-pinch: the dock and gym pill step away', mid.dock === 0 && mid.gym === 0 && mid.calm === 'false', JSON.stringify(mid));
    await touch('touchEnd', []);
    await sleep(1200);
    await hudBack(t.page, 'after a pinch ended');
    await pair('13-dock-back-sheet-pinch', ['After a sheet closed (You, then Escape)', sheetClosed], ['After a two-finger pinch ended', await png(t.page)], 'The dock and gym pill come back after a sheet closes, a flick ends (07) and a pinch ends; with no touch for 1.5 s they come back even if the camera missed a lift.');
    await t.ctx.close();
  }

  if (want('off')) {
    // Switch off, as before: the old map and tab bar, and the old bar after a hold on a grade chip (game-off gym, as in petal-log.spec).
    const { ctx, page } = await atRest('/', { mapFirst: false, game: false });
    check('switch off: the tab bar, no glass dock', (await page.locator('nav[aria-label="Main"]').count()) === 1 && (await page.locator('[data-dock-bar]').count()) === 0);
    const rest = await png(page);
    await page.locator('[data-zone-label]').first().click();
    await page.waitForSelector('[data-left-climb]');
    await sleep(1200);
    const chips = await page.locator('[data-left-climb] rect').evaluateAll((els) =>
      els.flatMap((e) => {
        const r = e.getBoundingClientRect();
        const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
        return x > 190 && x < innerWidth - 190 && y > 170 && y < innerHeight - 220 ? [{ x, y }] : [];
      }),
    );
    let bar = null;
    if (chips[0]) {
      await page.mouse.move(chips[0].x, chips[0].y);
      await page.mouse.down();
      await sleep(450);
      const at = await page.locator('[data-petal="send"] [data-petal-label]').boundingBox();
      await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2, { steps: 6 });
      await sleep(200);
      await page.mouse.up();
      await page.waitForSelector('[data-log-bar]', { timeout: 5000 }).catch(() => {});
      await sleep(600);
      const glass = await page.evaluate(() => document.querySelector('[data-log-undo]')?.className.includes('vekt-glass') ?? null);
      check('switch off: the bar\'s Undo is the old button', glass === false, String(glass));
      bar = await png(page);
    }
    check('switch off: a chip with room for the menu', bar !== null);
    if (bar) await pair('14-switch-off', ['Switch off: the map as before', rest], ['Switch off: the bar after a hold, as before', bar]);
    await ctx.close();
  }
} finally {
  await b.close();
  console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
  console.log(failed ? `${failed} check(s) failed` : 'every check passed');
}
