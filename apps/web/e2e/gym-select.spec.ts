import { expect, test, type Page } from '@playwright/test';
import { gymFixture } from './crew.fixture';
import { waitForMapReady } from './ready';

// The selected gym: first-run question, ?gym=, and the designed not-found state. APIs are mocked.
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const memorial = JSON.stringify({ ...JSON.parse(gymFixture), gym: { ...JSON.parse(gymFixture).gym, slug: 'memorial', name: 'Memorial City' } });

// Start as a first-time visitor: nothing remembered.
test.use({ storageState: { cookies: [], origins: [] } });

async function serve(page: Page) {
  const asked: string[] = [];
  await page.route('**/api/me?gym=*', (r) => r.fulfill(json({ error: 'unauthorized' }, 401)));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymFixture }));
  await page.route('**/api/gyms/memorial', (r) => (asked.push('memorial'), r.fulfill({ contentType: 'application/json', body: memorial })));
  await page.route('**/api/gyms/katy', (r) => r.fulfill(json({ error: 'gym_not_found' }, 404)));
  await page.route('**/api/gyms/*/crews', (r) => r.fulfill(json({ crews: [] })));
  await page.route('**/api/gyms/*/state', (r) => r.fulfill(json({ layers: [], asOf: Date.now() })));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  return asked;
}

test('first run asks once and remembers', async ({ page }) => {
  await serve(page);
  await page.goto('/');
  // A new signed-out visitor meets the welcome poster first; the map is one tap away and asks for the gym there.
  await expect(page.locator('[data-welcome]')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/welcome-first-run.png' });
  await page.locator('[data-welcome-skip]').click();
  const ask = page.getByRole('dialog', { name: 'Which gym do you climb at?' });
  await expect(ask).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Katy', exact: true })).toHaveCount(0); // not seeded yet
  for (const name of ['Silver Street', 'Memorial City']) {
    const box = await ask.getByRole('button', { name, exact: true }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await ask.getByRole('button', { name: 'Memorial City' }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Memorial City');
  await waitForMapReady(page);
  await page.screenshot({ path: 'test-results/gym-select-memorial.png' });

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Memorial City');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('vekt.gym'))).toBe('memorial');
});

test('a signed-in account with a home gym is not asked again on a cleared device', async ({ page }) => {
  await serve(page);
  // Registered after serve(), so this answer wins: signed in, home gym Memorial City, nothing in local storage.
  await page.route('**/api/me?gym=*', (r) =>
    r.fulfill(json({ id: 'u1', displayName: 'Moss Back', birthYear: 1994, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, homeGym: 'memorial', grade: { consistent: null, hardest: null } })),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Memorial City');
  await waitForMapReady(page);
  await expect(page.getByRole('dialog', { name: 'Which gym do you climb at?' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('vekt.gym'))).toBe('memorial');
});

test('dismissing uses Silver Street and asks once more, then stops', async ({ page }) => {
  await serve(page);
  await page.addInitScript(() => localStorage.setItem('vekt.welcomed', '1')); // past the welcome poster already
  await page.goto('/');
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Silver Street');
  await page.reload();
  await page.getByRole('button', { name: 'Not now' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Silver Street');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('?gym=memorial opens Memorial City', async ({ page }) => {
  const asked = await serve(page);
  await page.goto('/?gym=memorial');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Memorial City');
  await waitForMapReady(page);
  expect(asked).toContain('memorial');
  expect(await page.evaluate(() => localStorage.getItem('vekt.gym'))).toBe('memorial');
});

test('unseeded gym shows not found', async ({ page }) => {
  await serve(page);
  await page.goto('/?gym=katy');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Katy');
  await expect(page.locator('[data-gym-missing]')).toHaveText('We don’t have this gym’s walls yet.');
  await page.screenshot({ path: 'test-results/gym-select-katy-missing.png' });
});

test('the TV route shows the same not-found state, and follows /tv/memorial', async ({ page }) => {
  await serve(page);
  await page.goto('/tv/katy');
  await expect(page.locator('[data-gym-missing]')).toHaveText('We don’t have this gym’s walls yet.');
  await page.goto('/tv/nonsense');
  await expect(page.locator('[data-gym-missing]')).toBeVisible();
  await page.goto('/tv/memorial');
  await expect(page.getByTestId('tv-title')).toBeVisible();
});

test('the welcome poster shows once: Get started opens the gym step, and the front door is the map afterwards', async ({ page }) => {
  await serve(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/welcome$/);
  await page.locator('[data-welcome-start]').click();
  await expect(page).toHaveURL(/\/onboarding/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-welcome]')).toHaveCount(0);
});
