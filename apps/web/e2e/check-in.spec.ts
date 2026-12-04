import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { CheckInRequest, GymPayload, LogRequest, LogResponse } from '@vekt/shared';
import { areaLayers, crewMapState } from './areas.fixture';
import { waitForMapReady } from './ready';

// The check-in line on the map and in the log sheet, and logging an earlier day, against a mocked API.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const SST = { latitude: 29.7712244, longitude: -95.3774621 };
const FAR = { latitude: 30.2672, longitude: -97.7431 };
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** Signed in at Silver Street. /api/checkin says checked_in for a position within 0.01 degrees of the gym; /api/log marks a send stale when it is from before today. */
async function mockApi(page: Page) {
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  const posts: LogRequest[] = [];
  const checkins: string[] = [];
  /** While set, /api/log waits for it before answering. */
  const hold: { gate: Promise<void> | null } = { gate: null };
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
  await page.route('**/api/checkin*', (r) => {
    const req = r.request();
    checkins.push(req.method());
    if (req.method() === 'GET') return json(r, { state: 'not_at_gym', day: '2026-12-03' });
    const body = req.postDataJSON() as CheckInRequest;
    const near = Math.abs(body.geo.lat - SST.latitude) < 0.01 && Math.abs(body.geo.lng - SST.longitude) < 0.01;
    return json(r, { state: near ? 'checked_in' : 'not_at_gym', day: '2026-12-03' });
  });
  await page.route('**/api/log', async (r) => {
    if (hold.gate) await hold.gate;
    const req = r.request().postDataJSON() as LogRequest;
    posts.push(req);
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const res: LogResponse = {
      accepted: req.sends.map((s) => {
        const stale = s.tappedAt < midnight.getTime();
        return {
          clientId: s.clientId,
          ascentId: `a-${s.clientId}`,
          points: stale ? 0 : 100,
          kind: 'at' as const,
          countsForTerritory: !stale,
          xp: 10,
          ...(stale ? { reason: 'stale' as const } : {}),
        };
      }),
      rejected: [],
      tier: { tier: 'BASE', provisional: true },
    };
    return json(r, res);
  });
  return { posts, checkins, hold };
}

/** How many times the page asked the phone for a position. */
const countPositionAsks = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __asks: number };
    w.__asks = 0;
    const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (ok, fail, opts) => {
      w.__asks++;
      real(ok, fail, opts);
    };
  });
const asks = (page: Page) => page.evaluate(() => (window as unknown as { __asks: number }).__asks);

/** The Arch's sheet with its first graded climb marked. */
async function markOne(page: Page) {
  await waitForMapReady(page);
  const wall = gym.walls.find((w) => w.name === 'Arch')!;
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: wall.name });
  await expect(sheet).toBeVisible();
  await sheet.locator('button[data-state]:not([aria-label*="ungraded"])').first().click();
  await expect(sheet.getByRole('button', { name: 'LOG 1' })).toBeEnabled();
  return sheet;
}

