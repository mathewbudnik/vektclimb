import { ZERO_PROFILE } from './profile.fixture';
import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForMapReady } from './ready';

// Onboarding against mocked API responses: a tiny in-test session that the auth calls mutate.
const gym = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const json = (r: Route, body: unknown, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

type Mock = { signedIn: boolean; name: string; birthYear: number | null };

async function mockApi(page: Page, providers = { google: false, magicLink: false, preview: true }) {
  const s: Mock = { signedIn: false, name: '', birthYear: null };
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gym }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: 1 }));
  await page.route('**/api/auth/providers', (r) => json(r, providers));
  await page.route('**/api/me', (r) =>
    s.signedIn
      ? json(r, {
          id: 'u1',
          displayName: s.name,
          birthYear: s.birthYear,
          profileComplete: s.birthYear !== null,
          tier: { tier: 'BASE', provisional: true },
          kaya: { linked: false },
          crewId: null,
          grade: { consistent: null, hardest: null },
        })
      : json(r, { error: 'unauthorized' }, 401),
  );
  await page.route('**/api/auth/preview', (r) => {
    const body = r.request().postDataJSON() as { key: string; name: string };
    if (body.key !== 'right-key') return json(r, { error: 'forbidden' }, 403);
    s.signedIn = true;
    s.name = body.name;
    return json(r, { ok: true });
  });
  await page.route('**/api/me/profile', (r) => {
    if (r.request().method() === 'GET') return json(r, ZERO_PROFILE);
    const body = r.request().postDataJSON() as { displayName: string; birthYear: number };
    if (new Date().getUTCFullYear() - body.birthYear < 13) return json(r, { error: 'too_young', field: 'birthYear' }, 400);
    s.name = body.displayName;
    s.birthYear = body.birthYear;
    return json(r, { ok: true });
  });
  await page.route('**/api/auth/sign-out', (r) => {
    s.signedIn = false;
    return json(r, { success: true });
  });
  return s;
}

test('sign in → profile with 13+ gate → skip Kaya → 3 how-to panels → MAP', async ({ page }) => {
  const s = await mockApi(page);
  await page.goto('/onboarding');

  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('button', { name: /google/i })).toHaveCount(0);

  const form = page.getByRole('form', { name: 'Preview sign-in' });
  await form.getByLabel('Key').fill('wrong-key');
  await form.getByLabel('Name').fill('Moss Back');
  await form.getByRole('button', { name: 'Sign in' }).click();
  await expect(form.getByRole('alert')).toHaveText('That key doesn’t match.');

  await form.getByLabel('Key').fill('right-key');
  await form.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
  const profile = page.getByRole('form', { name: 'Profile' });
  await expect(profile.getByLabel('Display name')).toHaveValue('Moss Back');
  await profile.getByLabel('Birth year').fill(String(new Date().getUTCFullYear() - 12));
  await profile.getByRole('button', { name: 'Save' }).click();
  await expect(profile.getByText('VEKT is for climbers 13 and up.')).toBeVisible();

  await profile.getByLabel('Birth year').fill('1994');
  await profile.getByRole('button', { name: 'Save' }).click();
  expect(s.birthYear).toBe(1994);

  await expect(page.getByRole('heading', { name: 'Kaya' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Link Kaya' })).toHaveAttribute('href', '/link-kaya');
  await page.getByRole('button', { name: 'Skip' }).click();

  for (const head of ['Log', 'Held']) {
    await expect(page.getByRole('heading', { name: head, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
  }
  await expect(page.getByRole('heading', { name: 'New set' })).toBeVisible();
  await page.getByRole('button', { name: 'Open the map' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-layer="base"] [data-wall-id]').first()).toBeVisible();
});

test('Google button shows only when the provider is on', async ({ page }) => {
  await mockApi(page, { google: true, magicLink: false, preview: false });
  await page.goto('/onboarding');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(page.getByRole('form', { name: 'Preview sign-in' })).toHaveCount(0);
});

test('signed in with no profile: onboarding opens at the profile step with an empty name', async ({ page }) => {
  const s = await mockApi(page);
  Object.assign(s, { signedIn: true, name: '', birthYear: null });
  await page.goto('/profile');
  await page.getByRole('link', { name: 'Finish profile' }).click();
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
  await expect(page.getByRole('form', { name: 'Profile' }).getByLabel('Display name')).toHaveValue('');
});

test('PROFILE: sign-in CTA when signed out; name, tier and sign-out when signed in', async ({ page }) => {
  const s = await mockApi(page);
  await page.goto('/profile');
  await page.getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  Object.assign(s, { signedIn: true, name: 'Moss Back', birthYear: 1994 });
  await page.goto('/profile');
  await expect(page.getByText('Moss Back')).toBeVisible();
  await expect(page.getByText('Level 1 in Base, provisional.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('wall sheet: signed out, LOG stays off and SIGN IN TO LOG goes to onboarding', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await waitForMapReady(page);
  const wall = page.locator('[data-layer="base"] [data-wall-id]').first();
  await wall.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: /^Log/ })).toBeDisabled();
  await sheet.getByRole('link', { name: 'SIGN IN TO LOG' }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
});

// Checkpoint screenshots. Opt-in: SHOTS=1 npx playwright test onboarding
test('shots', async ({ page }) => {
  test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');
  const { width, height } = page.viewportSize()!;
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `docs/checkpoints/shots/03-auth-${name}-${width}x${height}.png` });
  };
  const s = await mockApi(page);
  await page.goto('/onboarding');
  await page.getByRole('form', { name: 'Preview sign-in' }).waitFor();
  await shot('signin');
  Object.assign(s, { signedIn: true, name: 'Moss Back' });
  await page.reload();
  await page.getByRole('form', { name: 'Profile' }).getByLabel('Birth year').fill(String(new Date().getUTCFullYear() - 12));
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('VEKT is for climbers 13 and up.').waitFor();
  await shot('profile-gate');
  await page.getByRole('form', { name: 'Profile' }).getByLabel('Birth year').fill('1994');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Skip' }).click();
  await page.getByRole('heading', { name: 'Log', exact: true }).waitFor();
  await shot('howto');
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Sign out' }).waitFor();
  await shot('profile-tab');
});
