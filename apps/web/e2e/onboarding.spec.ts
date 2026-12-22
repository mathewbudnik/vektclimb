import { ZERO_PROFILE } from './profile.fixture';
import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForMapReady } from './ready';

// Onboarding against mocked API responses: a tiny in-test session that the auth calls mutate.
const gym = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const json = (r: Route, body: unknown, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

type Mock = { signedIn: boolean; name: string; birthYear: number | null; terms: boolean; extra?: Record<string, unknown> };

// Tests of the old shell pin the switches the old e2e build had (map-first off, crews, divisions and the feed on):
// the default e2e build is the live one, with map-first on and those paused.
const oldShell = (page: Page) => page.addInitScript(() => (localStorage.setItem('vekt.mapfirst', '0'), localStorage.setItem('vekt.extras', '1')));

async function mockApi(page: Page, providers: Record<string, boolean> = { google: false, magicLink: false, preview: true }) {
  const s: Mock = { signedIn: false, name: '', birthYear: null, terms: false };
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gym }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: 1 }));
  await page.route('**/api/auth/providers', (r) => json(r, providers));
  await page.route('**/api/me?gym=*', (r) =>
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
          termsAccepted: s.terms,
          ...s.extra,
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
    const body = r.request().postDataJSON() as { displayName: string; birthYear: number; acceptTerms?: boolean };
    if (new Date().getUTCFullYear() - body.birthYear < 18) return json(r, { error: 'too_young', field: 'birthYear' }, 400);
    s.name = body.displayName;
    s.birthYear = body.birthYear;
    if (body.acceptTerms === true) s.terms = true;
    return json(r, { ok: true });
  });
  await page.route('**/api/me/terms', (r) => {
    s.terms = true;
    return json(r, { ok: true });
  });
  await page.route('**/api/auth/sign-out', (r) => {
    s.signedIn = false;
    return json(r, { success: true });
  });
  return s;
}

