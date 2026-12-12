import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import { mockAreas } from './areas.fixture';
import { mockFeed } from './crew.fixture';
import { ME } from './profile.fixture';

// Browsing a spray wall's problems (S4) against a mocked API: the list, search, filters, paging, the photo fetched once, previous
// and next, staff foot-rule presets, offline and errors. The photo is drawn in the page; the holds, pages and problems come from
// the mock. A real worker, a phone and airplane mode are checked by hand (docs/STATUS.md).
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const WALL = '11111111-1111-4111-8111-111111111111';
const PHOTO = '33333333-3333-4333-8333-333333333333';
const W = 1200;
const H = 900;
const OFFLINE_CACHED = "You're offline. Showing what was loaded earlier.";
const OFFLINE_MISSING = "You're offline. These problems need a connection.";
type Pt = [number, number];

const HOLDS = Array.from({ length: 12 }, (_, i) => {
  const cx = 0.14 + (i % 4) * 0.24;
  const cy = 0.2 + Math.floor(i / 4) * 0.3;
  const d = 0.04;
  return { id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, points: [[cx - d, cy - d], [cx + d, cy - d], [cx + d, cy + d], [cx - d, cy + d]] as Pt[] };
});

const NAMES = ['Crimp line', 'Slab dance', 'Roof gaston', 'Pinch me', 'Arete lean'];
// Seven problems sit in V3 to V5; the rest are V0 to V2.
const MIDDLE = new Map([[2, 3], [9, 4], [17, 5], [25, 4], [33, 3], [41, 5], [52, 4]]);
const idOf = (i: number) => `aaaaaaaa-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
const CARDS = Array.from({ length: 60 }, (_, i) => ({
  id: idOf(i),
  name: `${NAMES[i % 5]} ${i + 1}`,
  grade: MIDDLE.get(i) ?? i % 3,
  footRule: { key: 'marked', text: null },
  tags: [] as string[],
  status: 'published' as const,
  hidden: false,
  own: false,
  setter: { userId: 'u9', name: 'Sam' },
  publishedAt: Date.UTC(2026, 10, 1) + (60 - i) * 3_600_000,
  updatedAt: Date.UTC(2026, 10, 1) + (60 - i) * 3_600_000,
  holds: `s${HOLDS[0]!.id},s${HOLDS[1]!.id},h${HOLDS[2]!.id},h${HOLDS[3]!.id},f${HOLDS[4]!.id},t${HOLDS[5]!.id}`,
  gone: 0,
  sends: 0,
  likes: 0,
  sent: false,
  liked: false,
  benchmark: false,
}));

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
};

async function testJpeg(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(([w, h]) => {
    const c = document.createElement('canvas');
    c.width = w!;
    c.height = h!;
    const g = c.getContext('2d')!;
    g.fillStyle = '#777';
    g.fillRect(0, 0, w!, h!);
    return c.toDataURL('image/jpeg', 0.9);
  }, [W, H]);
  return Buffer.from(dataUrl.split(',')[1]!, 'base64');
}

type Mock = {
  /** The query string of every list request, in order. */
  lists: URLSearchParams[];
  photoGets: number;
  presetPosts: unknown[];
  presetDeletes: string[];
  presets: { id: string; label: string }[];
  /** The next preset POST answers with this. */
  presetNext: { status: number; body: unknown } | null;
  /** The next list request that carries a cursor answers 400 `cursor`. */
  badCursor: boolean;
  /** Every API call fails as it does with no connection. */
  offline: boolean;
  /** How long the problem GET waits, in ms. */
  detailDelay: number;
  canEdit: boolean;
};

const problemOf = (i: number) => ({
  id: CARDS[i]!.id,
  version: 0,
  name: CARDS[i]!.name,
  grade: CARDS[i]!.grade,
  footRule: CARDS[i]!.footRule,
  description: null,
  tags: [],
  status: 'published',
  createdAt: 1,
  updatedAt: 1,
  publishedAt: 1,
  wall: { id: WALL, name: '40° wall', angleDeg: 40 },
  gym: { slug: 'sst', name: 'Silver Street' },
  photo: { id: PHOTO, width: W, height: H, version: 1, current: true, replacedAt: null },
  setter: { userId: 'u9', name: 'Sam' },
  own: false,
  canEdit: false,
  canEditHolds: false,
  canDelete: false,
  canHide: false,
  hidden: false,
  benchmark: false,
  holds: [0, 1, 2, 3, 4, 5].map((n) => ({ id: HOLDS[n]!.id, role: (['start', 'start', 'hand', 'hand', 'foot', 'finish'] as const)[n]!, points: HOLDS[n]!.points, removed: false })),
});

function filtered(p: URLSearchParams) {
  const q = p.get('q');
  const gmin = p.get('gmin');
  const gmax = p.get('gmax');
  return CARDS.filter((c) => (!q || c.name.toLowerCase().includes(q)) && (gmin === null || c.grade >= Number(gmin)) && (gmax === null || c.grade <= Number(gmax)));
}

async function serve(page: Page, opts: { staff?: boolean } = {}): Promise<Mock> {
  await mockFeed(page);
  await mockAreas(page);
  const mock: Mock = { lists: [], photoGets: 0, presetPosts: [], presetDeletes: [], presets: [], presetNext: null, badCursor: false, offline: false, detailDelay: 0, canEdit: opts.staff === true };
  const gone = (r: Route) => r.abort('internetdisconnected');
  await page.route('**/api/me?gym=*', (r) => json(r, ME));
  await page.route('**/api/me', (r) => json(r, ME));
  await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
  await page.route(`**/api/spray/walls/${WALL}`, (r) =>
    mock.offline
      ? gone(r)
      : json(r, { gym: { slug: 'sst', name: 'Silver Street' }, wall: { id: WALL, name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: PHOTO, width: W, height: H, version: 1 } }, canEdit: mock.canEdit, draftPhoto: null, angleLocked: true, pastCount: 0, reset: null }),
  );
  const jpeg = await testJpeg(page);
  await page.route(`**/api/spray/photos/${PHOTO}`, (r) => {
    if (mock.offline) return gone(r);
    mock.photoGets++;
    return r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg });
  });
  await page.route(`**/api/spray/photos/${PHOTO}/holds`, (r) => (mock.offline ? gone(r) : json(r, { photoId: PHOTO, width: W, height: H, version: 1, editable: false, holds: HOLDS })));
  await page.route(`**/api/spray/photos/${PHOTO}/problems?*`, async (r) => {
    if (mock.offline) return gone(r);
    const p = new URL(r.request().url()).searchParams;
    mock.lists.push(p);
    const cursor = p.get('cursor');
    if (cursor && mock.badCursor) {
      mock.badCursor = false;
      return json(r, { error: 'invalid', reason: 'cursor' }, 400);
    }
    const all = filtered(p);
    const start = cursor ? Number(cursor.replace('o', '')) : 0;
    const items = all.slice(start, start + 24);
    const end = start + 24;
    return json(r, { items, nextCursor: end < all.length ? `o${end}` : null, total: cursor ? null : all.length });
  });
  await page.route(`**/api/spray/walls/${WALL}/foot-rules`, async (r) => {
    if (mock.offline) return gone(r);
    if (r.request().method() === 'POST') {
      mock.presetPosts.push(JSON.parse(r.request().postData() ?? '{}'));
      if (mock.presetNext) {
        const n = mock.presetNext;
        mock.presetNext = null;
        return json(r, n.body, n.status);
      }
      const label = (mock.presetPosts.at(-1) as { label: string }).label;
      const row = { id: `p${mock.presets.length + 1}`, label };
      mock.presets.push(row);
      return json(r, row, 201);
    }
    return json(r, { canEdit: mock.canEdit, presets: mock.presets });
  });
  await page.route('**/api/spray/foot-rules/*', (r) => {
    mock.presetDeletes.push(r.request().url());
    mock.presets.pop();
    return r.fulfill({ status: 204, body: '' });
  });
  await page.route('**/api/spray/problems/*', async (r) => {
    if (mock.offline) return gone(r);
    const id = r.request().url().split('/').pop()!.split('?')[0]!;
    const i = CARDS.findIndex((c) => c.id === id);
    if (mock.detailDelay) await new Promise((res) => setTimeout(res, mock.detailDelay));
    return i < 0 ? json(r, { error: 'not_found' }, 404) : json(r, problemOf(i));
  });
  return mock;
}

/** The connection goes: the browser says offline, every API call fails, and no file loads either. */
async function goOffline(context: BrowserContext, mock: Mock, on: boolean) {
  mock.offline = on;
  await context.setOffline(on);
}

const cards = (page: Page) => page.locator('[data-problem-card]');
const thumbs = (page: Page) => page.locator('[data-problem-card] svg[width="72"]');
/** Thumbnails draw when their row is within 300 px of the screen, so scroll through the list. */
async function scrollThrough(page: Page) {
  const n = await cards(page).count();
  for (let i = 0; i < n; i++) await cards(page).nth(i).scrollIntoViewIfNeeded();
}
const filtersButton = (page: Page, n = 0) => page.getByRole('button', { name: n ? `Filters, ${n} on` : 'Filters', exact: true });
const lastList = (mock: Mock) => mock.lists.at(-1)!;

test('climber: 24 cards with a drawn cut-out, one photo request, then Show more adds 24 and focuses card 25', async ({ page }) => {
  const errors = collectErrors(page);
  const mock = await serve(page);
  await page.goto(`/spray/${WALL}`);
  await expect(cards(page)).toHaveCount(24);
  await expect(page.locator('[data-count]')).toHaveText('· 60');
  await expect(cards(page).first().locator('svg[width="72"]')).toBeVisible();
  await scrollThrough(page);
  await expect(thumbs(page)).toHaveCount(24);
  expect(mock.photoGets).toBe(1);

  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(cards(page)).toHaveCount(48);
  expect(mock.lists).toHaveLength(2);
  expect(mock.lists[1]!.get('cursor')).toBe('o24');
  const rest = new URLSearchParams(mock.lists[1]!);
  rest.delete('cursor');
  expect(rest.toString()).toBe(mock.lists[0]!.toString());
  await expect(cards(page).nth(24)).toBeFocused();
  expect(mock.photoGets).toBe(1);
  const ids = await cards(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-problem-card')));
  expect(new Set(ids).size).toBe(48);
  expect(errors).toEqual([]);
});

test('search waits for typing to stop and sends one request with q', async ({ page }) => {
  const mock = await serve(page);
  await page.goto(`/spray/${WALL}`);
  await expect(cards(page)).toHaveCount(24);
  const before = mock.lists.length;
  await page.getByRole('searchbox', { name: 'Search by name' }).pressSequentially('cri', { delay: 40 });
  await expect(page.locator('[data-count]')).toHaveText('· 12');
  const after = mock.lists.slice(before);
  expect(after).toHaveLength(1);
  expect(after[0]!.get('q')).toBe('cri');
  await expect(cards(page)).toHaveCount(12);
});

test('grade range: the count asks once after 300 ms, apply lists V3 to V5, the badge says 1 on, a reload keeps the filter but not the search', async ({ page }) => {
  const mock = await serve(page);
  await page.goto(`/spray/${WALL}`);
  await expect(cards(page)).toHaveCount(24);
  await page.getByRole('searchbox', { name: 'Search by name' }).fill('a');
  await expect(page.locator('[data-count]')).not.toHaveText('· 60');
  await page.getByRole('searchbox', { name: 'Search by name' }).fill('');
  await expect(page.locator('[data-count]')).toHaveText('· 60');

  const before = mock.lists.length;
  await filtersButton(page).click();
  await page.getByLabel('From', { exact: true }).selectOption('3');
  await page.getByLabel('To', { exact: true }).selectOption('5');
  await expect(page.getByRole('button', { name: 'Show 7 problems' })).toBeVisible();
  const inRange = () => mock.lists.slice(before).filter((p) => p.get('gmin') === '3' && p.get('gmax') === '5');
  expect(inRange()).toHaveLength(1); // the count, asked once
  await page.getByRole('button', { name: 'Show 7 problems' }).click();
  await expect(cards(page)).toHaveCount(7);
  expect(inRange()).toHaveLength(2); // the count kept its own cache, so the list asks for itself once
  expect(lastList(mock).get('vq')).toBe('0');
  await expect(filtersButton(page, 1)).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search by name' }).fill('roof');
  await expect(cards(page)).toHaveCount(3);
  await page.reload();
  await expect(filtersButton(page, 1)).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Search by name' })).toHaveValue('');
  await expect(cards(page)).toHaveCount(7);
});

test('a card opens its problem; Next and Previous step through the list and draw the placeholder first; a shared link has no arrows', async ({ page }) => {
  const mock = await serve(page);
  await page.goto(`/spray/${WALL}`);
  await expect(cards(page)).toHaveCount(24);
  await cards(page).nth(2).click();
  await expect(page).toHaveURL(/\/spray\/problem\/[0-9a-f-]{36}\?list=/);
  await expect(page.locator(`[data-problem-page="${idOf(2)}"]`)).toBeVisible();

  mock.detailDelay = 1000;
  await page.getByRole('button', { name: 'Next problem' }).click();
  await expect(page).toHaveURL(new RegExp(`/spray/problem/${idOf(3)}\\?list=`));
  await expect(page.locator(`[data-problem-placeholder="${idOf(3)}"]`)).toBeVisible();
  await expect(page.locator(`[data-problem-page="${idOf(3)}"]`)).toBeVisible({ timeout: 5000 });
  mock.detailDelay = 0;
  await page.getByRole('button', { name: 'Previous problem' }).click();
  await expect(page).toHaveURL(new RegExp(`/spray/problem/${idOf(2)}\\?list=`));
  await expect(page.locator(`[data-problem-page="${idOf(2)}"]`)).toBeVisible();

  await page.goto(`/spray/problem/${idOf(2)}`);
  await expect(page.locator(`[data-problem-page="${idOf(2)}"]`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next problem' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Previous problem' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'More by Sam' })).toBeVisible();
});

test('offline before any card was opened: a card still opens from the list with the offline line and no file fails', async ({ page, context }) => {
  const mock = await serve(page);
  const failed: string[] = [];
  page.on('requestfailed', (r) => /\.(js|css)(\?|$)/.test(r.url()) && failed.push(r.url()));
  const errors = collectErrors(page);
  await page.goto(`/spray/${WALL}`);
  await expect(cards(page)).toHaveCount(24);
  await scrollThrough(page);
  await expect(thumbs(page)).toHaveCount(24);
  await goOffline(context, mock, true);
  await cards(page).nth(4).click();
  await expect(page.locator(`[data-problem-placeholder="${idOf(4)}"]`)).toBeVisible();
  await expect(page.getByText(OFFLINE_CACHED)).toBeVisible();
  await expect(page.getByText(CARDS[4]!.name).first()).toBeVisible();
  await expect(page.getByText('V1 · Marked feet only')).toBeVisible();
  expect(failed).toEqual([]);
  expect(errors).toEqual([]);
});

test('offline back on the wall: the cards, photo and marks stay with the offline line, and coming back online refreshes', async ({ page, context }) => {
  const mock = await serve(page);
  await page.goto(`/spray/${WALL}`);
  await expect(cards(page)).toHaveCount(24);
  await cards(page).nth(0).click();
  await expect(page.locator(`[data-problem-page="${idOf(0)}"]`)).toBeVisible();
  await goOffline(context, mock, true);
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`/spray/${WALL}$`));
  await expect(cards(page)).toHaveCount(24);
  await scrollThrough(page);
  await expect(thumbs(page)).toHaveCount(24);
  // The wall page and the list each print the line today (a duplicate: reported to the lead), so ask for the first only.
  await expect(page.getByText(OFFLINE_CACHED).first()).toBeVisible();
  const before = mock.lists.length;
  await goOffline(context, mock, false);
  await page.getByRole('searchbox', { name: 'Search by name' }).fill('cri');
  await expect(page.locator('[data-count]')).toHaveText('· 12');
  expect(mock.lists.length).toBeGreaterThan(before);
});

test('offline: a sort never loaded says it needs a connection, back online loads it', async ({ page, context }) => {
  const mock = await serve(page);
  await page.goto(`/spray/${WALL}`);
  await expect(cards(page)).toHaveCount(24);
  await goOffline(context, mock, true);
  await page.getByLabel('Sort').selectOption('hard');
  await expect(page.getByText(OFFLINE_MISSING)).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await goOffline(context, mock, false);
  await expect(cards(page)).toHaveCount(24);
  expect(lastList(mock).get('sort')).toBe('hard');
});

test('a refused cursor on Show more says so and keeps the list', async ({ page }) => {
  const mock = await serve(page);
  await page.goto(`/spray/${WALL}`);
  await expect(cards(page)).toHaveCount(24);
  mock.badCursor = true;
  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(page.getByRole('alert').filter({ hasText: "Couldn't load more. Try again." })).toBeVisible();
  await expect(cards(page)).toHaveCount(24);
});

test('a refused cursor: Try again restarts from page 1', async ({ page }) => {
  const mock = await serve(page);
  await page.goto(`/spray/${WALL}`);
  await expect(cards(page)).toHaveCount(24);
  mock.badCursor = true;
  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(page.getByRole('alert').filter({ hasText: "Couldn't load more. Try again." })).toBeVisible();
  mock.badCursor = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(cards(page)).toHaveCount(24);
  await expect(page.getByRole('button', { name: 'Show more' })).toBeVisible();
});

test('staff: add a foot rule, a taken name gets its line, remove asks first', async ({ page }) => {
  const mock = await serve(page, { staff: true });
  const errors = collectErrors(page);
  await page.goto(`/spray/${WALL}`);
  const box = page.locator('[data-foot-presets]');
  await expect(box.getByRole('heading', { name: 'Foot rules for this gym' })).toBeVisible();
  await box.getByRole('textbox', { name: 'New foot rule' }).fill('Red feet');
  await box.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(box.getByText('Red feet', { exact: true })).toBeVisible();
  expect(mock.presetPosts).toEqual([{ label: 'Red feet' }]);

  mock.presetNext = { status: 409, body: { error: 'name_taken' } };
  await box.getByRole('textbox', { name: 'New foot rule' }).fill('Red feet');
  await box.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(box.getByRole('alert').filter({ hasText: 'This gym already has that foot rule.' })).toBeVisible();

  await box.getByRole('button', { name: 'Remove Red feet' }).click();
  await expect(box.getByText('Remove Red feet? Problems that use it keep their text.')).toBeVisible();
  expect(mock.presetDeletes).toHaveLength(0);
  await box.getByRole('alert').getByRole('button', { name: 'Remove' }).click();
  await expect.poll(() => mock.presetDeletes.length).toBe(1);
  await expect(box.getByText('Red feet', { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a climber does not see the foot rule editor', async ({ page }) => {
  await serve(page);
  await page.goto(`/spray/${WALL}`);
  await expect(cards(page)).toHaveCount(24);
  await expect(page.locator('[data-foot-presets]')).toHaveCount(0);
});