test.describe('at the gym, location allowed', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('"Checked in at Silver Street" on the map and in the log sheet', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator('[data-checkin="checked_in"]')).toHaveText('Checked in at Silver Street');
    const sheet = await markOne(page);
    await expect(sheet.locator('[data-checkin="checked_in"]')).toHaveText('Checked in at Silver Street');
  });

  test('checked in, then far away: a logged climb still takes the piece', async ({ page, context }) => {
    await mockApi(page);
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator('[data-checkin="checked_in"]')).toHaveText('Checked in at Silver Street');
    await context.setGeolocation(FAR);
    const sheet = await markOne(page);
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    await expect(page.locator('[data-payoff-line]')).toHaveText('Held · first send here');
    await expect(page.locator('[data-tick-moment]').locator('[data-tick-take] [data-tick-status-word]')).toHaveText('Held', { timeout: 6000 });
    await expect(page.locator('[data-tick-moment]').locator('[data-tick-take] [data-tick-detail]')).toHaveText('first send here');
    await expect(page.locator('[data-tick-moment]').locator('[data-tick-note]')).toHaveCount(0);
  });

  test('Yesterday: the send is saved and the screen says walls need a same-day check-in', async ({ page }) => {
    const { posts } = await mockApi(page);
    await page.goto('/');
    const sheet = await markOne(page);
    const today = sheet.locator('[data-log-when="today"]');
    const yesterday = sheet.locator('[data-log-when="yesterday"]');
    await expect(today).toHaveAttribute('aria-pressed', 'true');
    await expect(yesterday).toHaveAttribute('aria-pressed', 'false');
    await yesterday.click();
    await expect(yesterday).toHaveAttribute('aria-pressed', 'true');
    const before = Date.now();
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    await expect(page.locator('[data-payoff-line]')).toHaveCount(0);
    await expect(sheet.locator('[data-log-result]')).toContainText('1 sent, saved', { timeout: 6000 });
    await expect(sheet.locator('[data-log-notice]')).toContainText('same-day check-in');
    expect(posts).toHaveLength(1);
    const midnight = new Date(before);
    midnight.setHours(0, 0, 0, 0);
    expect(posts[0]!.sends[0]!.tappedAt).toBe(midnight.getTime() - 60_000);
    // Today's position says nothing about yesterday.
    expect(posts[0]!.sends[0]!.geo).toBeNull();
  });

  test('after a Yesterday log, the next climb on the same piece goes out as today', async ({ page }) => {
    const { posts } = await mockApi(page);
    await page.goto('/');
    const sheet = await markOne(page);
    await sheet.locator('[data-log-when="yesterday"]').click();
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    await expect(sheet.locator('[data-log-result]')).toContainText('1 sent, saved', { timeout: 6000 });
    const moment = page.locator('[data-tick-moment]');
    await moment.getByRole('button', { name: 'Continue' }).click();
    await expect(moment).toHaveCount(0);
    await expect(sheet).toBeVisible();
    await sheet.locator('button[data-state="idle"]:not([aria-label*="ungraded"])').first().click();
    await expect(sheet.locator('[data-log-when="today"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet.locator('[data-log-when="yesterday"]')).toHaveAttribute('aria-pressed', 'false');
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    await expect.poll(() => posts.length, { timeout: 6000 }).toBe(2);
    expect(Math.abs(posts[1]!.sends[0]!.tappedAt - Date.now())).toBeLessThan(5000);
  });
});

test.describe('at the gym with the rest of the world far away', () => {
  test.use({ geolocation: FAR, permissions: ['geolocation'] });

  test('location granted far away: "Not checked in"', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator('[data-checkin="not_checked_in"]')).toHaveText('Not checked in');
  });
});

test.describe('location not asked yet', () => {
  test('"Not checked in" with a Check in button, and no permission prompt until it is pressed', async ({ page, context }) => {
    await mockApi(page);
    await countPositionAsks(page);
    await context.setGeolocation(SST);
    await page.goto('/');
    await waitForMapReady(page);
    const line = page.locator('[data-checkin="can_ask"]');
    await expect(line).toContainText('Not checked in');
    expect(await asks(page)).toBe(0);
    const button = line.getByRole('button', { name: 'Check in' });
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await context.grantPermissions(['geolocation']);
    await button.click();
    await expect(page.locator('[data-checkin="checked_in"]')).toHaveText('Checked in at Silver Street');
    expect(await asks(page)).toBe(1);
  });

  test('no check-in and no position: no "You took" line while the server has not answered', async ({ page }) => {
    const { hold } = await mockApi(page);
    await expectNoTakeLineWhilePending(page, hold);
  });
});

test.describe('location allowed, far away, not checked in', () => {
  test.use({ geolocation: FAR, permissions: ['geolocation'] });

  test('no check-in and far away: no "You took" line while the server has not answered', async ({ page }) => {
    const { hold } = await mockApi(page);
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator('[data-checkin="not_checked_in"]')).toHaveText('Not checked in');
    await expectNoTakeLineWhilePending(page, hold, false);
  });
});

/** Logs one climb with /api/log held: the plain reaction plays, no take line shows, and releasing the answer leaves it so. */
async function expectNoTakeLineWhilePending(page: Page, hold: { gate: Promise<void> | null }, visit = true) {
  let release!: () => void;
  hold.gate = new Promise<void>((r) => (release = r));
  if (visit) await page.goto('/');
  const sheet = await markOne(page);
  // Sample every frame for 1.5 s (the payoff lives 0.9 s) from before the click, so a line that flashes up and goes is caught.
  const watch = page.evaluate(
    () =>
      new Promise<{ payoff: boolean; line: boolean }>((done) => {
        const seen = { payoff: false, line: false };
        const start = performance.now();
        const frame = () => {
          if (document.querySelector('[data-payoff]')) seen.payoff = true;
          if (document.querySelector('[data-payoff-line]')) seen.line = true;
          if (performance.now() - start > 1500) done(seen);
          else requestAnimationFrame(frame);
        };
        frame();
      }),
  );
  await sheet.getByRole('button', { name: 'LOG 1' }).click();
  await expect(sheet.locator('[data-log-result]')).toContainText('syncing'); // the request is still held
  expect(await watch).toEqual({ payoff: true, line: false });
  release();
  await expect(sheet.locator('[data-log-result]')).toContainText('1 sent', { timeout: 6000 });
  await expect(page.locator('[data-payoff-line]')).toHaveCount(0);
}

