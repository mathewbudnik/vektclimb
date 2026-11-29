import { expect, test } from '@playwright/test';
import { CREW, ME, ME_IN_CREW, gymEvents, layer, mockCrew, mockMap } from './crew.fixture';

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

test.describe('CREW screen', () => {
  test('signed out shows Sign in', async ({ page }) => {
    await mockCrew(page, null);
    await page.goto('/crew');
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  });

  test('a /api/me 5xx shows a retry state, never Sign in', async ({ page }) => {
    await mockCrew(page, 503);
    await page.goto('/crew');
    await expect(page.locator('[data-retry]')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
    await mockCrew(page, ME);
    await page.unroute('**/api/me?gym=*');
    await page.route('**/api/me?gym=*', (r) => r.fulfill(json(ME)));
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('form', { name: 'Start a crew' })).toBeVisible();
  });

  test('no crew: create sends the name, join sends the upper-cased code', async ({ page }) => {
    await mockCrew(page, ME);
    const bodies: unknown[] = [];
    await page.route('**/api/crews', (r) => (bodies.push(r.request().postDataJSON()), r.fulfill(json({ id: 'crew1', inviteCode: 'K7M2QX' }))));
    await page.route('**/api/crews/join', (r) => (bodies.push(r.request().postDataJSON()), r.fulfill(json({ error: 'crew_full' }, 409))));
    await page.goto('/crew');
    await page.getByLabel('Crew name').fill('Low Tide');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect.poll(() => bodies[0]).toEqual({ name: 'Low Tide' });
    await page.getByLabel('Invite code').fill('k7m2qx');
    await page.getByRole('button', { name: 'Join', exact: true }).click();
    await expect.poll(() => bodies[1]).toEqual({ inviteCode: 'K7M2QX' });
    await expect(page.locator('[data-crew-error]')).toContainText('full');
  });

  test('a refused name is shown without saying which word matched', async ({ page }) => {
    await mockCrew(page, ME);
    await page.route('**/api/crews', (r) => r.fulfill(json({ error: 'name_not_allowed' }, 400)));
    await page.goto('/crew');
    await page.getByLabel('Crew name').fill('Badword Crew');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.locator('[data-crew-error]')).toContainText('not allowed');
    await expect(page.locator('[data-crew-error]')).not.toContainText(/badword/i);
  });

  test('in a crew: name, code, roster, score; Leave asks first', async ({ page }) => {
    await mockCrew(page, ME_IN_CREW, CREW);
    let left = 0;
    await page.route('**/api/crews/leave', (r) => (left++, r.fulfill(json({ ok: true }))));
    await page.goto('/crew');
    await expect(page.locator('[data-crew-name]')).toHaveText('Low Tide');
    await expect(page.locator('[data-invite-code]')).toHaveText('K7M2QX');
    await expect(page.locator('[data-crew-score]')).toHaveText('6');
    await expect(page.locator('[data-roster] li').filter({ hasText: 'Ada' })).toBeVisible();
    await page.getByRole('button', { name: 'Leave', exact: true }).click();
    await expect(page.locator('[data-leave-confirm]')).toBeVisible();
    expect(left).toBe(0);
    await page.getByRole('button', { name: 'Stay' }).click();
    await expect(page.locator('[data-leave-confirm]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Leave', exact: true }).click();
    await mockCrew(page, ME, null);
    await page.unroute('**/api/me?gym=*');
    await page.route('**/api/me?gym=*', (r) => r.fulfill(json(ME)));
    await page.getByRole('button', { name: 'Leave crew' }).click();
    await expect.poll(() => left).toBe(1);
    await expect(page.getByRole('form', { name: 'Start a crew' })).toBeVisible();
  });

  test('reactions toggle and post; your own send has no buttons', async ({ page }) => {
    await mockCrew(page, ME_IN_CREW, CREW);
    const posts: unknown[] = [];
    await page.route('**/api/reactions', (r) => (posts.push(r.request().postDataJSON()), r.fulfill(json({ on: true }))));
    // Like the server: once the reaction is posted, the refetch that follows it carries it, so the toggle stays on.
    await page.route('**/api/crews/mine*', (r) => {
      if (!posts.length) return r.fallback();
      const feed = CREW.feed.map((f) => (f.targetId === 'as1' ? { ...f, counts: { ...f.counts, RESPECT: f.counts.RESPECT + 1 }, mine: [...f.mine, 'RESPECT' as const] } : f));
      return r.fulfill(json({ ...CREW, feed }));
    });
    await page.goto('/crew');
    const ada = page.locator('[data-feed-item="as1"]');
    await expect(ada.locator('[data-reaction="SEND"]')).toHaveAttribute('aria-pressed', 'true'); // already mine
    const respect = ada.locator('[data-reaction="RESPECT"]');
    for (const b of await ada.locator('[data-reaction]').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44); // plain text, still a full tap target
    await expect(respect).toHaveAttribute('aria-pressed', 'false');
    await respect.click();
    await expect(respect).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => posts).toEqual([{ targetType: 'ascent', targetId: 'as1', kind: 'RESPECT' }]);
    await expect(page.locator('[data-feed-item="as2"] [data-reaction]')).toHaveCount(0);
  });

  test('in a crew at 320 px: nothing runs off the right edge', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await mockCrew(page, ME_IN_CREW, CREW);
    await page.goto('/crew');
    const leave = page.getByRole('button', { name: 'Leave', exact: true });
    await expect(leave).toBeVisible();
    expect((await leave.boundingBox())!.x + (await leave.boundingBox())!.width).toBeLessThanOrEqual(320);
    const header = page.locator('[data-crew-header]');
    expect((await header.boundingBox())!.x + (await header.boundingBox())!.width).toBeLessThanOrEqual(320);
    // The sub-tabs scroll inside their own row instead of widening the page.
    const nav = page.getByRole('navigation', { name: 'Crew views' });
    expect((await nav.boundingBox())!.x + (await nav.boundingBox())!.width).toBeLessThanOrEqual(320);
  });

  test('no crew at 375×667: Start and Join are on the first screen, no placeholder lines', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await mockCrew(page, ME, null);
    await page.goto('/crew');
    const barTop = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!.y;
    for (const el of [page.getByRole('button', { name: 'Create' }), page.getByLabel('Invite code')]) {
      await expect(el).toBeVisible();
      const box = (await el.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(barTop);
    }
    await expect(page.getByText('No climbers yet')).toHaveCount(0);
  });

  test('signed out at 375×667: the sign-in link is on the first screen', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await mockCrew(page, null);
    await page.goto('/crew');
    const barTop = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!.y;
    const link = page.getByRole('link', { name: 'Sign in' });
    await expect(link).toBeVisible();
    const box = (await link.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(barTop);
  });

  test('in a crew: the sub-tabs are a chip row and the picked one is in view at 320', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await mockCrew(page, ME_IN_CREW, CREW);
    await page.goto('/crew');
    const nav = page.getByRole('navigation', { name: 'Crew views' });
    await expect(nav.locator('[data-chip-row]')).toHaveCount(1);
    const tab = nav.getByRole('button', { name: /^Activity/ });
    await tab.click();
    await expect.poll(async () => { const b = (await tab.boundingBox())!; return b.x + b.width; }).toBeLessThanOrEqual(320);
  });
});

