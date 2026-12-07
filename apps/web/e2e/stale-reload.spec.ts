import { expect, test } from '@playwright/test';
import { mockProfile } from './profile.fixture';

// Right after a deploy an old copy of index.html can ask for the old main script, which is gone; the live site
// answers with index.html. The page reloads once to get the new files, and never loops (index.html guard).
// Counted by main-script requests: a reload that starts before the first load ends fires only one 'load' event.

const html = { status: 200, contentType: 'text/html', body: '<!doctype html><html></html>' };

test('a missing main script reloads the page once, and the app starts', async ({ page }, testInfo) => {
  await mockProfile(page, null);
  let asked = 0;
  await page.route('**/assets/index-*.js', (r) => (++asked === 1 ? r.fulfill(html) : r.continue()));
  await page.goto('/stack');
  await expect(page.getByRole('link', { name: 'You' })).toBeVisible();
  expect(asked).toBe(2);
  await page.screenshot({ path: testInfo.outputPath('stale-reload-started.png') });
});

test('a main script that stays broken reloads only once', async ({ page }) => {
  let asked = 0;
  await page.route('**/assets/index-*.js', (r) => (asked++, r.fulfill(html)));
  await page.goto('/stack');
  await page.waitForTimeout(3000);
  expect(asked).toBe(2);
});
