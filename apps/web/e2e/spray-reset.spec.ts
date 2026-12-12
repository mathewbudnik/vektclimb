import { expect, test, type Page, type Route } from '@playwright/test';
import { mockAreas } from './areas.fixture';
import { mockFeed } from './crew.fixture';
import { ME } from './profile.fixture';

// A spray wall reset (S6) against a mocked API: the warning before a new photo goes live, the removed-hold check in the hold editor,
// the hold use heatmap, copying the last photo's outlines, Past versions and the old problem, and the hold filter. A real worker and
// a phone are checked by hand (docs/STATUS.md).
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const WALL = '11111111-1111-4111-8111-111111111111';
const NEW = '33333333-3333-4333-8333-333333333333'; // the current photo (version 2)
const OLD = '44444444-4444-4444-8444-444444444444'; // version 1, replaced
const DRAFT = '55555555-5555-4555-8555-555555555555';
const PID = 'aaaaaaaa-0000-4000-8000-000000000001'; // the problem on the old photo
const W = 1200;
const H = 900;
type Pt = [number, number];

const holdsOf = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const cx = 0.2 + (i % 3) * 0.3;
    const cy = 0.25 + Math.floor(i / 3) * 0.3;
    const d = 0.05;
    return { id: `${prefix}-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, points: [[cx - d, cy - d], [cx + d, cy - d], [cx + d, cy + d], [cx - d, cy + d]] as Pt[], c: [cx, cy] as Pt };
  });
const NEW_HOLDS = holdsOf('00000000', 6);
const OLD_HOLDS = holdsOf('66666666', 3);
const plain = (hs: ReturnType<typeof holdsOf>) => hs.map(({ id, points }) => ({ id, points }));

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

const OLD_AT = Date.UTC(2026, 9, 3, 18);
const NEW_AT = Date.UTC(2026, 10, 3, 18);
const history = (currentCount: number) => ({
  photos: [
    { id: NEW, version: 2, width: W, height: H, publishedAt: NEW_AT, replacedAt: null, current: true, problemCount: currentCount },
    { id: OLD, version: 1, width: W, height: H, publishedAt: OLD_AT, replacedAt: NEW_AT, current: false, problemCount: 1 },
  ],
});

type Mock = {
  staff: boolean;
  /** The wall's draft photo and the reset counts, until a publish. */
  draft: boolean;
  reset: { problems: number; sends: number; drafts: number } | null;
  published: unknown[];
  holdChecks: unknown[];
  holdPuts: unknown[];
  /** The next hold-check answers with this. */
  check: unknown;
  holdUse: string[];
  lists: { photo: string; q: URLSearchParams }[];
  logPosts: unknown[];
  /** The holds the current photo has on the server. */
  holds: { id: string; points: Pt[] }[];
  version: number;
};

const problem = (over: Record<string, unknown> = {}) => ({
  id: PID,
  version: 0,
  name: 'Before reset',
  grade: 3,
  footRule: { key: 'marked', text: null },
  description: null,
  tags: [],
  status: 'published',
  createdAt: 1,
  updatedAt: 1,
  publishedAt: OLD_AT,
  wall: { id: WALL, name: '40° wall', angleDeg: 40 },
  gym: { slug: 'sst', name: 'Silver Street' },
  photo: { id: OLD, width: W, height: H, version: 1, current: false, replacedAt: NEW_AT },
  setter: { userId: 'u9', name: 'Sam' },
  own: false,
  canEdit: false,
  canEditHolds: false,
  canDelete: false,
  canHide: false,
  hidden: false,
  benchmark: false,
  holds: OLD_HOLDS.map((h, i) => ({ id: h.id, role: (['start', 'hand', 'finish'] as const)[i]!, points: h.points, removed: false })),
  ...over,
});

const card = (id: string, name: string, photoHolds: ReturnType<typeof holdsOf>) => ({
  id,
  name,
  grade: 3,
  footRule: { key: 'marked', text: null },
  tags: [] as string[],
  status: 'published' as const,
  hidden: false,
  own: false,
  setter: { userId: 'u9', name: 'Sam' },
  publishedAt: OLD_AT,
  updatedAt: OLD_AT,
  holds: `s${photoHolds[0]!.id},h${photoHolds[1]!.id},t${photoHolds[2]!.id}`,
  gone: 0,
  sends: 0,
  likes: 0,
  sent: false,
  liked: false,
  benchmark: false,
});

async function serve(page: Page, opts: { staff?: boolean; draft?: boolean; pastCount?: number; reset?: Mock['reset'] } = {}): Promise<Mock> {
  await mockFeed(page);
  await mockAreas(page);
  const mock: Mock = {
    staff: opts.staff === true, draft: opts.draft === true, reset: opts.reset ?? null, published: [], holdChecks: [], holdPuts: [], check: { total: 0, drafts: 0, others: 0, problems: [] },
    holdUse: [], lists: [], logPosts: [], holds: plain(NEW_HOLDS), version: 4,
  };
  const pastCount = opts.pastCount ?? 1;
  await page.route('**/api/me?gym=*', (r) => json(r, ME));
  await page.route('**/api/me', (r) => json(r, ME));
  await page.route('**/api/crews/mine*', (r) => json(r, { error: 'not_in_crew' }, 404));
  const jpeg = await testJpeg(page);
  await page.route('**/api/spray/**', async (r) => {
    const req = r.request();
    const url = new URL(req.url());
    const path = url.pathname.replace('/api/spray/', '');
    const m = req.method();
    const body = (): Record<string, unknown> => JSON.parse(req.postData() ?? '{}') as Record<string, unknown>;

    if (path === `walls/${WALL}`)
      return json(r, {
        gym: { slug: 'sst', name: 'Silver Street' },
        wall: { id: WALL, name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: NEW, width: W, height: H, version: 2 } },
        canEdit: mock.staff,
        draftPhoto: mock.draft ? { id: DRAFT, width: W, height: H, version: 3 } : null,
        angleLocked: true,
        pastCount,
        reset: mock.staff && mock.draft ? mock.reset : null,
      });
    if (path === `walls/${WALL}/photos`) return json(r, history(0));
    if (path === `walls/${WALL}/publish`) {
      mock.published.push(body());
      mock.draft = false;
      mock.reset = null;
      return json(r, { id: WALL, name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: DRAFT, width: W, height: H, version: 3 } });
    }
    if (path === `walls/${WALL}/foot-rules`) return json(r, { canEdit: mock.staff, presets: [] });
    if (/^photos\/[^/]+$/.test(path)) return r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg });
    let pm = /^photos\/([^/]+)\/holds$/.exec(path);
    if (pm) {
      const id = pm[1]!;
      if (m === 'PUT') {
        const b = body() as { holds: { id: string; points: Pt[] }[] };
        mock.holdPuts.push(b);
        mock.holds = b.holds;
        mock.version += 1;
        return json(r, { photoId: id, width: W, height: H, version: mock.version, editable: true, holds: mock.holds });
      }
      const holds = id === OLD ? plain(OLD_HOLDS) : id === DRAFT ? [] : mock.holds;
      return json(r, { photoId: id, width: W, height: H, version: id === OLD ? 1 : mock.version, editable: mock.staff && id !== OLD, holds });
    }
    pm = /^photos\/([^/]+)\/hold-check$/.exec(path);
    if (pm) {
      mock.holdChecks.push(body());
      return json(r, mock.check);
    }
    pm = /^photos\/([^/]+)\/hold-use$/.exec(path);
    if (pm) {
      mock.holdUse.push(pm[1]!);
      // The first three holds are used: hold 1 by 4 problems (2 start, 2 hand), hold 2 by 1, hold 3 by 12.
      return json(r, { photoId: pm[1], problems: 12, holds: [[NEW_HOLDS[0]!.id, 2, 2, 0, 0], [NEW_HOLDS[1]!.id, 0, 0, 1, 0], [NEW_HOLDS[2]!.id, 0, 5, 3, 4]] });
    }
    pm = /^photos\/([^/]+)\/problems$/.exec(path);
    if (pm) {
      mock.lists.push({ photo: pm[1]!, q: url.searchParams });
      const items = pm[1] === OLD ? [card(PID, 'Before reset', OLD_HOLDS)] : [card('bbbbbbbb-0000-4000-8000-000000000001', 'After reset', NEW_HOLDS)];
      return json(r, { items, nextCursor: null, total: items.length });
    }
    pm = /^problems\/([^/]+)(?:\/(social|activity|comments|logs))?$/.exec(path);
    if (pm) {
      const sub = pm[2];
      if (!sub) return json(r, problem());
      if (sub === 'social') return json(r, { you: { logs: [], sent: false, flashed: false, liked: false, vote: null, canVote: false }, sends: 0, likes: 0, comments: 0, crowd: { grade: null, votes: 0, spread: null }, history: [] });
      if (sub === 'activity') return json(r, { items: [], nextCursor: null });
      if (sub === 'comments') return json(r, { items: [], total: 0, nextCursor: null });
      if (sub === 'logs' && m === 'POST') {
        const b = body();
        mock.logPosts.push(b);
        return json(r, { log: { id: 'log-1', clientId: String(b.clientId), result: b.result, tries: null, day: String(b.day ?? '2026-12-10'), at: Date.now(), note: null }, sends: 1 }, 201);
      }
    }
    return json(r, { error: 'not_found' }, 404);
  });
  return mock;
}

const viewer = (page: Page) => page.locator('[data-photo-viewer]');
const photoBox = async (page: Page, within = '') => {
  const b = await page.locator(`${within} [data-spray-photo]`.trim()).boundingBox();
  if (!b) throw new Error('no photo box');
  return b;
};
/** Tap the middle of hold `i` of `hs` where the photo is drawn right now. */
async function tapHold(page: Page, hs: ReturnType<typeof holdsOf>, i: number, within = '') {
  const b = await photoBox(page, within);
  await page.mouse.click(b.x + b.width * hs[i]!.c[0], b.y + b.height * hs[i]!.c[1]);
}

test.describe('staff', () => {
  test('a new photo over a current one: the warning says what moves, Cancel sends nothing, Publish and reset posts once', async ({ page }) => {
    const errors = collectErrors(page);
    const mock = await serve(page, { staff: true, draft: true, reset: { problems: 3, sends: 5, drafts: 1 } });
    await page.goto(`/spray/${WALL}`);
    await page.getByRole('button', { name: 'Publish this photo' }).click();
    const warning = page.getByRole('alert').filter({ hasText: 'Publishing this photo resets 40° wall.' });
    await expect(warning).toBeVisible();
    await expect(warning).toContainText('3 problems');
    await expect(warning).toContainText(/5 (logged )?sends/);
    await expect(warning).toContainText('1 draft');
    // Focus moves into the warning (on the alert itself or its first button), so a screen reader reads it.
    await expect.poll(() => warning.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    for (const name of ['Publish and reset', 'Cancel']) expect((await warning.getByRole('button', { name }).boundingBox())!.height).toBeGreaterThanOrEqual(44);

    await warning.getByRole('button', { name: 'Cancel' }).click();
    await expect(warning).toHaveCount(0);
    expect(mock.published).toHaveLength(0);

    await page.getByRole('button', { name: 'Publish this photo' }).click();
    await warning.getByRole('button', { name: 'Publish and reset' }).click();
    await expect(page.getByText('Published. Climbers signed in to VEKT can see it.')).toBeVisible();
    expect(mock.published).toEqual([{ photoId: DRAFT }]);
    expect(errors).toEqual([]);
  });

  test('taking holds off: Save checks them first, Keep editing sends no PUT, Save anyway sends one', async ({ page }) => {
    const errors = collectErrors(page);
    const mock = await serve(page, { staff: true });
    mock.check = { total: 2, drafts: 1, others: 0, problems: [{ id: 'p1', name: 'After reset', grade: 3, sends: 2, holds: 1 }, { id: 'p2', name: 'Second line', grade: 4, sends: 0, holds: 2 }] };
    await page.goto(`/spray/${WALL}/holds`);
    await expect(page.locator('[data-spray-photo]')).toBeVisible();
    await page.getByRole('radio', { name: 'Edit' }).click();
    for (const i of [0, 1]) {
      await tapHold(page, NEW_HOLDS, i);
      await page.getByRole('button', { name: 'Delete hold' }).click();
    }
    await expect(page.locator('[data-hold-count]')).toHaveText(/^4 holds/);

    await page.locator('[data-save]').click();
    const ask = page.locator('[data-ask="removal"]');
    await expect(ask).toBeVisible();
    await expect(ask).toContainText('taking off 2 holds');
    await expect(ask).toContainText('After reset');
    await expect(ask).toContainText('1 draft also uses them.');
    await expect(ask.getByRole('button', { name: 'Save anyway' })).toBeFocused();
    expect(mock.holdChecks).toHaveLength(1);
    expect((mock.holdChecks[0] as { holds: string[] }).holds.slice().sort()).toEqual([NEW_HOLDS[0]!.id, NEW_HOLDS[1]!.id]);
    expect(mock.holdPuts).toHaveLength(0);

    await ask.getByRole('button', { name: 'Keep editing' }).click();
    await expect(ask).toHaveCount(0);
    expect(mock.holdPuts).toHaveLength(0);

    await page.locator('[data-save]').click();
    await page.getByRole('button', { name: 'Save anyway' }).click();
    await expect(page.locator('[data-save]')).toHaveText('Saved');
    expect(mock.holdPuts).toHaveLength(1);
    expect((mock.holdPuts[0] as { holds: unknown[] }).holds).toHaveLength(4);
    expect(errors).toEqual([]);
  });

  test('hold use: the toggle, tap a hold for its numbers, Show these problems filters the list by that hold', async ({ page }) => {
    const errors = collectErrors(page);
    const mock = await serve(page, { staff: true });
    await page.goto(`/spray/${WALL}`);
    await expect(page.locator('[data-problem-card]')).toHaveCount(1);
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('button', { name: 'Wall photo and hold use' }).click();
    const toggle = page.getByRole('button', { name: 'Show hold use' });
    expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await toggle.click();
    await expect(page.getByRole('button', { name: 'Hide hold use' })).toHaveAttribute('aria-pressed', 'true');
    expect(mock.holdUse).toEqual([NEW]);
    // The legend is words, not colour alone.
    const legend = page.getByRole('list').filter({ hasText: 'None' }).filter({ hasText: '11 or more' });
    await expect(legend).toBeVisible();
    await expect(page.getByText('Problems using each hold')).toBeVisible();

    await expect(page.locator('[data-spray-photo]')).toBeVisible();
    await tapHold(page, NEW_HOLDS, 0);
    const readout = page.locator('[data-hold-use-readout]');
    await expect(readout).toContainText('In 4 problems: 2 start, 2 hand.');
    await tapHold(page, NEW_HOLDS, 5);
    await expect(readout).toContainText('Not in any published problem.');
    await tapHold(page, NEW_HOLDS, 0);
    await readout.getByRole('button', { name: 'Show these problems' }).click();
    await expect.poll(() => mock.lists.at(-1)!.q.get('hold')).toBe(NEW_HOLDS[0]!.id);
    expect(errors).toEqual([]);
  });

  test('a new photo with no holds: Copy holds from the last photo copies 3 holds, Undo brings it back to 0', async ({ page }) => {
    const errors = collectErrors(page);
    const mock = await serve(page, { staff: true });
    mock.holds = [];
    await page.goto(`/spray/${WALL}/holds`);
    await expect(page.locator('[data-spray-photo]')).toBeVisible();
    await expect(page.locator('[data-hold-count]')).toHaveText(/^0 holds/);
    await page.getByRole('button', { name: 'Copy holds from the last photo' }).click();
    await expect(page.locator('[data-copied]')).toContainText('Copied 3 holds.');
    await expect(page.locator('[data-hold-count]')).toHaveText(/^3 holds/);
    await page.locator('[data-undo]').click();
    await expect(page.locator('[data-hold-count]')).toHaveText(/^0 holds/);
    expect(mock.holdPuts).toHaveLength(0);
    expect(errors).toEqual([]);
  });
});

test.describe('climber', () => {
  test('Past versions opens the old photo and its problem; the reset line shows and Sent it logs', async ({ page }) => {
    const errors = collectErrors(page);
    const mock = await serve(page);
    await page.goto(`/spray/${WALL}`);
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('link', { name: 'Past versions (1)' }).click();
    await expect(page).toHaveURL(new RegExp(`/spray/${WALL}/past$`));
    const row = page.getByRole('link', { name: 'Photo 1 · 3 Oct to 3 Nov 2026 · 1 problem' });
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    mock.lists.length = 0;
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/spray/${WALL}/past/${OLD}$`));
    await expect(page.getByText('The wall was reset on 3 Nov 2026.')).toBeVisible();
    await expect.poll(() => mock.lists.some((l) => l.photo === OLD)).toBe(true);
    expect(mock.lists.some((l) => l.photo === NEW)).toBe(false);
    await expect(page.getByRole('button', { name: 'Set a problem' })).toHaveCount(0);

    await page.locator('[data-problem-card]').first().click();
    await expect(page).toHaveURL(new RegExp(`/spray/problem/${PID}(\\?|$)`));
    await expect(page.getByText("This problem is on the wall's photo from before the reset on 3 Nov 2026.")).toBeVisible();
    await page.getByRole('button', { name: 'Log this climb' }).click();
    await page.getByRole('group', { name: 'Log this problem' }).getByRole('button', { name: 'Sent it', exact: true }).click();
    await expect(page.locator('[data-sent-line]')).toHaveText('Sent');
    expect(mock.logPosts).toHaveLength(1);

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/spray/${WALL}/past/${OLD}$`));
    expect(errors).toEqual([]);
  });

  test('the old problem by direct link opens on the old photo, Back goes to the past photo', async ({ page }) => {
    const errors = collectErrors(page);
    await serve(page);
    await page.goto(`/spray/problem/${PID}`);
    await expect(page.locator(`[data-problem-page="${PID}"]`)).toBeVisible();
    await expect(page.getByText("This problem is on the wall's photo from before the reset")).toBeVisible();
    await expect(page.getByRole('link', { name: 'See the wall now' })).toBeVisible();
    await page.getByLabel('Back', { exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/spray/${WALL}/past/${OLD}$`));
    expect(errors).toEqual([]);
  });

  test('the hold filter: Pick a hold sends hold=<id>; reopening the wall drops it', async ({ page }) => {
    const errors = collectErrors(page);
    const mock = await serve(page);
    await page.goto(`/spray/${WALL}`);
    await expect(page.locator('[data-problem-card]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    await page.locator('[data-pick-hold-row]').click();
    await expect(page.locator('[data-hold-picker-body] [data-spray-photo]')).toBeVisible();
    await tapHold(page, NEW_HOLDS, 1, '[data-hold-picker-body]');
    await page.locator('[data-pick-hold]').click();
    await expect.poll(() => mock.lists.at(-1)!.q.get('hold')).toBe(NEW_HOLDS[1]!.id);
    await expect(page.locator('[data-hold-chip]')).toBeVisible();

    await page.goto(`/spray/${WALL}`);
    await expect(page.locator('[data-problem-card]')).toHaveCount(1);
    await expect.poll(() => mock.lists.length).toBeGreaterThan(1);
    expect(mock.lists.at(-1)!.q.get('hold')).toBeNull();
    expect(errors).toEqual([]);
  });
});
