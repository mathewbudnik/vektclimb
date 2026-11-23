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
async function mockApi(page: Page, layers: unknown[] | (() => unknown[]) = []) {
  const posts: LogRequest[] = [];
  /** `offline` drops /api/log; `user` is who /api/me says is signed in; `status` forces an error answer. */
  const net = { offline: false, user: 'u1', status: 200 };
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: typeof layers === 'function' ? layers() : layers, asOf: 1 }));
  await page.route('**/api/me', (r) =>
    json(r, {
      id: net.user,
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
    if (net.status !== 200) return json(r, { error: 'unauthorized' }, net.status);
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
/** The map's load-in has finished: the walls are in place and nothing is left mid-animation. */
const loadedIn = async (page: Page) => {
  await expect(page.locator('[data-layer="base"] [data-walls] > [data-wall-id]').first()).toBeAttached();
  await expect(page.locator('[data-loadin]')).toHaveCount(0, { timeout: 8000 }); // the ink has started
  await expect(page.locator('[data-layer="base"] [data-walls]')).not.toHaveAttribute('style', /visibility/, { timeout: 8000 }); // and ended
};

async function tapTwo(page: Page) {
  await loadedIn(page);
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
    await expect(sheet.locator('[data-log-result]')).toContainText('2 sent, saved');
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
  await expect(sheet.locator('[data-log-notice]')).toContainText('Unverified location');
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
    await expect(sheet.locator('[data-log-result]')).toContainText('queued');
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
  await expect(payoff).toContainText('+200'); // the first two BASE climbs, both at tier
});

test.describe('the app closes while the position is still coming', () => {
  test('the sends were already saved: after a reload they sync without a position', async ({ page }) => {
    // A permission prompt nobody answers: getCurrentPosition never calls back.
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = () => {};
    });
    const { posts } = await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(page.locator('[data-payoff]')).toBeVisible();
    await expect(page.locator('[data-queue-banner]')).toHaveText('2 SENDS WAITING TO SYNC');
    expect(posts).toHaveLength(0);

    await page.reload(); // the app "closes" mid-wait
    await expect(page.locator('[data-queue-banner]')).toHaveText('2 SENDS WAITING TO SYNC');
    // After the ~5 s wait for a position, they post without one.
    await expect(page.locator('[data-queue-banner]')).toBeHidden({ timeout: 15_000 });
    expect(posts).toHaveLength(1);
    expect(posts[0]!.sends.map((s) => s.geo)).toEqual([null, null]);
  });
});

test.describe('one device, two players', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test("another player's queued sends are held, never posted, and can be discarded", async ({ page }) => {
    const { posts, net } = await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    net.offline = true; // /api/log unreachable, so u1's sends stay queued
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(page.locator('[data-queue-banner]')).toHaveText('2 SENDS WAITING TO SYNC');

    net.user = 'u2'; // someone else signs in on this phone
    await page.reload();
    net.offline = false;
    const others = page.locator('[data-queue-others]');
    await expect(others).toContainText('2 SENDS FROM ANOTHER PLAYER ON THIS DEVICE');
    await expect(page.locator('[data-queue-banner]')).toHaveCount(0);
    await page.waitForTimeout(1500);
    expect(posts).toHaveLength(0);
    await others.getByRole('button', { name: 'DISCARD' }).click();
    await expect(others).toHaveCount(0);
    expect(posts).toHaveLength(0);
  });
});

test.describe('the session expired', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('a 401 keeps the sends queued and asks to sign in', async ({ page }) => {
    const { net } = await mockApi(page);
    net.status = 401;
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    const banner = page.locator('[data-queue-banner]');
    await expect(banner).toContainText('2 SENDS WAITING TO SYNC');
    await expect(banner.getByRole('link', { name: 'SIGN IN TO SYNC' })).toBeVisible();
    await expect(sheet.locator('[data-log-result]')).toContainText('queued');
  });
});

// The log reaction: a rival holds the Arch with far more than two sends, so nothing flips and nothing stays on the wall.
const arch = gym.walls.find((w) => w.name === 'Arch')!;
const heldByRival = [
  {
    key: `${arch.id}:BASE`,
    unit: arch.id,
    unitKind: 'wall',
    tier: 'BASE',
    holder: { userId: 'rival', displayName: 'Ana' },
    heldPct: 0.9,
    contested: false,
    fading: false,
    standings: [{ userId: 'rival', displayName: 'Ana', live: 100_000 }],
  },
];
/** The map's walls without the persistent bands (the one thing a log adds that a reload doesn't show). */
const mapMarkup = (page: Page) =>
  page.evaluate(() => {
    const walls = document.querySelector('[data-layer="base"] [data-walls]')!.cloneNode(true) as Element;
    walls.querySelectorAll('[data-band]').forEach((b) => b.remove());
    // Attribute order depends on when the layers arrived, not on what is drawn.
    for (const e of walls.querySelectorAll('*')) {
      const attrs = [...e.attributes].map((x) => [x.name, x.value] as const).sort(([m], [n]) => m.localeCompare(n));
      for (const [n] of attrs) e.removeAttribute(n);
      for (const [n, v] of attrs) e.setAttribute(n, v);
    }
    return walls.outerHTML;
  });

