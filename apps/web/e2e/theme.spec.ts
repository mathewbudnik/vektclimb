import { expect, test } from '@playwright/test';

// Dark only (owner, 2026-12-14): a light phone, or an old saved "light", still gets the dark page.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (r) => r.abort());
});

const bodyBg = (page: import('@playwright/test').Page) => page.locator('body').evaluate((b) => getComputedStyle(b).backgroundColor);

test('a light phone still gets the dark page, and it paints before any script runs', async ({ page }) => {
  // With every script file blocked, only the HTML and CSS can paint it.
  await page.route('**/*.js', (r) => r.abort());
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  expect(await bodyBg(page)).toBe('rgb(18, 18, 20)');
  expect(await page.locator('meta[name="theme-color"]').getAttribute('content')).toBe('#121214');
  expect(await page.locator('html').evaluate((h) => getComputedStyle(h).colorScheme)).toBe('dark');
});

test('an old saved Light choice is ignored, with no errors, and survives reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('vekt.theme', 'light'));
  await page.goto('/');
  expect(await bodyBg(page)).toBe('rgb(18, 18, 20)');
  await page.reload();
  expect(await bodyBg(page)).toBe('rgb(18, 18, 20)');
  expect(errors).toEqual([]);
});

test('the TV stays dark', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('vekt.theme', 'light'));
  await page.goto('/tv');
  expect(await bodyBg(page)).toBe('rgb(18, 18, 20)');
});
