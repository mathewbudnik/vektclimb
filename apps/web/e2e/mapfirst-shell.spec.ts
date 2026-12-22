import { expect, test, type Page } from '@playwright/test';
import { ME, mockGameOn, mockProfile } from './profile.fixture';
import { waitForMapReady } from './ready';

// The map-first shell (apps/web/src/mapfirst/README.md): with the switch on, the app is the map, and every destination
// opens as a glass sheet over it, picked by the address. With the switch off, every page is as it was, with the tab bar.
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function serve(page: Page) {
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  await mockGameOn(page);
  await mockProfile(page, ME);
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill(json({ layers: [], asOf: Date.now() })));
  await page.route('**/api/me/sent?*', (r) => r.fulfill(json({ climbIds: [], flashedIds: [] })));
  await page.route('**/api/me/inbox*', (r) => r.fulfill(json({ items: [], unread: 2 })));
  await page.route('**/api/feed?*', (r) => r.fulfill(json({ error: 'boom' }, 500)));
}
const mapFirst = (page: Page) => page.addInitScript(() => localStorage.setItem('vekt.mapfirst', '1'));
// Tests of the old shell pin the switches the old e2e build had (map-first off, crews, divisions and the feed on):
// the default e2e build is the live one, with map-first on and those paused.
const oldShell = (page: Page) => page.addInitScript(() => (localStorage.setItem('vekt.mapfirst', '0'), localStorage.setItem('vekt.extras', '1')));
// Tests that open the feed or count its row turn crews, divisions and the feed back on: the live build has them paused.
const extrasOn = (page: Page) => page.addInitScript(() => localStorage.setItem('vekt.extras', '1'));
const tabBar = (page: Page) => page.locator('nav[aria-label="Main"]');
const path = (page: Page) => new URL(page.url()).pathname;
const openMap = async (page: Page) => {
  await page.goto('/');
  await waitForMapReady(page);
};

test('switch off: /profile and /feed are the old pages with the tab bar, and /you is the profile', async ({ page }) => {
  await oldShell(page);
  await serve(page);
  await page.goto('/profile');
  await expect(page.locator('[data-level]')).toBeVisible();
  await expect(tabBar(page)).toBeVisible();
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await expect(page.locator('[data-map-root]')).toHaveCount(0);
  await page.goto('/feed');
  await expect(tabBar(page)).toBeVisible();
  await expect(page.locator('[data-tab="feed"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await expect(page.locator('[data-map-root]')).toHaveCount(0);
  await page.goto('/you');
  await expect.poll(() => path(page)).toBe('/profile');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
});

test('switch on: the map and its glass controls, no tab bar', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await openMap(page);
  await expect(page.locator('[data-dock-bar]')).toBeVisible();
  await expect(page.locator('[data-control="gym"]')).toBeVisible();
  await expect(tabBar(page)).toHaveCount(0);
  await expect(page.locator('[data-tab]')).toHaveCount(0);
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
});

test('switch on: a link to /profile opens the sheet over the map, and Back closes it to the map', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await page.goto('/profile');
  await waitForMapReady(page);
  await expect(page.locator('[data-sheet="profile"]')).toBeVisible();
  await expect(page.locator('[data-map-root]')).toBeVisible();
  await expect(tabBar(page)).toHaveCount(0);
  // The map's controls step aside while a sheet is up.
  await expect(page.locator('[data-map-first-hud]')).toHaveAttribute('data-sheet-up', 'true');
  await page.goBack();
  await expect.poll(() => path(page)).toBe('/');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await expect(page.locator('[data-dock-bar]')).toBeVisible();
  await expect(page.locator('[data-map-first-hud]')).not.toHaveAttribute('data-sheet-up', /.*/);
});

test('switch on: a link to one list opens the Projects sheet over the map, and Back closes it to the map', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await page.goto('/lists/l1');
  await waitForMapReady(page);
  await expect(page.locator('[data-sheet="projects"]')).toBeVisible();
  await expect(tabBar(page)).toHaveCount(0);
  await page.goBack();
  await expect.poll(() => path(page)).toBe('/');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
});

