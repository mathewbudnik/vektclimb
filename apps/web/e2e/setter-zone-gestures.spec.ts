import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// The zone page's wall drawing takes touch like the gym maps (owner 2026-12-17: "the maps for zones aren't interactive
// they make me swipe out of the app"). Real touches go in through CDP: one finger pans the wall, two fingers pinch it,
// and neither scrolls nor zooms the page; a tap on a climb brings its card in, and the card opens it. Signed in as an admin through mocked
// /api/setter routes (reads only): one wall with six placed climbs.
type Pt = [number, number];
type FloorWall = { id: string; name: string; polyline: Pt[]; zone: Pt[] | null; labelAt: Pt; parts?: unknown };
const floor = JSON.parse(readFileSync(new URL('../src/setter/sstFloor.fixture.json', import.meta.url), 'utf8')) as { walls: FloorWall[] };
const W = floor.walls.find((w) => w.id === 'sst-w4505')!;

const ME = { id: 'st-me', email: 'me@vekt.test', name: 'Mathew', role: 'admin', joined: true };
const COLORS = [{ id: 'co-blu', name: 'Blue', hex: '#3B7CF0', hex2: null, gradeStart: 3, gradeEnd: 4, sort: 0, family: 'cool' }];
const PINS: Pt[] = [[190, 586], [165, 585], [145, 571], [133, 540], [130, 500], [136, 463]];
const DAY = 86_400_000;
const CLIMBS = PINS.map((pin, i) => ({
  id: `cl-${i}`, setId: 'set-cur', wallId: W.id, colorId: 'co-blu', grade: 2 + i, status: 3, setterIds: [ME.id], tags: [], risk: 0, intensity: 0, complexity: 0,
  notes: null, name: null, gem: false, benchmark: false, points: null, pin, dateSet: Date.now() - 10 * DAY, live: true, stripped: false, version: 1,
  claimedBy: null, stretch: 0, pos: i,
}));

function answer(path: string): unknown {
  if (path === '/me') return { email: ME.email, gyms: [{ slug: 'sst', name: 'Silver Street', role: 'admin' }] };
  if (path === '/gyms/sst') return { slug: 'sst', name: 'Silver Street', role: 'admin', runByVekt: true, staleWeeks: 6, walls: [{ id: W.id, name: W.name, setDate: Date.now() - 10 * DAY, climbs: CLIMBS.length, pending: false, stale: false }], colors: COLORS, staff: [ME] };
  if (path === '/gyms/sst/tags') return [];
  if (path === '/gyms/sst/ropes') return { staleWeeksRope: null, limitWeeksRope: null, walls: [{ id: W.id, kind: 'boulder', anchorStart: null, anchorEnd: null, places: null, stretchSize: 4 }], blends: [], climbs: {} };
  if (path === '/gyms/sst/feedback') return { climbs: [] };
  if (path === '/media/status') return { enabled: false };
  if (path === `/walls/${W.id}`) {
    return {
      id: W.id, name: W.name, gymSlug: 'sst', polyline: W.polyline, zone: W.zone, labelAt: W.labelAt, pads: [], parts: W.parts ?? null,
      current: { id: 'set-cur', name: 'Set', setDate: Date.now() - 10 * DAY, notes: null, status: 'current', climbs: CLIMBS }, pending: null, past: [], ageDays: 10, rotationWeeks: 6, rev: 'r1',
    };
  }
  const one = CLIMBS.find((c) => path === `/climbs/${c.id}`);
  if (one) return one;
  if (/^\/climbs\/[^/]+\/walls$/.test(path)) return { walls: [{ id: W.id, name: W.name }], logged: false };
  return undefined;
}

async function serveSetter(page: Page) {
  await page.route('**/api/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' }));
  await page.route('**/api/setter/**', (r) => {
    if (r.request().method() !== 'GET') return r.fulfill({ status: 405, contentType: 'application/json', body: '{"error":"read_only"}' });
    const body = answer(new URL(r.request().url()).pathname.replace(/^\/api\/setter/, ''));
    if (body === undefined) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
}

const WALL = 'svg[aria-label="The wall in 3D"]';

/** The page's scroll (the setter shell scrolls its main), its pinch zoom, and each pill's centre on screen. */
const read = (page: Page) =>
  page.evaluate((sel) => ({
    scroll: Math.round((document.querySelector('main')?.scrollTop ?? 0) + window.scrollY),
    scale: window.visualViewport?.scale ?? 1,
    zoom: Number(document.querySelector('[data-wall-view]')?.getAttribute('data-zoom')),
    pills: [...document.querySelectorAll(`${sel} [data-dot] [data-pill]`)].map((el) => {
      const r = el.getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2] as Pt;
    }),
  }), WALL);

