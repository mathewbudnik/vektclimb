import { test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { waitForMapReady } from './ready';

// The Arch up close: climbs on both ribs, the ribs joined at the floor.
// Opt-in: SHOTS=1 npx playwright test arch-shots. ARCH_FIXTURE swaps the payload; ARCH_TAG names the shot.
const fixture = readFileSync(process.env.ARCH_FIXTURE || new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;

test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

const shot = async (page: Page, name: string) => {
  const { width, height } = page.viewportSize()!;
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `docs/checkpoints/shots/13-arch-${name}${process.env.ARCH_TAG ?? ''}-${width}x${height}.png` });
};

test('shot arch', async ({ page }) => {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: 1 }) }),
  );
  await page.goto('/');
  await waitForMapReady(page);
  const wall = gym.walls.find((w) => w.name === 'Arch')!;
  // Pick the tier first: on a phone the sheet covers the tier tabs.
  for (const tier of ['Base', 'Prime', 'Apex'] as const) {
    await page.getByRole('radio', { name: new RegExp(tier) }).click();
    await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog').waitFor();
    await page.waitForTimeout(1200);
    await shot(page, tier.toLowerCase());
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  }
});
