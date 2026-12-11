import { expect, test, type Page, type Route } from '@playwright/test';
import { ME, mockCrew } from './crew.fixture';

// The first-run setup list on the Feed (K22) against a mocked API.
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const NONE = { notifications: false, follow: false, climb: false, invite: false };
const list = (done: Partial<typeof NONE> = {}, show = true) => ({ show, done: { ...NONE, ...done } });
const lena = { userId: 'u7', name: 'Lena', ink: null, grade: 'V4', followable: true, following: false };

async function serve(page: Page, checklist: () => unknown | number) {
  await mockCrew(page, ME);
  await page.route('**/api/feed?*', (r) => json(r, { cards: [], nextBefore: null, caughtUp: true, suggestions: [lena] }));
  await page.route('**/api/me/checklist', (r) => {
    const v = checklist();
    return typeof v === 'number' ? json(r, { error: 'nope' }, v) : json(r, v);
  });
}

const card = (page: Page) => page.locator('[data-checklist]');

test('a new account sees Get set up, 0 of 4 and four rows', async ({ page }) => {
  await serve(page, () => list());
  await page.goto('/feed');
  await expect(card(page).getByRole('heading', { name: 'Get set up' })).toBeVisible();
  await expect(card(page)).toContainText('0 of 4 done');
  await expect(card(page).locator('li[data-step]')).toHaveCount(4);
});

test('Follow a friend opens Following, and following someone ticks it with no reload', async ({ page }) => {
  let state = list();
  await serve(page, () => state);
  await page.route('**/api/follows/u7', (r) => {
    state = list({ follow: true });
    return json(r, { ok: true });
  });
  await page.goto('/feed?view=gym');
  await card(page).getByRole('button', { name: 'Follow a friend' }).click();
  await expect(page.locator('[data-feed-view]')).toHaveAttribute('data-feed-view', 'following');
  await page.locator('[data-follow="u7"]').click();
  await expect(card(page).locator('[data-step="follow"]')).toHaveAttribute('data-done', 'true');
  await expect(card(page)).toContainText('1 of 4 done');
});

test('Invite a friend shares the link, tells the server and ticks', async ({ page }) => {
  let state = list();
  let marked = 0;
  await page.addInitScript(() => {
    (navigator as unknown as { share: () => Promise<void> }).share = () => Promise.resolve();
  });
  await serve(page, () => state);
  await page.route('**/api/me/checklist/invited', (r) => {
    marked += 1;
    state = list({ invite: true });
    return json(r, { ok: true });
  });
  await page.goto('/feed');
  await card(page).getByRole('button', { name: 'Invite a friend' }).click();
  await expect(card(page).locator('[data-step="invite"]')).toHaveAttribute('data-done', 'true');
  expect(marked).toBe(1);
});

test('Hide posts, removes the card, and it stays gone after a reload', async ({ page }) => {
  let state = list();
  let hid = 0;
  await serve(page, () => state);
  await page.route('**/api/me/checklist/hide', (r) => {
    hid += 1;
    state = list({}, false);
    return json(r, { ok: true });
  });
  await page.goto('/feed');
  await card(page).getByRole('button', { name: 'Hide the setup list' }).click();
  await expect(card(page)).toHaveCount(0);
  expect(hid).toBe(1);
  await page.reload();
  await expect(page.locator('[data-feed-view]')).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test('a failed Hide keeps the card and says so', async ({ page }) => {
  await serve(page, () => list());
  await page.route('**/api/me/checklist/hide', (r) => json(r, { error: 'boom' }, 500));
  await page.goto('/feed');
  await card(page).getByRole('button', { name: 'Hide the setup list' }).click();
  await expect(card(page).getByText("Couldn't hide it. Try again.")).toBeVisible();
  await expect(card(page).locator('li[data-step]')).toHaveCount(4);
});

test('an older server (404) shows no card and throws nothing', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serve(page, () => 404);
  await page.goto('/feed');
  await expect(page.locator('[data-feed-view]')).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});