async function touch(cdp: CDPSession, from: Pt[], to: Pt[], steps = 12) {
  const at = (pts: Pt[]) => pts.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) });
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from.map(([x, y], i) => [x + (to[i]![0] - x) * t, y + (to[i]![1] - y) * t])) });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test.describe('setter zone wall gestures', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('one finger pans the wall and two pinch it, and the page neither scrolls nor zooms; a tap picks a climb, and its card opens it', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'CDP touch is Chromium only');
    await serveSetter(page);
    await page.goto(`/setter/sst/wall/${W.id}`);
    const wall = page.locator(WALL);
    await expect(wall).toBeVisible();
    await wall.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect.poll(async () => (await read(page)).pills.length).toBe(6);
    const box = (await wall.boundingBox())!;
    const mid: Pt = [box.x + box.width / 2, box.y + box.height / 2];
    const cdp = await page.context().newCDPSession(page);
    const start = await read(page);

    // One finger, up the screen: the wall follows it; the page used to scroll here.
    await touch(cdp, [[mid[0] + 40, mid[1] + 50]], [[mid[0] + 40, mid[1] - 50]]);
    await expect.poll(async () => (await read(page)).pills[0]![1]).toBeLessThan(start.pills[0]![1] - 60);
    const panned = await read(page);
    expect(panned.scroll).toBe(start.scroll);
    expect(Math.abs(panned.pills[0]![0] - start.pills[0]![0])).toBeLessThan(2);

    // Two fingers spread: the wall zooms; the page used to zoom here.
    await touch(cdp, [[mid[0] - 30, mid[1]], [mid[0] + 30, mid[1]]], [[mid[0] - 100, mid[1]], [mid[0] + 100, mid[1]]], 16);
    await expect.poll(async () => (await read(page)).zoom).toBeGreaterThan(2);
    const pinched = await read(page);
    expect(pinched.scale).toBe(1);
    expect(pinched.scroll).toBe(start.scroll);

    // "Whole wall" brings the fitted view back, and a tap on a climb brings its card in, which opens it.
    await page.getByRole('button', { name: 'Whole wall' }).click();
    await expect.poll(async () => (await read(page)).zoom).toBe(1);
    const ids = await page.locator(`${WALL} [data-dot]`).evaluateAll((els) => els.map((e) => e.getAttribute('data-dot')));
    const [x, y] = (await read(page)).pills[2]!;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const id = ids[2]!;
    const card = page.locator(`[data-swipe-card="${id}"] [aria-current="true"]`);
    await expect(card).toBeVisible();
    await card.click();
    await expect(page).toHaveURL(new RegExp(`/setter/sst/climb/${id}$`));
  });

  test('a phone opens on the wall and its climbs, whichever tab was used last', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('vekt.setter.zoneTab', 'photo'));
    await serveSetter(page);
    await page.goto(`/setter/sst/wall/${W.id}`);
    await expect(page.locator('[data-swipe-card]')).toHaveCount(CLIMBS.length);
    await expect(page.getByRole('tablist')).toHaveCount(0);
  });

  test('the main button stays above the tab bar on small phones and with no signal, and a climb swiped to after zooming in is on screen', async ({ page, context }) => {
    await serveSetter(page);
    await page.goto(`/setter/sst/wall/${W.id}`);
    const button = page.locator('[data-wall-swipe] + div button');
    const bar = page.getByRole('navigation', { name: 'Setter sections' });
    const fits = () => expect.poll(async () => (await button.boundingBox())!.y + (await button.boundingBox())!.height - (await bar.boundingBox())!.y).toBeLessThanOrEqual(0);
    for (const [width, height] of [[390, 844], [375, 667], [360, 640], [844, 390]] as const) {
      await page.setViewportSize({ width, height });
      await fits();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await context.setOffline(true);
    await expect(page.getByText(/No connection/)).toBeVisible();
    await fits();
    await context.setOffline(false);
    // Back online, the line goes and a frame or two later the wall grows into the room it left. A pinch sent before
    // then has the wall refit to the whole wall partway through, and the zoom it got that far is lost.
    await expect(page.getByText(/No connection/)).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const main = document.querySelector('main')!;
          const row = document.querySelector('[data-wall-swipe]')!;
          // Unfilled page left under the button, as WallView3D measures it (0, give or take its rounding, once the wall has grown).
          return Math.abs(main.clientHeight - (row.getBoundingClientRect().bottom + (row.nextElementSibling as HTMLElement).offsetHeight - main.getBoundingClientRect().top + main.scrollTop));
        }),
      )
      .toBeLessThanOrEqual(1);

    const box = (await page.locator('[data-wall-view]').boundingBox())!;
    const mid: Pt = [box.x + box.width / 2, box.y + box.height / 2];
    const cdp = await context.newCDPSession(page);
    await touch(cdp, [[mid[0] - 30, mid[1]], [mid[0] + 30, mid[1]]], [[mid[0] - 150, mid[1]], [mid[0] + 150, mid[1]]], 16);
    await expect.poll(async () => (await read(page)).zoom).toBeGreaterThan(2);
    for (const i of [1, 3, 5, 0]) {
      const card = page.locator('[data-swipe-card]').nth(i);
      const id = await card.getAttribute('data-swipe-card');
      await card.locator('button').evaluate((el: HTMLElement) => el.click());
      await expect(async () => {
        const pill = (await page.locator(`${WALL} [data-dot="${id}"] [data-pill]`).boundingBox())!;
        expect(pill.x).toBeGreaterThanOrEqual(0);
        expect(pill.x + pill.width).toBeLessThanOrEqual(390);
        expect(pill.y).toBeGreaterThanOrEqual(box.y);
        expect(pill.y + pill.height).toBeLessThanOrEqual(box.y + box.height);
      }).toPass({ timeout: 4000 });
    }
  });
});
