import { expect, test, type Page } from '@playwright/test';
import { W, line, serve, tags } from './setting-day.fixture';

// How a strip starts on the app's build, cards on (VITE_BELT, the default e2e build): tap a wall, press Strip climbs,
// tap the first climb coming down, then tap the last or count with plus and minus. Owner, 2026-12-27: the start was
// three taps deep in a card and read as "no way to start".
const count = (page: Page) => page.locator('[data-strip-count]');

async function armed(page: Page) {
  const jobs = await serve(page);
  await page.goto('/setter/sst/assignment');
  await expect(line(page)).toHaveText('Tap the wall you’re working on');
  await expect(page.getByRole('button', { name: 'Strip climbs' })).toHaveCount(0);
  await page.locator(`[data-setter-label="${W}"]`).click();
  await page.waitForTimeout(1600); // the camera's glide to the wall
  await page.getByRole('button', { name: 'Strip climbs' }).click();
  await expect(line(page)).toHaveText('Tap the first climb coming down');
  return jobs;
}

test('Strip climbs, the first and the last: everything between comes down', async ({ page }) => {
  const jobs = await armed(page);
  await tags(page).nth(1).click();
  // The first tap marks, with no card over it.
  await expect(page.locator('[data-belt]')).toHaveCount(0);
  await expect(line(page)).toHaveText('1 climb marked');
  await tags(page).nth(6).click();
  await expect(count(page)).toHaveText('6 climbs');
  await page.getByRole('button', { name: 'Strip 6 climbs' }).click();
  await expect(line(page)).toHaveText('Stripped 6, 0 of 6 set');
  expect(jobs[0]!.down).toHaveLength(6);
});

test('Strip climbs, the first, then a count: plus and minus set how many come down', async ({ page }) => {
  const jobs = await armed(page);
  await tags(page).nth(1).click();
  const more = page.getByRole('button', { name: 'One climb more' });
  for (let i = 0; i < 4; i++) await more.click();
  await expect(count(page)).toHaveText('5 climbs');
  await page.getByRole('button', { name: 'One climb fewer' }).click();
  await expect(count(page)).toHaveText('4 climbs');
  await expect(line(page)).toHaveText('4 climbs marked');
  await page.getByRole('button', { name: 'Strip 4 climbs' }).click();
  await expect(line(page)).toHaveText('Stripped 4, 0 of 4 set');
  expect(jobs[0]!.down).toHaveLength(4);
});

test('Cancel leaves the wall as it was, and a climb still opens its card', async ({ page }) => {
  await armed(page);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Strip climbs' })).toBeVisible();
  await tags(page).nth(1).click();
  await expect(page.locator('[data-belt]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Strip climbs' })).toHaveCount(0);
});
