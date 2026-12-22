import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Inbox } from '@vekt/shared';
import { ME } from './crew.fixture';
import { ZERO_PROFILE } from './profile.fixture';

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const gymFixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const H = 3_600_000;
const T = Date.now();

const FULL: Inbox = {
  unread: 2,
  items: [
    { id: 'send:1', kind: 'crew_send', at: T - 1 * H, title: 'Sam flashed V4 Purple on Arch', detail: null, wall: 'Arch' },
    { id: 'lost:1', kind: 'wall_taken', at: T - 2 * H, title: 'Ana took Arch', detail: 'Base', wall: 'Arch', href: '/?gym=sst&wall=w-arch' },
    { id: 'set:1', kind: 'new_set', at: T - 30 * H, title: 'New set on Arch', detail: '3 climbs to scout', wall: 'Arch', href: '/?gym=sst' },
    { id: 'league:1', kind: 'league_week', at: T - 3 * 24 * H, title: 'Week ended: you finished 3rd', detail: 'Promoted to Silver', href: '/stack?gym=sst' },
  ],
};

/** Mocks /api/me and the inbox; POST /seen zeroes the count the next GET returns. */
async function mockInbox(page: Page, me: typeof ME | null, inbox: Inbox | number) {
  const state = { inbox: typeof inbox === 'number' ? null : { ...inbox }, seen: 0, failing: typeof inbox === 'number' ? inbox : 0 };
  await page.route('**/api/me?gym=*', (r) => r.fulfill(me ? json(me) : json({ error: 'unauthorized' }, 401)));
  await page.route('**/api/me/inbox?gym=*', (r) => (state.failing ? r.fulfill(json({ error: 'boom' }, state.failing)) : r.fulfill(json(state.inbox))));
  await page.route('**/api/me/inbox/seen', (r) => {
    state.seen++;
    if (state.inbox) state.inbox.unread = 0;
    return r.fulfill(json({ ok: true }));
  });
  await page.route('**/api/crews/mine*', (r) => r.fulfill(json({ error: 'not_in_crew' }, 404)));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymFixture })); // else the preview proxy answers 502 when no local worker runs
  return state;
}

