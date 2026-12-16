import { expect, test, type CDPSession, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForMapReady } from './ready';

// The map must never keep a finger it no longer hears (the freeze the integrated glass build showed, 2026-12-15): once a
// touch's lift was missed, the map-first HUD stayed hidden for good and every one-finger pan pinched about the lost finger.
// A lift is missed when the element a finger went down on (a climb mark's touch span) is removed under it: the lift then
// goes to what is under the point (a sheet that came up over the map), to the removed element itself, or, as far as the map
// can tell, nowhere. Each test misses one lift that way, then pans one finger with the browser's own touch input: the map
// must settle (the HUD comes back) and move exactly as a pan before the missed lift did.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const ME = { id: 'u1', displayName: 'Moss Back', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };

test.skip(({ viewport }) => (viewport?.width ?? 0) >= 640, 'a phone map');

async function serve(page: Page) {
  const logs: string[] = [];
  await page.addInitScript(() => {
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
    // The synthetic touches below are not active pointers, so capturing one throws; the browser's own touches still capture.
    const capture = Element.prototype.setPointerCapture;
    Element.prototype.setPointerCapture = function (id: number) {
      try {
        capture.call(this, id);
      } catch {
        // not an active pointer
      }
    };
  });
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/me?gym=*', (r) => json(r, ME));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.route('**/api/log', (r) => {
    logs.push(r.request().url());
    return json(r, { accepted: [], rejected: [], tier: { tier: 'BASE', provisional: true } });
  });
  return logs;
}

type P = { x: number; y: number };
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', pts: P[]) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: p.x, y: p.y, id })) });

const wallBox = (page: Page) => page.locator('[data-layer="base"] [data-walls] > [data-wall-id]').first().evaluate((g) => { const b = g.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width }; });
const hud = (page: Page) => page.evaluate(() => ({ calm: document.querySelector('[data-map-first-hud]')?.getAttribute('data-calm'), dock: getComputedStyle(document.querySelector('[data-dock-bar]')!).opacity }));

/** A point on bare floor (nothing to tap or hold under it) near `near`. */
const floorNear = (page: Page, near: P) =>
  page.evaluate(({ x, y }) => {
    for (let r = 0; r < 200; r += 8)
      for (let a = 0; a < 16; a++) {
        const p = { x: Math.round(x + r * Math.cos((a * Math.PI) / 8)), y: Math.round(y + r * Math.sin((a * Math.PI) / 8)) };
        const el = document.elementFromPoint(p.x, p.y);
        if (el?.closest('[data-map-viewport]') && !el.closest('[data-chip-wall], [data-zoom-wall], [data-zoom-structure], [data-wall-id], [data-row-count]')) return p;
      }
    return null;
  }, near);

/** A slow one-finger pan with the browser's own touch input (too slow to fling): the walls should move by it exactly. */
async function pan(page: Page, cdp: CDPSession, from: P) {
  const before = await wallBox(page);
  await touch(cdp, 'touchStart', [from]);
  for (let i = 1; i <= 12; i++) {
    await touch(cdp, 'touchMove', [{ x: from.x + 3 * i, y: from.y }]);
    await page.waitForTimeout(30);
  }
  // The finger rests before it lifts, so the map does not glide on (a release while moving carries its speed, and these
  // pans compare distances to the px).
  await page.waitForTimeout(80);
  await touch(cdp, 'touchEnd', []);
  await page.waitForTimeout(700);
  const after = await wallBox(page);
  return { dx: Math.round(after.x - before.x), dy: Math.round(after.y - before.y), scale: +(after.w / before.w).toFixed(3) };
}
type Moved = Awaited<ReturnType<typeof pan>>;
/** The same move as the control pan, to a px: one finger, no zoom. */
const same = (got: Moved, control: Moved) => {
  expect(got.scale, JSON.stringify({ got, control })).toBe(1);
  expect(Math.abs(got.dx - control.dx), JSON.stringify({ got, control })).toBeLessThanOrEqual(1);
  expect(Math.abs(got.dy - control.dy), JSON.stringify({ got, control })).toBeLessThanOrEqual(1);
};

/** The map-first map, closed in on Hummingbird so its climb marks are up; the control pan's result and where pans start. */
async function open(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await page.goto('/?mapfirst=1');
  await waitForMapReady(page);
  await page.locator('[data-zoom-structure="Hummingbird"]').click();
  await page.waitForTimeout(900);
  const vp = (await page.locator('[data-map-viewport]').boundingBox())!;
  await page.mouse.move(vp.x + vp.width / 2, vp.y + vp.height / 2);
  for (let i = 0; i < 2; i++) await page.mouse.wheel(0, -300);
  await expect(page.locator('[data-chip-hit]').first()).toBeAttached();
  await page.waitForTimeout(1200);
  const start = (await floorNear(page, { x: 150, y: 330 }))!;
  expect(start).not.toBeNull();
  const control = await pan(page, cdp, start);
  expect(Math.abs(control.dx)).toBeGreaterThan(20);
  expect(control.scale).toBe(1);
  await expect.poll(() => hud(page)).toEqual({ calm: 'true', dock: '1' });
  return { cdp, start, control };
}

