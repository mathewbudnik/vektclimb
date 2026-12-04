import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { pieceName, type GymPayload, type LogRequest, type LogResponse } from '@vekt/shared';
import { waitForMapReady } from './ready';

// The tab bar's Log button: from any tab it opens the map, which asks where you climbed; tap a piece and its sheet opens.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const SST = { latitude: 29.7712244, longitude: -95.3774621 };
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const piece = (raw: string) => gym.walls.find((w) => w.name === raw)!;

async function mockApi(page: Page) {
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  const posts: LogRequest[] = [];
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: 1 }));
  await page.route('**/api/me?gym=*', (r) =>
    json(r, {
      id: 'u1',
      displayName: 'Moss Back',
      birthYear: 1990,
      profileComplete: true,
      termsAccepted: true,
      tier: { tier: 'BASE', provisional: true },
      kaya: { linked: false },
      crewId: null,
      grade: { consistent: null, hardest: null },
    }),
  );
  await page.route('**/api/log', (r) => {
    const req = r.request().postDataJSON() as LogRequest;
    posts.push(req);
    const res: LogResponse = {
      accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at' as const, countsForTerritory: true, xp: 10 })),
      rejected: [],
      tier: { tier: 'BASE', provisional: true },
    };
    return json(r, res);
  });
  return { posts };
}

/** Console errors and page errors, other than a failed request to an /api/ route nobody mocked. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|\/api\//.test(m.text() + m.location().url)) errors.push(m.text());
  });
  return errors;
}

const logButton = (page: Page) => page.getByRole('button', { name: 'Log a climb' });
const ask = (page: Page) => page.locator('[data-log-ask]');
/** Tap a piece on the map, at a point where that piece is the hit target. */
async function tapPiece(page: Page, raw: string) {
  const id = piece(raw).id;
  await waitForMapReady(page);
  const at = await page.evaluate((wallId) => {
    for (const face of document.querySelectorAll(`[data-layer="base"] [data-wall-id="${wallId}"] [data-face]`)) {
      const r = face.getBoundingClientRect();
      for (let i = 1; i < 8; i++) {
        for (let j = 1; j < 8; j++) {
          const x = r.x + (r.width * i) / 8;
          const y = r.y + (r.height * j) / 8;
          if (document.elementFromPoint(x, y)?.closest('[data-wall-id]')?.getAttribute('data-wall-id') === wallId) return { x, y };
        }
      }
    }
    return null;
  }, id);
  expect(at, `${raw} has a tappable point`).not.toBeNull();
  await page.mouse.click(at!.x, at!.y);
}
/** Log, then tap the piece on the map. */
async function pickPiece(page: Page, raw: string) {
  await logButton(page).click();
  await expect(ask(page)).toHaveText(/Tap where you climbed/);
  await tapPiece(page, raw);
}

