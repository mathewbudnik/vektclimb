import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ME, mockProfile } from './profile.fixture';

// K24: Settings > Your data > Import past climbs (CSV), and "Logged before VEKT" on You. All data is mocked.

const TEMPLATE = resolve(process.cwd(), 'apps/web/public/vekt-logbook-template.csv');
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const PREVIEW = { toAdd: 3, alreadyImported: 0, errorCount: 0, errors: [], sample: [{ day: '2024-03-15', grade: 'V4', flash: true, stars: 4, note: 'Crimpy arete' }] };
const AT = new Date(2026, 11, 12, 12).getTime();

const choose = (page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) => page.locator('input[type=file]').setInputFiles(file);

test('the template previews, then adds 3 climbs', async ({ page }) => {
  await mockProfile(page, ME);
  let imports: { id: string; at: number; added: number }[] = [];
  let bodies: string[] = [];
  await page.route('**/api/me/imports/preview', (r) => {
    bodies.push(`${r.request().headers()['content-type']}|${r.request().postData()?.split('\n')[0]}`);
    return r.fulfill(json(PREVIEW));
  });
  await page.route('**/api/me/imports', (r) => {
    if (r.request().method() === 'POST') {
      imports = [{ id: 'i1', at: AT, added: 3 }];
      return r.fulfill(json({ id: 'i1', added: 3, skipped: 0 }));
    }
    return r.fulfill(json({ imports }));
  });
  await page.goto('/settings');
  const button = page.getByRole('button', { name: 'Import past climbs (CSV)' });
  expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole('link', { name: 'Download the template' })).toHaveAttribute('href', '/vekt-logbook-template.csv');
  await choose(page, TEMPLATE);
  await expect(page.getByText('3 climbs to add')).toBeVisible();
  expect(bodies).toEqual(['text/csv|date,grade,result,stars,note']);
  const add = page.getByRole('button', { name: 'Add 3 climbs' });
  expect((await add.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await add.click();
  await expect(page.getByText('Added 3 climbs.')).toBeVisible();
  await expect(page.locator('[data-import-row]')).toHaveText(/12 Dec 2026 · 3 climbs/);
});

test('a preview with problems lists them and offers no Add button', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/imports', (r) => r.fulfill(json({ imports: [] })));
  await page.route('**/api/me/imports/preview', (r) =>
    r.fulfill(
      json({
        toAdd: 10, alreadyImported: 0, errorCount: 2, sample: [],
        errors: [
          { line: 14, column: 'grade', message: 'Use V grades, V0 to V17' },
          { line: 20, column: 'date', message: 'Write dates as 2024-03-15' },
        ],
      }),
    ),
  );
  await page.goto('/settings');
  await choose(page, TEMPLATE);
  await expect(page.getByText('10 climbs to add · 2 rows with problems')).toBeVisible();
  await expect(page.getByText('Line 14: Use V grades, V0 to V17')).toBeVisible();
  await expect(page.getByText('Line 20: Write dates as 2024-03-15')).toBeVisible();
  await expect(page.getByText('Fix these rows and choose the file again.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Add / })).toHaveCount(0);
});

test('a 300 KB file is refused before anything is sent', async ({ page }) => {
  await mockProfile(page, ME);
  let sent = 0;
  await page.route('**/api/me/imports', (r) => (r.request().method() === 'GET' ? r.fulfill(json({ imports: [] })) : (sent++, r.fulfill(json({ error: 'x' }, 500)))));
  await page.route('**/api/me/imports/preview', (r) => (sent++, r.fulfill(json({ error: 'x' }, 500))));
  await page.goto('/settings');
  await choose(page, { name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.alloc(300 * 1024, 'a') });
  await expect(page.getByText('That file is over 256 KB.')).toBeVisible();
  expect(sent).toBe(0);
});

test('a 429 on commit shows the hourly limit', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/imports/preview', (r) => r.fulfill(json(PREVIEW)));
  await page.route('**/api/me/imports', (r) => (r.request().method() === 'POST' ? r.fulfill(json({ error: 'rate_limited' }, 429)) : r.fulfill(json({ imports: [] }))));
  await page.goto('/settings');
  await choose(page, TEMPLATE);
  await page.getByRole('button', { name: 'Add 3 climbs' }).click();
  await expect(page.getByText('Too many imports this hour. Try again later.')).toBeVisible();
});

test('a K13 export header is refused with the server message', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/imports', (r) => r.fulfill(json({ imports: [] })));
  await page.route('**/api/me/imports/preview', (r) => r.fulfill(json({ error: 'bad_header', line: 1, message: 'Column gym isn’t in the template' }, 422)));
  await page.goto('/settings');
  await choose(page, TEMPLATE);
  await expect(page.getByText('Column gym isn’t in the template')).toBeVisible();
});

test('Remove asks first, then deletes the import and its row goes', async ({ page }) => {
  await mockProfile(page, ME);
  let imports = [{ id: 'i1', at: AT, added: 212 }];
  const deletes: string[] = [];
  await page.route('**/api/me/imports', (r) => r.fulfill(json({ imports })));
  await page.route('**/api/me/imports/i1', (r) => {
    deletes.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`);
    imports = [];
    return r.fulfill(json({ removed: 212 }));
  });
  await page.goto('/settings');
  const row = page.locator('[data-import-row]');
  await expect(row).toContainText('12 Dec 2026 · 212 climbs');
  await row.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Remove these 212 climbs from your pyramid?')).toBeVisible();
  expect(deletes).toEqual([]);
  await page.getByRole('button', { name: 'Keep' }).click();
  await expect(page.getByText('Remove these 212 climbs from your pyramid?')).toHaveCount(0);
  await row.getByRole('button', { name: 'Remove' }).click();
  const confirm = page.getByRole('button', { name: 'Remove', exact: true }).last();
  expect((await confirm.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await confirm.click();
  await expect(page.locator('[data-import-row]')).toHaveCount(0);
  expect(deletes).toEqual(['DELETE /api/me/imports/i1']);
});

test('You lists imported days under "Logged before VEKT", with no links', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) =>
    r.fulfill(
      json({
        sessions: [],
        weeks: [],
        imported: [
          { day: '2024-03-22', sends: 1, flashes: 0, hardest: 'V3', climbs: [{ id: 'x1', grade: 'V3', flash: false, stars: null, note: null }] },
          {
            day: '2024-03-15', sends: 2, flashes: 1, hardest: 'V5',
            climbs: [
              { id: 'x2', grade: 'V4', flash: true, stars: 4, note: '=1+1' },
              { id: 'x3', grade: 'V5', flash: false, stars: null, note: null },
            ],
          },
        ],
        importedMoreDays: 3,
      }),
    ),
  );
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Logged before VEKT' })).toBeVisible();
  const days = page.locator('[data-imported-day]');
  await expect(days).toHaveCount(2);
  await expect(days.nth(1)).toContainText('2 climbs, 1 flash, hardest V5');
  await expect(days.locator('a')).toHaveCount(0);
  await days.nth(1).getByText('2 climbs, 1 flash, hardest V5').click();
  await expect(days.nth(1)).toContainText('V4 · Flash · ★4 · =1+1');
  await expect(page.getByText('And 3 earlier days.')).toBeVisible();
});