test.describe('location refused', () => {
  test('says so, in words', async ({ page, context }) => {
    await mockApi(page);
    await context.clearPermissions();
    await page.addInitScript(() => {
      navigator.permissions.query = () => Promise.resolve({ state: 'denied' } as PermissionStatus);
    });
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator('[data-map-hud] [data-checkin="location_off"]')).toHaveText('Location is off');
    await expect(page.locator('[data-map-hud] [data-map-header]')).toBeVisible();
    const sheet = await markOne(page);
    await expect(sheet.locator('[data-checkin="location_off"]')).toHaveText('Location is off. Allow it in your browser settings.');
  });

  test('a browser without location says that, not "allow it"', async ({ page }) => {
    await mockApi(page);
    await page.addInitScript(() => Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true }));
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator('[data-map-hud] [data-checkin="location_off"]')).toHaveText('Location is off');
    const sheet = await markOne(page);
    await expect(sheet.locator('[data-checkin="location_off"]')).toHaveText('Location is not available in this browser.');
  });
});

// The phone layout of the check-in line in each state, on the map (under a real crew header) and in the log sheet.
// The map's HUD keeps to two text rows; in the sheet the line and the When chips never overlap or scroll sideways.
const SHOTS = [
  { state: 'checked_in', geo: SST, query: null },
  { state: 'not_checked_in', geo: FAR, query: null },
  { state: 'can_ask', geo: SST, query: 'prompt' },
  { state: 'location_off', geo: SST, query: 'denied' },
] as const;

/** Text rows in the map's HUD: the header's lines plus the check-in label's lines. */
const hudTextRows = (page: Page) =>
  page.evaluate(() => {
    const header = document.querySelector<HTMLElement>('[data-map-hud] [data-map-header]');
    const label = document.querySelector<HTMLElement>('[data-map-hud] [data-checkin-label]');
    const headerRows = header ? Math.round(header.getBoundingClientRect().height / parseFloat(getComputedStyle(header).lineHeight)) : 0;
    const labelRows = label ? label.getClientRects().length : 0;
    return { headerRows, labelRows };
  });

const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const shot of SHOTS) {
  test.describe(`at 390 px, ${shot.state}`, () => {
    test.use({ geolocation: shot.geo, permissions: shot.query ? [] : ['geolocation'] });

    test(`map and log sheet: ${shot.state}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile', 'the phone layout');
      await mockApi(page);
      // A real crew header, not "Crew Map loading".
      await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: areaLayers(), asOf: Date.now(), ...crewMapState() }));
      if (shot.query) await page.addInitScript((state) => (navigator.permissions.query = () => Promise.resolve({ state } as PermissionStatus)), shot.query);
      await page.goto('/');
      await waitForMapReady(page);
      const line = page.locator(`[data-map-hud] [data-checkin="${shot.state}"]`);
      await expect(line).toBeVisible();
      await expect(page.locator('[data-map-hud] [data-map-header]')).not.toHaveText('Crew Map loading');
      const rows = await hudTextRows(page);
      expect(rows.labelRows).toBe(1);
      expect(rows.headerRows + rows.labelRows).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
      await page.screenshot({ path: `docs/screenshots/check-in-2026-12-03/state-${shot.state}-map-light-mobile.png` });

      const sheet = await markOne(page);
      const status = sheet.locator(`[data-checkin="${shot.state}"]`);
      await expect(status).toBeVisible();
      const chips = (await sheet.getByRole('group', { name: 'When' }).boundingBox())!;
      const box = (await status.boundingBox())!;
      expect(overlaps(chips, box)).toBe(false);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      expect(await sheet.locator('[data-log-when-row]').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
      await page.screenshot({ path: `docs/screenshots/check-in-2026-12-03/state-${shot.state}-sheet-light-mobile.png` });
    });
  });
}

test.describe('location refused, on the Individual map', () => {
  test('walk 5 again: the map line is short and the header stays', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'the phone layout');
    await mockApi(page);
    await page.addInitScript(() => {
      localStorage.setItem('vekt:mapView', 'individual');
      navigator.permissions.query = () => Promise.resolve({ state: 'denied' } as PermissionStatus);
    });
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator('[data-map-hud] [data-checkin="location_off"]')).toHaveText('Location is off');
    await expect(page.locator('[data-map-hud] [data-map-header]')).toBeVisible();
    await page.screenshot({ path: 'docs/screenshots/check-in-2026-12-03/walk5-location-off-light-mobile.png' });
  });
});