test('switch on: a link to /settings/delete opens Settings on Delete account, and Back closes it to the map', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await page.goto('/settings/delete');
  await waitForMapReady(page);
  await expect(page.locator('[data-sheet="settings"] [data-sheet-page="delete"]')).toBeVisible();
  await page.goBack();
  await expect.poll(() => path(page)).toBe('/');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
});

test('switch on: You, then Feed, then close lands on the map', async ({ page }) => {
  await extrasOn(page);
  await serve(page);
  await mapFirst(page);
  await openMap(page);
  await page.locator('[data-control="you"]').click();
  await expect(page.locator('[data-sheet="you"]')).toBeVisible();
  expect(path(page)).toBe('/you');
  // Name, level and XP (PROGRESS: level 7, 480 XP to go), the unread count on Inbox.
  await expect(page.locator('[data-you-header]')).toContainText('Mat');
  await expect(page.locator('[data-you-level]')).toContainText('7');
  await expect(page.locator('[data-you-level]')).toContainText('480 XP to level 8');
  await expect(page.locator('[data-row="you-inbox"]')).toContainText('2');
  await page.locator('[data-row="you-feed"]').click();
  await expect(page.locator('[data-sheet="feed"]')).toBeVisible();
  await expect(page.locator('[data-sheet="you"]')).toHaveCount(0);
  expect(path(page)).toBe('/feed');
  await page.keyboard.press('Escape');
  await expect.poll(() => path(page)).toBe('/');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await expect(page.locator('[data-dock-bar]')).toBeVisible();
  // The close button does the same.
  await page.locator('[data-control="you"]').click();
  await page.locator('[data-row="you-settings"]').click();
  await expect(page.locator('[data-sheet="settings"]')).toBeVisible();
  await page.locator('[data-sheet="settings"] [data-control="close"]').click();
  await expect.poll(() => path(page)).toBe('/');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
});

test('switch on: a drag down on the grabber past the smallest height closes the sheet; a short one does not', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await openMap(page);
  await page.locator('[data-control="you"]').click();
  const sheet = page.locator('[data-sheet="you"]');
  await expect(sheet).toHaveAttribute('data-detent', 'full');
  await page.waitForTimeout(900); // the sheet has risen
  // A finger's pace: eight steps, 32 ms apart. The release speed picks the height (design/release.ts), so each event is
  // given its time: on a busy machine the real ones come late, and a finger that lifts late counts as stopped.
  // Distances are the phone's (844 tall), scaled to this screen.
  await page.evaluate(() => {
    const real = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp')!.get!;
    Object.defineProperty(Event.prototype, 'timeStamp', { configurable: true, get() { return (window as { fingerAt?: number }).fingerAt ?? real.call(this); } });
  });
  const fingerAt = (ms: number | undefined) => page.evaluate((t) => void ((window as { fingerAt?: number }).fingerAt = t), ms);
  const tall = page.viewportSize()!.height / 844;
  const grab = async (dyPhone: number) => {
    const dy = dyPhone * tall;
    const box = (await page.locator('[data-sheet="you"] [data-sheet-handle]').boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + 8];
    await page.mouse.move(x, y);
    const t0 = await page.evaluate(() => performance.now());
    await fingerAt(t0);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await fingerAt(t0 + i * 32);
      await page.mouse.move(x, y + (dy * i) / 8);
    }
    await page.mouse.up();
    await fingerAt(undefined);
  };
  // A short drag only moves it down a height (the kit snaps it to half).
  await grab(120);
  await page.waitForTimeout(600);
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAttribute('data-detent', 'half');
  expect(path(page)).toBe('/you');
  await page.waitForTimeout(600);
  await grab(400);
  await expect.poll(() => path(page)).toBe('/');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
});

