import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LogRequest, LogResponse } from '@vekt/shared';
import { ME, mockProfile } from './profile.fixture';
import { waitForMapReady } from './ready';

// Settings → Notifications. The API is mocked, and so are the browser's push pieces (service worker, PushManager, Notification).

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const PUSH = { wallTaken: true, newSet: true, league: true, crewSend: false, quiet: true, comment: true, reply: true, respect: true, follow: true, friendGrade: true, devices: 0 };
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

/** A fake push stack: permission is asked and granted, subscribe and unsubscribe work in memory. `held`: the browser already holds a subscription (someone turned push on before). */
async function fakePushBrowser(page: Page, permission: NotificationPermission = 'default', held = false) {
  await page.addInitScript(([initial, alreadyHeld]: [NotificationPermission, boolean]) => {
    let current: NotificationPermission = initial;
    let subscription: unknown = null;
    const make = () => ({
      endpoint: 'https://push.example/abc',
      toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'P', auth: 'A' } }),
      unsubscribe: async () => ((subscription = null), true),
    });
    if (alreadyHeld) subscription = make();
    const pushManager = {
      subscribe: async () => (subscription = make()),
      getSubscription: async () => subscription,
    };
    const registration = { pushManager };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register: async () => registration, ready: Promise.resolve(registration), addEventListener() {}, removeEventListener() {} },
    });
    class FakeNotification {
      static get permission() {
        return current;
      }
      static async requestPermission() {
        if (current === 'default') current = 'granted';
        return current;
      }
    }
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: FakeNotification });
    if (typeof (window as { PushManager?: unknown }).PushManager === 'undefined') Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() {} });
  }, [permission, held] as [NotificationPermission, boolean]);
}

async function mockSettings(page: Page) {
  await mockProfile(page, { ...ME, push: PUSH } as typeof ME);
  await page.route('**/api/me/inbox?gym=*', (r) => r.fulfill(json({ items: [], unread: 0 })));
  await page.route('**/api/me/sent?gym=*', (r) => r.fulfill(json({ climbIds: [] })));
  await page.route('**/api/me/sessions', (r) => r.fulfill(json({ sessions: [], weeks: [] })));
  await page.route('**/api/reports/mine', (r) => r.fulfill(json({ items: [] })));
  await page.route('**/api/blocks', (r) => r.fulfill(json({ blocked: [] })));
  await page.route('**/api/crews/mine*', (r) => r.fulfill(json({ error: 'not_in_crew' }, 404))); // Settings, Crew
  await page.route('**/api/me/following', (r) => r.fulfill(json({ people: [] }))); // Settings, Following
  await page.route('**/api/me/imports', (r) => r.fulfill(json({ imports: [] }))); // Settings, Your data
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture })); // the shell loads the gym; without it the preview proxy answers 502 when no local worker runs
  await page.route('**/api/push/key', (r) => r.fulfill(json({ publicKey: 'BAECAwQ' })));
  await page.route('**/api/push/subscribe', (r) => r.fulfill(json({ ok: true })));
  await page.route('**/api/push/unsubscribe', (r) => r.fulfill(json({ ok: true })));
}

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

