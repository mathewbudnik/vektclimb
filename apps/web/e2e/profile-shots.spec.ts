import { test, type Page } from '@playwright/test';
import { ME, PROGRESS, WITH_RIGHTS, ZERO_PROFILE, mockProfile } from './profile.fixture';

// PROFILE checkpoint screenshots from mocked data. Opt-in: SHOTS=1 npx playwright test profile-shots
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

async function shot(page: Page, name: string, ready: string) {
  await page.locator(ready).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const { width, height } = page.viewportSize()!;
  await page.screenshot({ path: `docs/checkpoints/shots/10-profile-${name}-${width}x${height}.png` });
}

test('shot default, nothing selected', async ({ page }) => {
  await mockProfile(page, ME);
  await page.goto('/profile');
  await shot(page, 'default', '[data-level]');
});
test('shot signed in with progress', async ({ page }) => {
  await mockProfile(page, ME);
  await page.goto('/profile');
  await page.locator('[data-pillar-pill="terrain"]').click();
  await shot(page, 'progress', '[data-level]');
});
test('shot name-it form', async ({ page }) => {
  await mockProfile(page, ME, WITH_RIGHTS);
  await page.route('**/api/fa-name', (r) => r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"name_not_allowed"}' }));
  await page.goto('/profile');
  const form = page.getByRole('form', { name: 'Name Zone 7 V4' });
  await form.getByLabel('Name for Zone 7 V4').fill('Low Tide');
  await form.getByRole('button', { name: 'Name it' }).click();
  await form.locator('[data-name-error]').waitFor();
  await page.locator('[data-fa-right]').first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await shot(page, 'name-it', '[data-fa-right]');
});
test('shot zero state', async ({ page }) => {
  await mockProfile(page, ME, ZERO_PROFILE);
  await page.goto('/profile');
  await shot(page, 'zero', '[data-level]');
});
test('shot error state', async ({ page }) => {
  await mockProfile(page, 500);
  await page.goto('/profile');
  await shot(page, 'error', '[data-retry]');
});
