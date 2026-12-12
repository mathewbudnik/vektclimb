import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import { mockAreas } from './areas.fixture';
import { mockFeed } from './crew.fixture';
import { ME, mockProfile } from './profile.fixture';

// Logging, voting, liking and commenting on a spray problem (S5) against a mocked API: Sent it, Flash and Attempt, the offline queue,
// the vote step, Like, comments, the card's tick and counts, the new filters and sort, the session link, and `I sent it` when publishing.
// A real worker and a phone are checked by hand (docs/STATUS.md).
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const WALL = '11111111-1111-4111-8111-111111111111';
const PHOTO = '33333333-3333-4333-8333-333333333333';
const W = 1200;
const H = 900;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Pt = [number, number];
type Role = 'start' | 'hand' | 'foot' | 'finish';

const HOLDS = Array.from({ length: 12 }, (_, i) => {
  const cx = 0.14 + (i % 4) * 0.24;
  const cy = 0.2 + Math.floor(i / 4) * 0.3;
  const d = 0.04;
  return { id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, points: [[cx - d, cy - d], [cx + d, cy - d], [cx + d, cy + d], [cx - d, cy + d]] as Pt[] };
});

const idOf = (i: number) => `aaaaaaaa-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
const PID = idOf(4);
const TODAY = new Date().toISOString().slice(0, 10);

type MockLog = { id: string; clientId: string; result: 'flash' | 'send' | 'attempt'; tries: number | null; day: string; at: number; note: string | null };
type MockComment = { id: string; author: { userId: string | null; name: string }; body: string; at: number; editedAt: number | null; own: boolean };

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
  /** Every body of POST …/logs that reached the server, and every attempt including the ones with no connection. */
  logPosts: Record<string, unknown>[];
  logAttempts: Record<string, unknown>[];
  /** Answers for the next log POSTs, one each (a status), before the usual 201. */
  logNext: number[];
  logs: MockLog[];
  likeCalls: string[];
  voteCalls: unknown[];
  vote: number | null;
  liked: boolean;
  /** `crowd` as the next vote answers. */
  crowd: { grade: number | null; votes: number; spread: { grade: number; n: number }[] | null };
  comments: MockComment[];
  commentPosts: Record<string, unknown>[];
  commentPatches: Record<string, unknown>[];
  commentDeletes: string[];
  commentNext: { status: number; body: unknown } | null;
  /** The query string of every list request. */
  lists: URLSearchParams[];
  offline: boolean;
  own: boolean;
  canDelete: boolean;
  /** The sent problems in the list: id -> true. */
  sentIds: Set<string>;
  problemPosts: Record<string, unknown>[];
  canVote: boolean;
};

const PERSON = { userId: 'u9', name: 'Sam' };
const problemOf = (mock: Mock, id: string) => ({
  id,
  version: 0,
  name: 'Crimp line',
  grade: 5,
  footRule: { key: 'marked', text: null },
  description: null,
  tags: [],
  status: 'published',
  createdAt: 1,
  updatedAt: 1,
  publishedAt: Date.now() - 3 * 86_400_000,
  wall: { id: WALL, name: '40° wall', angleDeg: 40 },
  gym: { slug: 'sst', name: 'Silver Street' },
  photo: { id: PHOTO, width: W, height: H, version: 1, current: true, replacedAt: null },
  setter: mock.own ? { userId: ME.id, name: 'Mat' } : PERSON,
  own: mock.own,
  canEdit: mock.own,
  canEditHolds: mock.own && mock.canDelete,
  canDelete: mock.own && mock.canDelete,
  canHide: false,
  hidden: false,
  benchmark: false,
  holds: [0, 1, 2, 3, 4, 5].map((n) => ({ id: HOLDS[n]!.id, role: (['start', 'start', 'hand', 'hand', 'foot', 'finish'] as const)[n]!, points: HOLDS[n]!.points, removed: false })),
});

const card = (mock: Mock, i: number) => {
  const sent = mock.sentIds.has(idOf(i));
  return {
    id: idOf(i),
    name: `Line ${i + 1}`,
    grade: 5,
    footRule: { key: 'marked', text: null },
    tags: [] as string[],
    status: 'published' as const,
    hidden: false,
    own: false,
    setter: PERSON,
    publishedAt: Date.UTC(2026, 10, 1) + (30 - i) * 3_600_000,
    updatedAt: Date.UTC(2026, 10, 1) + (30 - i) * 3_600_000,
    holds: `s${HOLDS[0]!.id},s${HOLDS[1]!.id},h${HOLDS[2]!.id},h${HOLDS[3]!.id},f${HOLDS[4]!.id},t${HOLDS[5]!.id}`,
    gone: 0,
    sends: sent ? 1 : 0,
    likes: 0,
    sent,
    liked: false,
    benchmark: false,
  };
};

const socialOf = (mock: Mock) => {
  const live = mock.logs;
  const sent = live.some((l) => l.result !== 'attempt');
  return {
    you: { logs: live, sent, flashed: live.some((l) => l.result === 'flash'), liked: mock.liked, vote: mock.vote, canVote: mock.canVote && sent },
    sends: sent ? 1 : 0,
    likes: mock.liked ? 1 : 0,
    comments: mock.comments.length,
    crowd: mock.crowd,
    history: [{ grade: 5, at: Date.UTC(2026, 10, 3, 18) }],
  };
};

async function serve(page: Page, opts: { own?: boolean; canDelete?: boolean } = {}): Promise<Mock> {
  await mockFeed(page);
  await mockAreas(page);
  const mock: Mock = {
    logPosts: [], logAttempts: [], logNext: [], logs: [], likeCalls: [], voteCalls: [], vote: null, liked: false,
    crowd: { grade: null, votes: 0, spread: null }, comments: [], commentPosts: [], commentPatches: [], commentDeletes: [], commentNext: null,
    lists: [], offline: false, own: opts.own === true, canDelete: opts.canDelete !== false, sentIds: new Set(), problemPosts: [], canVote: true,
  };
  const gone = (r: Route) => r.abort('internetdisconnected');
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
    if (m === 'POST' && /^problems\/[^/]+\/logs$/.test(path)) mock.logAttempts.push(body());
    if (mock.offline) return gone(r);

    if (path === `walls/${WALL}`) return json(r, { gym: { slug: 'sst', name: 'Silver Street' }, wall: { id: WALL, name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: PHOTO, width: W, height: H, version: 1 } }, canEdit: false, draftPhoto: null, angleLocked: true, pastCount: 0, reset: null });
    if (path === `photos/${PHOTO}`) return r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg });
    if (path === `photos/${PHOTO}/holds`) return json(r, { photoId: PHOTO, width: W, height: H, version: 1, editable: false, holds: HOLDS });
    if (path === `walls/${WALL}/foot-rules`) return json(r, { canEdit: false, presets: [] });
    if (path === `walls/${WALL}/problems` && m === 'POST') {
      const b = body();
      mock.problemPosts.push(b);
      return json(r, { ...problemOf(mock, String(b.id)), name: b.name, own: true, canEdit: true, canDelete: true, setter: { userId: ME.id, name: 'Mat' } }, 201);
    }
    if (path === `photos/${PHOTO}/problems`) {
      mock.lists.push(url.searchParams);
      const sent = url.searchParams.get('sent');
      const items = Array.from({ length: 30 }, (_, i) => card(mock, i)).filter((c) => (sent === null ? true : sent === '1' ? c.sent : !c.sent));
      return json(r, { items: items.slice(0, 24), nextCursor: null, total: items.length });
    }
    const pm = /^problems\/([^/]+)(?:\/(social|activity|comments|logs|like|vote))?$/.exec(path);
    if (pm) {
      const [, id, sub] = pm;
      if (!sub && m === 'GET') return json(r, problemOf(mock, id!));
      if (sub === 'social') return json(r, socialOf(mock));
      if (sub === 'activity') return json(r, { items: [], nextCursor: null });
      if (sub === 'comments' && m === 'GET') return json(r, { items: mock.comments, total: mock.comments.length, nextCursor: null });
      if (sub === 'comments' && m === 'POST') {
        const b = body();
        mock.commentPosts.push(b);
        if (mock.commentNext) {
          const n = mock.commentNext;
          mock.commentNext = null;
          return json(r, n.body, n.status);
        }
        const c: MockComment = { id: String(b.id), author: { userId: ME.id, name: 'Mat' }, body: String(b.body), at: Date.now(), editedAt: null, own: true };
        mock.comments.unshift(c);
        return json(r, c, 201);
      }
      if (sub === 'logs' && m === 'POST') {
        const b = body();
        const next = mock.logNext.shift();
        if (next) return json(r, { error: 'server_error' }, next);
        mock.logPosts.push(b);
        const log: MockLog = { id: `log-${mock.logs.length + 1}`, clientId: String(b.clientId), result: b.result as MockLog['result'], tries: null, day: String(b.day ?? TODAY), at: Date.now(), note: null };
        mock.logs.unshift(log);
        if (log.result !== 'attempt') mock.sentIds.add(id!);
        return json(r, { log, sends: log.result === 'attempt' ? 0 : 1 }, 201);
      }
      if (sub === 'like') {
        mock.likeCalls.push(m);
        mock.liked = m === 'PUT';
        return json(r, { liked: mock.liked, likes: mock.liked ? 1 : 0 });
      }
      if (sub === 'vote') {
        const b = body();
        mock.voteCalls.push(b);
        mock.vote = b.grade as number | null;
        return json(r, { vote: mock.vote, crowd: mock.crowd });
      }
    }
    const lm = /^logs\/([^/]+)$/.exec(path);
    if (lm && m === 'DELETE') {
      mock.logs = mock.logs.filter((l) => l.id !== lm[1]);
      return r.fulfill({ status: 204, body: '' });
    }
    const cm = /^comments\/([^/]+)$/.exec(path);
    if (cm && m === 'PATCH') {
      const b = body();
      mock.commentPatches.push(b);
      const c = mock.comments.find((x) => x.id === cm[1])!;
      c.body = String(b.body);
      c.editedAt = Date.now();
      return json(r, c);
    }
    if (cm && m === 'DELETE') {
      mock.commentDeletes.push(cm[1]!);
      mock.comments = mock.comments.filter((x) => x.id !== cm[1]);
      return r.fulfill({ status: 204, body: '' });
    }
    return json(r, { error: 'not_found' }, 404);
  });
  return mock;
}

async function goOffline(context: BrowserContext, mock: Mock, on: boolean) {
  mock.offline = on;
  await context.setOffline(on);
}

const group = (page: Page) => page.getByRole('group', { name: 'Log this problem' });
const sentIt = (page: Page) => group(page).getByRole('button', { name: 'Sent it', exact: true });
const flash = (page: Page) => group(page).getByRole('button', { name: 'Flash', exact: true });
const attempt = (page: Page) => group(page).getByRole('button', { name: 'Attempt', exact: true });
const open = async (page: Page) => {
  await page.goto(`/spray/problem/${PID}`);
  await expect(page.locator(`[data-problem-page="${PID}"]`)).toBeVisible();
  await expect(page.locator('[data-counts]')).toBeVisible();
};
/** The tick opens the Sent it / Flash / Attempt sheet. */
const openLog = (page: Page) => page.locator('[data-tick]').click();
const closeSheet = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

test('Sent it: one POST with a client id, the Sent line, the vote step; ArrowRight then Enter votes; Flash goes away', async ({ page }) => {
  const errors = collectErrors(page);
  const mock = await serve(page);
  await open(page);
  await openLog(page);
  await expect(flash(page)).toBeVisible();
  await sentIt(page).click();
  await expect(page.locator('[data-sent-line]')).toHaveText('Sent');
  expect(mock.logPosts).toHaveLength(1);
  expect(mock.logPosts[0]!.clientId).toMatch(UUID);
  expect(mock.logPosts[0]!.result).toBe('send');
  await expect(flash(page)).toHaveCount(0);
  await expect(page.locator('[data-counts]')).toHaveText('1 send');

  const radios = page.getByRole('radiogroup', { name: 'How hard did it feel?' });
  await expect(radios).toBeVisible();
  await expect(radios.getByRole('radio')).toHaveCount(18);
  await radios.getByRole('radio', { name: 'V0' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(radios.getByRole('radio', { name: 'V1', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => mock.voteCalls).toEqual([{ grade: 1 }]);
  await expect(page.getByText('Vote saved')).toBeVisible();
  await expect(page.locator('[data-vote-step]')).toHaveCount(0);
  await closeSheet(page);
  await expect(page.locator('[data-tick]')).toHaveAttribute('data-tick-done', 'true');
  await expect(page.locator('[data-your-log]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Flash is a flash log, and the page keeps no Flash after any log including an attempt', async ({ page }) => {
  const mock = await serve(page);
  await open(page);
  await openLog(page);
  await attempt(page).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-your-log]')).toHaveCount(1);
  await openLog(page);
  await expect(flash(page)).toHaveCount(0);
  expect(mock.logPosts[0]!.result).toBe('attempt');
});

test('Flash on a fresh problem posts result flash', async ({ page }) => {
  const mock = await serve(page);
  await open(page);
  await openLog(page);
  await flash(page).click();
  await expect(page.locator('[data-sent-line]')).toHaveText('Flashed');
  expect(mock.logPosts[0]!.result).toBe('flash');
});

test('offline: Attempt queues, back online exactly one POST arrives with the same client id', async ({ page, context }) => {
  const mock = await serve(page);
  await open(page);
  await goOffline(context, mock, true);
  await openLog(page);
  await attempt(page).click();
  await expect(page.locator('[data-log-waiting]')).toHaveCount(1);
  expect(mock.logPosts).toHaveLength(0);
  const clientId = mock.logAttempts[0]!.clientId;
  expect(clientId).toMatch(UUID);
  await goOffline(context, mock, false);
  await expect.poll(() => mock.logPosts.length).toBe(1);
  expect(mock.logPosts[0]!.clientId).toBe(clientId);
  await page.waitForTimeout(500);
  expect(mock.logPosts).toHaveLength(1);
  // The page reads the queue and the log again only when it is opened again.
  await page.reload();
  await expect(page.locator('[data-your-log]')).toHaveCount(1);
  await expect(page.locator('[data-log-waiting]')).toHaveCount(0);
  expect(mock.logPosts).toHaveLength(1);
});

// Found in the S5 check: after the flush that follows `online`, "Waiting to send" stays and Your logs does not gain the log until the page is
// opened again (the spray flush refreshes no query and the pending list is only re-read on `online`, before the flush ends).
test('offline: back online, the waiting row clears and the log shows without reopening the page', async ({ page, context }) => {
  const mock = await serve(page);
  await open(page);
  await goOffline(context, mock, true);
  await openLog(page);
  await attempt(page).click();
  await expect(page.locator('[data-log-waiting]')).toHaveCount(1);
  await goOffline(context, mock, false);
  await expect(page.locator('[data-log-waiting]')).toHaveCount(0);
  await expect(page.locator('[data-your-log]')).toHaveCount(1);
});

test('a 500 then a 201: the log is kept on the phone, goes again with the same client id, and shows once in Your logs', async ({ page }) => {
  const mock = await serve(page);
  await open(page);
  mock.logNext = [500];
  await openLog(page);
  await attempt(page).click();
  await expect(page.locator('[data-log-waiting]')).toHaveCount(1);
  await page.reload();
  await expect(page.locator(`[data-problem-page="${PID}"]`)).toBeVisible();
  await expect.poll(() => mock.logPosts.length).toBe(1);
  expect(mock.logAttempts).toHaveLength(2);
  expect(mock.logAttempts[1]!.clientId).toBe(mock.logAttempts[0]!.clientId);
  await expect(page.locator('[data-your-log]')).toHaveCount(1);
  await expect(page.locator('[data-log-waiting]')).toHaveCount(0);
});

test('Like is a PUT then a DELETE, with aria-pressed following', async ({ page }) => {
  const mock = await serve(page);
  await open(page);
  const like = page.locator('[data-like]');
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(like).toHaveText('Liked');
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  expect(mock.likeCalls).toEqual(['PUT', 'DELETE']);
});

test('comments: post sends { id, body }, edit patches, delete asks first, a link is refused with its line', async ({ page }) => {
  const errors = collectErrors(page);
  const mock = await serve(page);
  mock.comments = [{ id: 'cx', author: PERSON, body: 'Heel hook helps.', at: Date.now() - 3_600_000, editedAt: null, own: false }];
  await open(page);
  await page.getByRole('tab', { name: /^Comments/ }).click();
  const section = page.locator('[data-spray-comments]');
  await expect(section.getByText('Heel hook helps.')).toBeVisible();
  await expect(section.getByRole('button', { name: 'Report' })).toBeVisible();

  const box = section.getByRole('textbox', { name: 'Add a comment' });
  await box.fill('Nice slab');
  await section.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(section.getByText('Nice slab')).toBeVisible();
  expect(mock.commentPosts).toHaveLength(1);
  expect(mock.commentPosts[0]!.id).toMatch(UUID);
  expect(mock.commentPosts[0]!.body).toBe('Nice slab');

  const mine = section.locator('[data-spray-comment]').filter({ hasText: 'Nice slab' });
  await mine.getByRole('button', { name: 'Edit' }).click();
  await mine.getByRole('textbox', { name: 'Edit your comment' }).fill('Nice slab, go left');
  await mine.getByRole('button', { name: 'Save' }).click();
  await expect(section.getByText('Nice slab, go left')).toBeVisible();
  expect(mock.commentPatches).toEqual([{ body: 'Nice slab, go left' }]);

  mock.commentNext = { status: 400, body: { error: 'invalid', reason: 'link' } };
  await box.fill('see example.com');
  await section.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(section.getByRole('alert')).toHaveText("Links aren't allowed.");

  await mine.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Delete this comment?').first()).toBeVisible();
  expect(mock.commentDeletes).toHaveLength(0);
  await page.getByRole('group', { name: 'Delete this comment?' }).getByRole('button', { name: 'Delete' }).click();
  await expect.poll(() => mock.commentDeletes.length).toBe(1);
  await expect(section.getByText('Nice slab, go left')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the list: a sent problem has the tick and 1 send, Not sent asks sent=0, Recent activity asks sort=activity', async ({ page }) => {
  const mock = await serve(page);
  await open(page);
  await openLog(page);
  await sentIt(page).click();
  await expect(page.locator('[data-sent-line]')).toBeVisible();
  await page.goto(`/spray/${WALL}`);
  const cards = page.locator('[data-problem-card]');
  await expect(cards).toHaveCount(24);
  const mineCard = page.locator(`[data-problem-card="${PID}"]`);
  await expect(mineCard.locator('[data-sent]')).toBeVisible();
  await expect(mineCard.locator('[data-card-counts]')).toContainText('1 send');
  await expect(mineCard).toHaveAccessibleName(/sent by you/);
  await expect(page.locator('[data-problem-card] [data-sent]')).toHaveCount(1);

  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('radiogroup', { name: 'Your climbing' }).getByRole('radio', { name: 'Not sent' }).click();
  await page.locator('[data-apply]').click();
  await expect(cards).toHaveCount(24);
  await expect(page.locator('[data-problem-card] [data-sent]')).toHaveCount(0);
  expect(mock.lists.at(-1)!.get('sent')).toBe('0');

  await page.getByRole('button', { name: 'Filter · 1', exact: true }).click();
  await page.getByRole('radiogroup', { name: 'Sort' }).getByRole('radio', { name: 'Recent activity' }).click();
  await page.locator('[data-apply]').click();
  await expect.poll(() => mock.lists.at(-1)!.get('sort')).toBe('activity');
});

test('a setter: I sent it then Publish posts the problem and then one send; Save draft logs nothing', async ({ page }) => {
  const mock = await serve(page);
  const goCheck = async () => {
    await page.goto(`/spray/${WALL}/new`);
    await expect(page.locator('[data-spray-photo]')).toBeVisible();
    const tap = async (i: number) => {
      const b = (await page.locator('[data-spray-photo]').boundingBox())!;
      const p = HOLDS[i]!.points;
      await page.mouse.click(b.x + b.width * ((p[0]![0] + p[2]![0]) / 2), b.y + b.height * ((p[0]![1] + p[2]![1]) / 2));
    };
    await page.getByRole('radio', { name: /^start/i }).click();
    await tap(0);
    await page.getByRole('radio', { name: /^hand/i }).click();
    await tap(2);
    await page.getByRole('radio', { name: /^finish/i }).click();
    await tap(8);
    await page.locator('[data-next]').click();
    await page.getByRole('textbox', { name: /^Name/ }).fill('Mine');
    await page.locator('[data-grade]').selectOption('3');
    await page.getByLabel('Marked feet only').check();
    await page.locator('[data-next]').click();
    await expect(page.locator('[data-check]')).toBeVisible();
  };
  await goCheck();
  await page.getByRole('switch', { name: 'I sent it' }).click();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page).toHaveURL(/\/spray\/problem\/[0-9a-f-]{36}$/);
  expect(mock.problemPosts).toHaveLength(1);
  await expect.poll(() => mock.logPosts.length).toBe(1);
  expect(mock.logPosts[0]!.result).toBe('send');

  mock.logPosts.length = 0;
  await goCheck();
  await page.getByRole('switch', { name: 'I sent it' }).click();
  await page.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page).toHaveURL(/\/spray\/problem\/[0-9a-f-]{36}$/);
  await page.waitForTimeout(400);
  expect(mock.logPosts).toHaveLength(0);
});

test('a setter whose problem has sends: no Delete, the has_sends line', async ({ page }) => {
  await serve(page, { own: true, canDelete: false });
  await open(page);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await expect(page.locator('[data-has-sends]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
});

test('a setter whose problem has no sends can delete it', async ({ page }) => {
  await serve(page, { own: true, canDelete: true });
  await open(page);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await expect(page.locator('[data-has-sends]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeVisible();
});

test('a session row for a spray send opens its problem', async ({ page }) => {
  await serve(page);
  const day = '2026-11-26';
  const id = `${ME.id}:sst:${day}`;
  const climb = { ascentId: 'a1', climbId: 'c1', clipId: null, at: 1_795_000_000_000, grade: 'V5', hold: 'Spray', holdHex: null, wall: 'Spray wall · 40° wall', flash: false, scored: true, reason: null, spray: { problemId: PID, problemAvailable: true } };
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) => json(r, { sessions: [{ gym: 'sst', day, start: 1, end: 2, sends: 1, flashes: 0, scored: 1, xp: 0, walls: ['Spray wall · 40° wall'], climbs: [climb] }], weeks: ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'].map((weekStart) => ({ weekStart, sends: 0 })) }));
  await page.route('**/api/me/session-privacy', (r) => json(r, { private: [] }));
  await page.route(`**/api/sessions/me/sst/${day}`, (r) =>
    json(r, {
      id, person: { userId: ME.id, name: 'Mat', ink: null, grade: null, followable: false, following: false }, own: true, private: false, gym: 'sst', day, startAt: 1_795_000_000_000, minutes: null,
      sends: 1, flashes: 0, hardest: null, piecesTaken: [], pieceNames: [], climbs: [climb], tries: 0, reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] }, comments: [],
    }),
  );
  await page.goto(`/session/${encodeURIComponent(id)}`);
  const row = page.getByRole('link', { name: 'V5 on Spray wall · 40° wall, open the problem' });
  await expect(row).toBeVisible();
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await row.click();
  await expect(page).toHaveURL(new RegExp(`/spray/problem/${PID}`));
});

test('the tick and grade sheets hand focus back to the button that opened them', async ({ page }) => {
  await serve(page);
  await open(page);
  for (const opener of ['[data-tick]', '[data-grade]']) {
    await page.locator(opener).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator(opener)).toBeFocused();
    await page.locator(opener).click();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.locator(opener)).toBeFocused();
  }
});
