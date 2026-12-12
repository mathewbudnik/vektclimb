import { expect, test, type Page, type Route } from '@playwright/test';
import { mockAreas } from './areas.fixture';
import { mockFeed } from './crew.fixture';
import { ME } from './profile.fixture';

// The Gym tab's Spray walls section and the gym-wide pages it opens (climbs, lists, leaderboard), against a mocked API.
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const W = '11111111-1111-4111-8111-111111111111';
const PHOTO = '33333333-3333-4333-8333-333333333333';
const PROBLEM = 'aaaaaaaa-0000-4000-8000-000000000001';
const wall = { id: W, name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: PHOTO, width: 1200, height: 900, version: 1 }, problemCount: 128 };
const card = {
  id: PROBLEM, name: 'Night Shift', grade: 6, footRule: { key: 'marked', text: null }, tags: [], status: 'published', hidden: false, own: false,
  setter: { userId: 'u9', name: 'Test Climber' }, publishedAt: Date.UTC(2026, 11, 11), updatedAt: Date.UTC(2026, 11, 11), holds: '', gone: 0,
  sends: 2, likes: 1, comments: 1, sent: true, liked: true, benchmark: false,
};

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
};

async function serve(page: Page) {
  const lists: string[] = [];
  const boards: string[] = [];
  await mockFeed(page);
  await mockAreas(page);
  await page.route('**/api/me?gym=*', (r) => json(r, ME));
  await page.route('**/api/me', (r) => json(r, ME));
  await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
  await page.route('**/api/gyms/sst/page', (r) => json(r, { gym: { slug: 'sst', name: 'Silver Street' }, home: true, following: false, canPost: false, news: [], newThisWeek: [], newThisWeekTotal: 0, classics: [] }));
  await page.route('**/api/gyms/sst/spray-walls', (r) => json(r, { canEdit: false, canAdd: false, walls: [wall] }));
  await page.route('**/api/spray/photos/*', (r) =>
    r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="9"><rect width="12" height="9" fill="#888"/></svg>' }),
  );
  await page.route(`**/api/spray/photos/${PHOTO}/problems?*`, (r) => {
    lists.push(new URL(r.request().url()).searchParams.toString());
    return json(r, { items: [card], nextCursor: null, total: 1 });
  });
  await page.route(`**/api/spray/walls/${W}/lists`, (r) => json(r, { canEdit: false, gym: [], saved: { count: 0, sent: 0, onPhoto: 0 }, mine: [] }));
  await page.route('**/api/gyms/sst/spray-leaderboard?*', (r) => {
    const period = new URL(r.request().url()).searchParams.get('period')!;
    boards.push(period);
    return json(r, {
      rows: [
        { rank: 1, userId: 'u2', name: 'Lena R', ink: null, sends: period === 'month' ? 41 : 90, hardest: 9, you: false },
        { rank: 2, userId: ME.id, name: 'Me', ink: null, sends: 19, hardest: 8, you: true },
      ],
    });
  });
  return { lists, boards };
}

test('the Gym tab section lists the wall and opens Liked, Lists and the leaderboard, with Back to the gym', async ({ page }) => {
  const errors = collectErrors(page);
  const seen = await serve(page);
  await page.goto('/gym/sst');
  const row = page.locator(`[data-spray-wall="${W}"]`);
  await expect(row).toContainText('40° wall');
  await expect(row).toContainText('128 climbs');
  await expect(row.locator('img')).toHaveAttribute('src', /^blob:/);

  await page.getByRole('link', { name: 'Liked', exact: true }).click();
  await expect(page).toHaveURL(/\/spray\/gym\/sst\/climbs\?show=liked$/);
  await expect(page.getByRole('heading', { name: 'Liked' })).toBeVisible();
  const climb = page.locator(`[data-gym-wall="${W}"] [data-problem-card="${PROBLEM}"]`);
  await expect(climb).toContainText('Night Shift');
  await expect(climb).toContainText('V6');
  await expect(climb).toHaveAttribute('href', new RegExp(`^/spray/problem/${PROBLEM}\\?list=`));
  expect(seen.lists.at(-1)).toContain('liked=1');

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/gym\/sst$/);
  await page.getByRole('link', { name: 'Lists' }).click();
  await expect(page.locator(`[data-wall-lists]`)).toContainText('New list');
  await expect(page.getByRole('heading', { name: '40° wall' })).toBeVisible();

  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('link', { name: 'Leaderboard' }).click();
  await expect(page.locator('[data-board-row]')).toHaveCount(2);
  await expect(page.locator('[data-you]')).toContainText('You');
  await page.getByRole('tab', { name: 'All time' }).click();
  await expect(page.locator('[data-board-row="1"]')).toContainText('90');
  expect(seen.boards).toEqual(['month', 'all']);
  await expect(page.locator('a[aria-current="page"]')).toContainText('Gym');
  expect(errors).toEqual([]);
});
