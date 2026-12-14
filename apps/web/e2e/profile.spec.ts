import { expect, test } from '@playwright/test';
import { ME, NO_DNA, PROGRESS, WITH_RIGHTS, ZERO_PROFILE, mockGameOn, mockProfile } from './profile.fixture';

// PROFILE: level and XP, the Climber DNA (signed in) or the Mastery Helix scaffold (signed out), titles, banners, FA names, history. All data is mocked.

test.beforeEach(async ({ page }) => {
  await mockGameOn(page);
});

test('signed in: level, XP, titles, Climber DNA, history with recap links', async ({ page }) => {
  await mockProfile(page, ME);
  await page.goto('/profile');
  await expect(page.locator('[data-level]')).toHaveText('Level 7 in Core · 480 XP to level 8');
  await expect(page.locator('[data-xp]')).toHaveText('480 XP');
  await expect(page.locator('[data-titles]')).toHaveText('Slab II, Crimp I, Overhang II');
  await expect(page.locator('[data-dna-style]')).toHaveText('Undertow');
  await expect(page.locator('[data-dna-top]')).toHaveText('Overhang V5Crimp V4Heel hook V4');
  await expect(page.locator('[data-mastery-helix]')).toHaveCount(0);
  await expect(page.locator('[data-recap-link]')).toHaveCount(2);
  await expect(page.locator('[data-recap-link]').first()).toHaveAttribute('href', '/api/recap/s3');
  await expect(page.getByText('Sunday Drive')).toBeVisible();
});

test.describe('motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('reduced motion leaves no animations running', async ({ page }) => {
    await mockProfile(page, ME);
    await page.goto('/profile');
    await expect(page.locator('[data-climber-dna]')).toBeVisible();
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});

test('zero style points: no DNA yet, level 1, and a title sentence', async ({ page }) => {
  await mockProfile(page, ME, ZERO_PROFILE, NO_DNA);
  await page.goto('/profile');
  await expect(page.locator('[data-dna-style]')).toHaveText('No DNA yet');
  await expect(page.locator('[data-dna-note]')).toHaveText('Check in and send one climb to start your DNA.');
  await expect(page.locator('[data-level]')).toHaveText('Level 1 in Core · 100 XP to level 2');
  await expect(page.locator('[data-titles]')).toHaveText('No style titles yet. Slab I comes at 10 sends.');
});

test('signed out: sign in, with an example climber\'s DNA and never the old helix', async ({ page }) => {
  await mockProfile(page, null);
  await page.goto('/profile');
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('[data-climber-dna]')).toBeVisible();
  await expect(page.locator('[data-dna-example]')).toHaveText('An example climber.');
  await expect(page.locator('[data-mastery-helix]')).toHaveCount(0);
});

test('signed out on desktop: the intro sits at the top, level with the DNA heading', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockProfile(page, null);
  await page.goto('/profile');
  const intro = await page.getByText('Your Climber DNA grows').boundingBox();
  const heading = await page.getByRole('heading', { name: 'Climber DNA' }).boundingBox();
  expect(intro && heading && Math.abs(intro.y - heading.y)).toBeLessThanOrEqual(16);
});

test('a server error shows retry, never Sign in, and retry recovers', async ({ page }) => {
  let fail = true;
  await page.route('**/api/me?gym=*', (r) =>
    fail ? r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : r.fulfill({ contentType: 'application/json', body: JSON.stringify(ME) }),
  );
  await page.route('**/api/me/profile', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(PROGRESS) }));
  await page.goto('/profile');
  await expect(page.locator('[data-retry]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
  fail = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('[data-level]')).toHaveText('Level 7 in Core · 480 XP to level 8');
});

