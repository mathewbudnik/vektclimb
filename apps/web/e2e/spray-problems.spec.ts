import { expect, test, type Page, type Route } from '@playwright/test';
import { mockAreas } from './areas.fixture';
import { mockFeed } from './crew.fixture';
import { ME } from './profile.fixture';

// Setting, editing, hiding and deleting a spray wall problem (S3) against a mocked API. The photo is drawn in the page; the holds
// come from the mock. A real worker and a phone are checked by hand (docs/STATUS.md).
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const WALL = '11111111-1111-4111-8111-111111111111';
const PHOTO = '33333333-3333-4333-8333-333333333333';
const W = 1200;
const H = 900;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Role = 'start' | 'hand' | 'foot' | 'finish';
type Pt = [number, number];
type MockHold = { id: string; points: Pt[] };
type Sent = { id: string; name: string; grade: number | null; footRule: { key: string; text?: string | null }; tags: string[]; status: string; holds: { h: string; r: Role; n?: number }[] };

// 12 holds in 4 columns by 3 rows, each a small square, far enough apart that a tap lands on one.
const HOLDS: MockHold[] = Array.from({ length: 12 }, (_, i) => {
  const cx = 0.14 + (i % 4) * 0.24;
  const cy = 0.2 + Math.floor(i / 4) * 0.3;
  const d = 0.04;
  return { id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, points: [[cx - d, cy - d], [cx + d, cy - d], [cx + d, cy + d], [cx - d, cy + d]] as Pt[] };
});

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
  /** Every body sent to POST /problems. */
  posts: Sent[];
  patches: Record<string, unknown>[];
  deletes: string[];
  hides: Record<string, unknown>[];
  /** The stored problem the GET answers with. */
  problem: Record<string, unknown> | null;
  /** The next write is answered with this instead of being stored. */
  next: { status: number; body: unknown } | 'abort' | null;
  me: typeof ME;
};

const problemOf = (s: Sent, extra: Record<string, unknown> = {}) => ({
  id: s.id,
  version: 0,
  name: s.name,
  grade: s.grade,
  footRule: { key: s.footRule.key, text: s.footRule.text ?? null },
  description: null,
  tags: s.tags,
  status: s.status,
  createdAt: 1,
  updatedAt: 1,
  publishedAt: s.status === 'published' ? 1 : null,
  wall: { id: WALL, name: '40° wall', angleDeg: 40 },
  gym: { slug: 'sst', name: 'Silver Street' },
  photo: { id: PHOTO, width: W, height: H, version: 1, current: true, replacedAt: null },
  setter: { userId: 'me', name: 'Mat' },
  own: true,
  canEdit: true,
  canEditHolds: true,
  canDelete: true,
  canHide: false,
  hidden: false,
  benchmark: false,
  holds: s.holds.map((h) => ({ id: h.h, role: h.r, points: HOLDS.find((x) => x.id === h.h)!.points, removed: false, ...(h.n === undefined ? {} : { n: h.n }) })),
  ...extra,
});

