import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { accentFor, familyOfZone, type GymPayload } from '@vekt/shared';
import { waitForMapReady } from './ready';

// The map-first gym view behind its switch (?mapfirst=1): zone edges in wall colours with counts, no climb marks at gym zoom.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const graded = (wallId: string) => gym.climbs.filter((c) => c.wallId === wallId && c.gradeNumeric !== null).length;

async function serve(page: Page) {
  await page.route('**/api/me?gym=*', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' }));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
}

test('switch off: no zone edges, no counts', async ({ page }) => {
  await serve(page);
  await page.goto('/?view=individual');
  await waitForMapReady(page);
  await expect(page.locator('[data-zone-edges]')).toHaveCount(0);
  await expect(page.locator('[data-zone-edge]')).toHaveCount(0);
  await expect(page.locator('[data-zone-count]')).toHaveCount(0);
  await expect(page.locator('[data-map-overlay]')).toHaveCount(0);
});

test('switch on: each zone has its edge in its wall colour, counts match, no climb marks until zoomed', async ({ page }) => {
  await serve(page);
  await page.goto('/?view=individual&mapfirst=1');
  await waitForMapReady(page);
  await expect(page.locator('[data-zone-edges="gym"]')).toBeAttached();

  // One or more segments per zone, in the colour of its wall family at medium strength.
  for (const w of gym.walls) {
    const edge = page.locator(`[data-zone-edge="${w.id}"]`);
    expect(await edge.count(), w.name).toBeGreaterThan(0);
    await expect(edge.first(), w.name).toHaveAttribute('stroke', accentFor(familyOfZone('sst', w.name)!, 'medium'));
  }

  // Counts are the payload's graded climbs per zone; a count that would sit on another is left out, never wrong.
  const counts = await page.locator('[data-zone-count]').evaluateAll((els) => els.map((el) => ({ id: el.getAttribute('data-zone-count')!, text: el.textContent })));
  expect(counts.length).toBeGreaterThanOrEqual(8);
  for (const c of counts) expect(c.text).toBe(String(graded(c.id)));

  // Gym view: no climb marks.
  await expect(page.locator('[data-climbs-left]')).toHaveCount(0);

  // Zoomed in, today's marks come back and the counts step aside.
  const box = (await page.locator('[data-map-viewport]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -400);
  await expect(page.locator('[data-zone-edges="zone"]')).toBeAttached();
  await expect(page.locator('[data-climbs-left]')).toBeAttached();
  await expect(page.locator('[data-zone-count]')).toHaveCount(0);
  await expect(page.locator('[data-zone-edge]').first()).toBeAttached();
});

test('switch on through localStorage', async ({ page }) => {
  await serve(page);
  await page.addInitScript(() => localStorage.setItem('vekt.mapfirst', '1'));
  await page.goto('/?view=individual');
  await waitForMapReady(page);
  await expect(page.locator('[data-zone-edges]')).toBeAttached();
});
