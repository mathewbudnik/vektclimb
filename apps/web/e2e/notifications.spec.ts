import { expect, test, type Page } from '@playwright/test';
import { ME, mockProfile } from './profile.fixture';

// Settings → Notifications. The API is mocked, and so are the browser's push pieces (service worker, PushManager, Notification).

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const PUSH = { wallTaken: true, newSet: true, league: true, crewSend: false, quiet: true, devices: 0 };
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

/** A fake push stack: permission is asked and granted, subscribe and unsubscribe work in memory. */
async function fakePushBrowser(page: Page, permission: NotificationPermission = 'default') {
  await page.addInitScript((initial: NotificationPermission) => {
    let current: NotificationPermission = initial;
    let subscription: unknown = null;
    const pushManager = {
      subscribe: async () => {
        subscription = {
          endpoint: 'https://push.example/abc',
          toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'P', auth: 'A' } }),
          unsubscribe: async () => ((subscription = null), true),
        };
        return subscription;
      },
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
  }, permission);
}

async function mockSettings(page: Page) {
  await mockProfile(page, { ...ME, push: PUSH } as typeof ME);
  await page.route('**/api/me/inbox?gym=*', (r) => r.fulfill(json({ items: [], unread: 0 })));
  await page.route('**/api/me/sessions', (r) => r.fulfill(json({ sessions: [], weeks: [] })));
  await page.route('**/api/reports/mine', (r) => r.fulfill(json({ items: [] })));
  await page.route('**/api/blocks', (r) => r.fulfill(json({ blocked: [] })));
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
  for (const name of ['Someone takes my wall', 'New set at my gym', 'My league week ends'])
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

test('a failed subscribe says so and leaves the switch off', async ({ page }) => {
  await fakePushBrowser(page);
  await mockSettings(page);
  await page.route('**/api/push/subscribe', (r) => r.fulfill(json({ error: 'boom' }, 500)));
  await page.goto('/settings');
  const master = page.getByRole('switch', { name: 'Push notifications' });
  await expect(master).toBeEnabled();
  await master.click();
  await expect(page.getByText('Couldn’t turn on notifications. Try again.')).toBeVisible();
  await expect(master).toHaveAttribute('aria-checked', 'false');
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
