import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LayerStateDTO, LiveMessage } from '@vekt/shared';
import { waitForMapReady } from './ready';

// The live map: layer states from a mocked /state, then a mocked GymRoom socket that flips a holder.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const wallId = (name: string) => gym.walls.find((w) => w.name === name)!.id;

const layer = (unit: string, holder: string, o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: unit,
  unit,
  unitKind: 'wall',
  holder: { userId: holder, displayName: `${holder} Climber` },
  heldPct: 0.64,
  contested: false,
  fading: false,
  standings: [
    { userId: holder, displayName: `${holder} Climber`, live: 120 },
    { userId: 'z', displayName: 'Zed Second', live: 70 },
  ],
  ...o,
});

const LAYERS = [
  layer(wallId('Arch'), 'Ada'),
  layer(wallId('Portside'), 'Bo', { heldPct: 0.52, contested: true }),
  layer(wallId('Zone 1'), 'Cy', { heldPct: 0.8, fading: true }),
];

async function serve(page: Page, layers = LAYERS) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers, asOf: Date.now() }) }),
  );
}

async function socket(page: Page, snapshot: LayerStateDTO[]): Promise<() => WebSocketRoute> {
  let route: WebSocketRoute | undefined;
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => {
    route = ws;
    ws.send(JSON.stringify({ type: 'snapshot', layers: snapshot, asOf: Date.now() } satisfies LiveMessage));
  });
  return () => route!;
}

test('held, contested and fading layers show on the walls and in the sheet', async ({ page }) => {
  await serve(page);
  await page.goto('/?view=individual');
  const base = (n: string) => page.locator(`[data-layer="base"] [data-wall-id="${wallId(n)}"]`);
  await expect(base('Arch')).toHaveAttribute('data-mood', 'held');
  await expect(base('Portside')).toHaveAttribute('data-mood', 'contested');
  await expect(base('Zone 1')).toHaveAttribute('data-mood', 'fading');
  // Plain walls: a fading wall is no longer hatched; the mood and the tag glyph below carry it.
  // The map carries no wall tags until a wall is picked.
  await expect(page.locator('[data-label]')).toHaveCount(0);

  const box = await base('Portside').locator('[data-face]').first().boundingBox();
  await page.keyboard.press('Tab'); // keep focus off the sheet trigger; the click below opens it
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  const sheet = page.getByRole('dialog', { name: 'Pearl Portside' });
  await expect(sheet).toBeVisible();
  // One quiet sentence, signed out: names only, never "you".
  await expect(sheet.locator('[data-race]')).toHaveText('Bo Climber holds Pearl Portside with 120. Zed Second has 70.');
  // The full readout belongs to the selected wall alone (Portside is small enough on screen for the full label to fit; larger walls fall back to the tag).
  await expect(page.locator('[data-label="focus"]')).toHaveCount(1);
  await expect(page.locator('[data-label="focus"]')).toHaveText('Pearl Portside, 52% contested');
});

test('a flip over the socket updates the wall and plays the wipe', async ({ page }) => {
  // The long focus label ("CONTESTED") has no room beside the Arch at phone width, so this case runs at desktop width.
  await page.setViewportSize({ width: 1920, height: 1080 });
  await serve(page);
  const ws = await socket(page, LAYERS);
  await page.goto('/');
  await waitForMapReady(page);
  const arch = page.locator(`[data-layer="base"] [data-wall-id="${wallId('Arch')}"]`);
  await expect(arch).toHaveAttribute('data-mood', 'held');
  await expect(arch.locator('[data-flip-wipe]')).toHaveAttribute('data-flip-wipe', '0');

  // At rest the wipe is out of the drawing; it is watched each frame to see that it shows while it plays.
  expect(await arch.locator('[data-flip-wipe]').evaluate((g) => getComputedStyle(g).display)).toBe('none');
  const shown = arch.evaluate(
    (wall) =>
      new Promise<boolean>((resolve) => {
        const t0 = performance.now();
        const look = () => {
          const g = wall.querySelector('[data-flip-wipe]');
          const s = g && getComputedStyle(g);
          if (s && s.display !== 'none' && Number(s.opacity) > 0) resolve(true);
          else if (performance.now() - t0 > 3000) resolve(false);
          else requestAnimationFrame(look);
        };
        look();
      }),
  );

  const before = LAYERS[0]!;
  const after = layer(wallId('Arch'), 'Bo', { heldPct: 0.55, contested: true });
  ws().send(JSON.stringify({ type: 'diff', diffs: [{ key: before.key, before, after, flipped: true }] } satisfies LiveMessage));

  await expect(arch).toHaveAttribute('data-mood', 'contested');
  await expect(arch.locator('[data-flip-wipe]')).toHaveAttribute('data-flip-wipe', '1');
  expect(await shown).toBe(true);
  await arch.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-label="focus"]')).toHaveText('Arch, 55% contested');
  // The wipe is over inside 600 ms.
  await expect.poll(() => arch.locator('[data-flip-wipe]').evaluate((g) => getComputedStyle(g).opacity), { timeout: 900, intervals: [50, 100] }).toBe('0'); // poll often: the default backs off to 500 ms and gives up before the next try
  await expect.poll(() => arch.locator('[data-flip-wipe]').evaluate((g) => getComputedStyle(g).display)).toBe('none');
});

test('switching the map view does not replay an old flip', async ({ page }) => {
  await serve(page);
  const ws = await socket(page, LAYERS);
  await page.goto('/?view=individual');
  await waitForMapReady(page);
  const arch = page.locator(`[data-layer="base"] [data-wall-id="${wallId('Arch')}"]`);
  await expect(arch).toHaveAttribute('data-mood', 'held');
  const before = LAYERS[0]!;
  ws().send(JSON.stringify({ type: 'diff', diffs: [{ key: before.key, before, after: layer(wallId('Arch'), 'Bo'), flipped: true }] } satisfies LiveMessage));
  await expect(arch.locator('[data-flip-wipe]')).toHaveAttribute('data-flip-wipe', '1');
  await expect.poll(() => arch.locator('[data-flip-wipe]').evaluate((g) => getComputedStyle(g).opacity), { timeout: 900, intervals: [50, 100] }).toBe('0'); // poll often: the default backs off to 500 ms and gives up before the next try

  await page.getByRole('radio', { name: 'Crew' }).click();
  await page.getByRole('radio', { name: 'Individual' }).click();
  // Back on the Individual Map the counter is still 1, and nothing flipped: the wipe stays clear.
  await page.waitForTimeout(100);
  expect(await arch.locator('[data-flip-wipe]').evaluate((g) => getComputedStyle(g).opacity)).toBe('0');
});
