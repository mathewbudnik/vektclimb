import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import { mockFeed } from './crew.fixture';
import { ME, mockProfile } from './profile.fixture';

// Custom lists (K11) against a mocked API: Add to list on a climb page, You → Lists, the owner's list page
// (rename, Public, Share, delete), a retired climb, a list that isn't available, and someone else's list.
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const T = Date.now();

const climbPage = (over: Record<string, unknown> = {}) => ({
  id: 'c1', gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', gradeNumeric: 4, kind: 'boulder', holdColor: '#f5d90a', holdColor2: null,
  setDate: T - 864e5, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 0, recentSenders: [], youSent: false, youProject: false, live: true, rating: null,
  ...over,
});
const item = (climbId: string, over: Record<string, unknown> = {}) => ({
  climbId, gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', kind: 'boulder', holdColor: 'Yellow', holdColor2: null, live: true, youSent: false, addedAt: T, ...over,
});
const listPage = (over: Record<string, unknown> = {}) => ({
  id: 'L1', name: 'Arch warm-ups', public: false, own: true, owner: { id: 'me', name: 'Mat' }, items: [item('c1'), item('old', { grade: 'V2', live: false })], updatedAt: T, ...over,
});

type Call = string;
async function serve(page: Page, calls: Call[], opts: { putStatus?: number } = {}) {
  await mockFeed(page);
  await mockProfile(page, ME);
  await page.route('**/api/gyms/sst', (r) => json(r, { error: 'offline' }, 502));
  await page.route('**/api/climbs/c1', (r) => json(r, climbPage()));
  let mine = [
    { id: 'L1', name: 'Arch warm-ups', public: false, count: 2, updatedAt: T },
    { id: 'L2', name: 'Projects', public: true, count: 0, updatedAt: T - 1 },
  ];
  let has = new Set<string>();
  await page.route('**/api/me/lists*', (r) => {
    const withClimb = new URL(r.request().url()).searchParams.get('climb');
    return json(r, { lists: mine.map((l) => ({ ...l, ...(withClimb ? { has: has.has(l.id) } : {}) })) });
  });
  await page.route('**/api/lists', (r) => {
    calls.push(`${r.request().method()} /api/lists ${r.request().postData()}`);
    mine = [...mine, { id: 'L3', name: 'Weekend', public: false, count: 0, updatedAt: T }];
    return json(r, { id: 'L3' }, 201);
  });
  await page.route('**/api/lists/*/climbs/*', (r) => {
    const path = new URL(r.request().url()).pathname;
    calls.push(`${r.request().method()} ${path}`);
    if (opts.putStatus && r.request().method() === 'PUT') return json(r, { error: 'climb_retired' }, opts.putStatus);
    const id = path.split('/')[3]!;
    if (r.request().method() === 'PUT') has.add(id);
    else has.delete(id);
    return json(r, { added: true, count: 1 });
  });
}

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text())); // unmocked requests 502 under preview
  return errors;
};

test('Add to list: tap a list, a refusal reverts it, and Create and add makes a list then adds the climb', async ({ page }) => {
  const errors = collectErrors(page);
  const calls: Call[] = [];
  await serve(page, calls);
  await page.goto('/climb/c1');
  await page.locator('[data-add-to-list]').click();
  const rows = page.locator('[data-list-choice]');
  await expect(rows).toHaveCount(2);
  await rows.first().click();
  await expect(rows.first()).toHaveAttribute('aria-checked', 'true');
  expect(calls).toContain('PUT /api/lists/L1/climbs/c1');

  await page.locator('input[maxlength="40"]').fill('Weekend');
  await page.getByRole('button', { name: 'Create and add' }).click();
  await expect.poll(() => calls.filter((c) => c.startsWith('PUT /api/lists/L3'))).toHaveLength(1);
  expect(calls.findIndex((c) => c.startsWith('POST /api/lists '))).toBeLessThan(calls.indexOf('PUT /api/lists/L3/climbs/c1'));
  expect(calls.find((c) => c.startsWith('POST /api/lists '))).toContain('"name":"Weekend"');
  expect(errors).toEqual([]);
});