test('switch on: a tap on the gym name opens the gym sheet, and its title switches gyms', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await openMap(page);
  await page.locator('[data-control="gym"]').click();
  await expect(page.locator('[data-sheet="gym"]')).toBeVisible();
  expect(path(page)).toBe('/gym/sst');
  await page.locator('[data-gym-switch]').click();
  await expect(page.locator('[data-gym-menu]')).toBeVisible();
  await page.locator('[data-gym-menu] [data-menu-row]').filter({ hasText: 'Memorial City' }).click();
  await expect.poll(() => path(page)).toBe('/gym/memorial');
});

test('switch on: holding a wall count opens its zone card, and letting go is not a tap', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await openMap(page);
  await zoomToCounts(page);
  const count = page.locator('[data-zone-count]').first();
  const wallId = await count.getAttribute('data-zone-count');
  const box = (await count.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(500);
  await expect(page.locator(`[data-zone-card="${wallId}"]`)).toBeVisible();
  await page.mouse.up();
  await page.waitForTimeout(400);
  await expect(page.locator(`[data-zone-card="${wallId}"]`)).toBeVisible();
  expect(path(page)).toBe('/');
  // While the card is up the map behind it is dimmed and pushed back (design/depth.ts).
  await expect.poll(() => page.locator('[data-map-region]').evaluate((el) => getComputedStyle(el).transform)).not.toBe('none');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-zone-card]')).toHaveCount(0);
  // The closing card's spring passes shut and comes back, so the map's scale goes, returns for a frame, then goes for good.
  // It has gone for good once the card has left the page.
  await expect(page.locator('[role="dialog"][data-closing]')).toHaveCount(0);
  // The camera did not close in on the wall: once the map is back in place, the count is where it was.
  await expect.poll(() => page.locator('[data-map-region]').evaluate((el) => getComputedStyle(el).transform)).toBe('none');
  expect(await count.boundingBox()).toEqual(box);
});

test('switch on: a tap on a climb mark opens its sheet, and the camera stays where it was', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await openMap(page);
  const vp = page.viewportSize()!;
  await page.mouse.move(vp.width / 2, vp.height / 2);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -400);
  await expect(page.locator('[data-left-climb]').first()).toBeVisible();
  await page.waitForTimeout(900); // the camera settles
  const marks = await page.locator('[data-left-climb]').evaluateAll((els) =>
    els.flatMap((e) => {
      const r = e.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      // The climb sheet covers the bottom of a phone, and the left 400 px of a wide screen: pick a mark clear of it.
      const wide = innerWidth >= 1024;
      const inside = x > (wide ? 440 : 40) && x < innerWidth - 40 && y > 80 && y < (wide ? innerHeight - 120 : innerHeight * 0.4);
      return inside && document.elementFromPoint(x, y)?.closest('[data-left-climb]') === e ? [{ id: e.getAttribute('data-climb-id')!, x, y }] : [];
    }),
  );
  const mark = marks[0]!;
  const at = page.locator(`[data-left-climb][data-climb-id="${mark.id}"]`);
  const before = await at.boundingBox();
  await page.mouse.click(mark.x, mark.y);
  await expect(page.locator('[data-sheet="climb"]')).toBeVisible();
  expect(path(page)).toBe(`/climb/${mark.id}`);
  // While the sheet is up the map behind may be pushed back by its height (design/depth.ts), so the mark is measured
  // once the sheet has gone and the map is back in place: the camera never moved.
  await page.keyboard.press('Escape');
  await expect.poll(() => path(page)).toBe('/');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await expect.poll(() => page.locator('[data-map-region]').evaluate((el) => getComputedStyle(el).transform)).toBe('none');
  expect(await at.boundingBox()).toEqual(before);
});

