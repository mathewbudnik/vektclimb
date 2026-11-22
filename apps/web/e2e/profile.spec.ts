import { expect, test } from '@playwright/test';
import { ME, PROGRESS, WITH_RIGHTS, ZERO_PROFILE, mockProfile } from './profile.fixture';

// PROFILE: level and XP, the style ribbon, titles, banners, FA names, history. All data is mocked.

test('signed in: level, XP, titles, 5 ribbon bands, history with recap links', async ({ page }) => {
  await mockProfile(page, ME);
  await page.goto('/profile');
  await expect(page.locator('[data-level]')).toHaveText('07');
  await expect(page.locator('[data-xp]')).toContainText('3,120 XP');
  await expect(page.locator('[data-titles]')).toContainText('SLAB II');
  await expect(page.locator('[data-band]')).toHaveCount(5);
  await expect(page.locator('[data-ribbon]')).toHaveAttribute('data-ribbon', 'drawn');
  await expect(page.locator('[data-recap-link]')).toHaveCount(2);
  await expect(page.locator('[data-recap-link]').first()).toHaveAttribute('href', '/api/recap/s3');
  await expect(page.getByText('SUNDAY DRIVE')).toBeVisible();
});

test('band widths follow style share', async ({ page }) => {
  await mockProfile(page, ME);
  await page.goto('/profile');
  await expect(page.locator('[data-band]')).toHaveCount(5);
  const w = await page.locator('path.ribbon-breathe').evaluateAll((els) => els.slice(0, 5).map((e) => Number(e.getAttribute('stroke-width'))));
  // OVERHANG (41) is thicker than SLAB (27), which is thicker than DYNAMIC (3)
  expect(w[2]).toBeGreaterThan(w[0]!);
  expect(w[0]).toBeGreaterThan(w[4]!);
});

test('tapping a style expands it with its title progress', async ({ page }) => {
  await mockProfile(page, ME);
  await page.goto('/profile');
  await expect(page.locator('[data-style-detail]')).toHaveCount(0);
  await page.locator('[data-style-row="CRIMP"]').click();
  await expect(page.locator('[data-style-detail]')).toContainText('13 TO CRIMP II');
  await page.locator('[data-band="SLAB"]').dispatchEvent('click');
  await expect(page.locator('[data-style-row="SLAB"]')).toHaveAttribute('aria-expanded', 'true');
});

test.describe('motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('reduced motion leaves no animations running', async ({ page }) => {
    await mockProfile(page, ME);
    await page.goto('/profile');
    await expect(page.locator('[data-band]')).toHaveCount(5);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});

test('the ribbon breathes when motion is allowed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await mockProfile(page, ME);
  await page.goto('/profile');
  await expect(page.locator('[data-band]')).toHaveCount(5);
  expect(await page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0);
});

test('zero style points: five equal hairline bands, not an empty box', async ({ page }) => {
  await mockProfile(page, ME, ZERO_PROFILE);
  await page.goto('/profile');
  await expect(page.locator('[data-ribbon]')).toHaveAttribute('data-ribbon', 'empty');
  await expect(page.locator('[data-band]')).toHaveCount(5);
  await expect(page.locator('[data-level]')).toHaveText('01');
  await expect(page.locator('[data-ribbon-note]')).toHaveText('STYLES // AWAITING WALL MAP');
});

test('signed out: sign in, with the zero ribbon', async ({ page }) => {
  await mockProfile(page, null);
  await page.goto('/profile');
  await expect(page.getByRole('link', { name: 'SIGN IN' })).toBeVisible();
  await expect(page.locator('[data-band]')).toHaveCount(5);
});

test('a server error shows retry, never SIGN IN, and retry recovers', async ({ page }) => {
  let fail = true;
  await page.route('**/api/me', (r) =>
    fail ? r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : r.fulfill({ contentType: 'application/json', body: JSON.stringify(ME) }),
  );
  await page.route('**/api/me/profile', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(PROGRESS) }));
  await page.goto('/profile');
  await expect(page.locator('[data-retry]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'SIGN IN' })).toHaveCount(0);
  fail = false;
  await page.getByRole('button', { name: 'RETRY' }).click();
  await expect(page.locator('[data-level]')).toHaveText('07');
});

test('profile 500 while signed in: retry, not SIGN IN', async ({ page }) => {
  await mockProfile(page, ME, 500);
  await page.goto('/profile');
  await expect(page.locator('[data-retry]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'SIGN IN' })).toHaveCount(0);
});

test('NAME IT: lists FA rights, shows the filter rejection without naming a word, then saves', async ({ page }) => {
  await mockProfile(page, ME, WITH_RIGHTS);
  const posted: unknown[] = [];
  await page.route('**/api/fa-name', async (r) => {
    const body = r.request().postDataJSON() as { name: string };
    posted.push(body);
    if (body.name.toLowerCase().includes('bad')) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"name_not_allowed"}' });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ climbId: 'f1', name: body.name }) });
  });
  await page.goto('/profile');
  await expect(page.locator('[data-fa-right]')).toHaveCount(2);
  const form = page.getByRole('form', { name: 'Name Zone 7 V4' });
  await form.getByLabel('Name for Zone 7 V4').fill('bad name');
  await form.getByRole('button', { name: 'NAME IT' }).click();
  const err = form.locator('[data-name-error]');
  await expect(err).toContainText('NOT ALLOWED');
  await expect(err).not.toContainText(/bad/i);
  await form.getByLabel('Name for Zone 7 V4').fill('Low Tide');
  await form.getByRole('button', { name: 'NAME IT' }).click();
  await expect.poll(() => posted.length).toBe(2);
  expect(posted[1]).toEqual({ climbId: 'f1', name: 'Low Tide' });
});
