// Stills and checks for the kit2 agent (glass swarm wave 2): the half-height sheet whose content is all reachable
// (item 1), the gym menu's checkable rows (item 2), and the kit preview (item 6). 390x844 at DPR 2, GPU raster, signed
// in, the API mocked (kit2-mock.mjs). Touch drags are real touch events (CDP Input.dispatchTouchEvent), so the browser's
// own scrolling and touch-action apply; wheels are real wheel events. Each check prints ok or FAIL.
//   node kit2-capture.mjs [half] [menu] [kit]     needs vite on PORT (5407); JPEGs go to w2-kit2/, raw PNGs to $SCRATCH
import fs from 'node:fs';
import { CLIMB, ROOT, jpeg, launch, sleep } from './kit2-mock.mjs';

const OUT = `${ROOT}/docs/prototypes/glass-2026-12-14/w2-kit2`;
const SCRATCH = process.env.SCRATCH ?? '/private/tmp/claude-501/s/093841890009/scratchpad/kit2-shots';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(SCRATCH, { recursive: true });
const want = process.argv.slice(2);
const checks = [];
const check = (name, ok, got) => checks.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${got === undefined ? '' : ` (${got})`}`);
const { browser, open, errors } = await launch();

/**
 * One finger from (x, y0) to (x, y1) in `steps` moves 16 ms apart; `hold` ms still before lifting (0 = a fling). The
 * events carry those times (CDP's own dispatch takes about 50 ms a move here, far slower than a phone's 60 Hz).
 */
async function touchDrag(page, x, y0, y1, { steps = 16, hold = 160 } = {}) {
  const cdp = await page.context().newCDPSession(page);
  const at = (y) => [{ x, y, id: 1 }];
  const t0 = Date.now() / 1000;
  const send = (type, touchPoints, ms) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: t0 + ms / 1000 });
  await send('touchStart', at(y0), 0);
  for (let i = 1; i <= steps; i++) await send('touchMove', at(y0 + ((y1 - y0) * i) / steps), i * 16);
  if (hold) await sleep(hold);
  await send('touchEnd', [], steps * 16 + (hold || 8));
  await cdp.detach();
}
/** The sheet's height, its content's scroll, and where its last row sits. */
const state = (page, name) =>
  page.evaluate((name) => {
    const s = document.querySelector(`[data-sheet="${name}"]`);
    const body = s?.querySelector('[data-sheet-body]');
    const rows = s ? [...s.querySelectorAll('[data-sheet-body] button, [data-sheet-body] a')].filter((r) => r.getBoundingClientRect().height > 0) : [];
    const last = rows[rows.length - 1];
    const r = last?.getBoundingClientRect();
    return {
      detent: s?.getAttribute('data-detent') ?? null,
      top: s ? Math.round(s.getBoundingClientRect().top) : null,
      scroll: body ? Math.round(body.scrollTop) : null,
      room: body ? body.scrollHeight - body.clientHeight : null,
      last: last ? (last.textContent ?? '').trim().slice(0, 40) : null,
      lastShown: r ? r.top >= 0 && r.bottom <= innerHeight : false,
      path: location.pathname,
    };
  }, name);
const settled = () => sleep(900);

/** Opens Settings (it opens at full) and drags its grabber 120 px down to half, as mapfirst-shell.spec.ts does. */
async function settingsAtHalf(touch) {
  const { ctx, page } = await open('/settings', { touch });
  await page.waitForSelector('[data-sheet="settings"]', { timeout: 20000 });
  await settled();
  const h = await page.locator('[data-sheet="settings"] [data-sheet-handle]').boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + 8);
  await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2, h.y + 8 + 120, { steps: 8 });
  await page.mouse.up();
  await settled();
  return { ctx, page };
}
/** One wheel swipe: `n` events of `dy` px, 16 ms apart, with the pointer over the sheet's content. */
async function swipe(page, name, n, dy) {
  const box = await page.locator(`[data-sheet="${name}"] [data-sheet-body]`).boundingBox();
  await page.mouse.move(box.x + box.width / 2, Math.min(box.y + 80, 800));
  for (let i = 0; i < n; i++) {
    await page.mouse.wheel(0, dy);
    await sleep(16);
  }
}

const runs = {
  // Item 1: a long sheet (Settings) at half, then one upward scroll, by touch and by wheel; and the other gestures.
  half: async () => {
    {
      const { ctx, page } = await settingsAtHalf(true);
      const a = await state(page, 'settings');
      check('Settings at half after a 120 px grabber drag (the grabber is unchanged), its last row below the screen', a.detent === 'half' && !a.lastShown, JSON.stringify(a));
      await page.screenshot({ path: `${SCRATCH}/settings-half.png` });
      // One flick up on the content: the sheet rises to full, the rest of the drag and the flick scroll the content.
      await touchDrag(page, 195, 800, 300, { steps: 12, hold: 0 });
      await sleep(2200);
      const b = await state(page, 'settings');
      check('touch: one flick up from half reaches full and the content coasts on to its last row', b.detent === 'full' && b.lastShown, JSON.stringify(b));
      await page.screenshot({ path: `${SCRATCH}/settings-flick.png` });
      // At full the content scrolls by touch as usual: a pull down while it is scrolled is a scroll, not the sheet.
      await touchDrag(page, 195, 300, 500);
      await settled();
      const c = await state(page, 'settings');
      check('touch: at full with the content scrolled, a pull down scrolls the content back, the sheet stays at full', c.detent === 'full' && c.scroll < b.scroll, JSON.stringify(c));
      await ctx.close();
    }
    {
      const { ctx, page } = await settingsAtHalf(false);
      await swipe(page, 'settings', 50, 40);
      await settled();
      const a = await state(page, 'settings');
      check('wheel: one long swipe at half raises the sheet to full, then runs down the content to its last row', a.detent === 'full' && a.lastShown, JSON.stringify(a));
      await page.screenshot({ path: `${SCRATCH}/settings-wheel.png` });
      // A fling back toward the top from the bottom: the content stops at its top, the sheet stays at full.
      await swipe(page, 'settings', 60, -40);
      await settled();
      const b = await state(page, 'settings');
      check('wheel: a swipe back up from the bottom stops at the content top; the sheet stays at full', b.detent === 'full' && b.scroll === 0, JSON.stringify(b));
      await sleep(400);
      await swipe(page, 'settings', 3, -40);
      await settled();
      const c = await state(page, 'settings');
      check('wheel: the next swipe toward the top, from the top, shrinks it to half', c.detent === 'half', JSON.stringify(c));
      await sleep(400);
      await swipe(page, 'settings', 3, -40);
      await settled();
      await sleep(400);
      await swipe(page, 'settings', 3, -40);
      await settled();
      const d = await state(page, 'settings');
      check('wheel: more swipes toward the top stop at small; a wheel never closes the sheet', d.detent === 'small' && d.path === '/settings', JSON.stringify(d));
      await ctx.close();
    }
    // The climb sheet (opens at half): a drag up, a pull down at the top to half, a longer pull closes it.
    {
      const { ctx, page } = await open(`/climb/${CLIMB.id}`, { touch: true });
      await page.waitForSelector('[data-sheet="climb"] [data-row="other-climbs"]', { timeout: 20000 });
      await settled();
      await touchDrag(page, 195, 700, 300);
      await settled();
      const a = await state(page, 'climb');
      check('touch: a drag up on the climb sheet content at half lands at full', a.detent === 'full', JSON.stringify(a));
      await touchDrag(page, 195, 300, 620);
      await settled();
      const b = await state(page, 'climb');
      check('touch: a pull down at full with the content at its top lands at half', b.detent === 'half', JSON.stringify(b));
      await touchDrag(page, 195, 520, 840, { steps: 10, hold: 0 });
      await settled();
      const c = await state(page, 'climb');
      check('touch: a pull down from half past the smallest height closes the sheet (back to the map)', c.detent === null && c.path === '/', JSON.stringify(c));
      await ctx.close();
    }
    // A tap on a row at half is still a tap (the drag never started).
    {
      const { ctx, page } = await open(`/climb/${CLIMB.id}`, { touch: true });
      await page.waitForSelector('[data-sheet="climb"] [data-row="comments"]', { timeout: 20000 });
      await settled();
      const row = await page.locator('[data-sheet="climb"] [data-row="comments"]').boundingBox();
      const cdp = await page.context().newCDPSession(page);
      const p = (dy) => [{ x: row.x + 60, y: row.y + row.height / 2 + dy, id: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p(0) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: p(2) });
      await sleep(40);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await settled();
      const a = await page.locator('[data-sheet="climb"] [data-climb-comments]').count();
      const st = await state(page, 'climb');
      check('touch: a tap with a 2 px wobble on the Comments row at half opens Comments, and the sheet did not move down', a === 1 && st.detent !== 'small', `${JSON.stringify(st)} comments=${a}`);
      await ctx.close();
    }
  },

  // Item 1 on a wide screen (1280x800): the sheet is a 400 px left panel that still moves with its heights, so the
  // wheel does there what it does on a phone, and never closes it.
  wide: async () => {
    const { ctx, page } = await open(`/climb/${CLIMB.id}`, { wide: true });
    await page.waitForSelector('[data-sheet="climb"] [data-row="other-climbs"]', { timeout: 20000 });
    await settled();
    const rect = () => page.$eval('[data-sheet="climb"]', (s) => { const r = s.getBoundingClientRect(); return { detent: s.getAttribute('data-detent'), top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width) }; });
    const a = await rect();
    check('wide: the climb sheet opens at half as a 400 px left panel', a.detent === 'half' && a.width === 400 && a.left === 16, JSON.stringify(a));
    await page.screenshot({ path: `${SCRATCH}/wide-half.png` });
    await swipe(page, 'climb', 4, 40);
    await settled();
    const b = await rect();
    check('wide: a wheel down on its content at half raises the panel to full (it moves up), and nothing closes', b.detent === 'full' && b.top < a.top && (await page.evaluate(() => location.pathname)) === `/climb/${CLIMB.id}`, JSON.stringify(b));
    await page.screenshot({ path: `${SCRATCH}/wide-full.png` });
    await sleep(400);
    await swipe(page, 'climb', 3, -40);
    await settled();
    const c = await rect();
    check('wide: a wheel up with its content at the top lowers it to half again', c.detent === 'half' && c.top === a.top, JSON.stringify(c));
    await ctx.close();
  },

  // Item 2: the map-first gym menu's gyms are menuitemradio rows, the current gym checked; About this gym an action.
  menu: async () => {
    const { ctx, page } = await open('/');
    await page.waitForSelector('[data-control="gym"]', { timeout: 20000 });
    await settled();
    await page.locator('[data-control="gym"]').click();
    await page.waitForSelector('[data-gym-menu]');
    await settled();
    const rows = await page.$$eval('[data-gym-menu] [data-menu-row]', (els) =>
      els.map((e) => ({ id: e.getAttribute('data-menu-row'), role: e.getAttribute('role'), checked: e.getAttribute('aria-checked'), text: (e.textContent ?? '').trim(), focused: e === document.activeElement })),
    );
    const gyms = rows.filter((r) => r.role === 'menuitemradio');
    const sst = gyms.find((r) => /Silver Street/.test(r.text));
    check('gym menu: every gym is a menuitemradio, Silver Street (the current gym) checked and focused, the rest unchecked', gyms.length >= 2 && sst?.checked === 'true' && sst.focused && gyms.filter((r) => r !== sst).every((r) => r.checked === 'false'), JSON.stringify(gyms));
    const about = rows.find((r) => /About this gym/.test(r.text));
    check('gym menu: About this gym is a plain menuitem (no aria-checked)', about?.role === 'menuitem' && about.checked === null, JSON.stringify(about));
    const group = await page.$eval('[data-gym-menu] [role="menu"]', (e) => e.getAttribute('aria-label'));
    check('gym menu: the rows sit in a role=menu', Boolean(group), group);
    await jpeg(page, `${OUT}/item2-gym-menu.jpg`);
    await ctx.close();
  },

  // Item 6: the kit preview, every piece; the avatar's fill measured against R7's #2E2E35 and feed's #3C3C43.
  kit: async () => {
    const pixel = async (page, sel, at = 'centre-left') => {
      const box = await page.locator(sel).first().boundingBox();
      // A point inside the chip clear of its letter: 4 px in from the left edge, half way down.
      const x = Math.round(at === 'centre-left' ? box.x + 4 : box.x + box.width / 2);
      const y = Math.round(box.y + box.height / 2);
      const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
      const sharp = (await import('node:module')).createRequire(`${ROOT}/package.json`)('sharp');
      const { data } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
      return [data[0], data[1], data[2]];
    };
    // OKLab distance of two sRGB colours; under 0.02 is below a just-noticeable difference.
    const oklab = (c) => {
      const [r, g, b] = c.map((u) => ((u /= 255) <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4));
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
      const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
      const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
    };
    const dE = (a, b) => Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]));
    const near = (a, b) => dE(a, b) < 0.02;
    {
      const { ctx, page } = await open('/lab/preview/kit', { mapFirst: false });
      await page.waitForSelector('[data-sheet="kit"]', { timeout: 20000 });
      await page.evaluate(() => document.fonts.ready);
      await sleep(1400);
      await page.screenshot({ path: `${SCRATCH}/kit-half.png` });
      const s = await page.evaluate(() => {
        const cs = (sel) => getComputedStyle(document.querySelector(sel));
        const chip = document.querySelector('[data-sheet="kit"] h2 [data-grade-chip]');
        return {
          detent: document.querySelector('[data-sheet="kit"]').getAttribute('data-detent'),
          titleWeight: cs('[data-sheet="kit"] h2.type-title').fontWeight,
          numberWeight: cs('.type-number').fontWeight,
          headerChip: chip && { h: chip.getBoundingClientRect().height, r: getComputedStyle(chip).borderTopLeftRadius, size: getComputedStyle(chip).fontSize, weight: getComputedStyle(chip).fontWeight },
          glassButtons: document.querySelectorAll('[data-kit-button]').length,
        };
      });
      check('kit at half: titles and big numbers at 800, the header grade chip is 26 px, radius 9, 14 px at 600 (the climb sheet header chip)', s.detent === 'half' && s.titleWeight === '800' && s.numberWeight === '800' && s.headerChip?.h === 26 && s.headerChip.r === '9px' && s.headerChip.size === '14px' && s.headerChip.weight === '600', JSON.stringify(s));
      check('kit: both glass buttons (round and capsule) are on the page', s.glassButtons === 2, s.glassButtons);
      // The menu out of More: a choice (menuitemradio, checked) and an action.
      await page.locator('[data-sheet="kit"] [data-control="more"]').click();
      await page.waitForSelector('[data-kit-menu]');
      await settled();
      const m = await page.$$eval('[data-kit-menu] [data-menu-row]', (els) => els.map((e) => `${e.getAttribute('data-menu-row')}:${e.getAttribute('role')}:${e.getAttribute('aria-checked')}`));
      check('kit menu: the sort rows are menuitemradio (Newest checked), Share a menuitem', m.join(' ') === 'newest:menuitemradio:true hardest:menuitemradio:false share:menuitem:null', m.join(' '));
      await page.screenshot({ path: `${SCRATCH}/kit-menu.png` });
      await page.locator('[data-kit-menu] [data-menu-row="hardest"]').click();
      await settled();
      await page.locator('[data-sheet="kit"] [data-control="more"]').click();
      await page.waitForSelector('[data-kit-menu]');
      await settled();
      const m2 = await page.$$eval('[data-kit-menu] [data-menu-row][aria-checked="true"]', (els) => els.map((e) => e.getAttribute('data-menu-row')));
      check('kit menu: picking Hardest first moves the check', m2.join() === 'hardest', m2.join());
      await page.keyboard.press('Escape');
      await settled();
      await ctx.close();
    }
    {
      const { ctx, page } = await open('/lab/preview/kit?d=full', { mapFirst: false });
      await page.waitForSelector('[data-sheet="kit"]', { timeout: 20000 });
      await page.evaluate(() => document.fonts.ready);
      await sleep(1400);
      await page.screenshot({ path: `${SCRATCH}/kit-full.png` });
      // Scroll the content to the chips and avatars.
      await page.locator('[data-kit-grades="lg"]').evaluate((e) => e.scrollIntoView({ block: 'start' }));
      await page.locator('[data-sheet="kit"] [data-sheet-body]').evaluate((b) => (b.scrollTop -= 40));
      await sleep(400);
      await page.screenshot({ path: `${SCRATCH}/kit-pieces.png` });
      const lgOnSheet = await pixel(page, '[data-kit-avatars] [data-avatar="lg"]');
      const mdInGroup = await pixel(page, '[data-row="person"] [data-avatar="md"]');
      const sheet = await page.evaluate(() => {
        const r = document.querySelector('[data-kit-avatars]').getBoundingClientRect();
        return { x: Math.round(r.right - 20), y: Math.round(r.top + r.height / 2) };
      });
      const sheetPx = await (async () => {
        const png = await page.screenshot({ clip: { x: sheet.x, y: sheet.y, width: 1, height: 1 } });
        const sharp = (await import('node:module')).createRequire(`${ROOT}/package.json`)('sharp');
        const data = await sharp(png).raw().toBuffer();
        return [data[0], data[1], data[2]];
      })();
      const groupPx = await (async () => {
        const r = await page.locator('[data-row="person"]').boundingBox();
        const png = await page.screenshot({ clip: { x: Math.round(r.x + r.width * 0.75), y: Math.round(r.y + 5), width: 1, height: 1 } });
        const sharp = (await import('node:module')).createRequire(`${ROOT}/package.json`)('sharp');
        const data = await sharp(png).raw().toBuffer();
        return [data[0], data[1], data[2]];
      })();
      const f = (n) => n.toFixed(4);
      check('avatar lg on the sheet matches R7’s #2E2E35 (OKLab dE < 0.02, below a just-noticeable difference)', near(lgOnSheet, [46, 46, 53]), `chip ${lgOnSheet} dE ${f(dE(lgOnSheet, [46, 46, 53]))}; sheet ${sheetPx}`);
      check('avatar md in a row group matches feed’s #3C3C43 (dE < 0.02); a solid #2E2E35 there would nearly vanish into the group', near(mdInGroup, [60, 60, 67]), `chip ${mdInGroup} dE ${f(dE(mdInGroup, [60, 60, 67]))}; group ${groupPx}: chip vs group dE ${f(dE(mdInGroup, groupPx))}, #2E2E35 vs group dE ${f(dE([46, 46, 53], groupPx))}`);
      const chips = await page.$$eval('[data-kit-grades] [data-grade-chip]', (els) => els.map((e) => `${e.getAttribute('data-grade-chip')}:${Math.round(e.getBoundingClientRect().height)}`));
      check('grade chips: seven in each of lg 26, md 24, sm 22', chips.length === 21 && chips.slice(0, 7).every((c) => c.endsWith(':26')) && chips.slice(7, 14).every((c) => c.endsWith(':24')) && chips.slice(14).every((c) => c.endsWith(':22')), chips.join(' '));
      const named = await page.$$eval('[data-kit-grades="sm"] .sr-only', (els) => els.map((e) => e.textContent));
      check('sm chips are named for screen readers (six colours, the quiet chip says nothing)', named.length === 6, named.join(''));
      const photo = await page.$eval('[data-kit-avatars] [data-avatar="lg"] img', (img) => img.complete && img.naturalWidth > 0).catch(() => false);
      check('the photo avatar loads its photo', photo, photo);
      await page.locator('[data-sheet="kit"] [data-sheet-body]').evaluate((b) => (b.scrollTop = b.scrollHeight));
      await sleep(400);
      await page.screenshot({ path: `${SCRATCH}/kit-bottom.png` });
      // Open a page: it comes in on the page spring, Back takes it out.
      await page.locator('[data-sheet="kit"] [data-sheet-body]').evaluate((b) => (b.scrollTop = 0));
      await sleep(300);
      await page.locator('[data-row="push"]').click();
      const midX = await (async () => {
        await sleep(40);
        return page.$eval('[data-kit-page]', (e) => `${e.getAttribute('data-kit-page')}:${getComputedStyle(e).transform}`);
      })();
      await settled();
      const pushed = await page.$eval('[data-kit-page]', (e) => `${e.getAttribute('data-kit-page')}:${getComputedStyle(e).transform}`);
      await page.screenshot({ path: `${SCRATCH}/kit-pushed.png` });
      check('Open a page pushes the page, which settles at x 0', pushed === 'pushed:none' || pushed === 'pushed:matrix(1, 0, 0, 1, 0, 0)', `mid ${midX}, settled ${pushed}`);
      await page.locator('[data-sheet="kit"] [data-control="back"]').click();
      await settled();
      const back = await page.$eval('[data-kit-page]', (e) => e.getAttribute('data-kit-page'));
      check('Back brings the main page back', back === 'main', back);
      await ctx.close();
    }
  },
};

try {
  for (const [name, run] of Object.entries(runs)) if (!want.length || want.includes(name)) await run();
} finally {
  await browser.close();
  console.log(checks.join('\n'));
  console.log(errors.length ? `console errors (${errors.length}):\n${[...new Set(errors)].join('\n')}` : 'no console errors');
}
