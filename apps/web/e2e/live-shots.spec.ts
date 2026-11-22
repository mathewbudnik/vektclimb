import { test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LayerStateDTO } from '@vekt/shared';

// LIVE checkpoint screenshots, from mocked layer data. Opt-in: SHOTS=1 npx playwright test live-shots
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

const id = (name: string) => gym.walls.find((w) => w.name === name)!.id;
const who = (n: string) => ({ userId: n.toLowerCase(), displayName: `${n} Climber` });
const layer = (name: string, n: string, o: Partial<LayerStateDTO>): LayerStateDTO => ({
  key: `${id(name)}:BASE`, unit: id(name), unitKind: 'wall', tier: 'BASE', holder: who(n), heldPct: 0.7,
  contested: false, fading: false,
  standings: [{ ...who(n), live: 140 }, { ...who('Zed'), live: 90 }, { ...who('Mo'), live: 40 }], ...o,
});
const LAYERS = [
  layer('Arch', 'Ada', { heldPct: 0.9 }),
  layer('Portside', 'Bo', { heldPct: 0.52, contested: true }),
  layer('Zone 1', 'Cy', { heldPct: 0.8, fading: true }),
  layer('Zone 2', 'Di', { heldPct: 0.6 }),
  layer('Zone 3', 'Ed', { heldPct: 0.35 }),
  { ...layer('Starboard', 'Fay', { heldPct: 0.6 }), key: 'sst-r4503:BASE', unit: 'sst-r4503', unitKind: 'region' as const },
];

async function setup(page: Page) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: LAYERS, asOf: Date.now() }) }),
  );
  await page.goto('/');
  await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
}
const shot = async (page: Page, name: string) => {
  const { width, height } = page.viewportSize()!;
  await page.screenshot({ path: `docs/checkpoints/shots/05-live-${name}-${width}x${height}.png` });
};

test('shot map with held, contested and fading layers', async ({ page }) => {
  await setup(page);
  await shot(page, 'map');
});

test('shot wall sheet control bar', async ({ page }) => {
  await setup(page);
  const box = await page.locator(`[data-layer="base"] [data-wall-id="${id('Portside')}"] [data-face]`).first().boundingBox();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.getByRole('dialog').waitFor();
  await page.waitForTimeout(600);
  await shot(page, 'sheet-contested');
});