async function serve(page: Page): Promise<Mock> {
  await mockFeed(page);
  await mockAreas(page);
  const mock: Mock = { posts: [], patches: [], deletes: [], hides: [], problem: null, next: null, me: ME };
  await page.route('**/api/me?gym=*', (r) => json(r, mock.me));
  await page.route('**/api/me', (r) => json(r, mock.me));
  await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
  await page.route(`**/api/spray/walls/${WALL}`, (r) =>
    json(r, { gym: { slug: 'sst', name: 'Silver Street' }, wall: { id: WALL, name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: PHOTO, width: W, height: H, version: 1 } }, canEdit: false, draftPhoto: null, angleLocked: true, pastCount: 0, reset: null }),
  );
  const jpeg = await testJpeg(page);
  await page.route(`**/api/spray/photos/${PHOTO}`, (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg }));
  await page.route(`**/api/spray/photos/${PHOTO}/holds`, (r) => json(r, { photoId: PHOTO, width: W, height: H, version: 1, editable: false, holds: HOLDS }));
  await page.route(`**/api/spray/photos/${PHOTO}/problems?*`, (r) => json(r, { items: [], nextCursor: null, total: 0 }));
  await page.route(`**/api/spray/walls/${WALL}/problems`, async (r) => {
    const req = r.request();
    if (req.method() !== 'POST') return json(r, { error: 'not_found' }, 404);
    const body = JSON.parse(req.postData() ?? '{}') as Sent;
    mock.posts.push(body);
    if (mock.next === 'abort') {
      mock.next = null;
      return r.abort('failed');
    }
    if (mock.next) {
      const n = mock.next;
      mock.next = null;
      return json(r, n.body, n.status);
    }
    mock.problem = problemOf(body);
    return json(r, mock.problem, 201);
  });
  await page.route('**/api/spray/problems/*', async (r) => {
    const req = r.request();
    if (req.method() === 'DELETE') {
      mock.deletes.push(req.url());
      return r.fulfill({ status: 204, body: '' });
    }
    if (req.method() === 'PATCH') {
      const body = JSON.parse(req.postData() ?? '{}') as Record<string, unknown>;
      mock.patches.push(body);
      if (mock.next === 'abort') {
        mock.next = null;
        return r.abort('failed');
      }
      if (mock.next) {
        const n = mock.next;
        mock.next = null;
        return json(r, n.body, n.status);
      }
      const holds = body.holds as { h: string; r: Role; n?: number }[] | undefined;
      mock.problem = {
        ...mock.problem!,
        ...(body.name ? { name: body.name } : {}),
        version: (mock.problem!.version as number) + 1,
        ...(holds ? { holds: holds.map((h) => ({ id: h.h, role: h.r, points: HOLDS.find((x) => x.id === h.h)!.points, removed: false, ...(h.n === undefined ? {} : { n: h.n }) })) } : {}),
      };
      return json(r, mock.problem);
    }
    return mock.problem ? json(r, mock.problem) : json(r, { error: 'not_found' }, 404);
  });
  await page.route('**/api/spray/problems/*/hide', (r) => {
    mock.hides.push(JSON.parse(r.request().postData() ?? '{}') as Record<string, unknown>);
    return json(r, { hidden: true });
  });
  return mock;
}

const photoBox = async (page: Page) => {
  const b = await page.locator('[data-spray-photo]').boundingBox();
  if (!b) throw new Error('no photo box');
  return b;
};
/** One click on hold `i`, measured fresh because the photo can move as the page changes. */
async function tapHold(page: Page, i: number, times = 1) {
  const b = await photoBox(page);
  const p = HOLDS[i]!.points;
  const x = b.x + b.width * ((p[0]![0] + p[2]![0]) / 2);
  const y = b.y + b.height * ((p[0]![1] + p[2]![1]) / 2);
  for (let n = 0; n < times; n++) await page.mouse.click(x, y);
}
const role = (page: Page, r: Role) => page.getByRole('radio', { name: new RegExp(`^${r}`, 'i') }).click();
const marks = (page: Page, r: Role) => page.locator(`[data-role="${r}"]`);

/** 2 starts, 4 hands, 2 feet by double-tap, 1 finish. */
async function pickNine(page: Page) {
  await role(page, 'start');
  await tapHold(page, 0);
  await tapHold(page, 1);
  await role(page, 'hand');
  for (const i of [2, 3, 4, 5]) await tapHold(page, i);
  await tapHold(page, 6, 2);
  await tapHold(page, 7, 2);
  await role(page, 'finish');
  await tapHold(page, 8);
}
const next = (page: Page) => page.locator('[data-next]').click();