test('turning push on shows the kind switches, and a switch saves', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await fakePushBrowser(page);
  await mockSettings(page);
  const sent: unknown[] = [];
  await page.route('**/api/push/prefs', (r) => {
    const body = r.request().postDataJSON() as Record<string, boolean>;
    sent.push(body);
    const { devices: _devices, ...prefs } = PUSH;
    return r.fulfill(json({ ...prefs, ...body }));
  });

  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
  const master = page.getByRole('switch', { name: 'Push notifications' });
  await expect(master).toBeEnabled();
  await expect(master).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('switch', { name: 'A crewmate sends' })).toHaveCount(0);

  await master.click();
  await expect(master).toHaveAttribute('aria-checked', 'true');
  for (const name of ['Someone takes my wall', 'New sets at my gyms, and bounties', 'Week ends: league and bounties'])
    await expect(page.getByRole('switch', { name })).toHaveAttribute('aria-checked', 'true');
  const crew = page.getByRole('switch', { name: 'A crewmate sends' });
  await expect(crew).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('switch', { name: 'Quiet hours (10pm to 8am)' })).toHaveAttribute('aria-checked', 'true');

  await crew.click();
  await expect(crew).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => sent).toEqual([{ crewSend: true }]);
  await page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-notifications-on.png`), fullPage: true });

  await master.click();
  await expect(master).toHaveAttribute('aria-checked', 'false');
  await expect(crew).toHaveCount(0);
  expect(errors).toEqual([]);
});

const SOCIAL = ['Comments on my sessions', 'Comments after mine', 'Respect I get', 'New followers', 'Someone I follow sends a new grade'];

test('the five social switches show with push off, and a switch saves', async ({ page }) => {
  const errors = watchErrors(page);
  await fakePushBrowser(page);
  await mockSettings(page);
  const sent: unknown[] = [];
  await page.route('**/api/push/prefs', (r) => {
    const body = r.request().postDataJSON() as Record<string, boolean>;
    sent.push(body);
    const { devices: _devices, ...prefs } = PUSH;
    return r.fulfill(json({ ...prefs, ...body }));
  });
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'From other climbers' })).toBeVisible();
  await expect(page.getByText('These switches hide them from your inbox.')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Push notifications' })).toHaveAttribute('aria-checked', 'false');
  for (const name of SOCIAL) await expect(page.getByRole('switch', { name })).toHaveAttribute('aria-checked', 'true');
  const comments = page.getByRole('switch', { name: 'Comments on my sessions' });
  await comments.click();
  await expect(comments).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => sent).toEqual([{ comment: false }]);
  expect(errors).toEqual([]);
});

test('a social switch that fails to save flips back and says so', async ({ page }) => {
  await fakePushBrowser(page);
  await mockSettings(page);
  await page.route('**/api/push/prefs', (r) => r.fulfill(json({ error: 'boom' }, 500)));
  await page.goto('/settings');
  const comments = page.getByRole('switch', { name: 'Comments on my sessions' });
  await expect(comments).toBeEnabled();
  await comments.click();
  await expect(page.getByText("Couldn't save. Try again.")).toBeVisible();
  await expect(comments).toHaveAttribute('aria-checked', 'true');
});

test('with push on, the game switches and the five social switches all show', async ({ page }) => {
  await fakePushBrowser(page, 'granted', true);
  await mockSettings(page);
  await page.goto('/settings');
  await expect(page.getByRole('switch', { name: 'Push notifications' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('These also hide them from your inbox.')).toBeVisible();
  for (const name of ['Someone takes my wall', 'A crewmate sends', ...SOCIAL]) await expect(page.getByRole('switch', { name })).toBeVisible();
});

test('a failed subscribe says so and leaves the switch off', async ({ page }) => {
  await fakePushBrowser(page);
  await mockSettings(page);
  await page.route('**/api/push/subscribe', (r) => r.fulfill(json({ error: 'boom' }, 500)));
  await page.goto('/settings');
  const master = page.getByRole('switch', { name: 'Push notifications' });
  await expect(master).toBeEnabled();
  await master.click();
  await expect(page.getByText("Couldn't turn on notifications. Try again.")).toBeVisible();
  await expect(master).toHaveAttribute('aria-checked', 'false');
});

test('a subscription this browser already holds is saved again for whoever is signed in', async ({ page }) => {
  await fakePushBrowser(page, 'granted', true);
  await mockSettings(page);
  const saved: unknown[] = [];
  await page.route('**/api/push/subscribe', (r) => (saved.push(r.request().postDataJSON()), r.fulfill(json({ ok: true }))));
  await page.goto('/settings');
  await expect(page.getByRole('switch', { name: 'Push notifications' })).toHaveAttribute('aria-checked', 'true');
  expect(saved).toEqual([{ endpoint: 'https://push.example/abc', keys: { p256dh: 'P', auth: 'A' } }]);
});

test('a held subscription the server refuses does not show as on', async ({ page }) => {
  await fakePushBrowser(page, 'granted', true);
  await mockSettings(page);
  await page.route('**/api/push/subscribe', (r) => r.fulfill(json({ error: 'boom' }, 500)));
  await page.goto('/settings');
  const master = page.getByRole('switch', { name: 'Push notifications' });
  await expect(master).toBeEnabled();
  await expect(master).toHaveAttribute('aria-checked', 'false');
});

test('a kind switch keeps keyboard focus while it saves', async ({ page }) => {
  await fakePushBrowser(page, 'granted', true);
  await mockSettings(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/push/prefs', async (r) => {
    await held;
    const { devices: _devices, ...prefs } = PUSH;
    return r.fulfill(json({ ...prefs, crewSend: true }));
  });
  await page.goto('/settings');
  const crew = page.getByRole('switch', { name: 'A crewmate sends' });
  await crew.focus();
  await page.keyboard.press('Space');
  await expect(crew).toHaveAttribute('aria-disabled', 'true');
  await expect(crew).toBeFocused();
  release();
  await expect(crew).not.toHaveAttribute('aria-disabled', 'true');
  await expect(crew).toBeFocused();
  await expect(crew).toHaveAttribute('aria-checked', 'true');
});

test('a server with no push key says so and shows no switch', async ({ page }) => {
  await fakePushBrowser(page);
  await mockSettings(page);
  await page.route('**/api/push/key', (r) => r.fulfill(json({ publicKey: null })));
  await page.goto('/settings');
  await expect(page.getByText("Notifications aren't switched on for VEKT yet.")).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Push notifications' })).toHaveCount(0);
});

test('blocked permission shows the denied line', async ({ page }) => {
  await fakePushBrowser(page, 'denied');
  await mockSettings(page);
  await page.goto('/settings');
  await expect(page.getByText('Notifications are blocked for VEKT. Allow them in your phone or browser settings.')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Push notifications' })).toHaveCount(0);
});

test.describe('on an iPhone in Safari', () => {
  test.use({ userAgent: IPHONE_SAFARI });

  test('shows the Home Screen steps and no switch', async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await mockSettings(page);
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Add VEKT to your Home Screen' })).toBeVisible();
    await expect(page.getByText('Tap Share, then Add to Home Screen. Open VEKT from there to turn on notifications.')).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Push notifications' })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-notifications-iphone.png`), fullPage: true });
    expect(errors).toEqual([]);
  });
});

