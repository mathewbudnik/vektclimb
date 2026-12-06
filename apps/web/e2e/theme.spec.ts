import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (r) => r.abort());
});

const html = (page: import('@playwright/test').Page) => page.locator('html');
const bodyBg = (page: import('@playwright/test').Page) => page.locator('body').evaluate((b) => getComputedStyle(b).backgroundColor);

test('system follows the phone', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  expect(await bodyBg(page)).toBe('rgb(18, 18, 20)');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  expect(await bodyBg(page)).toBe('rgb(255, 255, 255)');
});

test('no flash: the inline script sets the theme before any app code runs', async ({ page }) => {
  // With every script file blocked, only the inline before-paint script in index.html can set the theme.
  await page.route('**/*.js', (r) => r.abort());
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  expect(await page.locator('meta[name="theme-color"]').getAttribute('content')).toBe('#121214');
  expect(await bodyBg(page)).toBe('rgb(18, 18, 20)');
});

test('a saved choice beats the phone and survives reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('vekt.theme', 'light'));
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
});

test('the TV stays dark', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('vekt.theme', 'light'));
  await page.goto('/tv');
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
});

test('theme-color matches the canvas', async ({ page }) => {
  const color = () => page.locator('meta[name="theme-color"]').getAttribute('content');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  expect(await color()).toBe('#121214');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  expect(await color()).toBe('#FFFFFF');
});