// ---- Wave 2: the addresses a sheet answers to, the glide to a wall, and the map's controls coming back ----
/** The dock and the gym pill are back: at full strength (a faded control still counts as visible) and taking taps. */
/** The zone counts come in past the opening zoom (MapFirstLayer.tsx COUNTS_FROM): wheel in at the middle of the map until they show. */
async function zoomToCounts(page: Page) {
  const box = (await page.locator('[data-map-viewport]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 6 && (await page.locator('[data-zone-count]').count()) === 0; i++) {
    await page.mouse.wheel(0, -200);
    await page.waitForTimeout(400); // the wheel's zoom settles
  }
  await expect(page.locator('[data-zone-count]').first()).toBeAttached();
}

/** The dock and the button at the top (the gym, or close in the wall being looked at) are up and take taps. */
async function hudBack(page: Page) {
  for (const at of ['[data-dock-bar]', '[data-control="gym"], [data-control="place"]'])
    await expect
      .poll(() =>
        page.locator(at).evaluate((el) => {
          let o = 1;
          for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
          return o === 1 && getComputedStyle(el).pointerEvents !== 'none';
        }),
      )
      .toBe(true);
}
/** Hold the first zone count until its card is up, then let go. */
async function holdCount(page: Page) {
  await zoomToCounts(page);
  const count = page.locator('[data-zone-count]').first();
  const wallId = (await count.getAttribute('data-zone-count'))!;
  const box = (await count.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.locator(`[data-zone-card="${wallId}"]`)).toBeVisible();
  await page.mouse.up();
  return wallId;
}

test('switch on: /stack is the map, /settings/delete opens Settings, /feed?view=crew and ?view=gym open Feed', async ({ page }) => {
  await extrasOn(page);
  await serve(page);
  await mapFirst(page);
  // Divisions are parked: the address goes to the map, with nothing over it.
  await page.goto('/stack');
  await expect.poll(() => path(page)).toBe('/');
  await waitForMapReady(page);
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await hudBack(page);
  await page.goto('/settings/delete');
  await expect(page.locator('[data-sheet="settings"]')).toBeVisible();
  await expect(tabBar(page)).toHaveCount(0);
  for (const view of ['crew', 'gym']) {
    await page.goto(`/feed?view=${view}`);
    await expect(page.locator('[data-sheet="feed"]')).toBeVisible();
    await expect(tabBar(page)).toHaveCount(0);
  }
  // The old tab bar's Log address: the bare map, never the old Log list under it.
  await page.goto('/?log=true&zone=sst-r1');
  await expect.poll(() => new URL(page.url()).search).toBe('');
  await waitForMapReady(page);
  await expect(page.locator('[data-log-title], [data-sheet]')).toHaveCount(0);
  await hudBack(page);
});

test('switch on: ?wall=<id> glides the camera to that wall, with no wall sheet', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await page.goto('/?wall=sst-w4492');
  await waitForMapReady(page);
  // "Whole gym" shows only once the camera is away from the gym view and settled.
  await expect(page.locator('[data-control="back"]')).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get('wall')).toBeNull();
  await expect(page.locator('[data-wall-sheet]')).toHaveCount(0);
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await hudBack(page);
});

test('switch on: Back closes the zone card; "Show its climbs" closes it and glides to that wall', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await openMap(page);
  await holdCount(page);
  // The camera as drawn: Back must not glide anywhere (the counts need a zoom first, so the view is not the opening one).
  const camera = () => page.locator('[data-layer="base"] > g').getAttribute('transform');
  const before = await camera();
  await page.goBack();
  await expect(page.locator('[data-zone-card]')).toHaveCount(0);
  expect(path(page)).toBe('/');
  await hudBack(page);
  expect(await camera()).toBe(before);
  await holdCount(page);
  await page.locator('[data-zone-card] button').filter({ hasText: 'Show its climbs' }).click();
  await expect(page.locator('[data-zone-card]')).toHaveCount(0);
  await expect(page.locator('[data-control="back"]')).toBeVisible();
  expect(path(page)).toBe('/');
  await hudBack(page);
});

test('switch on: a wall row in the gym sheet closes the sheet and glides to that wall', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await page.goto('/gym/sst');
  await waitForMapReady(page);
  await expect(page.locator('[data-sheet="gym"]')).toBeVisible();
  await page.locator('[data-sheet="gym"] [data-row^="wall-"]').first().click();
  await expect.poll(() => path(page)).toBe('/');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await expect(page.locator('[data-control="back"]')).toBeVisible();
  await hudBack(page);
});