/** The lowest climb mark's touch span on the screen, clear of the top bar and the dock (marked data-held): its middle. */
const markPoint = (page: Page) =>
  page.evaluate(() => {
    const spans = [...document.querySelectorAll('[data-chip-hit]')].map((s) => { const r = s.getBoundingClientRect(); return { s, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const m = spans.filter((p) => p.y > 120 && p.y < innerHeight - 140 && p.x > 30 && p.x < innerWidth - 30 && document.elementFromPoint(p.x, p.y) === p.s).sort((a, b) => b.y - a.y)[0];
    if (!m) return null;
    m.s.setAttribute('data-held', '');
    return { x: m.x, y: m.y };
  });

/** A synthetic touch down on that span; returns where it went down. */
async function downOnMark(page: Page, pointerId: number) {
  const at = await markPoint(page);
  if (at)
    await page.evaluate(({ pointerId, at }) => {
      document.querySelector('[data-held]')!.dispatchEvent(new PointerEvent('pointerdown', { pointerId, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, composed: true, clientX: at.x, clientY: at.y, button: 0, buttons: 1 }));
    }, { pointerId, at });
  return at;
}

/** The span goes (a re-render), and a sheet-sized cover, off the map and over everything on it (the petal menu's veil
 *  included), comes up over the screen from just above the finger. */
const removeAndCover = (page: Page, at: P) =>
  page.evaluate((y) => {
    const cover = document.createElement('div');
    cover.setAttribute('data-test-cover', '');
    Object.assign(cover.style, { position: 'fixed', left: '0', right: '0', top: `${Math.round(y - 30)}px`, bottom: '0', zIndex: '2147483647' });
    document.body.append(cover);
    const span = document.querySelector('[data-held]')!;
    (window as unknown as { held: Element }).held = span;
    span.remove();
  }, at.y);

const lift = (page: Page, to: 'removed' | 'under', type: 'pointerup' | 'pointercancel', id: number, at: P) =>
  page.evaluate(({ to, type, id, at }) => {
    const el = to === 'removed' ? (window as unknown as { held: Element }).held : document.elementFromPoint(at.x, at.y)!;
    el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, composed: true, clientX: at.x, clientY: at.y, button: 0, buttons: 0 }));
    document.querySelector('[data-test-cover]')?.remove();
  }, { to, type, id, at });

for (const to of ['under', 'removed'] as const) {
  test(`a lift sent ${to === 'under' ? 'to a sheet over the point' : 'to the removed mark'} still ends that finger`, async ({ page }) => {
    await serve(page);
    const { cdp, start, control } = await open(page);
    const at = (await downOnMark(page, 901))!;
    expect(at).not.toBeNull();
    await page.waitForTimeout(60);
    await removeAndCover(page, at);
    await page.waitForTimeout(60);
    await lift(page, to, 'pointerup', 901, at);
    // The next pan is one finger, as it was before: the same move, no zoom, and the map settles.
    same(await pan(page, cdp, start), control);
    await expect.poll(() => hud(page), { timeout: 3000 }).toEqual({ calm: 'true', dock: '1' });
  });
}

test("a real touch on a mark: the mark goes, a sheet comes up over it, the lift lands on the sheet and the map lets go", async ({ page }) => {
  await serve(page);
  const { cdp, start, control } = await open(page);
  const at = (await markPoint(page))!;
  expect(at).not.toBeNull();
  // The browser's own touch, so its own lift: Chromium sends it to what is over the point once the span is gone.
  await touch(cdp, 'touchStart', [at]);
  await page.waitForTimeout(80);
  await removeAndCover(page, at);
  await page.waitForTimeout(60);
  await touch(cdp, 'touchEnd', []);
  await page.evaluate(() => document.querySelector('[data-test-cover]')?.remove());
  same(await pan(page, cdp, start), control);
  await expect.poll(() => hud(page), { timeout: 3000 }).toEqual({ calm: 'true', dock: '1' });
});

/**
 * A mouse drag, so no new touch goes down (a new first touch lets go of every older touch, which would hide a lift the map
 * never heard; a mouse is another kind of pointer and lets go of none): it must pan as one pointer. A touch the map still
 * thinks is down makes it a two-pointer pinch about that touch.
 */
async function mousePanIsOnePointer(page: Page, from: P) {
  const before = await wallBox(page);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(from.x + 3 * i, from.y);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(80);
  await page.mouse.up();
  await page.waitForTimeout(700);
  const after = await wallBox(page);
  const got = { dx: Math.round(after.x - before.x), dy: Math.round(after.y - before.y), scale: +(after.w / before.w).toFixed(3) };
  expect(got.scale, JSON.stringify(got)).toBe(1);
  expect(Math.abs(got.dx - 36), JSON.stringify(got)).toBeLessThanOrEqual(1);
  expect(Math.abs(got.dy), JSON.stringify(got)).toBeLessThanOrEqual(1);
}