async function openSetter(page: Page) {
  await page.goto(`/spray/${WALL}`);
  await page.locator('[data-set-problem]').click();
  await expect(page).toHaveURL(new RegExp(`/spray/${WALL}/new$`));
  await expect(page.locator('[data-spray-photo]')).toBeVisible();
}

async function toCheck(page: Page, name = 'Test crimp line') {
  await next(page);
  await page.getByRole('textbox', { name: /^Name/ }).fill(name);
  await page.locator('[data-grade]').selectOption('3');
  await page.getByLabel('Marked feet only').check();
  await page.locator('[data-style="holds-crimp"]').click();
  await next(page);
  await expect(page.locator('[data-check]')).toBeVisible();
}

test('climber: picks 9 holds with roles, fills the details, publishes, and sees the marks by role', async ({ page }) => {
  const errors = collectErrors(page);
  const mock = await serve(page);
  await openSetter(page);
  await pickNine(page);
  await expect(page.getByRole('radio', { name: /^Start 2/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Hand 4/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Foot 2/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Finish 1/ })).toBeVisible();
  await toCheck(page);
  await page.getByRole('button', { name: 'Publish' }).click();

  await expect(page).toHaveURL(/\/spray\/problem\/[0-9a-f-]{36}$/);
  expect(mock.posts).toHaveLength(1);
  const sent = mock.posts[0]!;
  expect(sent.id).toMatch(UUID);
  expect(sent.status).toBe('published');
  expect(sent.grade).toBe(3);
  expect(sent.name).toBe('Test crimp line');
  expect(sent.holds).toHaveLength(9);
  const by = (r: Role) => sent.holds.filter((h) => h.r === r).map((h) => h.h);
  expect(by('start')).toEqual([HOLDS[0]!.id, HOLDS[1]!.id]);
  expect(by('hand')).toEqual([2, 3, 4, 5].map((i) => HOLDS[i]!.id));
  expect(by('foot')).toEqual([HOLDS[6]!.id, HOLDS[7]!.id]);
  expect(by('finish')).toEqual([HOLDS[8]!.id]);

  await expect(marks(page, 'start')).toHaveCount(2);
  await expect(marks(page, 'hand')).toHaveCount(4);
  await expect(marks(page, 'foot')).toHaveCount(2);
  await expect(marks(page, 'finish')).toHaveCount(1);
  await expect(page.locator('[data-role-list]')).toHaveText('Start: 2 holds · Hands: 4 holds · Feet: 2 holds · Finish: 1 hold');
  await expect(page.locator('[data-badge="S"]')).toHaveCount(2);
  await expect(page.locator('[data-badge="T"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('a failed network POST can be retried and sends the same id', async ({ page }) => {
  const mock = await serve(page);
  await openSetter(page);
  await pickNine(page);
  await toCheck(page);
  mock.next = 'abort';
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('alert').filter({ hasText: "Couldn't save" })).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page).toHaveURL(/\/spray\/problem\//);
  expect(mock.posts).toHaveLength(2);
  expect(mock.posts[1]!.id).toBe(mock.posts[0]!.id);
});

test('a full drafts limit and a gone hold each get their own line', async ({ page }) => {
  const mock = await serve(page);
  await openSetter(page);
  await pickNine(page);
  await toCheck(page);
  mock.next = { status: 429, body: { error: 'rate_limited', limit: 'drafts' } };
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByRole('alert')).toContainText('You have 10 drafts on this wall. Publish or delete one first.');
  mock.next = { status: 400, body: { error: 'invalid', reason: 'hold_gone' } };
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('alert')).toContainText('A hold you picked was just taken off the wall.');
  await expect(page).toHaveURL(new RegExp(`/spray/${WALL}/new$`));
});

