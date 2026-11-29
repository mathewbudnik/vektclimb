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
  expect(await bodyBg(page)).toBe('rgb(23, 19, 38)');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  expect(await bodyBg(page)).toBe('rgb(221, 212, 255)');
});

test('no flash: the theme is set before first paint', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      (window as unknown as { __firstTheme?: string }).__firstTheme = document.documentElement.dataset.theme;
    }, { once: true });
  });
  await page.goto('/');
  expect(await page.evaluate(() => (window as unknown as { __firstTheme?: string }).__firstTheme)).toBe('dark');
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
  expect(await color()).toBe('#171326');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  expect(await color()).toBe('#DDD4FF');
});