test.describe('the log reaction', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('log reaction ends in the same render as a fresh load', async ({ page }) => {
    await mockApi(page, heldByRival);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(page.locator('[data-layer="base"] [data-band]').first()).toBeAttached();
    await expect(page.locator('[data-wave]')).toHaveCount(0, { timeout: 6000 }); // the reaction has ended
    await sheet.getByRole('button', { name: 'Close wall' }).click(); // the sheet's wash is selection, not the reaction
    await expect(page.locator('[data-layer="base"] [data-emphasis]')).toHaveCount(0); // selection wash gone
    const after = await mapMarkup(page);
    // the wall's own copy carries a band, the layers it moved are back at rest
    expect(await page.locator('[data-react] [data-flood], [data-react] [data-wall-id] [data-flood]').count()).toBe(0);
    await page.reload();
    await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
    await loadedIn(page);
    await expect(page.locator('[data-band]')).toHaveCount(0);
    const fresh = await mapMarkup(page);
    const at = [...after].findIndex((c, i) => c !== fresh[i]);
    expect(at < 0 && after.length === fresh.length ? 'same' : `differs at ${at}: ${after.slice(Math.max(0, at - 120), at + 120)} <> ${fresh.slice(Math.max(0, at - 120), at + 120)}`).toBe('same');
  });

  test('two quick logs do not leave a wall offset', async ({ page }) => {
    await mockApi(page, heldByRival);
    await page.goto('/');
    const sheet = await tapTwo(page);
    const log = sheet.getByRole('button', { name: /^log/i });
    await log.click();
    // a second send marked and logged while the first reaction is still playing
    const rows = sheet.locator('button[data-state="idle"]');
    await rows.first().click();
    await page.waitForTimeout(150);
    await log.click();
    await expect(page.locator('[data-layer="base"] [data-band]')).toHaveCount(2); // the second reaction has started
    await expect(page.locator('[data-wave]')).toHaveCount(0, { timeout: 6000 });
    const offsets = await page.evaluate(() => {
      const moved = (e: Element) => e.getAttribute('transform') || e.getAttribute('data-svg-origin') || '';
      const react = [...document.querySelectorAll('[data-react]')].map(moved);
      const walls = [...document.querySelectorAll('[data-layer="base"] [data-walls] > [data-wall-id]')].map(moved);
      const waves = document.querySelectorAll('[data-wave]').length;
      return { react, walls, waves };
    });
    expect(offsets.react.every((t) => t === '')).toBe(true);
    expect(offsets.walls.every((t) => t === '')).toBe(true);
    expect(offsets.waves).toBe(0);
    expect(await page.locator('[data-layer="base"] [data-band]').count()).toBe(2);
  });

  test('the server answers: the sheet sentence shows the new truth and the predicted flood is gone', async ({ page }) => {
    let logged = false;
    const youHold = [{ ...heldByRival[0]!, holder: { userId: 'u1', displayName: 'Moss Back' }, standings: [{ userId: 'u1', displayName: 'Moss Back', live: 200 }] }];
    await mockApi(page, () => (logged ? youHold : [{ ...heldByRival[0]!, standings: [{ userId: 'rival', displayName: 'Ana', live: 150 }] }]));
    await page.goto('/');
    const sheet = await tapTwo(page);
    await expect(sheet.locator('[data-race]')).toContainText('Ana holds it');
    logged = true;
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(sheet.locator('[data-race]')).toContainText('You hold it with 2 sends');
    await expect(page.locator('[data-flood]')).toHaveCount(0, { timeout: 6000 }); // settled by the answer, before the 8 s fallback
  });

  test('a send the rival still outranks leaves no flood, and reduced motion prints the band without a wave', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockApi(page, heldByRival);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(page.locator('[data-layer="base"] [data-band]').first()).toBeAttached();
    // The band and the wave mount together; the wave leaving marks the end of the reaction.
    await expect(page.locator('[data-wave]')).toHaveCount(0);
    // Only then: no flood, and none arrives late.
    for (let i = 0; i < 5; i++) {
      await expect(page.locator('[data-flood]')).toHaveCount(0);
      await page.waitForTimeout(100);
    }
  });
});