test.describe('Log from anywhere', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  for (const path of ['/', '/stack', '/crew', '/profile']) {
    test(`from ${path}: Log opens the map and asks where; tapping a piece opens its sheet`, async ({ page }) => {
      const errors = watchErrors(page);
      await mockApi(page);
      await page.goto(path);
      if (path === '/') await waitForMapReady(page);
      await expect(logButton(page)).toBeVisible();
      await pickPiece(page, 'Zone 15');
      await expect(page.getByRole('dialog', { name: pieceName('sst', 'Zone 15') })).toBeVisible();
      await expect(ask(page)).toHaveCount(0);
      await expect(page).toHaveURL((u) => u.pathname === '/' && !u.search.includes('log='));
      expect(errors).toEqual([]);
    });
  }

  test('the tab bar’s Log steps aside while a piece’s sheet is open, and marks survive', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    await page.goto('/');
    await waitForMapReady(page);
    await pickPiece(page, 'Zone 15');
    const sheet = page.getByRole('dialog', { name: 'Comp Wall 15' });
    await expect(sheet).toBeVisible();
    await expect(logButton(page)).toBeHidden();
    await sheet.locator('button[data-state]').first().click();
    await expect(sheet.locator('button[data-state="sent"]')).toHaveCount(1);
    await sheet.getByRole('button', { name: 'Close wall' }).click();
    await expect(logButton(page)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('the same piece twice in a row opens its sheet both times', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    await page.goto('/');
    await waitForMapReady(page);
    for (let i = 0; i < 2; i++) {
      await pickPiece(page, 'Zone 15');
      const sheet = page.getByRole('dialog', { name: 'Comp Wall 15' });
      await expect(sheet).toBeVisible();
      await sheet.getByRole('button', { name: 'Close wall' }).click();
      await expect(sheet).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });

  test('the ask can be closed without logging, and the map stays', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    await page.goto('/stack');
    await logButton(page).click();
    await expect(ask(page)).toBeVisible();
    await page.getByRole('button', { name: 'Stop logging' }).click();
    await expect(ask(page)).toHaveCount(0);
    await expect(page).toHaveURL((u) => u.pathname === '/' && !u.search.includes('log='));
    expect(errors).toEqual([]);
  });

  test('marking and logging from a picked piece works for a signed-in climber', async ({ page }) => {
    const errors = watchErrors(page);
    const { posts } = await mockApi(page);
    await page.goto('/profile');
    await pickPiece(page, 'Arch');
    const sheet = page.getByRole('dialog', { name: 'Arch', exact: true });
    await expect(sheet).toBeVisible();
    const chips = sheet.locator('button[data-state]:not([aria-label*="ungraded"])');
    await chips.nth(0).click();
    await chips.nth(1).click();
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(sheet.locator('[data-log-result]')).toContainText('+20 XP');
    await expect(sheet.locator('[data-log-result]')).toContainText('2 sent, saved');
    expect(posts).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test('Flash toggles a sent climb to a flash, and the log carries it', async ({ page }) => {
    const errors = watchErrors(page);
    const { posts } = await mockApi(page);
    await page.goto('/crew');
    await pickPiece(page, 'Arch');
    const sheet = page.getByRole('dialog', { name: 'Arch', exact: true });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('[data-flash-toggle]')).toHaveCount(0); // idle rows have none
    const chip = sheet.locator('button[data-state]:not([aria-label*="ungraded"])').first();
    await chip.click();
    await expect(chip).toHaveText('Sent');
    const flash = sheet.locator('[data-flash-toggle]');
    await flash.click();
    await expect(chip).toHaveText('Flash');
    await expect(flash).toHaveCount(0); // once flashed, the main chip says so
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    await expect(sheet.locator('[data-log-result]')).toContainText('1 sent, saved');
    expect(posts).toHaveLength(1);
    expect(posts[0]!.sends[0]).toMatchObject({ isFlash: true });
    await expect(sheet.locator('[data-flash-toggle]')).toHaveCount(0); // saved rows have none
    expect(errors).toEqual([]);
  });

  test('a harder climb is listed under your own and logs; easier ones open from a fold', async ({ page }) => {
    const errors = watchErrors(page);
    const { posts } = await mockApi(page);
    await page.goto('/');
    await pickPiece(page, 'Zone 12');
    const sheet = page.getByRole('dialog', { name: 'Hummingbird 12' });
    const base = gym.gym.config.tierBands.find((b) => b.tier === 'BASE')!;
    const onWall = gym.climbs.filter((c) => c.wallId === piece('Zone 12').id && !c.isFeature);
    const harder = onWall.filter((c) => c.gradeNumeric !== null && c.gradeNumeric > base.max!);
    const more = onWall.filter((c) => c.gradeNumeric === null || c.gradeNumeric < base.min);
    expect(harder.length).toBeGreaterThan(0);
    await expect(sheet.locator('[data-harder-head]')).toContainText('Harder than Base');
    await expect(sheet.locator('[data-climbs="harder"] [data-climb]')).toHaveCount(harder.length);
    const fold = sheet.locator('[data-more-climbs]');
    if (more.length > 0) {
      await expect(fold).toHaveAttribute('aria-expanded', 'false');
      await fold.click();
      await expect(sheet.locator('[data-climbs="more"] [data-climb]')).toHaveCount(more.length);
      await fold.click();
      await expect(sheet.locator('[data-climbs="more"]')).toHaveCount(0);
    } else await expect(fold).toHaveCount(0);
    const row = sheet.locator('[data-climbs="harder"] [data-climb]').first();
    await row.locator('button[data-state]').click();
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    await expect(sheet.locator('[data-log-result]')).toContainText('1 sent, saved');
    expect(harder.map((c) => c.id)).toContain(posts[0]!.sends[0]!.climbId);
    expect(errors).toEqual([]);
  });

  test('ungraded climbs sit behind a fold that opens and closes', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    await page.goto('/');
    const wall = gym.walls.find((w) => gym.climbs.some((c) => c.wallId === w.id && !c.isFeature && c.gradeNumeric === null))!;
    const ungraded = gym.climbs.filter((c) => c.wallId === wall.id && !c.isFeature && c.gradeNumeric === null);
    await pickPiece(page, wall.name);
    const sheet = page.locator('[data-wall-sheet]');
    const fold = sheet.locator('[data-more-climbs]');
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await expect(fold).toContainText(`${ungraded.length} ungraded climb`);
    await fold.click();
    await expect(sheet.locator('[data-climbs="more"] [data-climb]')).toHaveCount(ungraded.length);
    // A marked climb keeps the fold open, so nothing is logged unseen.
    await sheet.locator('[data-climbs="more"] [data-climb] button[data-state]').first().click();
    await fold.click();
    await expect(sheet.locator('[data-climbs="more"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });
});
