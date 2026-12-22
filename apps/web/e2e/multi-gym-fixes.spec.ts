import { expect, test, type Page } from '@playwright/test';
import { ME, ME_IN_CREW, gymEvents, gymFixture, layer } from './crew.fixture';

// Fixes from the multi-gym whole-branch review: a signed-in climber at an unseeded gym, and the replay following the gym.
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const sst = JSON.parse(gymFixture);
const memorial = { ...sst, gym: { ...sst.gym, slug: 'memorial', name: 'Memorial City' } };
// The storage goes to the origin the run serves the app from (the config's baseURL), so a run on any port gets it.
const stateAt = (baseURL: string | undefined, gym: string) => ({ origins: [{ origin: new URL(baseURL!).origin, localStorage: [{ name: 'vekt.gym', value: gym }] }], cookies: [] });

test.describe('signed in at an unseeded gym (Katy)', () => {
  test.use({ storageState: async ({ baseURL }, use) => use(stateAt(baseURL, 'katy')) });

  async function serve(page: Page, me: unknown) {
    await page.route('**/api/me?gym=*', (r) => r.fulfill(json(me)));
    await page.route('**/api/me/inbox*', (r) => r.fulfill(json({ error: 'gym_not_found' }, 404)));
    await page.route('**/api/crews/mine*', (r) => r.fulfill(json({ error: 'gym_not_found' }, 404)));
    await page.route('**/api/gyms/katy', (r) => r.fulfill(json({ error: 'gym_not_found' }, 404)));
    await page.route('**/api/gyms/*/{crews,state}', (r) => r.fulfill(json({ crews: [], layers: [], asOf: Date.now() })));
    await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  }

  test('the map shows not found, and the climber still looks signed in', async ({ page }) => {
    await serve(page, ME_IN_CREW);
    await page.goto('/');
    await expect(page.locator('[data-gym-missing]')).toBeVisible();
    await expect(page.locator('[data-inbox-bell]')).toBeVisible(); // the bell only shows when signed in
  });

  test('Settings, Crew does not offer Create or Join for a gym that is not there', async ({ page }) => {
    await serve(page, ME_IN_CREW);
    await page.goto('/settings');
    await expect(page.locator('[data-gym-missing]')).toBeVisible();
    await expect(page.getByRole('form', { name: 'Start a crew' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Create crew' })).toHaveCount(0);
    await expect(page.locator('[data-retry]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
    await page.screenshot({ path: 'test-results/settings-crew-katy-missing.png' });
  });

  test('a climber with no crew can still start one while Katy is selected', async ({ page }) => {
    await serve(page, ME);
    await page.goto('/feed?view=crew');
    await expect(page.getByRole('form', { name: 'Start a crew' })).toBeVisible();
  });
});

test.describe('since-last-visit replay at Memorial City', () => {
  test.use({ storageState: async ({ baseURL }, use) => use(stateAt(baseURL, 'memorial')) });

  test('asks for Memorial, keeps its own last-visit mark, and leaves Silver Street alone', async ({ page }) => {
    const sstMark = String(Date.now() - 50 * 3_600_000);
    await page.addInitScript((mark) => {
      if (localStorage.getItem('vekt.lastVisit.memorial')) return;
      localStorage.setItem('vekt.lastVisit.memorial', String(Date.now() - 6 * 3_600_000));
      localStorage.setItem('vekt.lastVisit.sst', mark);
    }, sstMark);
    await page.route('**/api/me?gym=*', (r) => r.fulfill(json(ME)));
    await page.route('**/api/crews/mine*', (r) => r.fulfill(json({ error: 'not_in_crew' }, 404)));
    await page.route('**/api/gyms/memorial', (r) => r.fulfill(json(memorial)));
    await page.route('**/api/gyms/memorial/state', (r) => r.fulfill(json({ layers: [layer('Arch', 'Bo')], asOf: Date.now() })));
    await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
    const asked: string[] = [];
    await page.route('**/api/replay**', (r) => (asked.push(r.request().url()), r.fulfill(json({ events: gymEvents().reverse() }))));
    const before = Date.now();
    await page.goto('/');
    const overlay = page.locator('[data-replay="playing"]');
    await expect(overlay).toBeVisible();
    expect(new URL(asked[0]!).searchParams.get('gym')).toBe('memorial');
    await overlay.getByRole('button', { name: 'Skip' }).click();
    const stored = Number(await page.evaluate(() => localStorage.getItem('vekt.lastVisit.memorial')));
    expect(stored).toBeGreaterThanOrEqual(before);
    expect(await page.evaluate(() => localStorage.getItem('vekt.lastVisit.sst'))).toBe(sstMark);
  });
});
