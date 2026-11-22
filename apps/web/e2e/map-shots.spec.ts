import { test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';

// MAP checkpoint screenshots. Opt-in: SHOTS=1 npx playwright test map-shots
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;

test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

const shot = async (page: Page, name: string) => {
  const { width, height } = page.viewportSize()!;
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `docs/checkpoints/shots/02-map-${name}-${width}x${height}.png` });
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
});

test('shot sheet', async ({ page }) => {
  await serve(page);
  await page.goto('/');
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
  await page.getByText('SIGNAL LOST').waitFor({ timeout: 10_000 });
  await shot(page, 'error');
});
