import { expect, test } from '@playwright/test';
import { ME, mockProfile } from './profile.fixture';

// You > This week: set a weekly goal from the goal sheet. The weeks API is mocked here (not in mockProfile yet).

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** The Monday of this week, then 11 before it, as YYYY-MM-DD. */
const mondays = (() => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 12 }, (_, i) => {
    const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * (11 - i));
    return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`;
  });
})();

const week = (weekStart: string, i: number, goal: number | null) => {
  const sessions = i === 11 ? 2 : i % 4;
  return {
    weekStart,
    goal,
    sessions,
    met: goal === null ? sessions > 0 : sessions >= goal,
    sessionDays: Array.from({ length: sessions }, (_, k) => {
      const [y, m, d] = weekStart.split('-').map(Number) as [number, number, number];
      return { day: new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10), gym: 'sst', ascentIds: [`a${i}-${k}`] };
    }),
    sends: sessions * 3,
    flashes: sessions,
    hardest: null,
  };
};
const weeksBody = (goal: number | null) => ({
  goal,
  nextGoal: null,
  streak: 0,
  bestStreak: 3,
  weeks: mondays.map((m, i) => week(m, i, goal)),
});

test('set a goal from This week', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/weeks', (r) => r.fulfill(json(weeksBody(null))));
  let body: unknown = null;
  await page.route('**/api/me/goal', (r) => {
    body = r.request().postDataJSON();
    return r.fulfill(json(weeksBody(3)));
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
  await page.route('**/api/me/weeks', (r) => r.fulfill(json(weeksBody(null))));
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
