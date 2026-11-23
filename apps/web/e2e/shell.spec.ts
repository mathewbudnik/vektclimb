import { expect, test } from '@playwright/test';

const TABS = ['Map', 'Stack', 'Crew', 'Profile'] as const;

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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Map');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');

  const expected: Record<(typeof TABS)[number], { path: string; theme: string }> = {
    Stack: { path: '/stack', theme: 'obsidian' },
    Crew: { path: '/crew', theme: 'paper' },
    Profile: { path: '/profile', theme: 'paper' },
    Map: { path: '/', theme: 'paper' },
  };
  for (const label of ['Stack', 'Crew', 'Profile', 'Map'] as const) {
    await nav.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${expected[label].path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(label);
    await expect(page.locator('html')).toHaveAttribute('data-theme', expected[label].theme);
    await expect(nav.getByRole('link', { name: label, exact: true })).toHaveAttribute('aria-current', 'page');
  }
});

test('deep links render the right tab', async ({ page }) => {
  await page.goto('/stack');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stack');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'obsidian');
});

test('shell has no drafting chrome, and everything is set in Hanken', async ({ page }) => {
  const fontRequests: string[] = [];
  page.on('request', (r) => {
    if (/archivo|plex/i.test(r.url())) fontRequests.push(r.url());
  });
  for (const path of ['/', '/stack', '/crew', '/profile']) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const shell = await page.evaluate(() => {
      const header = document.querySelector('section > header')!.textContent ?? '';
      const nav = document.querySelector('nav[aria-label="Main"]')!;
      const filled = [...nav.querySelectorAll('*')]
        .filter((el) => {
          const bg = getComputedStyle(el).backgroundColor;
          return bg !== 'rgba(0, 0, 0, 0)' && !el.hasAttribute('aria-hidden');
        })
        .map((el) => el.tagName);
      return {
        crosshairs: document.querySelectorAll('svg[viewBox="0 0 17 17"]').length,
        slashes: header.includes('//') || (nav.textContent ?? '').includes('//'),
        filled,
        badFonts: [...document.querySelectorAll('*')]
          .map((el) => getComputedStyle(el).fontFamily)
          .filter((f) => /archivo|plex|\binter\b/i.test(f)).length,
      };
    });
    expect(shell.crosshairs, `crosshairs on ${path}`).toBe(0);
    expect(shell.slashes, `// in the shell on ${path}`).toBe(false);
    expect(shell.filled, `filled tab on ${path}`).toEqual([]);
    expect(shell.badFonts, `Archivo, Plex or Inter on ${path}`).toBe(0);
  }
  // MAP alone is finished: no // anywhere in its text.
  await page.goto('/');
  expect(await page.locator('body').innerText()).not.toContain('//');
  const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')));
  expect(loaded).toContain('Hanken Grotesk');
  expect(loaded.filter((f) => /archivo|plex/i.test(f))).toEqual([]);
  expect(fontRequests).toEqual([]);
});