const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const arch = (JSON.parse(fixture) as GymPayload).walls.find((w) => w.name === 'Arch')!;

/** The map, signed in as `me`, with nothing on the walls. */
async function serveMap(page: Page, me: typeof ME = ME) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill(json({ layers: [], asOf: Date.now() })));
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
  await page.route('**/api/push/key', (r) => r.fulfill(json({ publicKey: 'BAECAwQ' }))); // never the local worker's: its keys vary by checkout
  await mockProfile(page, me);
  // The tick moment asks for your league floor, for its "XP to pass" line.
  await page.route('**/api/gyms/sst/league*', (r) =>
    r.fulfill(json({ gym: 'sst', week: 'this', floor: 0, floors: ['Bronze', 'Silver'], up: 0, down: 0, endsAt: Date.now() + 86_400_000, rows: [], me: null, lastResult: null })),
  );
  await page.route('**/api/recap', (r) => r.fulfill(json({ items: [] })));
  await page.route('**/api/replay**', (r) => r.fulfill(json({ events: [] })));
  await page.route('**/api/crews/mine*', (r) => r.fulfill(json({ error: 'not_in_crew' }, 404)));
  await page.route('**/api/reports/mine', (r) => r.fulfill(json({ items: [] })));
  await page.route('**/api/blocks', (r) => r.fulfill(json({ blocked: [] })));
  await page.route('**/api/me/inbox?gym=*', (r) => r.fulfill(json({ items: [], unread: 0 })));
  await page.route('**/api/me/sent?gym=*', (r) => r.fulfill(json({ climbIds: [] })));
}

