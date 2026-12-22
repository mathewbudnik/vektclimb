import { expect, test, type Page } from '@playwright/test';
import { mockProfile } from './profile.fixture';

// Right after a deploy an old copy of index.html can ask for the old main script, preloads and stylesheet, which are gone.
// Read from the code (not checked live), the site answers those with a plain 404: a script or stylesheet request for a
// missing asset goes to the Worker, which has no catch-all. Here every missing file is answered with an HTML page, the
// worse case; the stale-reload script in index.html handles both. The page reloads at once to get the new files, then
// once more a few seconds later if the edge was still stale, and never loops. Counted by page loads.

const html = { status: 200, contentType: 'text/html', body: '<!doctype html><html></html>' };

/** The first `stale` loads of /stack get an old page: every hashed file it names (script, preloads, stylesheet) fails. Returns the load count. */
async function staleFor(page: Page, stale: number) {
  const loads = { n: 0 };
  await page.route('**/stack', (r) => (r.request().isNavigationRequest() && loads.n++, r.continue()));
  await page.route('**/assets/**', (r) => (loads.n <= stale ? r.fulfill(html) : r.continue()));
  return loads;
}

test('a missing main script reloads the page once, and the app starts', async ({ page }, testInfo) => {
  await mockProfile(page, null);
  const loads = await staleFor(page, 1);
  await page.goto('/stack');
  await expect(page.getByRole('link', { name: 'You' })).toBeVisible();
  expect(loads.n).toBe(2);
  await page.screenshot({ path: testInfo.outputPath('stale-reload-started.png') });
});

test('stale twice, then fresh: the second, later reload starts the app', async ({ page }) => {
  await mockProfile(page, null);
  const loads = await staleFor(page, 2);
  await page.goto('/stack');
  await expect(page.getByRole('link', { name: 'You' })).toBeVisible({ timeout: 15_000 });
  expect(loads.n).toBe(3);
});

test('a main script that stays broken stops after the retries', async ({ page }) => {
  const loads = await staleFor(page, Infinity);
  await page.goto('/stack');
  await expect.poll(() => loads.n, { timeout: 15_000 }).toBe(3);
  await page.waitForTimeout(8000);
  expect(loads.n).toBe(3);
});