test('switch on: the dock and gym pill come back after a sheet closes and after a zoom', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await openMap(page);
  await page.locator('[data-control="you"]').click();
  await expect(page.locator('[data-sheet="you"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await hudBack(page);
  const vp = page.viewportSize()!;
  await page.mouse.move(vp.width / 2, vp.height / 2);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -400);
  await expect(page.locator('[data-control="back"]')).toBeVisible();
  await hudBack(page);
});

test('switch on: with a mouse or trackpad, the turn buttons turn the map 45° each way; a touch phone has none', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await openMap(page);
  const buttons = page.locator('[data-turn-buttons]');
  if (!(await page.evaluate(() => matchMedia('(pointer: fine)').matches))) {
    await expect(buttons).toBeHidden();
    return;
  }
  const vp = page.locator('[data-map-viewport]');
  const start = Number(await vp.getAttribute('data-angle'));
  await page.locator('[data-control="turn-right"]').click();
  await expect.poll(async () => Number(await vp.getAttribute('data-angle'))).toBe((start + 45) % 360);
  await expect(page.locator('[data-control="turn-left"]')).toBeVisible();
  await page.locator('[data-control="turn-left"]').click();
  await expect.poll(async () => Number(await vp.getAttribute('data-angle'))).toBe(start);
});

test.describe('switch on, a touch phone', () => {
  test.use({ hasTouch: true });

  test('a two-finger pinch hides the dock and gym pill while it moves, and they come back when it ends', async ({ page, context }) => {
    await serve(page);
    await mapFirst(page);
    await openMap(page);
    await hudBack(page);
    // Real touches (Playwright has no pinch of its own), through the browser's input layer.
    const cdp = await context.newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) });
    const wall = page.locator('[data-layer="base"] [data-walls] > [data-wall-id]').first();
    const before = (await wall.boundingBox())!.width;
    // The fingers' distances are the phone's (390 by 844), scaled to this screen, so the pinch is the same shape at any size.
    const vp = page.viewportSize()!;
    const [sx, sy] = [vp.width / 390, vp.height / 844];
    await touch('touchStart', [[160 * sx, 420 * sy], [230 * sx, 420 * sy]]);
    for (let i = 1; i <= 12; i++) {
      await touch('touchMove', [[(160 - i * 6) * sx, (420 - i * 3) * sy], [(230 + i * 6) * sx, (420 + i * 3) * sy]]);
      await page.waitForTimeout(16);
    }
    await expect(page.locator('[data-map-first-hud]')).toHaveAttribute('data-calm', 'false');
    await touch('touchEnd', []);
    expect((await wall.boundingBox())!.width).toBeGreaterThan(before * 1.3);
    await hudBack(page);
    await expect(page.locator('[data-map-first-hud]')).toHaveAttribute('data-calm', 'true');
  });
});

// Owner 2026-12-19: "I really want just like everything to feel like instant, really snappy". A first open used to sit
// still for 300 ms (React holding back a lazy sheet), and the slide was drawn by the page, so a busy page froze it.
test('a sheet opened for the first time sets off at once, and the browser plays the slide, not the page', async ({ page }) => {
  await serve(page);
  await mapFirst(page);
  await openMap(page);
  await page.waitForTimeout(2500); // the sheets have loaded in the background
  const seen = await page.evaluate(
    () =>
      new Promise<{ ms: number; plays: string[] }>((resolve) => {
        const t0 = performance.now();
        document.querySelector<HTMLElement>('[data-control="you"]')!.click();
        const look = () => {
          const anims = document.querySelector('[data-sheet="you"]')?.getAnimations() ?? [];
          if (anims.length === 0 && performance.now() - t0 < 2000) return void requestAnimationFrame(look);
          const plays = anims.flatMap((a) => Object.keys((a.effect as KeyframeEffect).getKeyframes()[0] ?? {})).filter((k) => !/offset|easing|composite/i.test(k));
          resolve({ ms: performance.now() - t0, plays });
        };
        requestAnimationFrame(look);
      }),
  );
  expect(seen.plays).toEqual(['transform']); // only what the compositor can move on its own
  expect(seen.ms).toBeLessThan(250);
});
