import { expect, test, type Page, type Route } from '@playwright/test';
import { ME, mockCrew } from './crew.fixture';

// The climber page (K10) against a mocked API: a name in the feed opens it, a private or missing one says so, Follow
// posts and rolls back, and Settings → Privacy has the Private account switch.
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const T = Date.now();

const person = (userId: string, name: string) => ({ userId, name, ink: null, grade: null, followable: false, following: true });
const card = (id: string, who: ReturnType<typeof person>, own = false) => ({
  type: 'session', id, at: T - 3_600_000, person: who, gym: 'sst', day: '2026-12-08', start: T - 7_200_000, end: T - 3_600_000, private: false, own,
  piecesTaken: [], pieceNames: [], sends: 3, hardest: 'V4', flashes: 1, grades: [{ grade: 'V4', hold: 'Purple' }], moreGrades: 0, faNames: [],
  reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] }, comments: 0,
});
const pyr = (sends: number) => ({ sends, flashes: sends ? 1 : 0, hardest: sends ? 6 : null, rows: sends ? [{ grade: 6, sends: 1, flashes: 0 }, { grade: 4, sends: sends - 1, flashes: 1 }] : [] });
const climber = (over: Record<string, unknown> = {}) => ({
  userId: 'u7', name: 'Lena', own: false, privateAccount: false, followable: false, following: true,
  climbing: {
    hardest: 6, hardestFlash: 4, pyramid: { d30: pyr(5), d90: pyr(8), all: pyr(12) },
    sessions: [
      { id: 'u7:sst:2026-12-08', gym: 'sst', day: '2026-12-08', sends: 3, flashes: 1, hardest: 'V6' },
      { id: 'u7:sst:2026-12-01', gym: 'sst', day: '2026-12-01', sends: 2, flashes: 0, hardest: 'V4' },
    ],
  },
  ...over,
});

async function serve(page: Page) {
  await mockCrew(page, ME);
  await page.route('**/api/feed?*', (r) =>
    json(r, { cards: [card('s1', person('u7', 'Lena')), card('s2', person('u8', 'A climber')), card('s3', person(ME.id, 'Mat'), true)], nextBefore: null, caughtUp: true, suggestions: null }),
  );
  await page.route('**/api/climbers/u7', (r) => json(r, climber()));
  await page.route('**/api/climbers/u9', (r) => json(r, { error: 'not_found' }, 404));
}

test('a name in the feed opens the climber page, and a session row opens the session', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text())); // unmocked requests 502 under preview
  await serve(page);
  await page.goto('/feed');
  await expect(page.locator('[data-feed-card="session"]')).toHaveCount(3);
  await expect(page.locator('[data-feed-card="session"]').nth(1).locator('[data-climber-link]')).toHaveCount(0);
  await expect(page.locator('[data-feed-card="session"]').nth(2).locator('[data-climber-link]')).toHaveCount(0);
  await expect(page.locator('[data-feed-card="session"]').nth(2)).toContainText('You');

  await page.locator('[data-climber-link="u7"]').first().click();
  await expect(page).toHaveURL(/\/climber\/u7$/);
  const view = page.locator('[data-climber-page="u7"]');
  await expect(view).toContainText('Lena');
  await expect(view).toContainText('Hardest');
  await expect(view).toContainText('V6');
  await expect(view.locator('[data-pyramid]').first()).toBeVisible();
  await expect(page.locator('[data-climber-session]')).toHaveCount(2);

  await page.locator('[data-climber-session]').first().click();
  await expect(page).toHaveURL(/\/session\/u7/);
  expect(errors).toEqual([]);
});

test('a climber that is not available says so and goes back to the Feed', async ({ page }) => {
  await serve(page);
  await page.goto('/climber/u9');
  await expect(page.getByText("This climber isn't available.")).toBeVisible();
  await page.getByRole('link', { name: 'Back to Feed' }).click();
  await expect(page).toHaveURL(/\/feed/);
});

test('a private account shows the name and Follow; Follow posts, and a failed save flips back', async ({ page }) => {
  await serve(page);
  await page.route('**/api/climbers/u10', (r) => json(r, climber({ userId: 'u10', name: 'Pia', privateAccount: true, followable: true, following: false, climbing: null })));
  const posts: string[] = [];
  let fail = false;
  await page.route('**/api/follows/u10', (r) => {
    posts.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`);
    return fail ? json(r, { error: 'boom' }, 500) : json(r, { ok: true });
  });
  await page.goto('/climber/u10');
  const view = page.locator('[data-climber-page="u10"]');
  await expect(view).toContainText('Pia');
  await expect(view).toContainText('This account is private.');
  await expect(view).not.toContainText('Hardest');
  await view.getByRole('button', { name: 'Follow', exact: true }).click();
  await expect(view.getByRole('button', { name: 'Following' })).toBeVisible();
  expect(posts).toEqual(['POST /api/follows/u10']);

  // Reload as not following again, and make the save fail.
  fail = true;
  await page.route('**/api/climbers/u10', (r) => json(r, climber({ userId: 'u10', name: 'Pia', privateAccount: true, followable: true, following: false, climbing: null })));
  await page.reload();
  await page.locator('[data-climber-page="u10"]').getByRole('button', { name: 'Follow', exact: true }).click();
  await expect(page.getByText('Couldn’t save. Try again.')).toBeVisible();
  await expect(page.locator('[data-climber-page="u10"]').getByRole('button', { name: 'Follow', exact: true })).toBeVisible();
});

test('Settings → Privacy has the Private account switch, and it posts privateAccount true', async ({ page }) => {
  await serve(page);
  await page.unroute('**/api/me?gym=*');
  await page.route('**/api/me?gym=*', (r) => json(r, { ...ME, showName: true, privateAccount: false }));
  const posts: unknown[] = [];
  await page.route('**/api/me/privacy', (r) => (posts.push(r.request().postDataJSON()), json(r, { ok: true })));
  await page.goto('/settings');
  const toggle = page.getByRole('switch', { name: 'Private account' });
  await expect(toggle).not.toBeChecked();
  await expect(page.getByText('Others see only your name on your profile.', { exact: false })).toBeVisible();
  await toggle.click();
  await expect(toggle).toBeChecked();
  expect(posts).toEqual([{ privateAccount: true }]);
});