test('a 409 on an edit offers both ways out, and Save mine over it sends the new baseVersion', async ({ page }) => {
  const mock = await serve(page);
  await openSetter(page);
  await pickNine(page);
  await toCheck(page);
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page).toHaveURL(/\/spray\/problem\//);

  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.locator('[data-spray-photo]')).toBeVisible();
  await next(page);
  await page.getByRole('textbox', { name: /^Name/ }).fill('Renamed line');
  await next(page);
  mock.next = { status: 409, body: { error: 'problem_changed', version: 5 } };
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('This problem was changed on another phone after you opened it.');
  await expect(page.getByRole('button', { name: 'Load the saved version' })).toBeVisible();
  await page.getByRole('button', { name: 'Save mine over it' }).click();
  await expect(page).toHaveURL(/\/spray\/problem\/[0-9a-f-]{36}$/);
  expect(mock.patches).toHaveLength(2);
  expect(mock.patches[0]!.baseVersion).toBe(0);
  expect(mock.patches[1]!.baseVersion).toBe(5);
  expect(mock.patches[1]!.name).toBe('Renamed line');
});

test('editing down to one start hold sends 1 start and the view shows two tails on it', async ({ page }) => {
  const mock = await serve(page);
  await openSetter(page);
  await pickNine(page);
  await toCheck(page);
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.locator('[data-tail]')).toHaveCount(2); // two starts, one tail each

  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.locator('[data-spray-photo]')).toBeVisible();
  // Start is not the active role on a fresh edit; pick it, then tap the second start hold again to take it off.
  await role(page, 'start');
  await tapHold(page, 1);
  await expect(page.getByRole('radio', { name: /^Start 1/ })).toBeVisible();
  await next(page);
  await next(page);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(/\/spray\/problem\/[0-9a-f-]{36}$/);
  const holds = mock.patches[0]!.holds as { h: string; r: Role }[];
  expect(holds.filter((h) => h.r === 'start')).toHaveLength(1);
  await expect(page.locator('[data-role="start"] [data-tail]')).toHaveCount(2);
});

test('a hold taken off the wall draws dashed with its line', async ({ page }) => {
  const mock = await serve(page);
  mock.problem = problemOf(
    { id: '44444444-4444-4444-8444-444444444444', name: 'Old line', grade: 4, footRule: { key: 'marked', text: null }, tags: [], status: 'published', holds: [{ h: HOLDS[0]!.id, r: 'start' }, { h: HOLDS[1]!.id, r: 'hand' }, { h: HOLDS[2]!.id, r: 'finish' }] },
    { holds: [0, 1, 2].map((i) => ({ id: HOLDS[i]!.id, role: (['start', 'hand', 'finish'] as Role[])[i]!, points: HOLDS[i]!.points, removed: i === 1 })) },
  );
  await page.goto('/spray/problem/44444444-4444-4444-8444-444444444444');
  await expect(page.locator('[data-removed="true"]')).toHaveCount(1);
  await expect(page.getByText('1 hold on this problem was taken off the wall.')).toBeVisible();
});

test('staff see Hide and it posts; the setter deletes after a confirm and goes back to the wall', async ({ page }) => {
  const mock = await serve(page);
  const id = '55555555-5555-4555-8555-555555555555';
  const base = { id, name: 'Line', grade: 2, footRule: { key: 'marked', text: null }, tags: [], status: 'published', holds: [{ h: HOLDS[0]!.id, r: 'start' as Role }, { h: HOLDS[1]!.id, r: 'finish' as Role }] };
  mock.problem = problemOf(base, { own: false, canEdit: false, canHide: true });
  await page.goto(`/spray/problem/${id}`);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Report' })).toBeVisible();
  await page.getByRole('button', { name: 'Hide' }).click();
  await expect.poll(() => mock.hides.length).toBe(1);
  expect(mock.hides[0]).toEqual({ hidden: true });

  mock.problem = problemOf(base);
  await page.goto(`/spray/problem/${id}`);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Delete this problem? It will be taken off the wall for everyone.')).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/spray/${WALL}$`));
  expect(mock.deletes).toHaveLength(1);
});

