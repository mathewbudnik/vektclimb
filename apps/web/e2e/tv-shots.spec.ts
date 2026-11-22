import { test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LayerStateDTO } from '@vekt/shared';
import type { TierName as Tier } from '../src/map/model';

// TV checkpoint screenshots (1920×1080), from mocked layer data. Opt-in: SHOTS=1 npx playwright test tv-shots
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');
test.skip(({ viewport }) => (viewport?.width ?? 0) < 1920, 'the TV page is built for 1920×1080');

const id = (name: string) => gym.walls.find((w) => w.name === name)!.id;
const who = (n: string) => ({ userId: n.toLowerCase(), displayName: `${n} Climber` });
const layer = (name: string, tier: Tier, n: string, o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: `${id(name)}:${tier}`, unit: id(name), unitKind: 'wall', tier, holder: who(n), heldPct: 0.7, contested: false, fading: false,
  standings: [{ ...who(n), live: 140 }, { ...who('Zed'), live: 90 }, { ...who('Mo'), live: 40 }], ...o,
});
const LAYERS = [
  layer('Arch', 'BASE', 'Ada', { heldPct: 0.9 }),
  layer('Portside', 'BASE', 'Bo', { heldPct: 0.52, contested: true }),
  layer('Zone 1', 'BASE', 'Ada', { heldPct: 0.8, fading: true }),
  layer('Zone 2', 'BASE', 'Di', { heldPct: 0.6 }),
  layer('Zone 3', 'BASE', 'Ada', { heldPct: 0.35 }),
  layer('Arch', 'CORE', 'Cy', { heldPct: 0.75 }),
  layer('Portside', 'CORE', 'Cy', { heldPct: 0.5, contested: true }),
  layer('Zone 1', 'CORE', 'Ed', { heldPct: 0.6, fading: true }),
  layer('Zone 2', 'PRIME', 'Fay', { heldPct: 0.85 }),
  layer('Zone 3', 'APEX', 'Gus', { heldPct: 0.4, contested: true }),
];

async function setup(page: Page) {
  await page.clock.install();
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: LAYERS, asOf: Date.now() }) }),
  );
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
  await page.goto('/tv/sst');
  await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.clock.runFor(700);
  await page.waitForTimeout(700);
}
const shot = (page: Page, name: string) => page.screenshot({ path: `docs/checkpoints/shots/06-tv-${name}-1920x1080.png` });

test('shot TV base', async ({ page }) => {
  await setup(page);
  await shot(page, 'base');
});
test('shot TV core', async ({ page }) => {
  await setup(page);
  await page.clock.runFor(20_000);
  await page.waitForTimeout(700);
  await shot(page, 'core');
});
test('shot TV signal lost', async ({ page }) => {
  await setup(page);
  await page.clock.runFor(121_000);
  await page.waitForTimeout(700);
  await shot(page, 'lost');
});
