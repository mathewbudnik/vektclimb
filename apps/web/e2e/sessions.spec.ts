import { expect, test } from '@playwright/test';
import { ME, mockProfile } from './profile.fixture';

// PROFILE > Sessions: weekly line, one card per gym-day, expandable climbs. All data is mocked.

const weeks = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'].map((weekStart, i) => ({
  weekStart,
  sends: i === 7 ? 4 : 0,
}));
const climb = (n: number, o: Record<string, unknown> = {}) => ({
  ascentId: `a${n}`, at: 1_795_000_000_000 + n, grade: 'V4', hold: 'Purple', wall: 'The Arch', flash: false, scored: true, reason: null, ...o,
});
const SESSIONS = {
  sessions: [
    {
      gym: 'sst', day: '2026-11-26', start: 1, end: 2, sends: 4, flashes: 1, scored: 2, xp: 40, walls: ['The Arch', 'Cave'],
      climbs: [climb(1, { flash: true }), climb(2), climb(3, { scored: false, reason: 'outside_hours' }), climb(4, { scored: false, reason: 'held' })],
    },
    { gym: 'sst', day: '2026-11-20', start: 1, end: 2, sends: 1, flashes: 0, scored: 1, xp: 10, walls: ['Cave'], climbs: [climb(5, { wall: 'Cave' })] },
  ],
  weeks,
};
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

test('cards render with the weekly line and expand to their climbs', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) => r.fulfill(json(SESSIONS)));
  await page.goto('/profile');
  await expect(page.locator('[data-weekly]')).toHaveAttribute('aria-label', 'Sends per week, last 8 weeks: 0, 0, 0, 0, 0, 0, 0, 4');
  const card = page.locator('[data-session="2026-11-26"]');
  await expect(card).toContainText('Thu 26 Nov');
  await expect(card).toContainText('The Arch, Cave');
  await expect(card).toContainText('4 sends · 1 flash');
  await expect(card).toContainText('+40 XP');
  await expect(card).toContainText('2 not scored');
  await expect(page.locator('[data-session]')).toHaveCount(2);
  const toggle = card.getByRole('button');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(card.locator('[data-session-climbs]')).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const rows = card.locator('[data-session-climbs] li');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toHaveText('V4 Purple on The Arch. Flashed');
  await expect(rows.nth(2)).toHaveText('V4 Purple on The Arch. Not scored: outside hours');
  expect((await toggle.boundingBox())?.height).toBeGreaterThanOrEqual(44);
});

test('two sessions on the same day at two gyms are two cards, each naming its gym', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text())); // unmocked requests 502 under preview
  const sameDay = {
    sessions: [
      { ...SESSIONS.sessions[0]!, gym: 'sst' },
      { ...SESSIONS.sessions[0]!, gym: 'memorial', walls: ['Entryway'], sends: 2, flashes: 0, scored: 2, xp: 20, climbs: [climb(9, { wall: 'Entryway' })] },
    ],
    weeks,
  };
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) => r.fulfill(json(sameDay)));
  await page.goto('/profile');
  const cards = page.locator('[data-session]');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText('Silver Street');
  await expect(cards.nth(1)).toContainText('Memorial City');
  await expect(cards.nth(1)).toContainText('Entryway');
  const ids = await cards.locator('button[aria-controls]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-controls')));
  expect(new Set(ids).size).toBe(2);
  await cards.nth(1).getByRole('button').click();
  await expect(cards.nth(1).locator('[data-session-climbs] li')).toHaveCount(1);
  await expect(cards.nth(0).locator('[data-session-climbs]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('empty state', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) => r.fulfill(json({ sessions: [], weeks })));
  await page.goto('/profile');
  await expect(page.getByText('No sessions yet. Log a climb and it shows up here.')).toBeVisible();
});

test('error state retries and recovers', async ({ page }) => {
  let fail = true;
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) => r.fulfill(fail ? json({ error: 'boom' }, 500) : json(SESSIONS)));
  await page.goto('/profile');
  await expect(page.locator('[data-sessions-error]')).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.locator('[data-session]')).toHaveCount(2);
});