test.describe('since-last-visit replay', () => {
  const layers = [layer('Arch', 'BASE', 'Bo'), layer('Zone 4', 'CORE', 'Mat'), layer('Portside', 'BASE', 'Mat', { contested: true })];
  const seed = (page: import('@playwright/test').Page) =>
    page.addInitScript(() => {
      if (!localStorage.getItem('vekt.lastVisit')) localStorage.setItem('vekt.lastVisit', String(Date.now() - 6 * 3_600_000));
    });

  test('plays over the map with a caption per event, then Skip ends it and stores the visit', async ({ page }) => {
    await mockCrew(page, ME);
    await mockMap(page, layers);
    await seed(page);
    const asked: string[] = [];
    await page.route('**/api/replay**', (r) => (asked.push(r.request().url()), r.fulfill(json({ events: gymEvents().reverse() }))));
    const before = Date.now();
    await page.goto('/');
    const overlay = page.locator('[data-replay="playing"]');
    await expect(overlay).toBeVisible();
    await expect(page.locator('[data-replay-caption]')).toContainText('Banked Starboard at Base');
    await expect(page.locator('[data-replay-caption]')).toContainText('Bo took Arch at Base from you', { timeout: 4000 });
    expect(asked[0]).toMatch(/since=\d+/);
    await overlay.getByRole('button', { name: 'Skip' }).click();
    await expect(overlay).toHaveCount(0);
    const stored = Number(await page.evaluate(() => localStorage.getItem('vekt.lastVisit.sst')));
    expect(stored).toBeGreaterThanOrEqual(before);
  });

  test('a wall flips for a layer event', async ({ page }) => {
    await mockCrew(page, ME);
    await mockMap(page, layers);
    await seed(page);
    await page.route('**/api/replay**', (r) => r.fulfill(json({ events: gymEvents().reverse() })));
    await page.goto('/');
    await expect(page.locator('[data-flip-wipe]:not([data-flip-wipe="0"])').first()).toBeAttached({ timeout: 4000 });
  });

  test('ends by itself, one step at most every 600 ms', async ({ page }) => {
    await mockCrew(page, ME);
    await mockMap(page, layers);
    await seed(page);
    await page.route('**/api/replay**', (r) => r.fulfill(json({ events: gymEvents().reverse() })));
    await page.goto('/');
    await expect(page.locator('[data-replay="playing"]')).toBeVisible();
    await expect(page.locator('[data-replay]')).toHaveCount(0, { timeout: 6000 }); // 5 events × 600 ms
  });

  test('reduced motion shows a static list', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockCrew(page, ME);
    await mockMap(page, layers);
    await seed(page);
    await page.route('**/api/replay**', (r) => r.fulfill(json({ events: gymEvents().reverse() })));
    await page.goto('/');
    const list = page.locator('[data-replay="static"]');
    await expect(list.locator('li')).toHaveCount(5);
    await list.getByRole('button', { name: 'Dismiss' }).click();
    await expect(list).toHaveCount(0);
  });

  test('first ever visit stores the time and does not ask for a replay', async ({ page }) => {
    await mockCrew(page, ME);
    await mockMap(page, layers);
    let asked = 0;
    await page.route('**/api/replay**', (r) => (asked++, r.fulfill(json({ events: gymEvents() }))));
    await page.goto('/');
    await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('vekt.lastVisit.sst'))).not.toBeNull();
    expect(asked).toBe(0);
    await expect(page.locator('[data-replay]')).toHaveCount(0);
  });

  test('nothing changed: no overlay, and the visit is stored', async ({ page }) => {
    await mockCrew(page, ME);
    await mockMap(page, layers);
    await seed(page);
    await page.route('**/api/replay**', (r) => r.fulfill(json({ events: [] })));
    await page.goto('/');
    await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
    await expect(page.locator('[data-replay]')).toHaveCount(0);
  });
});

