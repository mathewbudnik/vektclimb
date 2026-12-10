import { expect, test, type Page, type Route } from '@playwright/test';
import { mockAreas } from './areas.fixture';
import { mockFeed } from './crew.fixture';
import { ME } from './profile.fixture';

// The gym page (K14) against a mocked API: the map link, News (a post and a set), New this week, Classics,
// the staff post box, a refused post, delete, a viewer's Report, and the "not available" and signed-out screens.
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const T = Date.now();

const row = (climbId: string, over: Record<string, unknown> = {}) => ({
  climbId, wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', kind: 'boulder', holdColor: 'Yellow', holdColor2: null, setDate: T - 864e5, ...over,
});
const pagePayload = (over: Record<string, unknown> = {}) => ({
  gym: { slug: 'sst', name: 'Silver Street' },
  home: false,
  following: false,
  canPost: false,
  news: [
    { kind: 'set', id: 's1', at: T - 3_600_000, wallId: 'w1', wallName: 'Comp Wall 15', climbs: 2 },
    { kind: 'post', id: 'p1', at: T - 2 * 864e5, body: 'Hours: closed Monday for resetting', author: 'Sam', fromGym: false, canDelete: false },
  ],
  newThisWeek: [row('n1'), row('n2', { grade: 'V5' })],
  newThisWeekTotal: 2,
  classics: [row('k1', { grade: 'V3' })],
  ...over,
});

