import { expect, test } from '@playwright/test';
import { weekOfLabel } from '../src/sessions/weekCopy';
import { ME, MONDAYS, mockProfile, weeksFixture } from './profile.fixture';

// You > This week: set a weekly goal from the goal sheet. The weeks API is mocked per test with weeksFixture.

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

test('set a goal from This week', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/weeks', (r) => r.fulfill(json(weeksFixture(null))));
  let body: unknown = null;
  await page.route('**/api/me/goal', (r) => {
    body = r.request().postDataJSON();
    return r.fulfill(json(weeksFixture(3)));
  });
  await page.goto('/profile');
  await page.locator('[data-goal-open]').click();
  const sheet = page.locator('[data-goal-sheet]');
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('Weekly goal');
  await sheet.getByRole('radio', { name: '3', exact: true }).click();
  await page.locator('[data-goal-save]').click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('[data-week-hero]')).toContainText('2 of 3 sessions');
  expect(body).toEqual({ sessions: 3 });
  await expect(page.locator('[data-goal-open]')).toHaveAttribute('aria-expanded', 'false');
});

test('a failed save keeps the sheet open and focus inside it', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/weeks', (r) => r.fulfill(json(weeksFixture(null))));
  await page.route('**/api/me/goal', (r) => r.fulfill(json({ error: 'boom' }, 500)));
  await page.goto('/profile');
  await page.locator('[data-goal-open]').click();
  const sheet = page.locator('[role=dialog]');
  await page.locator('[data-goal-save]').click();
  await expect(sheet.getByRole('alert')).toHaveText("Couldn't save. Try again.");
  await expect(sheet).toBeVisible();
  for (const key of ['Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))).toBe(true);
  }
});

test('picking a past week shows that week and Back returns', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/weeks', (r) => r.fulfill(json(weeksFixture(3))));
  await page.goto('/profile');
  const module = page.locator('[data-week-module]');
  await expect(module.locator('h2').first()).toHaveText('This week');
  await module.getByRole('button', { name: /^Week of /i }).nth(5).click();
  await expect(module.locator('h2').first()).toHaveText(weekOfLabel(MONDAYS[5]!));
  await expect(page.locator('[data-week-back]')).toBeVisible();
  await page.locator('[data-week-back]').click();
  await expect(module.locator('h2').first()).toHaveText('This week');
  await expect(page.locator('[data-week-back]')).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`goal module at 390 px ${scheme} fits and has no console errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text())); // unmocked requests 502 under preview
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: scheme });
    await mockProfile(page, ME);
    await page.route('**/api/me/weeks', (r) => r.fulfill(json(weeksFixture(3))));
    await page.goto('/profile');
    await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
    const box = await page.locator('[data-week-chart]').boundingBox();
    expect(box!.width).toBeGreaterThan(300);
    expect(box!.width).toBeLessThanOrEqual(390 - 32);
    expect(errors).toEqual([]);
  });
}
