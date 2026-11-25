import { expect, test } from '@playwright/test';

const TABS = ['Map', 'Divisions', 'Crew', 'You'] as const;

// The shell doesn't need gym data; keep MAP's fetch off the (absent) API server.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (r) => r.abort());
});

test('tab bar has exactly 4 tabs with the exact labels', async ({ page }) => {
  await page.goto('/');
  const tabs = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
  await expect(tabs).toHaveCount(4);
  await expect(tabs).toHaveText([...TABS]);
});

test('navigation moves between tabs and sets the route theme', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Silver Street');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');

  const expected: Record<(typeof TABS)[number], { path: string; theme: string; title: string }> = {
    Divisions: { path: '/stack', theme: 'obsidian', title: 'Divisions' },
    Crew: { path: '/crew', theme: 'paper', title: 'Crew' },
    You: { path: '/profile', theme: 'paper', title: 'You' },
    Map: { path: '/', theme: 'paper', title: 'Silver Street' },
  };
  for (const label of ['Divisions', 'Crew', 'You', 'Map'] as const) {
    await nav.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${expected[label].path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(expected[label].title);
    await expect(page.locator('html')).toHaveAttribute('data-theme', expected[label].theme);
    await expect(nav.getByRole('link', { name: label, exact: true })).toHaveAttribute('aria-current', 'page');
  }
});

test('deep links render the right tab', async ({ page }) => {
  await page.goto('/stack');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Divisions');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'obsidian');
});

test('no element uses Inter, and Chivo + Plex Mono are loaded', async ({ page }) => {
  for (const path of ['/', '/stack', '/crew', '/profile']) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const offenders = await page.evaluate(() =>
      [...document.querySelectorAll('*')]
        .map((el) => getComputedStyle(el).fontFamily)
        .filter((f) => /\binter\b/i.test(f)),
    );
    expect(offenders, `Inter found on ${path}`).toEqual([]);
  }
  const loaded = await page.evaluate(() => {
    const faces = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, ''));
    return { chivo: faces.includes('Chivo'), plex: faces.includes('IBM Plex Mono') };
  });
  expect(loaded).toEqual({ chivo: true, plex: true });
});
