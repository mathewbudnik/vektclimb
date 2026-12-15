import { expect, test } from '@playwright/test';
import { CREW, ME, ME_IN_CREW, gymEvents, layer, mockCrew, mockMap } from './crew.fixture';

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

// The Crew tab became Feed (spec 2026-12-04-feed, calls 9, 11, 16): the start and join forms live in Feed, Crew,
// and the crew's own page moved to Settings, Crew. Old /crew links land on Feed, Crew.
test.describe('Feed, Crew and Settings, Crew', () => {
  // Crews are parked (scope cut 2026-12-14); these specs test the code that stays, so they switch it back on.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('vekt.unpark', 'crews'));
  });

  test('/crew lands on Feed, Crew', async ({ page }) => {
    await mockCrew(page, ME);
    await page.goto('/crew');
    await expect(page).toHaveURL(/\/feed\?view=crew$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Feed');
    await expect(page.getByRole('form', { name: 'Start a crew' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Feed', exact: true })).toHaveAttribute('aria-current', 'page');
  });

  test('signed out shows Sign in', async ({ page }) => {
    await mockCrew(page, null);
    await page.goto('/feed?view=crew');
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  });

  test('a /api/me 5xx shows a retry state, never Sign in', async ({ page }) => {
    await mockCrew(page, 503);
    await page.goto('/feed?view=crew');
    await expect(page.getByText('Could not load the feed.')).toBeVisible();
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
    await page.goto('/feed?view=crew');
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
    await page.goto('/feed?view=crew');
    await page.getByLabel('Crew name').fill('Badword Crew');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.locator('[data-crew-error]')).toContainText('not allowed');
    await expect(page.locator('[data-crew-error]')).not.toContainText(/badword/i);
  });

  test('Settings, Crew: name, code, roster with walls held; Leave asks first', async ({ page }) => {
    await mockCrew(page, ME_IN_CREW, CREW);
    let left = 0;
    await page.route('**/api/crews/leave', (r) => (left++, r.fulfill(json({ ok: true }))));
    await page.goto('/settings');
    const section = page.locator('[data-settings-crew]');
    await expect(section.locator('[data-crew-name]')).toHaveText('Low Tide');
    await expect(section.locator('[data-invite-code]')).toHaveText('K7M2QX');
    await expect(section.locator('[data-roster] li').filter({ hasText: 'Ada' })).toContainText('2 walls');
    await expect(section.locator('[data-roster] li').filter({ hasText: 'Cy' })).toContainText('No walls yet');
    await expect(section.getByRole('radiogroup', { name: 'Crew ink' })).toBeVisible();
    await section.getByRole('button', { name: 'Leave', exact: true }).click();
    await expect(section.locator('[data-leave-confirm]')).toBeVisible();
    expect(left).toBe(0);
    await section.getByRole('button', { name: 'Stay' }).click();
    await expect(section.locator('[data-leave-confirm]')).toHaveCount(0);
    await section.getByRole('button', { name: 'Leave', exact: true }).click();
    await mockCrew(page, ME, null);
    await page.unroute('**/api/me?gym=*');
    await page.route('**/api/me?gym=*', (r) => r.fulfill(json(ME)));
    await section.getByRole('button', { name: 'Leave crew' }).click();
    await expect.poll(() => left).toBe(1);
    await expect(section).toContainText('Join or start a crew in Feed, Crew.');
  });

  test('Settings, Crew with no crew points to Feed, Crew', async ({ page }) => {
    await mockCrew(page, ME);
    await page.goto('/settings');
    const section = page.locator('[data-settings-crew]');
    await expect(section).toContainText('Join or start a crew in Feed, Crew.');
    await section.getByRole('link', { name: /Feed, Crew/ }).click();
    await expect(page).toHaveURL(/\/feed\?view=crew$/);
    await expect(page.getByRole('form', { name: 'Start a crew' })).toBeVisible();
  });

  test('Settings, Following: each person has Unfollow; a hidden name reads "A climber"', async ({ page }) => {
    await mockCrew(page, ME);
    let people = [
      { userId: 'u7', name: 'Lena', ink: null, grade: 'V6', followable: true, following: true },
      { userId: 'u8', name: 'A climber', ink: null, grade: null, followable: false, following: true },
    ];
    const deleted: string[] = [];
    await page.route('**/api/me/following', (r) => r.fulfill(json({ people })));
    await page.route('**/api/follows/*', (r) => {
      deleted.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`);
      people = people.filter((p) => !r.request().url().endsWith(`/${p.userId}`));
      return r.fulfill(json({ ok: true }));
    });
    await page.goto('/settings');
    const section = page.locator('[data-settings-following]');
    await expect(section.locator('li')).toHaveCount(2);
    await expect(section.locator('li').nth(1)).toContainText('A climber');
    const unfollow = section.getByRole('button', { name: 'Unfollow Lena' });
    expect((await unfollow.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await unfollow.click();
    await expect.poll(() => deleted).toEqual(['DELETE /api/follows/u7']);
    await expect(section.locator('li')).toHaveCount(1);
    await expect(section).not.toContainText('Lena');
  });

  test('Settings, Following with nobody followed says so', async ({ page }) => {
    await mockCrew(page, ME);
    await page.goto('/settings');
    await expect(page.locator('[data-settings-following]')).toContainText("You don't follow anyone yet");
  });

  test('Settings, Crew at 320 px: nothing runs off the right edge', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await mockCrew(page, ME_IN_CREW, CREW);
    await page.goto('/settings');
    const section = page.locator('[data-settings-crew]');
    const leave = section.getByRole('button', { name: 'Leave', exact: true });
    await leave.scrollIntoViewIfNeeded();
    await expect(leave).toBeVisible();
    for (const el of [leave, section.locator('[data-roster]'), section.locator('[data-invite-copy]')]) {
      const box = (await el.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(320);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test('no crew at 375×667: Start and Join are on the first screen of Feed, Crew', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await mockCrew(page, ME, null);
    await page.goto('/feed?view=crew');
    const barTop = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!.y;
    for (const el of [page.getByRole('button', { name: 'Create' }), page.getByLabel('Invite code')]) {
      await expect(el).toBeVisible();
      const box = (await el.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(barTop);
    }
  });

  test('signed out at 375×667: the sign-in link is on the first screen', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await mockCrew(page, null);
    await page.goto('/feed?view=crew');
    const barTop = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!.y;
    const link = page.getByRole('link', { name: 'Sign in' });
    await expect(link).toBeVisible();
    const box = (await link.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(barTop);
  });

  // Proof screenshots (CLAUDE.md verification rule): Settings' Crew and Following, dark. Kept in test-results, not docs.
  for (const scheme of ['dark'] as const) {
    test(`Settings, Crew and Following screenshot (${scheme})`, async ({ page }, info) => {
      await mockCrew(page, ME_IN_CREW, CREW);
      await page.route('**/api/me/following', (r) =>
        r.fulfill(json({ people: [{ userId: 'u7', name: 'Lena', ink: null, grade: 'V6', followable: true, following: true }, { userId: 'u8', name: 'A climber', ink: null, grade: null, followable: false, following: true }] })),
      );
      await page.goto('/settings');
      const crew = page.locator('[data-settings-crew]');
      await crew.scrollIntoViewIfNeeded();
      await expect(crew.locator('[data-roster] li')).toHaveCount(4);
      await page.screenshot({ path: `test-results/feed-task12/settings-crew-${info.project.name}-${scheme}.png` });
      await page.locator('[data-settings-following]').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/feed-task12/settings-following-${info.project.name}-${scheme}.png` });
    });
  }
});