// A push about one taken wall opens the map at /?gym=sst&wall=<id>.
test.describe('?wall= on the map', () => {
  const wall = arch;

  test("?wall= opens that wall's sheet once and leaves the URL", async ({ page }) => {
    const errors = watchErrors(page);
    await serveMap(page);
    await page.goto(`/?gym=sst&wall=${encodeURIComponent(wall.id)}`);
    const sheet = page.getByRole('dialog', { name: wall.name });
    await expect(sheet.getByRole('heading', { name: wall.name })).toBeVisible();
    await expect.poll(() => page.url()).not.toContain('wall=');
    expect(page.url()).toContain('gym=sst');
    // The sheet hands focus to its name in the same effect pass that starts listening for Escape: an Escape sent the
    // moment the sheet is drawn, before that pass, went nowhere.
    await expect(sheet.getByRole('heading', { name: wall.name })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    await waitForMapReady(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('with a since-last-visit replay, the wall opens once the replay has ended, not under it', async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => localStorage.setItem('vekt.lastVisit.sst', String(Date.now() - 3_600_000)));
    await serveMap(page);
    await page.route('**/api/replay**', (r) =>
      r.fulfill(json({ events: [{ type: 'lost', wall: wall.name, layerKey: null, tier: 'BASE', at: Date.now() - 60_000, by: 'Ana' }] })),
    );
    await page.goto(`/?gym=sst&wall=${encodeURIComponent(wall.id)}`);
    const replay = page.locator('[data-replay]');
    await expect(replay).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0); // held while the replay plays
    await expect.poll(() => page.url()).not.toContain('wall=');
    await expect(replay).toHaveCount(0);
    const sheet = page.getByRole('dialog', { name: wall.name });
    const heading = sheet.getByRole('heading', { name: wall.name });
    await expect(heading).toBeVisible();
    // On a wide screen the sheet slides in from the right edge: wait until it is in, then check nothing sits over it.
    await expect(heading).toBeInViewport({ ratio: 1 });
    // Not covered: the point at the heading's centre belongs to the sheet.
    expect(
      await heading.evaluate((h) => {
        const r = h.getBoundingClientRect();
        return Boolean(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('[role="dialog"]'));
      }),
    ).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-wall-after-replay.png`) });
    expect(errors).toEqual([]);
  });

  test('an unknown ?wall= opens the map with nothing selected', async ({ page }) => {
    const errors = watchErrors(page);
    await serveMap(page);
    await page.goto('/?gym=sst&wall=no-such-wall');
    await waitForMapReady(page);
    await expect.poll(() => page.url()).not.toContain('wall=');
    expect(page.url()).toContain('gym=sst');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

// The map saves a held subscription again for whoever is signed in, and never for nobody.
test.describe('the map and a held subscription', () => {
  test('signed out, the map posts no subscription', async ({ page }) => {
    await fakePushBrowser(page, 'granted', true);
    await serveMap(page, null as unknown as typeof ME);
    const posts: unknown[] = [];
    await page.route('**/api/push/subscribe', (r) => (posts.push(r.request().postDataJSON()), r.fulfill(json({ ok: true }))));
    await page.goto('/?gym=sst');
    await waitForMapReady(page);
    await page.waitForTimeout(500);
    expect(posts).toEqual([]);
  });

  test('signed in, the map saves it again', async ({ page }) => {
    await fakePushBrowser(page, 'granted', true);
    await serveMap(page);
    const posts: unknown[] = [];
    await page.route('**/api/push/subscribe', (r) => (posts.push(r.request().postDataJSON()), r.fulfill(json({ ok: true }))));
    await page.goto('/?gym=sst');
    await waitForMapReady(page);
    await expect.poll(() => posts.length).toBe(1);
  });
});

// The ask after the tick moment's Continue. The log flow is log.spec.ts's: geolocation at the gym, two chips on the Arch, LOG.
const SST = { latitude: 29.7712244, longitude: -95.3774621 };
const ASK = 'Get told when someone takes your wall';
const WEEK = 7 * 24 * 3_600_000;

/** The map, a /api/log that counts every send, and the push API. Returns the subscribe POSTs. */
async function serveLog(page: Page) {
  await serveMap(page, { ...ME, tier: { tier: 'BASE', provisional: true } });
  await page.route('**/api/push/key', (r) => r.fulfill(json({ publicKey: 'BAECAwQ' })));
  // The tick moment's tag step asks which logged climbs are already tagged: none are.
  const none = { terrain: [], hold: [], movement: [] };
  await page.route('**/api/me/tags?*', (r) => r.fulfill(json({ climbs: {}, usual: none })));
  const subscribed: unknown[] = [];
  await page.route('**/api/push/subscribe', (r) => (subscribed.push(r.request().postDataJSON()), r.fulfill(json({ ok: true }))));
  await page.route('**/api/log', (r) => {
    const req = r.request().postDataJSON() as LogRequest;
    const res: LogResponse = {
      accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at' as const, countsForTerritory: true, xp: 10 })),
      rejected: [],
      tier: { tier: 'BASE', provisional: true },
    };
    return r.fulfill(json(res));
  });
  return subscribed;
}

/** Opens the Arch, marks a climb, logs it, and waits for the tick moment. */
async function logAClimb(page: Page) {
  const sheet = page.getByRole('dialog', { name: arch.name });
  if (!(await sheet.isVisible())) {
    await waitForMapReady(page);
    await page.locator(`[data-layer="base"] [data-wall-id="${arch.id}"]`).focus();
    await page.keyboard.press('Enter');
    await expect(sheet).toBeVisible();
  }
  await sheet.locator('button[data-state="idle"]:not([aria-label*="ungraded"])').first().click();
  await sheet.getByRole('button', { name: /^log/i }).click();
  const moment = page.locator('[data-tick-moment]');
  await expect(moment.getByRole('button', { name: 'Continue' })).toBeVisible({ timeout: 6000 });
  return moment;
}

/** Counts the page's calls to Notification.requestPermission; read them with permissionAsks. */
async function countPermissionAsks(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { permissionAsks: number };
    w.permissionAsks = 0;
    const ask = Notification.requestPermission.bind(Notification);
    Notification.requestPermission = () => (w.permissionAsks++, ask());
  });
}
const permissionAsks = (page: Page) => page.evaluate(() => (window as unknown as { permissionAsks: number }).permissionAsks);
const askRecord = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('vekt.pushAsk') ?? 'null') as unknown);

/** Continue on the tick moment; it has left once this returns. */
async function continueOn(moment: ReturnType<Page['locator']>) {
  await moment.getByRole('button', { name: 'Continue' }).click();
  await expect(moment).toHaveCount(0);
}

test.describe('the ask after the tick moment', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('the ask opens after Continue, not before, and Turn on subscribes', async ({ page }) => {
    const errors = watchErrors(page);
    await fakePushBrowser(page);
    await countPermissionAsks(page);
    const subscribed = await serveLog(page);
    await page.goto('/');
    const moment = await logAClimb(page);
    await expect(page.getByText(ASK)).toHaveCount(0);
    await continueOn(moment);
    const ask = page.getByRole('dialog', { name: ASK });
    await expect(ask).toBeVisible();
    await expect(ask.getByRole('button', { name: 'Turn on' })).toBeFocused();
    expect(await permissionAsks(page)).toBe(0); // the browser is asked only on Turn on
    await ask.getByRole('button', { name: 'Turn on' }).click();
    await expect.poll(() => subscribed.length).toBeGreaterThan(0); // the refresh after it saves the same subscription again
    expect(subscribed[0]).toEqual({ endpoint: 'https://push.example/abc', keys: { p256dh: 'P', auth: 'A' } });
    await expect(ask).toHaveCount(0);

    await continueOn(await logAClimb(page));
    await page.waitForTimeout(500);
    await expect(page.getByText(ASK)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('a log the server refused brings no ask', async ({ page }) => {
    const errors = watchErrors(page);
    await fakePushBrowser(page);
    await serveLog(page);
    await page.route('**/api/log', (r) => {
      const req = r.request().postDataJSON() as LogRequest;
      const res: LogResponse = { accepted: [], rejected: req.sends.map((s) => ({ clientId: s.clientId, reason: 'unknown_climb' as const })), tier: { tier: 'BASE', provisional: true } };
      return r.fulfill(json(res));
    });
    await page.goto('/');
    const moment = await logAClimb(page);
    await expect(moment.locator('[data-tick-status="failed"]')).toBeVisible();
    await continueOn(moment);
    await page.waitForTimeout(500);
    await expect(page.getByText(ASK)).toHaveCount(0);
    expect(await askRecord(page)).toBeNull();
    expect(errors).toEqual([]);
  });

  test('a Turn on that fails keeps the ask open, says so, and does not use it up', async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await fakePushBrowser(page);
    await countPermissionAsks(page);
    await serveLog(page);
    await page.route('**/api/push/subscribe', (r) => r.fulfill(json({ error: 'boom' }, 500)));
    await page.goto('/');
    await continueOn(await logAClimb(page));
    const ask = page.getByRole('dialog', { name: ASK });
    await expect(ask).toBeVisible();
    expect(await permissionAsks(page)).toBe(0);
    await ask.getByRole('button', { name: 'Turn on' }).click();
    await expect(ask.getByText("Couldn't turn it on. Try again, or use Settings.")).toBeVisible();
    await expect(ask.getByRole('button', { name: 'Turn on' })).toBeEnabled();
    await expect(ask.getByRole('button', { name: 'Turn on' })).toBeFocused(); // focus comes back after the browser's ask
    expect(await askRecord(page)).toBeNull();
    await page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-ask-turn-on-failed.png`) });

    await ask.getByRole('button', { name: 'Not now' }).click();
    await expect(ask).toHaveCount(0);
    expect(await askRecord(page)).toMatchObject({ notNow: 1, done: false });
    expect(errors.filter((e) => !e.includes('Failed to load resource'))).toEqual([]); // the refused subscribe's 500
  });

  test('a server with no push key never asks, and the browser is never asked', async ({ page }) => {
    const errors = watchErrors(page);
    await fakePushBrowser(page);
    await countPermissionAsks(page);
    await serveLog(page);
    await page.route('**/api/push/key', (r) => r.fulfill(json({ publicKey: null })));
    await page.goto('/');
    await continueOn(await logAClimb(page));
    await page.waitForTimeout(500);
    await expect(page.getByText(ASK)).toHaveCount(0);
    expect(await permissionAsks(page)).toBe(0);
    expect(await askRecord(page)).toBeNull(); // not used up: it can ask once the server has a key
    expect(errors).toEqual([]);
  });

  test('Not now hides it for 7 days, and a second Not now ends it', async ({ page }) => {
    const errors = watchErrors(page);
    await page.clock.install({ time: new Date('2026-11-27T18:00:00Z') });
    await fakePushBrowser(page);
    await serveLog(page);
    await page.goto('/');
    const ask = page.getByRole('dialog', { name: ASK });

    await continueOn(await logAClimb(page));
    await ask.getByRole('button', { name: 'Not now' }).click();
    await expect(ask).toHaveCount(0);

    await continueOn(await logAClimb(page)); // the same day
    await page.waitForTimeout(500);
    await expect(ask).toHaveCount(0);

    await page.clock.setSystemTime((await page.evaluate(() => Date.now())) + WEEK); // the wall clock only: the map's animations keep their own time
    await continueOn(await logAClimb(page));
    await expect(ask).toBeVisible();
    await page.keyboard.press('Escape'); // Escape is Not now
    await expect(ask).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: arch.name })).toBeVisible(); // Escape closed the ask, not the wall sheet under it

    await page.clock.setSystemTime((await page.evaluate(() => Date.now())) + WEEK); // the wall clock only: the map's animations keep their own time
    await continueOn(await logAClimb(page));
    await page.waitForTimeout(500);
    await expect(ask).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vekt.pushAsk') ?? 'null'))).toMatchObject({ notNow: 2, done: false });
    expect(errors).toEqual([]);
  });

  test('a denied browser is never asked', async ({ page }) => {
    const errors = watchErrors(page);
    await fakePushBrowser(page, 'denied');
    await serveLog(page);
    await page.goto('/');
    await continueOn(await logAClimb(page));
    await page.waitForTimeout(500);
    await expect(page.getByText(ASK)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test.describe('on an iPhone in Safari', () => {
    test.use({ userAgent: IPHONE_SAFARI });

    test('the ask shows the Home Screen steps and never prompts', async ({ page }) => {
      const errors = watchErrors(page);
      await fakePushBrowser(page);
      await page.addInitScript(() => {
        const w = window as unknown as { permissionAsks: number };
        w.permissionAsks = 0;
        const ask = Notification.requestPermission.bind(Notification);
        Notification.requestPermission = () => (w.permissionAsks++, ask());
      });
      await serveLog(page);
      await page.goto('/');
      await continueOn(await logAClimb(page));
      const ask = page.getByRole('dialog', { name: ASK });
      await expect(ask.getByRole('heading', { name: 'Add VEKT to your Home Screen' })).toBeVisible();
      await expect(ask.getByRole('button', { name: 'Turn on' })).toHaveCount(0);
      await ask.getByRole('button', { name: 'Got it' }).click();
      await expect(ask).toHaveCount(0);
      expect(await page.evaluate(() => (window as unknown as { permissionAsks: number }).permissionAsks)).toBe(0);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vekt.pushAsk') ?? 'null'))).toMatchObject({ notNow: 1, done: false });
      expect(errors).toEqual([]);
    });
  });
});

// Committed proof for the spec (docs/screenshots/c2). Opt-in: SHOTS=1 npx playwright test notifications
test.describe('shots', () => {
  test.skip(!process.env.SHOTS, 'set SHOTS=1 to write the committed screenshots');

  test('shot Settings → Notifications on', async ({ page }, testInfo) => {
    await fakePushBrowser(page, 'granted', true);
    await mockSettings(page);
    await page.goto('/settings');
    const section = page.getByRole('heading', { name: 'Notifications' });
    await expect(page.getByRole('switch', { name: 'Push notifications' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('switch', { name: 'Quiet hours (10pm to 8am)' })).toBeVisible();
    await section.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const size = testInfo.project.name.replace('old-', '') === 'mobile' ? '390' : 'desktop';
    await page.screenshot({ path: `docs/screenshots/c2/settings-notifications-on-${size}.png` });
  });

  test.describe('the ask', () => {
    test.use({ geolocation: SST, permissions: ['geolocation'] });

    test('shot the ask after Continue', async ({ page }, testInfo) => {
      const mobile = testInfo.project.name.replace('old-', '') === 'mobile';
      if (!mobile) await page.setViewportSize({ width: 1280, height: 800 });
      await fakePushBrowser(page);
      await serveLog(page);
      await page.goto('/');
      await continueOn(await logAClimb(page));
      await expect(page.getByRole('dialog', { name: ASK })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `docs/screenshots/c2/half2-ask-${mobile ? '390' : '1280'}.png` });
    });
  });

  test.describe('the ask on an iPhone', () => {
    test.use({ geolocation: SST, permissions: ['geolocation'], userAgent: IPHONE_SAFARI });

    test('shot the Home Screen ask', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name.replace('old-', '') !== 'mobile', 'phone only');
      await fakePushBrowser(page);
      await serveLog(page);
      await page.goto('/');
      await continueOn(await logAClimb(page));
      await expect(page.getByRole('heading', { name: 'Add VEKT to your Home Screen' })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({ path: 'docs/screenshots/c2/half2-ask-install-390.png' });
    });
  });
});
