import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForMapReady } from './ready';

// Delete account and Restore against a mocked API: a tiny in-test session the calls mutate.
const gym = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const json = (r: Route, body: unknown, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

type Mock = { signedIn: boolean; deletedAt: number | null; posts: string[] };

async function mockApi(page: Page) {
  const s: Mock = { signedIn: true, deletedAt: null, posts: [] };
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gym }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: 1 }));
  await page.route('**/api/auth/providers', (r) => json(r, { google: false, magicLink: false, preview: true }));
  await page.route('**/api/me?gym=*', (r) =>
    s.signedIn
      ? json(r, {
          id: 'u1',
          displayName: 'Moss Back',
          birthYear: 1990,
          profileComplete: true, termsAccepted: true,
          tier: { tier: 'BASE', provisional: true },
          kaya: { linked: false },
          crewId: null,
          showName: true,
          deletedAt: s.deletedAt,
          grade: { consistent: null, hardest: null },
        })
      : json(r, { error: 'unauthorized' }, 401),
  );
  await page.route('**/api/me/delete', (r) => {
    s.posts.push('delete');
    s.deletedAt = Date.now();
    s.signedIn = false; // the server drops every session
    return json(r, { ok: true });
  });
  await page.route('**/api/me/restore', (r) => {
    s.posts.push('restore');
    s.deletedAt = null;
    return json(r, { ok: true });
  });
  await page.route('**/api/auth/sign-out', (r) => {
    s.posts.push('sign-out');
    s.signedIn = false;
    return json(r, { success: true });
  });
  return s;
}

test('Settings → Delete account → Delete my account lands signed out', async ({ page }) => {
  const s = await mockApi(page);
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Delete account' }).click();

  await expect(page).toHaveURL(/\/settings\/delete$/);
  await expect(page.getByRole('heading', { name: 'Delete account' })).toBeVisible();
  for (const item of ['Your name', 'Your sends', 'Your crew membership', 'Your reactions', 'Your recap cards']) {
    await expect(page.getByRole('listitem').filter({ hasText: item })).toBeVisible();
  }
  await expect(page.getByText('You have 30 days to change your mind by signing back in.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export first' })).toBeVisible();

  // One question first (D16): Cancel keeps the account, Delete goes on.
  const question = page.getByRole('alertdialog', { name: 'Delete your account? You can restore it within 30 days.' });
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toHaveCount(0);
  expect(s.posts).toEqual([]);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await question.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(s.posts).toEqual(['delete']);
  await page.goto('/profile');
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('signing back in with deletedAt set → Restore → the map', async ({ page }) => {
  const s = await mockApi(page);
  s.deletedAt = Date.now();
  await page.goto('/profile');

  await expect(page).toHaveURL(/\/restore$/);
  await expect(page.getByRole('heading', { name: 'Restore your account?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Keep it deleted' })).toBeVisible();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();

  await expect(page).toHaveURL(/\/$/);
  await waitForMapReady(page);
  expect(s.posts).toEqual(['restore']);
});

test('Keep it deleted signs out', async ({ page }) => {
  const s = await mockApi(page);
  s.deletedAt = Date.now();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Restore your account?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep it deleted' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(s.posts).toEqual(['sign-out']);
  expect(s.signedIn).toBe(false);
  await expect(page.getByRole('heading', { name: 'Restore your account?' })).toHaveCount(0);
});
