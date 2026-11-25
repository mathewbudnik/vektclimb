import { test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { CREW, ME_IN_CREW, layer, mockCrew, mockMap } from './crew.fixture';
import { waitForMapReady } from './ready';

// MAP checkpoint screenshots. Opt-in: SHOTS=1 npx playwright test map-shots
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;

test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

const shot = async (page: Page, name: string, prefix = '02-map') => {
  const { width, height } = page.viewportSize()!;
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `docs/checkpoints/shots/${prefix}-${name}-${width}x${height}.png` });
};

async function serve(page: Page, opts: { status?: number; hang?: boolean } = {}) {
  await page.route('**/api/gyms/sst', async (r) => {
    if (opts.hang) return; // never answers: stays loading
    if (opts.status) return r.fulfill({ status: opts.status, body: '{}' });
    return r.fulfill({ contentType: 'application/json', body: fixture });
  });
  await page.route('**/api/gyms/sst/state', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: 1 }) }),
  );
}

test('shot default', async ({ page }) => {
  await serve(page);
  await page.goto('/');
  await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
  await shot(page, 'default');
  await shot(page, 'default', '12-map-zones');
});

test('shot hover', async ({ page }) => {
  await serve(page);
  await page.goto('/');
  await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
  const wall = gym.walls.find((w) => w.name === 'Zone 10')!;
  const p = await page.evaluate((id) => {
    for (const face of document.querySelectorAll(`[data-layer="base"] [data-wall-id="${id}"] [data-face]`)) {
      const r = face.getBoundingClientRect();
      for (let i = 1; i < 8; i++) {
        for (let j = 1; j < 8; j++) {
          const x = r.x + (r.width * i) / 8;
          const y = r.y + (r.height * j) / 8;
          if (document.elementFromPoint(x, y)?.closest('[data-wall-id]')?.getAttribute('data-wall-id') === id) return { x, y };
        }
      }
    }
    return null;
  }, wall.id);
  if (!p) throw new Error(`no hit point on ${wall.name}`);
  await page.mouse.move(p.x, p.y);
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"][data-emphasis="hover"]`).waitFor();
  await shot(page, 'hover', '12-map-zones');
});

test('shot sheet', async ({ page }) => {
  await serve(page);
  await page.goto('/');
  await waitForMapReady(page);
  const wall = gym.walls.find((w) => w.name === 'Arch')!;
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  await page.locator('[role="dialog"] button[data-state]').nth(1).click();
  await page.locator('[role="dialog"] button[data-state]').nth(3).click();
  await page.locator('[role="dialog"] button[data-state]').nth(3).click();
  await shot(page, 'sheet');
});

test('shot loading', async ({ page }) => {
  await serve(page, { hang: true });
  await page.goto('/');
  await shot(page, 'loading');
});

test('shot error', async ({ page }) => {
  await serve(page, { status: 503 });
  await page.goto('/');
  await page.getByText(/Can.t reach VEKT/).waitFor({ timeout: 10_000 });
  await shot(page, 'error');
});

test('shot print', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockMap(page, [
    layer('Arch', 'BASE', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
    layer('Zone 1', 'BASE', 'Ada', { holder: { userId: 'u2', displayName: 'Ada' } }),
    layer('Zone 2', 'BASE', 'Rival'),
    layer('Zone 4', 'BASE', 'Rival'),
    layer('Zone 10', 'BASE', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
    layer('Zone 6', 'BASE', 'Rival'),
    layer('Zone 14', 'BASE', 'Rival', { contested: true }),
    layer('Portside', 'BASE', 'Rival', { contested: true }),
  ]);
  await page.goto('/');
  await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
  await shot(page, 'print', '12-map');
});

/** The map turned off its opening angle, the compass turned with it. */
test('shot turned', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockMap(page, [
    layer('Arch', 'BASE', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
    layer('Zone 1', 'BASE', 'Ada', { holder: { userId: 'u2', displayName: 'Ada' } }),
    layer('Zone 2', 'BASE', 'Rival'),
    layer('Zone 4', 'BASE', 'Rival'),
    layer('Zone 10', 'BASE', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
    layer('Zone 6', 'BASE', 'Rival'),
    layer('Zone 14', 'BASE', 'Rival', { contested: true }),
    layer('Portside', 'BASE', 'Rival', { contested: true }),
  ]);
  await page.goto('/');
  await waitForMapReady(page);
  await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
  await page.locator('[data-map-viewport]').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500);
  await shot(page, 'turned', '12-map');
});

/** A wall tapped: the camera has glided to it, the sheet says who holds it, and a climb row is picked. */
test('shot wall', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockMap(page, [
    layer('Zone 10', 'CORE', 'Ana', {
      holder: { userId: 'ana', displayName: 'Ana' },
      contested: true,
      standings: [
        { userId: 'ana', displayName: 'Ana', live: 500 },
        { userId: 'me', displayName: 'Mat', live: 300 },
      ],
    }),
    layer('Zone 1', 'CORE', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
    layer('Zone 2', 'CORE', 'Rival'),
    layer('Arch', 'CORE', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
  ]);
  await page.goto('/');
  await waitForMapReady(page);
  await page.getByRole('radio', { name: /Core/ }).click();
  const wall = gym.walls.find((w) => w.name === 'Zone 10')!;
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  await page.locator('[data-climb-row]').nth(1).click();
  await page.waitForTimeout(600);
  await shot(page, 'sheet', '12-map-wall');
});

/** Quiet print: plain tier tabs, no readout strip, labels on a paper halo, one wall selected. */
test('shot chrome', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockMap(page, [
    layer('Arch', 'BASE', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
    layer('Zone 1', 'BASE', 'Ada', { holder: { userId: 'u2', displayName: 'Ada' } }),
    layer('Zone 2', 'BASE', 'Rival'),
    layer('Zone 4', 'BASE', 'Rival'),
    layer('Zone 10', 'BASE', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
    layer('Zone 14', 'BASE', 'Rival', { contested: true }),
    layer('Portside', 'BASE', 'Rival', { contested: true }),
  ]);
  await page.goto('/');
  await waitForMapReady(page);
  const wall = gym.walls.find((w) => w.name === 'Zone 10')!;
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  await shot(page, 'chrome', '13-map');
});
