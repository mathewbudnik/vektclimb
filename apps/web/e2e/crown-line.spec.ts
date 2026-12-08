import { expect, test } from '@playwright/test';
import { ME, gymFixture, layer, mockCrew } from './crew.fixture';
import { crewMapState } from './areas.fixture';
import { waitForMapReady } from './ready';
import type { Page } from '@playwright/test';

/** The gym, its live layers and its territory (the Walls sheet needs one). */
async function serve(page: Page) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymFixture }));
  await page.route('**/api/gyms/sst/state', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: layers(), asOf: Date.now(), ...crewMapState() }) }),
  );
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
}

// Ada holds two walls, you and Bo one each: Ada wears the crown, you are a wall behind.
const layers = () => [
  layer('Arch', 'Ada'),
  layer('Portside', 'Ada'),
  layer('Starboard', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
  layer('Zone 1', 'Bo'),
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('vekt:mapView', 'individual'));
});

test('signed in, the crown line names the holder and what it takes to pass them', async ({ page }) => {
  await mockCrew(page, ME);
  await serve(page);
  await page.goto('/');
  await waitForMapReady(page);
  const line = page.locator('[data-crown-line]');
  await expect(line).toContainText('Crown');
  await expect(line).toContainText('Ada');
  await expect(line).toContainText('You 1');
  await expect(line).toContainText('to it');
  await line.click();
  await expect(page.locator('[data-gym-sheet]')).toBeVisible();
});

test('signed out, the crown line shows the holder and no "You"', async ({ page }) => {
  await mockCrew(page, null);
  await serve(page);
  await page.goto('/');
  await waitForMapReady(page);
  const line = page.locator('[data-crown-line]');
  await expect(line).toContainText('Crown');
  await expect(line).not.toContainText('You');
});
