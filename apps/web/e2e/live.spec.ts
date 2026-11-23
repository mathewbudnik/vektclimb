import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LayerStateDTO, LiveMessage } from '@vekt/shared';

// The live map: layer states from a mocked /state, then a mocked GymRoom socket that flips a holder.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const wallId = (name: string) => gym.walls.find((w) => w.name === name)!.id;

const layer = (unit: string, holder: string, o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: `${unit}:BASE`,
  unit,
  unitKind: 'wall',
  tier: 'BASE',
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
  await page.goto('/');
  const base = (n: string) => page.locator(`[data-layer="base"] [data-wall-id="${wallId(n)}"]`);
  await expect(base('Arch')).toHaveAttribute('data-mood', 'held');
  await expect(base('Portside')).toHaveAttribute('data-mood', 'contested');
  await expect(base('Zone 1')).toHaveAttribute('data-mood', 'fading');
  await expect(base('Zone 1').locator('[data-hatch]').first()).toBeAttached();
  // Every wall carries a short tag with a state glyph (shape, not colour); no long readout until a wall is focused.
  const tag = (n: string) => page.locator(`[data-label="tag"][data-wall-id="${wallId(n)}"]`);
  await expect(tag('Arch')).toHaveText('AR');
  await expect(tag('Arch')).toHaveAttribute('data-glyph', 'held');
  await expect(tag('Portside')).toHaveText('PO');
  await expect(tag('Portside')).toHaveAttribute('data-glyph', 'contested');
  await expect(tag('Zone 1')).toHaveText('01');
  await expect(tag('Zone 1')).toHaveAttribute('data-glyph', 'fading');
  await expect(tag('Zone 20')).toHaveAttribute('data-glyph', 'none');
  await expect(page.locator('[data-label]', { hasText: /HELD|CONTESTED|FADING|\/\//u })).toHaveCount(0);

  // The phone opens zoomed in, with the Arch off-screen: fit the whole floor first.
  await page.getByRole('button', { name: 'FIT' }).click();
  await page.waitForTimeout(800);
  const box = await base('Arch').locator('[data-face]').first().boundingBox();
  await page.keyboard.press('Tab'); // keep focus off the sheet trigger; the click below opens it
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  const sheet = page.getByRole('dialog', { name: 'Arch' });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[data-holder]')).toHaveText('AC');
  await expect(sheet.locator('[data-standings] li')).toHaveCount(2);
  await expect(sheet).toContainText('64% HELD');
  // The full readout belongs to the selected wall alone (it falls back to its tag where the sheet leaves no room).
  await expect(page.locator('[data-label="tag"]').first()).toBeAttached();
  await expect(page.locator('[data-label="focus"]')).toHaveCount(1);
  await expect(page.locator('[data-label="focus"]')).toHaveText('ARCH // BASE 64% HELD');
});

test('a flip over the socket updates the wall and plays the wipe', async ({ page }) => {
  await serve(page);
  const ws = await socket(page, LAYERS);
  await page.goto('/');
  const arch = page.locator(`[data-layer="base"] [data-wall-id="${wallId('Arch')}"]`);
  await expect(arch).toHaveAttribute('data-mood', 'held');
  await expect(arch.locator('[data-flip-wipe]')).toHaveAttribute('data-flip-wipe', '0');

  const before = LAYERS[0]!;
  const after = layer(wallId('Arch'), 'Bo', { heldPct: 0.55, contested: true });
  ws().send(JSON.stringify({ type: 'diff', diffs: [{ key: before.key, before, after, flipped: true }] } satisfies LiveMessage));

  await expect(arch).toHaveAttribute('data-mood', 'contested');
  await expect(arch.locator('[data-flip-wipe]')).toHaveAttribute('data-flip-wipe', '1');
  await expect(page.locator(`[data-label="tag"][data-wall-id="${wallId('Arch')}"]`)).toHaveAttribute('data-glyph', 'contested');
  await page.getByRole('button', { name: 'FIT' }).click(); // the phone opens with the Arch off-screen
  await page.waitForTimeout(800);
  const box = await arch.locator('[data-face]').first().boundingBox();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  // The sheet carries the new state (the focus label has no room beside the Arch on a phone).
  await expect(page.getByRole('dialog', { name: 'Arch' })).toContainText('55% CONTESTED');
  // The wipe is over inside 600 ms.
  await expect.poll(() => arch.locator('[data-flip-wipe]').evaluate((g) => getComputedStyle(g).opacity), { timeout: 900 }).toBe('0');
});

test('switching tier does not replay an old flip', async ({ page }) => {
  await serve(page);
  const ws = await socket(page, LAYERS);
  await page.goto('/');
  const arch = page.locator(`[data-layer="base"] [data-wall-id="${wallId('Arch')}"]`);
  await expect(arch).toHaveAttribute('data-mood', 'held');
  const before = LAYERS[0]!;
  ws().send(JSON.stringify({ type: 'diff', diffs: [{ key: before.key, before, after: layer(wallId('Arch'), 'Bo'), flipped: true }] } satisfies LiveMessage));
  await expect(arch.locator('[data-flip-wipe]')).toHaveAttribute('data-flip-wipe', '1');
  await expect.poll(() => arch.locator('[data-flip-wipe]').evaluate((g) => getComputedStyle(g).opacity), { timeout: 900 }).toBe('0');

  await page.getByRole('radio', { name: /^CORE/ }).click();
  await page.getByRole('radio', { name: /^BASE/ }).click();
  // Back on BASE the counter is 1 again, but nothing flipped: the wipe stays clear.
  await page.waitForTimeout(100);
  expect(await arch.locator('[data-flip-wipe]').evaluate((g) => getComputedStyle(g).opacity)).toBe('0');
});
