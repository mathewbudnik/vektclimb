import { expect, test } from '@playwright/test';
import { pendingLabel, weekOfLabel } from '../src/sessions/weekCopy';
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

const NEXT_MONDAY = new Date(new Date(`${MONDAYS[11]}T00:00:00Z`).getTime() + 7 * 86_400_000).toISOString().slice(0, 10);

test('a mid-week change shows as a pending line', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/weeks', (r) => r.fulfill(json(weeksFixture(3))));
  let body: unknown = null;
  await page.route('**/api/me/goal', (r) => {
    body = r.request().postDataJSON();
    return r.fulfill(json({ ...weeksFixture(3), nextGoal: { sessions: 4, from: NEXT_MONDAY } }));
  });
  await page.goto('/profile');
  await expect(page.locator('[data-week-pending]')).toHaveCount(0);
  await page.locator('[data-goal-open]').click();
  await page.locator('[data-goal-sheet]').getByRole('radio', { name: '4', exact: true }).click();
  await page.locator('[data-goal-save]').click();
  expect(body).toEqual({ sessions: 4 });
  await expect(page.locator('[data-week-pending]')).toHaveText(pendingLabel({ sessions: 4, from: NEXT_MONDAY }));
  await expect(page.locator('[data-week-pending]')).toContainText(/^Goal 4 from Mon \d+ \w{3}$/);
});

test('remove the goal waits for next Monday', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/weeks', (r) => r.fulfill(json(weeksFixture(3))));
  let body: unknown = null;
  await page.route('**/api/me/goal', (r) => {
    body = r.request().postDataJSON();
    return r.fulfill(json({ ...weeksFixture(3), nextGoal: { sessions: null, from: NEXT_MONDAY } }));
  });
  await page.goto('/profile');
  await page.locator('[data-goal-open]').click();
  await page.locator('[data-goal-remove]').click();
  await expect(page.locator('[data-goal-sheet]')).toHaveCount(0);
  expect(body).toEqual({ sessions: null });
  await expect(page.locator('[data-week-pending]')).toHaveText(pendingLabel({ sessions: null, from: NEXT_MONDAY }));
  await expect(page.locator('[data-week-pending]')).toContainText(/^No goal from Mon /);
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

for (const scheme of ['dark'] as const) {
  test(`goal module at 390 px ${scheme} fits and has no console errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text())); // unmocked requests 502 under preview
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: scheme });
    await mockProfile(page, ME);
    await page.route('**/api/me/weeks', (r) => r.fulfill(json(weeksFixture(3))));
    await page.goto('/profile');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 18, 20)');
    const box = await page.locator('[data-week-chart]').boundingBox();
    expect(box!.width).toBeGreaterThan(300);
    expect(box!.width).toBeLessThanOrEqual(390 - 32);
    expect(errors).toEqual([]);
  });
}