test('Add to list: a retired climb (409 climb_retired) puts the row back and says why', async ({ page }) => {
  const calls: Call[] = [];
  await serve(page, calls, { putStatus: 409 });
  await page.goto('/climb/c1');
  await page.locator('[data-add-to-list]').click();
  const row = page.locator('[data-list-choice="L2"]');
  await row.click();
  await expect(page.getByRole('alert').filter({ hasText: 'This climb is no longer on the wall.' })).toBeVisible();
  await expect(row).toHaveAttribute('aria-checked', 'false');
});

test('You shows Lists with the count, /lists shows both rows, and a row opens the list', async ({ page }) => {
  const calls: Call[] = [];
  await serve(page, calls);
  await page.route('**/api/lists/L1', (r) => json(r, listPage()));
  await page.goto('/profile');
  const entry = page.locator('[data-lists-entry]');
  await expect(entry).toContainText('Lists');
  await expect(entry).toContainText('2');
  await entry.click();
  await expect(page).toHaveURL(/\/lists$/);
  await expect(page.locator('[data-list-row]')).toHaveCount(2);
  await page.locator('[data-list-row="L1"] a').click();
  await expect(page).toHaveURL(/\/lists\/L1$/);
  await expect(page.locator('[data-list-page="L1"]')).toContainText('Arch warm-ups');
});

test("the owner's page: retired row, rename, Public, Share copies the link, delete lands on /lists", async ({ page, context }: { page: Page; context: BrowserContext }) => {
  const errors = collectErrors(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }));
  const calls: Call[] = [];
  await serve(page, calls);
  let current = listPage();
  await page.route('**/api/lists/L1', (r) => {
    const method = r.request().method();
    if (method === 'GET') return json(r, current);
    calls.push(`${method} ${r.request().postData() ?? ''}`);
    if (method === 'PATCH') current = { ...current, ...JSON.parse(r.request().postData() ?? '{}') };
    return method === 'DELETE' ? r.fulfill({ status: 204 }) : json(r, { ok: true });
  });
  await page.goto('/lists/L1');
  const view = page.locator('[data-list-page="L1"]');
  await expect(view).toContainText('By you');
  await expect(page.locator('[data-list-item]')).toHaveCount(2);
  await expect(page.locator('[data-list-retired]')).toHaveText('No longer on the wall');
  await expect(page.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Rename' }).click();
  await page.locator('#list-rename').fill('Sunday sends');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => calls.some((c) => c === 'PATCH {"name":"Sunday sends"}')).toBe(true);
  await expect(view).toContainText('Sunday sends');

  await page.getByRole('switch', { name: 'Public' }).click();
  await expect.poll(() => calls.some((c) => c === 'PATCH {"public":true}')).toBe(true);
  const share = page.getByRole('button', { name: 'Share', exact: true });
  await expect(share).toBeVisible();
  await share.click();
  await expect(page.locator('[data-share-note="copied"]')).toHaveText('Link copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/lists\/L1$/);

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText("Delete this list? This can't be undone.")).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/\/lists$/);
  expect(calls).toContain('DELETE ');
  expect(errors).toEqual([]);
});

test("a list that isn't available says so", async ({ page }) => {
  await serve(page, []);
  await page.route('**/api/lists/L9', (r) => json(r, { error: 'not_found' }, 404));
  await page.goto('/lists/L9');
  await expect(page.getByText("This list isn't available.")).toBeVisible();
});

test("someone else's public list: By Lena, Report this list, Share, no Delete", async ({ page }) => {
  await serve(page, []);
  await page.route('**/api/lists/L5', (r) => json(r, listPage({ id: 'L5', name: 'Lena picks', public: true, own: false, owner: { id: 'u7', name: 'Lena' } })));
  await page.goto('/lists/L5');
  const view = page.locator('[data-list-page="L5"]');
  await expect(view).toContainText('By Lena');
  await expect(page.getByRole('button', { name: 'Report this list' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Rename' })).toHaveCount(0);
});