test.describe('Notifications inbox', () => {
  test('the bell shows a dot, the list opens with all four kinds, and the dot is gone after', async ({ page }) => {
    const state = await mockInbox(page, ME, FULL);
    await page.goto('/feed');
    const bell = page.getByRole('link', { name: 'Notifications, 2 unread' });
    await expect(bell).toBeVisible();
    await expect(page.locator('[data-unread-dot]')).toBeVisible();
    const box = await bell.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);

    await bell.click();
    await expect(page).toHaveURL(/\/inbox$/);
    await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
    const kinds = page.locator('[data-inbox-item]');
    await expect(kinds).toHaveCount(4);
    expect(await kinds.evaluateAll((els) => els.map((e) => e.getAttribute('data-inbox-item')))).toEqual(['crew_send', 'wall_taken', 'new_set', 'league_week']);
    await expect(page.getByText('Sam flashed V4 Purple on Arch')).toBeVisible();
    await expect(page.getByText('Ana took Arch')).toBeVisible();
    await expect(page.getByText('3 climbs to scout')).toBeVisible();
    await expect(page.getByText('Promoted to Silver')).toBeVisible();
    await expect(page.getByText('1 h ago')).toBeVisible();
    await expect.poll(() => state.seen).toBe(1);

    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page).toHaveURL(/\/feed$/);
    await expect(page.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible();
    await expect(page.locator('[data-unread-dot]')).toHaveCount(0);
  });

  test('a taken wall opens its wall on the map; a crew send stays a plain row', async ({ page }) => {
    await mockInbox(page, ME, FULL);
    await page.goto('/inbox');
    await expect(page.locator('[data-inbox-item="crew_send"] a')).toHaveCount(0);
    const taken = page.getByRole('link', { name: /Ana took Arch/ });
    await expect(taken).toHaveAttribute('href', '/?gym=sst&wall=w-arch');
    const box = await taken.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await taken.click();
    await expect(page).not.toHaveURL(/\/inbox/);
  });

  test('the lost-wall report: a lost piece says what it needs and has a Take it back button that opens it; one already taken back has none', async ({ page }, info) => {
    const items: Inbox['items'] = [
      { id: 'lost:9', kind: 'wall_taken', at: T - 1 * H, title: 'Pebble (game character) took Pearl Portside', detail: '1 more send takes it back', wall: 'Pearl Portside', href: '/?gym=sst&wall=w-arch', cta: 'Take it back' },
      { id: 'lost:8', kind: 'wall_taken', at: T - 5 * H, title: 'Ana took Comp Wall 15', detail: '3 more sends take it back', wall: 'Comp Wall 15', href: '/?gym=sst&wall=w-comp', cta: 'Take it back' },
      { id: 'lost:7', kind: 'wall_taken', at: T - 26 * H, title: 'Bo took the Hummingbird', detail: 'You took it back', wall: 'the Hummingbird', href: '/?gym=sst&wall=w-hum' },
      ...FULL.items.slice(2),
    ];
    await mockInbox(page, ME, { unread: 2, items });
    for (const scheme of ['dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/inbox');
      const rows = page.locator('[data-inbox-item="wall_taken"]');
      await expect(rows).toHaveCount(3);
      await expect(rows.nth(0)).toContainText('1 more send takes it back');
      await expect(rows.locator('[data-inbox-cta]')).toHaveText(['Take it back', 'Take it back']);
      await expect(rows.nth(2)).toContainText('You took it back');
      await expect(rows.nth(2).locator('[data-inbox-cta]')).toHaveCount(0);
      const cta = await rows.nth(0).locator('[data-inbox-cta]').boundingBox();
      expect(cta!.height).toBeGreaterThanOrEqual(40);
      expect(cta!.x + cta!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
      if (process.env.SHOTS) await page.screenshot({ path: `docs/screenshots/step5-2026-12-04/lost-report-${scheme}-${info.project.name}.png` });
    }
    await expect(page.locator('[data-inbox-item="wall_taken"]').nth(0).getByRole('link')).toHaveAttribute('href', '/?gym=sst&wall=w-arch');
    // That the tap opens the piece's sheet is checked against the real gym in log-anywhere.spec.ts.
  });

  test('the social kinds show their titles, and each row opens its session, climb or the feed', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
    page.on('pageerror', (err) => errors.push(err.message));
    const sid = 'u-ana|sst|2026-12-09';
    const items: Inbox['items'] = [
      { id: 'comment:1', kind: 'comment', at: T - 1 * H, title: 'Ana commented on your session', detail: null, href: `/session/${encodeURIComponent(sid)}` },
      { id: 'reply:c:2', kind: 'reply', at: T - 2 * H, title: 'Bo also commented on V4 Purple on Arch', detail: null, href: '/climb/c-arch-1' },
      { id: 'respect:session:x:3', kind: 'respect', at: T - 3 * H, title: 'Cy gave you Respect', detail: null, href: '/feed' },
      { id: 'follow:4', kind: 'follow', at: T - 4 * H, title: 'Di followed you', detail: null, href: '/feed' },
      { id: 'grade:5', kind: 'friend_grade', at: T - 5 * H, title: 'Ed sent V5 for the first time', detail: null, href: '/feed' },
    ];
    await mockInbox(page, ME, { unread: 0, items });
    await page.route('**/api/me/profile', (r) => r.fulfill(json(ZERO_PROFILE)));
    await page.route('**/api/checkin*', (r) => r.fulfill(json({ state: 'not_at_gym', day: '2026-12-10' })));
    await page.goto('/inbox');
    await expect(page.locator('[data-inbox-item]')).toHaveCount(5);
    for (const title of items.map((i) => i.title)) await expect(page.getByText(title)).toBeVisible();
    expect(errors).toEqual([]);

    await page.getByRole('link', { name: /Ana commented on your session/ }).click();
    await expect(page).toHaveURL(/\/session\//);
    await page.goBack();
    await page.getByRole('link', { name: /Bo also commented/ }).click();
    await expect(page).toHaveURL(/\/climb\/c-arch-1/);
    await page.goBack();
    await page.getByRole('link', { name: /Di followed you/ }).click();
    await expect(page).toHaveURL(/\/feed/);
  });

  test('no unread: no dot, and opening does not post seen', async ({ page }) => {
    const state = await mockInbox(page, ME, { ...FULL, unread: 0 });
    await page.goto('/inbox');
    await expect(page.locator('[data-inbox-item]')).toHaveCount(4);
    expect(state.seen).toBe(0);
  });

  test('empty state', async ({ page }) => {
    await mockInbox(page, ME, { items: [], unread: 0 });
    await page.goto('/inbox');
    await expect(page.locator('[data-inbox-empty]')).toContainText('Nothing yet. Walls you lose, new sets, league results and crew sends show up here.');
  });

  test('error state retries', async ({ page }) => {
    const state = await mockInbox(page, ME, 503);
    await page.goto('/inbox');
    await expect(page.locator('[data-retry]')).toBeVisible();
    state.failing = 0;
    state.inbox = FULL;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('[data-inbox-item]')).toHaveCount(4);
  });

  test('signed out: sign-in link, and no bell on the screens', async ({ page }) => {
    await mockInbox(page, null, FULL);
    await page.goto('/inbox');
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
    await page.goto('/feed');
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
    await expect(page.locator('[data-inbox-bell]')).toHaveCount(0);
  });

  test('setup not finished: no bell, and the inbox asks to finish setup instead of failing', async ({ page }) => {
    const unfinished = { ...ME, displayName: '', birthYear: null, profileComplete: false };
    await mockInbox(page, unfinished as unknown as typeof ME, 403);
    await page.goto('/feed');
    await expect(page.locator('[data-inbox-bell]')).toHaveCount(0);
    await page.goto('/inbox');
    await expect(page.getByRole('link', { name: 'Finish setting up' })).toBeVisible();
    await expect(page.getByText('Could not load notifications.')).toHaveCount(0);
  });

  test('the list is a 720 px column on desktop and edge to edge on a phone', async ({ page }) => {
    await mockInbox(page, ME, FULL);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/inbox');
    expect((await page.locator('[data-inbox-list]').boundingBox())!.width).toBeLessThanOrEqual(720);
    await page.setViewportSize({ width: 390, height: 844 });
    expect((await page.locator('[data-inbox-list]').boundingBox())!.width).toBe(390);
  });
});
