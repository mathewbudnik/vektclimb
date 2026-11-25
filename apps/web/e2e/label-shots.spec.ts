import { test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LayerStateDTO } from '@vekt/shared';
import { waitForMapReady } from './ready';

// LABELS checkpoint screenshots, from mocked layer data: several held, contested, fading and pooled layers.
// Opt-in: SHOTS=1 npx playwright test label-shots
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

const id = (name: string) => gym.walls.find((w) => w.name === name)!.id;
const region = (name: string) => gym.walls.find((w) => w.name === name)!.regionId!;
const who = (n: string) => ({ userId: n.toLowerCase(), displayName: `${n} Climber` });
const layer = (unit: string, n: string, o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: `${unit}:BASE`, unit, unitKind: 'wall', tier: 'BASE', holder: who(n), heldPct: 0.7, contested: false, fading: false,
  standings: [{ ...who(n), live: 140 }, { ...who('Zed'), live: 90 }, { ...who('Mo'), live: 40 }], ...o,
});
const pooled = (name: string, n: string, o: Partial<LayerStateDTO> = {}) => layer(region(name), n, { unitKind: 'region', ...o });
const LAYERS = [
  layer(id('Arch'), 'Ada', { heldPct: 0.9 }),
  layer(id('Portside'), 'Bo', { heldPct: 0.52, contested: true }),
  layer(id('Zone 1'), 'Cy', { heldPct: 0.8, fading: true }),
  layer(id('Zone 2'), 'Di', { heldPct: 0.6 }),
  layer(id('Zone 3'), 'Ed', { heldPct: 0.35 }),
  layer(id('Zone 4'), 'Fay', { heldPct: 0.55, contested: true }),
  layer(id('Zone 5'), 'Ada', { heldPct: 0.75 }),
  pooled('Zone 7', 'Gus', { heldPct: 0.6 }), // Zones 6-12, one region
  pooled('Zone 14', 'Hal', { heldPct: 0.45, fading: true }), // Zones 13-18
  pooled('Zone 20', 'Ivy', { heldPct: 0.5, contested: true }), // Zones 19-22
];

async function setup(page: Page, path = '/') {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: LAYERS, asOf: Date.now() }) }),
  );
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
  await page.goto(path);
  await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
  await waitForMapReady(page);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}
const shot = (page: Page, name: string) => {
  const { width, height } = page.viewportSize()!;
  return page.screenshot({ path: `docs/checkpoints/shots/08-labels-${name}-${width}x${height}.png` });
};

test('shot map', async ({ page }) => {
  await setup(page);
  await shot(page, 'map');
});

test('shot TV', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1920, 'the TV page is built for 1920×1080');
  await setup(page, '/tv/sst');
  await shot(page, 'tv');
});

test('shot selected wall', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1920, 'desktop only');
  await setup(page);
  await page.locator(`[data-layer="base"] [data-wall-id="${id('Zone 4')}"]`).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  await page.waitForTimeout(800);
  await shot(page, 'selected');
});
