import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LogRequest, LogResponse } from '@vekt/shared';

// LOG end to end against a mocked API: geolocation granted, denied, and offline.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const SST = { latitude: 29.7712244, longitude: -95.3774621 };
const json = (r: Route, body: unknown, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** Signed-in, profile done, and a /api/log that marks sends without a position unverified. */
async function mockApi(page: Page) {
  const posts: LogRequest[] = [];
  const net = { offline: false };
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: 1 }));
  await page.route('**/api/me', (r) =>
    json(r, {
      id: 'u1',
      displayName: 'Moss Back',
      birthYear: 1990,
      profileComplete: true,
      tier: { tier: 'BASE', provisional: true },
      kaya: { linked: false },
      crewId: null,
    }),
  );
  await page.route('**/api/log', (r) => {
    // Routed requests skip Playwright's offline emulation, so the mock drops them itself.
    if (net.offline) return r.abort('internetdisconnected');
    const req = r.request().postDataJSON() as LogRequest;
    posts.push(req);
    const res: LogResponse = {
      accepted: req.sends.map((s) => ({
        clientId: s.clientId,
        ascentId: `a-${s.clientId}`,
        points: s.geo ? 100 : 0,
        kind: 'at',
        countsForTerritory: Boolean(s.geo),
        ...(s.geo ? {} : { reason: 'unverified' as const }),
      })),
      rejected: [],
      tier: { tier: 'BASE', provisional: true },
    };
    return json(r, res);
  });
  return { posts, net };
}

/** Opens the Arch sheet and marks its first two graded climbs. */
async function tapTwo(page: Page) {
  const wall = gym.walls.find((w) => w.name === 'Arch')!;
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: wall.name });
  await expect(sheet).toBeVisible();
  const chips = sheet.locator('button[data-state]:not([aria-label*="ungraded"])');
  await chips.nth(0).click();
  await chips.nth(1).click();
  await expect(sheet.getByRole('button', { name: 'LOG 2' })).toBeEnabled();
  return sheet;
}

test.describe('geolocation granted at the gym', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('tap 2 chips, LOG → payoff plays, the sends sync and the banner clears', async ({ page }) => {
    const { posts } = await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();

    await expect(page.locator('[data-payoff]')).toBeVisible();
    await expect(sheet.locator('[data-log-result]')).toContainText('+200');
    await expect(sheet.locator('[data-log-result]')).toContainText('02 SENT // SAVED');
    await expect(page.locator('[data-queue-banner]')).toBeHidden();
    await expect(page.locator('[data-payoff]')).toHaveCount(0); // ≤ 900 ms, then gone
    expect(posts).toHaveLength(1);
    expect(posts[0]!.sends).toHaveLength(2);
    expect(posts[0]!.sends[0]!.geo).toMatchObject({ lat: SST.latitude, lng: SST.longitude });
    await expect(sheet.locator('[data-log-notice]')).toHaveCount(0);
  });
});

test('geolocation denied: an unverified notice, and no crash', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (e) => errors.push(e));
  const { posts } = await mockApi(page);
  await page.goto('/');
  const sheet = await tapTwo(page);
  await sheet.getByRole('button', { name: 'LOG 2' }).click();

  await expect(page.locator('[data-payoff]')).toBeVisible();
  await expect(sheet.locator('[data-log-notice]')).toContainText('UNVERIFIED');
  await expect(sheet.locator('[data-log-notice]')).toContainText('no territory');
  await expect(sheet.locator('[data-log-result]')).toContainText('+0');
  expect(posts[0]!.sends.every((s) => s.geo === null)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('offline', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('LOG still plays the payoff; 2 sends wait, then sync once back online', async ({ page, context }) => {
    const { posts, net } = await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await context.setOffline(true);
    net.offline = true;
    await sheet.getByRole('button', { name: 'LOG 2' }).click();

    await expect(page.locator('[data-payoff]')).toBeVisible();
    await expect(page.locator('[data-queue-banner]')).toHaveText('2 SENDS WAITING TO SYNC');
    await expect(sheet.locator('[data-log-result]')).toContainText('QUEUED');
    expect(posts).toHaveLength(0);

    net.offline = false;
    await context.setOffline(false);
    await expect(page.locator('[data-queue-banner]')).toBeHidden();
    expect(posts).toHaveLength(1);
    expect(posts[0]!.sends).toHaveLength(2);
  });
});

test('reduced motion: the payoff is a fade of the tally, the wall does not move', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockApi(page);
  await page.goto('/');
  const sheet = await tapTwo(page);
  await sheet.getByRole('button', { name: 'LOG 2' }).click();
  const payoff = page.locator('[data-payoff]');
  await expect(payoff).toBeVisible();
  await expect(payoff.locator('svg')).toHaveCount(0);
  await expect(payoff).toContainText('+260'); // V6 + V4 for a BASE player: two stretch sends
});
