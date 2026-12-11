import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { ME, mockProfile } from './profile.fixture';

// Settings: rename, download everything. All data is mocked.

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

test('opens from You, renames, shows Saved', async ({ page }) => {
  await mockProfile(page, ME);
  let sent: unknown = null;
  await page.route('**/api/me/profile', (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    sent = r.request().postDataJSON();
    return r.fulfill(json({ ok: true }));
  });
  await page.goto('/profile');
  await page.getByRole('link', { name: 'Settings' }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/settings$/);
  const field = page.getByLabel('Display name').last();
  await expect(field).toHaveValue('Mat');
  await field.fill('Mat B');
  await page.getByRole('form', { name: 'Display name' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('[data-name-status]')).toHaveText('Saved');
  expect(sent).toEqual({ displayName: 'Mat B', birthYear: 1990 });
  expect((await page.getByRole('form', { name: 'Display name' }).getByRole('button', { name: 'Save' }).boundingBox())?.height).toBeGreaterThanOrEqual(44);
});

test('a server error shows inline', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/profile', (r) => (r.request().method() === 'POST' ? r.fulfill(json({ error: 'invalid', field: 'displayName' }, 400)) : r.fallback()));
  await page.goto('/settings');
  await page.getByLabel('Display name').last().fill('Bad name');
  await page.getByRole('form', { name: 'Display name' }).getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('[data-name-status]')).toContainText('2–24 characters');
});

test('download triggers a file', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/export', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-disposition': 'attachment; filename="vekt-export-2026-11-26.json"' }, body: '{"ascents":[]}' }),
  );
  await page.goto('/settings');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download my data' }).click()]);
  expect(dl.suggestedFilename()).toBe('vekt-export-2026-11-26.json');
});

test('CSV download triggers a file with a BOM and a header', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/export/ascents.csv', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'text/csv; charset=utf-8',
      headers: { 'content-disposition': 'attachment; filename="vekt-ascents-2026-11-26.csv"' },
      body: '\uFEFFdate,gym,wall,grade,result,notes\r\n2026-11-25,SST,W1,V4,send,\r\n2026-11-24,SST,W2,V3,flash,ok\r\n',
    }),
  );
  await page.goto('/settings');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download my climbs (CSV)' }).click()]);
  expect(dl.suggestedFilename()).toBe('vekt-ascents-2026-11-26.csv');
  const text = readFileSync((await dl.path())!, 'utf8');
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text.trim().split(/\r?\n/)).toHaveLength(3);
});

test('CSV download shows the hourly limit inline', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/export/ascents.csv', (r) => r.fulfill(json({ error: 'rate_limited' }, 429)));
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Download my climbs (CSV)' }).click();
  await expect(page.getByText('Too many downloads this hour. Try again later.')).toBeVisible();
});

test.describe('Height and reach', () => {
  const status = (page: import('@playwright/test').Page) => page.locator('[data-body-status]');
  const form = (page: import('@playwright/test').Page) => page.getByRole('form', { name: 'Height and reach' });

  test('feet are refused with a plain line and nothing is sent', async ({ page }) => {
    await mockProfile(page, ME);
    let puts = 0;
    await page.route('**/api/me/body', (r) => {
      puts += 1;
      return r.fulfill(json({ heightCm: null, reachCm: null }));
    });
    await page.goto('/settings');
    await form(page).getByLabel('Height').fill('6');
    await form(page).getByRole('button', { name: 'Save' }).click();
    await expect(status(page)).toHaveText('Height is in centimetres, 100 to 250.');
    expect(puts).toBe(0);
  });

  test('saves whole centimetres, and a blank pair clears', async ({ page }) => {
    await mockProfile(page, ME);
    const sent: unknown[] = [];
    await page.route('**/api/me/body', (r) => {
      const b = r.request().postDataJSON();
      sent.push(b);
      return r.fulfill(json(b));
    });
    await page.goto('/settings');
    await form(page).getByLabel('Height').fill('178');
    await form(page).getByLabel('Reach (arm span)').fill('183');
    await form(page).getByRole('button', { name: 'Save' }).click();
    await expect(status(page)).toHaveText('Saved');
    await form(page).getByLabel('Height').fill('');
    await form(page).getByLabel('Reach (arm span)').fill('');
    await form(page).getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent).toEqual([
      { heightCm: 178, reachCm: 183 },
      { heightCm: null, reachCm: null },
    ]);
  });
});

test('signed out shows a sign-in link', async ({ page }) => {
  await mockProfile(page, null);
  await page.goto('/settings');
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('the header bar is 56 px on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockProfile(page, ME);
  await page.route('**/api/me/inbox?gym=*', (r) => r.fulfill(json({ unread: 0, items: [] })));
  for (const path of ['/settings', '/inbox']) {
    await page.goto(path);
    const bar = page.locator('header', { has: page.locator('h1') }).first();
    await expect(bar).toBeVisible();
    expect(Math.abs((await bar.boundingBox())!.height - 56)).toBeLessThanOrEqual(1);
  }
});

test.describe('Appearance', () => {
  const group = (page: import('@playwright/test').Page) => page.getByRole('radiogroup', { name: 'Appearance' });

  test('picks Dark and it sticks', async ({ page }) => {
    await mockProfile(page, ME);
    await page.goto('/settings');
    await expect(group(page).getByRole('radio')).toHaveText(['System', 'Light', 'Dark']);
    await expect(group(page).getByRole('radio', { name: 'System' })).toBeChecked();
    await expect(page.getByText('System follows your phone.')).toBeVisible();
    await group(page).getByRole('radio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(group(page).getByRole('radio', { name: 'Dark' })).toBeChecked();
  });

  test('controls are 44 px', async ({ page }) => {
    await mockProfile(page, ME);
    await page.goto('/settings');
    await expect(group(page).getByRole('radio')).toHaveCount(3);
    for (const radio of await group(page).getByRole('radio').all()) {
      expect((await radio.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
  });

  test('works when storage is blocked', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new Error('blocked');
      };
    });
    await mockProfile(page, ME);
    await page.goto('/settings');
    await group(page).getByRole('radio', { name: 'Light' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(errors).toEqual([]);
  });

  test('arrow keys move the choice', async ({ page }) => {
    await mockProfile(page, ME);
    await page.goto('/settings');
    await group(page).getByRole('radio', { name: 'System' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(group(page).getByRole('radio', { name: 'Light' })).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });
});
