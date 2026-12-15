import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForMapReady } from './ready';

// The map-first map's floor (owner 2026-12-14: without one "it didn't feel like free floating walls"): with the switch on,
// the walls stand on the old map's floor, quietened (map/HybridFloor.tsx). One plate whose edge fades out, the gym's mat
// outlines and each wall's floor-zone outline; no grid, dot screen or checker slab; nothing on it takes a tap. The switch
// off keeps the old floor as it was.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as { gym: { floorLines: unknown[] }; walls: { zone?: unknown }[] };
const json = (r: Route, body: unknown) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
const ME = { id: 'u1', displayName: 'Moss Back', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };

test.skip(({ viewport }) => (viewport?.width ?? 0) >= 640, 'a phone map');

async function serve(page: Page) {
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/me?gym=*', (r) => json(r, ME));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
}

test('switch on: the walls stand on one quiet plate with the mats and zone outlines, under the walls', async ({ page }) => {
  await serve(page);
  await page.goto('/?mapfirst=1');
  await waitForMapReady(page);
  const floor = page.locator('[data-layer="base"] [data-hybrid-floor]');
  await expect(floor).toHaveCount(1);
  // The plate's fading edge is its rings; the mats and the zones are the gym's own lines.
  await expect(floor.locator('[data-hybrid-plate] polygon')).toHaveCount(6);
  await expect(floor.locator('[data-floor-lines] polyline')).toHaveCount(gym.gym.floorLines.length);
  await expect(floor.locator('[data-hybrid-zones] polygon')).toHaveCount(gym.walls.filter((w) => w.zone).length);
  // None of the old floor's grid, dot screen, slab or tap targets.
  await expect(page.locator('[data-layer="base"] [data-floor-screen], [data-layer="base"] [data-zone-of], [data-layer="base"] [fill^="url(#map-ink"]')).toHaveCount(0);
  // Under the walls, and never what a tap lands on.
  const order = await page.evaluate(() => {
    const base = document.querySelector('[data-layer="base"]')!;
    const f = base.querySelector('[data-hybrid-floor]')!;
    const walls = base.querySelector('[data-walls]')!;
    return { under: !!(f.compareDocumentPosition(walls) & Node.DOCUMENT_POSITION_FOLLOWING), events: getComputedStyle(f).pointerEvents };
  });
  expect(order).toEqual({ under: true, events: 'none' });
});

test('switch off: the old floor, grid and footprints as before, no plate', async ({ page }) => {
  await serve(page);
  await page.goto('/?mapfirst=0');
  await waitForMapReady(page);
  await expect(page.locator('[data-hybrid-floor]')).toHaveCount(0);
  await expect(page.locator('[data-layer="base"] [data-floor-lines] polyline')).toHaveCount(gym.gym.floorLines.length);
  await expect(page.locator('[data-layer="base"] [data-zone-of]')).toHaveCount(gym.walls.filter((w) => w.zone).length);
});