async function serve(page: Page, me: typeof ME | null = ME) {
  await mockFeed(page);
  await mockAreas(page);
  await page.route('**/api/me?gym=*', (r) => (me ? json(r, me) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
}

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
  return errors;
};

test('the map links to the gym page; News lists the set and the post newest first, and the set opens the wall', async ({ page }) => {
  const errors = collectErrors(page);
  await serve(page);
  await page.route('**/api/gyms/sst/page', (r) => json(r, pagePayload()));
  await page.goto('/');
  await page.locator('[data-open-zones]').click();
  await page.getByRole('button', { name: 'Gym page' }).click();
  await expect(page).toHaveURL(/\/gym\/sst$/);
  const news = page.locator('[data-news-set], [data-news-post]');
  await expect(news).toHaveCount(2);
  await expect(news.first()).toHaveAttribute('data-news-set', 'w1');
  await expect(news.nth(1)).toContainText('Hours: closed Monday for resetting');
  await expect(news.nth(1)).toContainText('Staff');
  await expect(page.locator('[data-news-set] a')).toHaveAttribute('href', '/?wall=w1&gym=sst');
  expect(errors).toEqual([]);
});

test('New this week and Classics rows open the climb', async ({ page }) => {
  await serve(page);
  await page.route('**/api/gyms/sst/page', (r) => json(r, pagePayload()));
  await page.route('**/api/climbs/*', (r) => json(r, { error: 'offline' }, 502));
  await page.goto('/gym/sst');
  await expect(page.locator('[data-new-climb]')).toHaveCount(2);
  await expect(page.locator('[data-classic]')).toHaveCount(1);
  await page.locator('[data-new-climb="n1"] a').click();
  await expect(page).toHaveURL(/\/climb\/n1$/);
  await page.goBack();
  await page.locator('[data-classic="k1"] a').click();
  await expect(page).toHaveURL(/\/climb\/k1$/);
});

test('staff: post sends { body } and shows after the refetch; a refusal keeps the text; Delete confirms then sends DELETE', async ({ page }) => {
  const errors = collectErrors(page);
  await serve(page);
  const calls: string[] = [];
  let posts: unknown[] = [];
  let refuse = true;
  await page.route('**/api/gyms/sst/page', (r) => json(r, pagePayload({ canPost: true, news: posts })));
  await page.route('**/api/gyms/sst/posts', (r) => {
    calls.push(`POST ${r.request().postData()}`);
    if (refuse) return json(r, { error: 'post_not_allowed' }, 400);
    posts = [{ kind: 'post', id: 'p9', at: T, body: 'Hours: closed Monday for resetting', author: 'Sam', fromGym: false, canDelete: true }];
    return json(r, { id: 'p9' }, 201);
  });
  await page.route('**/api/gyms/sst/posts/*', (r) => {
    calls.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`);
    posts = [];
    return r.fulfill({ status: 204 });
  });
  await page.goto('/gym/sst');
  const box = page.locator('#gym-post');
  await box.fill('Hours: closed Monday for resetting');
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: "That post has words that aren't allowed." })).toBeVisible();
  await expect(box).toHaveValue('Hours: closed Monday for resetting');

  refuse = false;
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page.locator('[data-news-post="p9"]')).toContainText('Hours: closed Monday for resetting');
  expect(calls.filter((c) => c.startsWith('POST'))).toEqual(['POST {"body":"Hours: closed Monday for resetting"}', 'POST {"body":"Hours: closed Monday for resetting"}']);
  await expect(box).toHaveValue('');

  await page.getByRole('button', { name: 'Delete this post' }).click();
  await page.getByRole('group', { name: 'Delete this post' }).getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('[data-news-post]')).toHaveCount(0);
  expect(calls).toContain('DELETE /api/gyms/sst/posts/p9');
  expect(errors).toEqual([]);
});

test('a viewer has no post box; Report on a post sends a gym_post report and says thanks', async ({ page }) => {
  await serve(page);
  const reports: unknown[] = [];
  await page.route('**/api/gyms/sst/page', (r) => json(r, pagePayload()));
  await page.route('**/api/reports/mine', (r) => json(r, { items: [] }));
  await page.route('**/api/reports', (r) => {
    reports.push(r.request().postDataJSON());
    return json(r, { ok: true });
  });
  await page.goto('/gym/sst');
  await expect(page.locator('[data-news-post="p1"]')).toBeVisible();
  await expect(page.locator('[data-post-box]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Report', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Report this post' })).toBeVisible();
  await page.locator('[data-reason]').first().click();
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText("Thanks. We'll take a look.")).toBeVisible();
  expect(reports).toHaveLength(1);
  expect(reports[0]).toMatchObject({ targetType: 'gym_post', targetId: 'p1' });
  expect(typeof (reports[0] as { reason: unknown }).reason).toBe('string');
});

test("a slug that isn't a gym, and a known slug the server calls gym_not_found, both say the gym isn't available", async ({ page }) => {
  await serve(page);
  const asked: string[] = [];
  await page.route('**/api/gyms/nowhere/**', (r) => {
    asked.push(r.request().url());
    return json(r, { error: 'gym_not_found' }, 404);
  });
  await page.goto('/gym/nowhere');
  await expect(page.getByText("This gym isn't available.")).toBeVisible();
  expect(asked).toEqual([]);

  await page.route('**/api/gyms/sst/page', (r) => json(r, { error: 'gym_not_found' }, 404));
  await page.goto('/gym/sst');
  await expect(page.getByText("This gym isn't available.")).toBeVisible();
});

test('signed out: the map has no Gym page link and /gym/sst asks to sign in', async ({ page }) => {
  await serve(page, null);
  let asked = 0;
  await page.route('**/api/gyms/sst/page', (r) => {
    asked++;
    return json(r, { error: 'unauthorized' }, 401);
  });
  await page.goto('/');
  await page.locator('[data-open-zones]').click();
  await expect(page.locator('[data-gym-sheet]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gym page' })).toHaveCount(0);
  await page.goto('/gym/sst');
  await expect(page.getByText("Sign in to see this gym's page.")).toBeVisible();
  expect(asked).toBe(0);
});

test('Follow sends PUT and reads Following; tapping again sends DELETE; a failed save restores the button and says so', async ({ page }) => {
  const errors = collectErrors(page);
  await serve(page);
  const calls: string[] = [];
  let following = false;
  let fail = false;
  await page.route('**/api/gyms/memorial/page', (r) =>
    json(r, pagePayload({ gym: { slug: 'memorial', name: 'Memorial City' }, home: false, following })));
  await page.route('**/api/gyms/memorial/follow', (r) => {
    const method = r.request().method();
    calls.push(`${method} ${new URL(r.request().url()).pathname}`);
    if (fail) return json(r, { error: 'server_error' }, 500);
    following = method === 'PUT';
    return json(r, { following });
  });
  await page.goto('/gym/memorial');
  const btn = page.getByRole('button', { name: /^(Follow|Following)$/ });
  await expect(btn).toHaveText('Follow');
  await btn.click();
  await expect(btn).toHaveText('Following');
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await btn.click();
  await expect(btn).toHaveText('Follow');
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  expect(calls).toEqual(['PUT /api/gyms/memorial/follow', 'DELETE /api/gyms/memorial/follow']);

  fail = true;
  await btn.click();
  await expect(page.getByText("Couldn't save. Try again.")).toBeVisible();
  await expect(btn).toHaveText('Follow');
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

test('the home gym shows "Home gym" and no Follow button', async ({ page }) => {
  const errors = collectErrors(page);
  await serve(page);
  await page.route('**/api/gyms/sst/page', (r) => json(r, pagePayload({ home: true })));
  await page.goto('/gym/sst');
  await expect(page.getByText('Home gym', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Follow|Following)$/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});