test('sign in → profile with 18+ gate → skip Kaya → 3 how-to panels → MAP', async ({ page }) => {
  await oldShell(page);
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
  // The terms box is required: saving without it says so and sends nothing.
  await profile.getByLabel('Birth year').fill('1994');
  await profile.getByRole('button', { name: 'Save' }).click();
  await expect(profile.getByText('Agree to the Terms and Privacy Policy to continue.')).toBeVisible();
  expect(s.birthYear).toBeNull();
  await profile.getByRole('checkbox').check();

  await profile.getByLabel('Birth year').fill(String(new Date().getUTCFullYear() - 17));
  await profile.getByRole('button', { name: 'Save' }).click();
  await expect(profile.getByText('VEKT is for climbers 18 and up.')).toBeVisible();

  await profile.getByLabel('Birth year').fill('1994');
  await profile.getByRole('button', { name: 'Save' }).click();
  expect(s.birthYear).toBe(1994);
  expect(s.terms).toBe(true);

  // No Kaya step: linking isn't open, so onboarding goes straight to the how-to panels.
  await expect(page.getByRole('heading', { name: 'Kaya' })).toHaveCount(0);
  await expect(page.getByText('Step 3 of 5')).toBeVisible();

  for (const head of ['Log your sends', 'Take walls']) {
    await expect(page.getByRole('heading', { name: head, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Play every week' })).toBeVisible();
  // The last panel names the game around the walls: divisions, crews and bounties.
  for (const word of ['division', 'crew', 'Bounties']) await expect(page.getByText(new RegExp(word))).toBeVisible();
  await page.getByRole('button', { name: 'Open the map' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-layer="base"] [data-wall-id]').first()).toBeVisible();
});

test('the how-to panels can be skipped straight to the map', async ({ page }) => {
  await oldShell(page);
  const s = await mockApi(page);
  Object.assign(s, { signedIn: true, name: 'Moss Back', birthYear: 1994, terms: true });
  await page.goto('/onboarding');
  await expect(page.getByRole('heading', { name: 'Log your sends' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip to the map' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('Google button shows only when the provider is on', async ({ page }) => {
  await mockApi(page, { google: true, magicLink: false, preview: false });
  await page.goto('/onboarding');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(page.getByRole('form', { name: 'Preview sign-in' })).toHaveCount(0);
});

test('emailed code: send, a wrong code, too many tries, then sign in', async ({ page }) => {
  const s = await mockApi(page, { google: true, magicLink: false, preview: true, emailOtp: true });
  let sends = 0;
  await page.route('**/api/auth/email-otp/send-verification-otp', (r) => {
    sends += 1;
    return json(r, { success: true });
  });
  await page.route('**/api/auth/sign-in/email-otp', (r) => {
    const { otp } = r.request().postDataJSON() as { otp: string };
    if (otp === '999999') return json(r, { error: 'rate_limited' }, 429);
    if (otp !== '123456') return json(r, { code: 'INVALID_OTP' }, 400);
    s.signedIn = true;
    return json(r, { token: 't' });
  });
  await page.goto('/onboarding');
  const form = page.getByRole('form', { name: 'Sign in with an emailed code' });
  await form.getByLabel('Email').fill('climber@example.com');
  await form.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByText('We emailed a 6-digit code to climber@example.com.')).toBeVisible();
  expect(sends).toBe(1);
  const code = page.getByRole('form', { name: 'Enter your code' }).getByLabel('Code');
  await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(code).toHaveAttribute('inputmode', 'numeric');
  const submit = page.getByRole('form', { name: 'Enter your code' }).getByRole('button', { name: 'Sign in' });
  await code.fill('000000');
  await submit.click();
  await expect(page.getByText('That code didn’t work. Check it or send a new one.')).toBeVisible();
  await code.fill('999999');
  await submit.click();
  await expect(page.getByText('Too many tries. Wait ten minutes.')).toBeVisible();
  await code.fill('123456');
  await submit.click();
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
});

test('signed in with no profile: onboarding opens at the profile step with an empty name', async ({ page }) => {
  await oldShell(page);
  const s = await mockApi(page);
  Object.assign(s, { signedIn: true, name: '', birthYear: null });
  await page.goto('/profile');
  await page.getByRole('link', { name: 'Finish profile' }).click();
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
  await expect(page.getByRole('form', { name: 'Profile' }).getByLabel('Display name')).toHaveValue('');
});

test('PROFILE: sign-in CTA when signed out; name, tier and sign-out when signed in', async ({ page }) => {
  await oldShell(page);
  const s = await mockApi(page);
  await page.goto('/profile');
  await page.getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  Object.assign(s, { signedIn: true, name: 'Moss Back', birthYear: 1994, terms: true });
  await page.goto('/profile');
  await expect(page.getByText('Moss Back')).toBeVisible();
  await expect(page.getByText(/^Level 1 in Base, provisional · /)).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('wall sheet: signed out, LOG stays off and SIGN IN TO LOG goes to onboarding', async ({ page }) => {
  await oldShell(page);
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
  Object.assign(s, { signedIn: true, name: 'Moss Back', terms: true });
  await page.reload();
  await page.getByRole('form', { name: 'Profile' }).getByRole('checkbox').check();
  await page.getByRole('form', { name: 'Profile' }).getByLabel('Birth year').fill(String(new Date().getUTCFullYear() - 17));
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('VEKT is for climbers 18 and up.').waitFor();
  await shot('profile-gate');
  await page.getByRole('form', { name: 'Profile' }).getByLabel('Birth year').fill('1994');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('heading', { name: 'Log your sends' }).waitFor();
  await shot('howto');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'Play every week' }).waitFor();
  await shot('howto-3');
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Sign out' }).waitFor();
  await shot('profile-tab');
});

test('a player who joined before the terms agrees once, then plays', async ({ page }) => {
  const s = await mockApi(page);
  Object.assign(s, { signedIn: true, name: 'Moss Back', birthYear: 1994, terms: false });
  await page.goto('/');
  await expect(page).toHaveURL(/\/agree$/);
  await expect(page.getByRole('heading', { name: 'New terms' })).toBeVisible();
  // Both pages open from the agree screen without being sent back.
  await page.getByRole('link', { name: 'Privacy Policy' }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole('heading', { name: 'What VEKT stores' })).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: 'Agree and continue' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(s.terms).toBe(true);
});

test('the terms and privacy pages open signed out', async ({ page }) => {
  await mockApi(page);
  await page.goto('/terms');
  await expect(page.getByRole('heading', { name: 'No tolerance for abuse' })).toBeVisible();
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: 'Who else handles it' })).toBeVisible();
});

test('another gate wins over the terms: a removed name goes to the name step, a deleted account to Restore', async ({ page }) => {
  const s = await mockApi(page);
  Object.assign(s, { signedIn: true, name: 'Moss Back', birthYear: 1994, terms: false, extra: { nameReset: true } });
  await page.goto('/profile');
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByText('Pick a new name.')).toBeVisible();

  s.extra = { deletedAt: Date.now() };
  await page.goto('/profile');
  await expect(page).toHaveURL(/\/restore$/);
});

test('the agree screen sends a signed-out visitor to sign in', async ({ page }) => {
  await mockApi(page);
  await page.goto('/agree');
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Terms' })).toBeVisible();
});

// Phone layout: the gym comes first as a full-screen step, and the profile step keeps its action on screen.
test.describe('first step picks the gym', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('the first step picks the gym: a full-screen list, no dialog', async ({ page }) => {
    await oldShell(page);
    await page.setViewportSize({ width: 375, height: 667 });
    const s = await mockApi(page);
    Object.assign(s, { signedIn: true, name: 'Moss Back', birthYear: null });
    await page.goto('/onboarding');
    await expect(page.getByRole('button', { name: 'Silver Street', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Memorial City', exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    for (const name of ['Silver Street', 'Memorial City']) {
      const box = await page.getByRole('button', { name, exact: true }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    // The tab bar is covered: whatever sits at its centre is not part of it.
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeAttached();
    const covered = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Main"]')!;
      const r = nav.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !hit || !nav.contains(hit);
    });
    expect(covered).toBe(true);
  });

  test('the gym step has a Close that goes to the map', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await mockApi(page);
    await page.goto('/onboarding');
    const close = page.getByRole('link', { name: 'Close' });
    await expect(close).toBeVisible();
    const box = await close.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await close.click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('at 1280 the profile step keeps Save under the form, not at the screen bottom; a phone pins it', async ({ page }) => {
    const s = await mockApi(page);
    Object.assign(s, { signedIn: true, name: 'Moss Back', birthYear: null });
    await page.addInitScript(() => localStorage.setItem('vekt.gym', 'sst'));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/onboarding');
    const save = page.getByRole('button', { name: 'Save' });
    const field = await page.getByLabel('Birth year').boundingBox();
    const wide = await save.boundingBox();
    expect(wide!.y - (field!.y + field!.height)).toBeLessThan(160);
    await page.setViewportSize({ width: 375, height: 667 });
    const phone = await save.boundingBox();
    expect(phone!.y + phone!.height).toBeGreaterThan(667 - 40);
  });

  test('after the gym, the profile step: content at the top, Save on screen', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const s = await mockApi(page);
    Object.assign(s, { signedIn: true, name: 'Moss Back', birthYear: null });
    await page.goto('/onboarding');
    await page.getByRole('button', { name: 'Silver Street', exact: true }).click();
    const head = await page.getByRole('heading', { name: 'Profile' }).boundingBox();
    expect(head!.y).toBeLessThanOrEqual(120);
    const save = await page.getByRole('button', { name: 'Save' }).boundingBox();
    expect(save!.y + save!.height).toBeLessThanOrEqual(667);
    expect(save!.y).toBeGreaterThanOrEqual(0);
  });

  test('signed out, the gym step still comes before sign-in, outside the step count', async ({ page }) => {
    await oldShell(page);
    await page.setViewportSize({ width: 375, height: 667 });
    await mockApi(page);
    await page.goto('/onboarding');
    await expect(page.getByRole('button', { name: 'Memorial City', exact: true })).toBeVisible();
    await expect(page.getByText(/^Step \d+ of \d+$/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Memorial City', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByText('Step 1 of 5')).toBeVisible();
  });

  test('with a gym already remembered, onboarding starts at the profile step', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const s = await mockApi(page);
    Object.assign(s, { signedIn: true, name: 'Moss Back', birthYear: null });
    await page.addInitScript(() => localStorage.setItem('vekt.gym', 'sst'));
    await page.goto('/onboarding');
    await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Silver Street', exact: true })).toHaveCount(0);
  });
});

test.describe('the gym dialog stays closed once onboarding picked a gym', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const signedIn of [false, true]) {
    test(`after onboarding to the map, signed ${signedIn ? 'in' : 'out'}`, async ({ page }) => {
      await oldShell(page);
      await page.setViewportSize({ width: 375, height: 667 });
      const s = await mockApi(page);
      await page.route('**/api/me/home-gym', (r) => json(r, { ok: true }));
      if (signedIn) Object.assign(s, { signedIn: true, name: 'Moss Back', birthYear: 1994, terms: true });
      await page.goto('/onboarding');
      await page.getByRole('button', { name: 'Silver Street', exact: true }).click();
      if (!signedIn) {
        await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
        // Client-side, so the router stays mounted (a reload would re-read storage and prove nothing).
        await page.evaluate(() => {
          history.pushState({}, '', '/');
          dispatchEvent(new PopStateEvent('popstate'));
        });
      } else {
        await page.getByRole('button', { name: 'Skip to the map' }).click();
      }
      await expect(page).toHaveURL(/\/$/);
      await waitForMapReady(page);
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  }
});

// The map-first switch on: onboarding is sign-in and the profile, then back to where the climber came from.
test.describe('map-first switch on', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('vekt.mapfirst', '1'));
  });

  test('sign in and the profile, then straight back to the sheet in ?next=, with no how-to panels', async ({ page }) => {
    const s = await mockApi(page);
    await page.route('**/api/me/inbox*', (r) => json(r, { items: [], unread: 0 }));
    await page.goto('/onboarding?next=%2Finbox');
    await expect(page.getByText('Step 1 of 2')).toBeVisible();
    const form = page.getByRole('form', { name: 'Preview sign-in' });
    await form.getByLabel('Key').fill('right-key');
    await form.getByLabel('Name').fill('Moss Back');
    await form.getByRole('button', { name: 'Sign in' }).click();
    const profile = page.getByRole('form', { name: 'Profile' });
    await profile.getByLabel('Birth year').fill('1994');
    await profile.getByRole('checkbox').check();
    await profile.getByRole('button', { name: 'Save' }).click();
    await expect(page).toHaveURL(/\/inbox$/);
    await expect(page.locator('[data-sheet="inbox"]')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Log your sends' })).toHaveCount(0);
    expect(s.birthYear).toBe(1994);
    expect(s.terms).toBe(true);
  });

  test('signed in with a profile: onboarding goes to ?next=, or to the map for an address outside the app', async ({ page }) => {
    const s = await mockApi(page);
    Object.assign(s, { signedIn: true, name: 'Moss Back', birthYear: 1994, terms: true });
    await page.goto('/onboarding?next=%2F%2Fevil.example');
    await expect(page).toHaveURL(/localhost:\d+\/$/);
    await page.goto('/onboarding?next=%2Fsettings');
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.locator('[data-sheet="settings"]')).toBeVisible();
  });

  test('the welcome poster: the flick line, and Look at the map first is a glass pill, not an underlined link', async ({ page }) => {
    await mockApi(page);
    await page.goto('/welcome');
    await expect(page.getByText('Log every climb at your gym from the map. Hold a climb, slide, let go.')).toBeVisible();
    const skip = page.locator('[data-welcome-skip]');
    await expect(skip).toHaveCSS('text-decoration-line', 'none');
    expect(await skip.evaluate((el) => el.closest('.vekt-glass-photo') !== null)).toBe(true);
    expect((await skip.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await skip.click();
    await expect(page).toHaveURL(/localhost:\d+\/$/);
  });
});