test('leaving the setter with picked holds asks first', async ({ page }) => {
  await serve(page);
  await openSetter(page);
  await role(page, 'start');
  await tapHold(page, 0);
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  await expect(page.getByText("Leave without saving? This problem isn't saved yet.")).toBeVisible();
  await page.getByRole('button', { name: 'Stay' }).click();
  await expect(page).toHaveURL(new RegExp(`/spray/${WALL}/new$`));
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  await page.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(new RegExp(`/spray/${WALL}$`));
});

test('Number the holds: tap order, renumbered on removal, sent with the problem and drawn on its page', async ({ page }) => {
  const errors = collectErrors(page);
  const mock = await serve(page);
  await openSetter(page);
  const numbers = page.locator('[data-number]');
  await role(page, 'start');
  await tapHold(page, 0);
  await role(page, 'hand');
  for (const i of [5, 2]) await tapHold(page, i);
  await expect(numbers).toHaveCount(0);
  await page.getByRole('switch', { name: 'Number the holds' }).click();
  await expect(numbers).toHaveText(['1', '2', '3']);
  // Out of double-tap range, then the second hold comes off and the third takes its number.
  await page.waitForTimeout(400);
  await tapHold(page, 5);
  await expect(numbers).toHaveText(['1', '2']);
  await role(page, 'finish');
  await tapHold(page, 8);
  await expect(numbers).toHaveText(['1', '2', '3']);
  await toCheck(page);
  await expect(numbers).toHaveCount(3);
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page).toHaveURL(/\/spray\/problem\/[0-9a-f-]{36}$/);
  expect(mock.posts[0]!.holds.map((h) => [h.h, h.n])).toEqual([[HOLDS[0]!.id, 1], [HOLDS[2]!.id, 2], [HOLDS[8]!.id, 3]]);
  await expect(numbers).toHaveText(['1', '2', '3']);

  // A name-only edit leaves the holds alone; switching the numbers off sends the holds without them.
  const edit = `${page.url()}/edit`;
  await page.goto(edit);
  await expect(page.getByRole('switch', { name: 'Number the holds' })).toHaveAttribute('aria-checked', 'true');
  await next(page);
  await page.getByRole('textbox', { name: /^Name/ }).fill('Renamed');
  await next(page);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(() => mock.patches.length).toBe(1);
  expect(mock.patches[0]!.holds).toBeUndefined();
  await expect(page).toHaveURL(/\/spray\/problem\/[0-9a-f-]{36}$/);
  await page.goto(edit);
  await page.getByRole('switch', { name: 'Number the holds' }).click();
  await next(page);
  await next(page);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(() => mock.patches.length).toBe(2);
  const sent = mock.patches[1]!.holds as { n?: number }[];
  expect(sent).toHaveLength(3);
  expect(sent.every((h) => h.n === undefined)).toBe(true);
  await expect(numbers).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('More: closing it goes back to the button, and offline Hide says why and posts nothing', async ({ page, context }) => {
  const mock = await serve(page);
  const id = '66666666-6666-4666-8666-666666666666';
  mock.problem = problemOf({ id, name: 'Line', grade: 2, footRule: { key: 'marked' }, tags: [], status: 'published', holds: [{ h: HOLDS[0]!.id, r: 'start' }, { h: HOLDS[1]!.id, r: 'finish' }] }, { own: false, canEdit: false, canHide: true });
  await page.goto(`/spray/problem/${id}`);
  const more = page.getByRole('button', { name: 'More', exact: true });
  await more.click();
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
  await context.setOffline(true);
  await more.click();
  const hide = page.locator('[data-menu-row="hide"]');
  await expect(hide).toContainText("You're offline. This needs a connection.");
  await expect(hide).toHaveAttribute('aria-disabled', 'true');
  await hide.click({ force: true });
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(mock.hides).toHaveLength(0);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(more).toBeFocused();
});