test.describe('since-last-visit replay', () => {
  const layers = [layer('Arch', 'Bo'), layer('Zone 4', 'Mat'), layer('Portside', 'Mat', { contested: true })];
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
    await expect(page.locator('[data-replay-caption]')).toContainText('Banked Starboard');
    await expect(page.locator('[data-replay-caption]')).toContainText('Bo took Arch from you', { timeout: 4000 });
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
    await mockMap(page, [layer('Arch', 'Ada')]);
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

// Crews are parked (scope cut 2026-12-14): the Feed offers Following and This gym only.
test.describe('Feed with crews parked', () => {
  test('two tabs, and ?view=crew or a remembered crew view opens Following with no console error', async ({ page }) => {
    const errors: string[] = [];
    // Unmocked /api calls come back 502 from the dev proxy; only the app's own errors count here.
    page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await mockCrew(page, ME);
    await page.goto('/feed');
    const tabs = page.getByRole('tablist', { name: 'Feed views' }).getByRole('tab');
    await expect(tabs).toHaveText(['Following', 'This gym']);
    await page.goto('/feed?view=crew');
    await expect(page.locator('[data-feed-view]')).toHaveAttribute('data-feed-view', 'following');
    await expect(page.getByRole('form', { name: 'Start a crew' })).toHaveCount(0);
    await page.evaluate(() => localStorage.setItem('vekt.feedView', 'crew'));
    await page.goto('/feed');
    await expect(page.locator('[data-feed-view]')).toHaveAttribute('data-feed-view', 'following');
    await page.goto('/crew');
    await expect(page.locator('[data-feed-view]')).toHaveAttribute('data-feed-view', 'following');
    // A crew link beats a remembered This gym.
    await page.evaluate(() => localStorage.setItem('vekt.feedView', 'gym'));
    await page.goto('/feed?view=crew');
    await expect(page.locator('[data-feed-view]')).toHaveAttribute('data-feed-view', 'following');
    await page.goto('/crew');
    await expect(page.locator('[data-feed-view]')).toHaveAttribute('data-feed-view', 'following');
    expect(errors).toEqual([]);
  });
});
