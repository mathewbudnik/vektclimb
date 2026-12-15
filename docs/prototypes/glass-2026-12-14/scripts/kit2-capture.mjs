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
};

try {
  for (const [name, run] of Object.entries(runs)) if (!want.length || want.includes(name)) await run();
} finally {
  await browser.close();
  console.log(checks.join('\n'));
  console.log(errors.length ? `console errors (${errors.length}):\n${[...new Set(errors)].join('\n')}` : 'no console errors');
}