test('profile 500 while signed in: retry, not Sign in', async ({ page }) => {
  await mockProfile(page, ME, 500);
  await page.goto('/profile');
  await expect(page.locator('[data-retry]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
});

test('Name it: lists FA rights, shows the filter rejection without naming a word, then saves', async ({ page }) => {
  await mockProfile(page, ME, WITH_RIGHTS);
  const posted: unknown[] = [];
  await page.route('**/api/fa-name', async (r) => {
    const body = r.request().postDataJSON() as { name: string };
    posted.push(body);
    if (body.name.toLowerCase().includes('bad')) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"name_not_allowed"}' });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ climbId: 'f1', name: body.name }) });
  });
  await page.goto('/profile');
  await expect(page.locator('[data-fa-right]')).toHaveCount(2);
  const form = page.getByRole('form', { name: 'Name Zone 7 V4' });
  await form.getByLabel('Name for Zone 7 V4').fill('bad name');
  await form.getByRole('button', { name: 'Name it' }).click();
  const err = form.locator('[data-name-error]');
  await expect(err).toContainText('not allowed');
  await expect(err).not.toContainText(/bad/i);
  await form.getByLabel('Name for Zone 7 V4').fill('Low Tide');
  await form.getByRole('button', { name: 'Name it' }).click();
  await expect.poll(() => posted.length).toBe(2);
  expect(posted[1]).toEqual({ climbId: 'f1', name: 'Low Tide' });
});

test('You tab shows the grade badge and hardest send', async ({ page }) => {
  await mockProfile(page, { ...ME, grade: { consistent: 6, hardest: 7 } });
  await page.goto('/profile');
  await expect(page.locator('[data-grade-badge]')).toHaveText('V6');
  await expect(page.locator('[data-grade-hardest]')).toHaveText('V7');
});

test('You tab shows New before four sends', async ({ page }) => {
  await mockProfile(page, { ...ME, grade: { consistent: null, hardest: 4 } });
  await page.goto('/profile');
  await expect(page.locator('[data-grade-badge]')).toHaveText('New');
  await expect(page.locator('[data-grade-hardest]')).toHaveText('V4');
});

test('ink picker saves', async ({ page }) => {
  await mockProfile(page, { ...ME, ink: null } as typeof ME);
  const posts: unknown[] = [];
  await page.route('**/api/me/ink', (r) => {
    posts.push(r.request().postDataJSON());
    return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
  });
  await page.goto('/profile');
  const group = page.getByRole('radiogroup', { name: 'Your ink' });
  await expect(group.getByRole('radio')).toHaveCount(8);
  await expect(group.getByRole('radio', { checked: true })).toHaveCount(1);
  await expect(group.getByRole('radio', { name: 'Sunflower' })).toHaveAttribute('aria-checked', 'false');
  await group.getByRole('radio', { name: 'Sunflower' }).click();
  await expect(group.getByRole('radio', { name: 'Sunflower' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => posts).toEqual([{ ink: 'sunflower' }]);
  await expect(page.getByText('You always see yourself in indigo.')).toBeVisible();
});

test('ink picker rolls back on error', async ({ page }) => {
  await mockProfile(page, { ...ME, ink: 'teal' } as typeof ME);
  await page.route('**/api/me/ink', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
  await page.goto('/profile');
  const group = page.getByRole('radiogroup', { name: 'Your ink' });
  await expect(group.getByRole('radio', { name: 'Teal' })).toHaveAttribute('aria-checked', 'true');
  await group.getByRole('radio', { name: 'Sunflower' }).click();
  await expect(page.getByRole('alert').filter({ hasText: "Couldn't save. Try again." })).toBeVisible();
  await expect(group.getByRole('radio', { name: 'Teal' })).toHaveAttribute('aria-checked', 'true');
  await expect(group.getByRole('radio', { name: 'Sunflower' })).toHaveAttribute('aria-checked', 'false');
});

test('ink picker: a stale failed save does not undo a newer pick', async ({ page }) => {
  await mockProfile(page, { ...ME, ink: 'teal' } as typeof ME);
  let calls = 0;
  await page.route('**/api/me/ink', async (r) => {
    if (++calls === 1) {
      await new Promise((res) => setTimeout(res, 600));
      return r.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
    }
    return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
  });
  await page.goto('/profile');
  const group = page.getByRole('radiogroup', { name: 'Your ink' });
  await group.getByRole('radio', { name: 'Sunflower' }).click();
  await group.getByRole('radio', { name: 'Green' }).click();
  await expect.poll(() => calls).toBe(2);
  await page.waitForTimeout(900);
  await expect(group.getByRole('radio', { name: 'Green' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('alert').filter({ hasText: "Couldn't save" })).toHaveCount(0);
});