for (const to of ['under', 'removed'] as const) {
  test(`with no touch after it, a lift sent ${to === 'under' ? 'to a sheet over the point' : 'to the removed mark'} is heard`, async ({ page }) => {
    await serve(page);
    const { start } = await open(page);
    const at = (await downOnMark(page, 905))!;
    expect(at).not.toBeNull();
    await page.waitForTimeout(60);
    await removeAndCover(page, at);
    await page.waitForTimeout(60);
    await lift(page, to, 'pointerup', 905, at);
    await mousePanIsOnePointer(page, start);
  });
}

test('with no touch after it, the browser lift that lands on a sheet over a removed mark is heard', async ({ page }) => {
  await serve(page);
  const { cdp, start } = await open(page);
  const at = (await markPoint(page))!;
  expect(at).not.toBeNull();
  await touch(cdp, 'touchStart', [at]);
  await page.waitForTimeout(80);
  await removeAndCover(page, at);
  await page.waitForTimeout(60);
  await touch(cdp, 'touchEnd', []);
  await page.evaluate(() => document.querySelector('[data-test-cover]')?.remove());
  await mousePanIsOnePointer(page, start);
});

test('a press that lands while a zoom waits for its sharp redraw keeps its mark until it lifts', async ({ page }) => {
  await serve(page);
  await open(page);
  // Out to the whole gym with the wheel: the stretched stage shows it at once, and the sharp redraw, which takes every
  // mark off at the gym view, waits for a pause (the wheel settles after 140 ms, the redraw 220 ms later).
  const vp = (await page.locator('[data-map-viewport]').boundingBox())!;
  await page.mouse.move(vp.x + vp.width / 2, vp.y + vp.height / 2);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(180);
  // A press on a mark still drawn, inside that wait. It does not move, so nothing it does cancels the redraw.
  const at = await downOnMark(page, 907);
  expect(at).not.toBeNull();
  await page.waitForTimeout(600);
  // Redrawn under the finger, the mark (and the lift with it) would be gone; it stays until the finger lifts.
  expect(await page.evaluate(() => document.querySelector('[data-held]')?.isConnected ?? false)).toBe(true);
  await page.evaluate(({ x, y }) => {
    document.querySelector('[data-held]')!.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 907, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons: 0 }));
  }, at!);
  // Then the redraw comes: the gym view, its marks off.
  await expect(page.locator('[data-map-overlay]')).toHaveAttribute('data-map-overlay', 'gym', { timeout: 2000 });
  await expect(page.locator('[data-chip-hit]')).toHaveCount(0);
  await expect(page.locator('[data-petal-menu]')).toHaveCount(0);
});

test('a finger whose lift never comes is let go when the next first finger goes down', async ({ page }) => {
  await serve(page);
  const { cdp, start, control } = await open(page);
  // Down on bare floor and never lifted, as far as the map can tell.
  const at = (await floorNear(page, { x: start.x, y: start.y + 80 }))!;
  await page.evaluate(({ x, y }) => {
    document.elementFromPoint(x, y)!.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 902, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons: 1 }));
  }, at);
  same(await pan(page, cdp, start), control);
  await expect.poll(() => hud(page), { timeout: 3000 }).toEqual({ calm: 'true', dock: '1' });
  // And it stays gone: a second pan is the same again.
  same(await pan(page, cdp, start), control);
});

test('the quick-log menu whose lift was missed closes and logs nothing', async ({ page }) => {
  const logs = await serve(page);
  const { cdp, start, control } = await open(page);
  const at = (await downOnMark(page, 903))!;
  // Held past HOLD_MS: the petal menu opens (a zero-size anchor its petals hang off, as petal-log.spec checks it).
  await expect(page.locator('[data-petal-menu]')).toBeAttached();
  await removeAndCover(page, at);
  // The finger moves off the climb and the system cancels the touch over the sheet.
  await lift(page, 'under', 'pointercancel', 903, { x: at.x + 50, y: at.y + 50 });
  await expect(page.locator('[data-petal-menu]')).toHaveCount(0);
  same(await pan(page, cdp, start), control);
  await expect.poll(() => hud(page), { timeout: 3000 }).toEqual({ calm: 'true', dock: '1' });
  await page.waitForTimeout(500);
  expect(logs).toEqual([]);
});

test('leaving the app mid-pan lets go of the finger', async ({ page }) => {
  await serve(page);
  const { start } = await open(page);
  // A finger pans (the HUD steps aside), then the app loses focus before the lift arrives.
  await page.evaluate(({ x, y }) => {
    const ev = (type: string, dx: number) => new PointerEvent(type, { pointerId: 904, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, composed: true, clientX: x + dx, clientY: y, button: 0, buttons: 1 });
    const el = document.elementFromPoint(x, y)!;
    el.dispatchEvent(ev('pointerdown', 0));
    for (let i = 1; i <= 6; i++) el.dispatchEvent(ev('pointermove', 4 * i));
  }, start);
  await expect.poll(() => hud(page)).not.toEqual({ calm: 'true', dock: '1' });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(() => hud(page), { timeout: 3000 }).toEqual({ calm: 'true', dock: '1' });
});
