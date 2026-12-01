import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

// The map's halftone is on the floor, not the page: it sits in the transformed stage and travels with a pan.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');

test('the floor halftone moves with the map and the page has no dot field', async ({ page }) => {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
  await page.goto('/');
  const grid = page.locator('[data-stage] [data-floor-screen]');
  await expect(grid).toBeAttached();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundImage)).toBe('none');

  const before = (await grid.boundingBox())!;
  const vp = (await page.locator('[data-map-viewport]').boundingBox())!;
  const [x, y] = [vp.x + vp.width / 2, vp.y + vp.height / 2];
  // Shift-drag moves the map without turning it.
  await page.keyboard.down('Shift');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 40, { steps: 10 });
  // Hold still before letting go, so the release doesn't fling the map past the measured 60, 40.
  await page.waitForTimeout(200);
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.waitForTimeout(800);
  const after = (await grid.boundingBox())!;
  expect(Math.abs(after.x - before.x - 60)).toBeLessThan(6);
  expect(Math.abs(after.y - before.y - 40)).toBeLessThan(6);
});