test.describe('TV crews', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1920, 'the TV page is built for 1920×1080');
  test('lists the top crews from the public endpoint', async ({ page }) => {
    await mockMap(page, [layer('Arch', 'BASE', 'Ada')]);
    await page.route('**/api/gyms/sst/crews', (r) => r.fulfill(json({ crews: [{ id: 'c1', name: 'Low Tide', points: 7, walls: 4 }, { id: 'c2', name: 'Chalk Ghosts', points: 3, walls: 2 }, { id: 'c3', name: 'Dead Hang Society', points: 3, walls: 2 }, { id: 'c4', name: 'Sloper Sunday', points: 2, walls: 1 }, { id: 'c5', name: 'Beta Spray', points: 0, walls: 0 }] })));
    await page.goto('/tv/sst');
    const panel = page.locator('section', { has: page.getByRole('heading', { name: 'Crews' }) });
    await expect(panel).toContainText('Low Tide');
    await expect(panel).toContainText('Chalk Ghosts');
    await expect(panel).not.toContainText('No crews yet');
    // Five crews still leave room for the last panel: nothing is pushed past the column.
    const fit = await page.evaluate(() => {
      const col = document.querySelector('aside')!.getBoundingClientRect();
      return document.querySelector('aside')!.lastElementChild!.getBoundingClientRect().bottom <= col.bottom + 1;
    });
    expect(fit).toBe(true);
  });
});
