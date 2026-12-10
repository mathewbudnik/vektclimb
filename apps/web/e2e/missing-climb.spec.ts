import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { mockFeed } from './crew.fixture';
import { ME, mockProfile } from './profile.fixture';
import { waitForMapReady } from './ready';

// Report a missing climb (K23) against a mocked API: the link at the end of the wall sheet and on the climb page,
// the sheet's note and Send, a refused note, a lost connection, signed out, and the admin queue's item.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const arch = gym.walls.find((w) => w.name === 'Arch') ?? gym.walls[0]!;
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const T = Date.now();
const NOTE = 'Orange V4 left of the arete';
const TITLE = 'Report a missing climb';

const climbPage = {
  id: 'c1', gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', gradeNumeric: 4, kind: 'boulder', holdColor: '#f5d90a', holdColor2: null,
  setDate: T - 864e5, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 0, recentSenders: [], youSent: false, youProject: false, live: true, rating: null,
};

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
  return errors;
};

type Opts = { me?: typeof ME | null; post?: (r: Route) => Promise<void> | void };

async function serve(page: Page, bodies: unknown[], { me = ME, post }: Opts = {}) {
  await mockFeed(page);
  await mockProfile(page, me);
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/climbs/c1', (r) => json(r, climbPage));
  await page.route('**/api/missing-climbs', async (r) => {
    bodies.push(r.request().postDataJSON());
    if (post) return post(r);
    return json(r, { ok: true }, 201);
  });
}

async function openArch(page: Page) {
  await page.goto('/');
  await waitForMapReady(page);
  await page.locator(`[data-layer="base"] [data-wall-id="${arch.id}"]`).focus();
  await page.keyboard.press('Enter');
}

test('wall sheet: the link at the end opens the sheet, a note is sent with the wall id, and the thanks line shows', async ({ page }) => {
  const errors = collectErrors(page);
  const bodies: unknown[] = [];
  await serve(page, bodies);
  await openArch(page);
  await page.locator('[data-missing-climb]').click();
  const sheet = page.getByRole('dialog', { name: TITLE });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('textbox').fill(NOTE);
  await sheet.getByRole('button', { name: 'Send' }).click();
  await expect(sheet.getByText('Thanks. Sent to the gym team.')).toBeVisible();
  expect(bodies).toEqual([{ gym: 'sst', wallId: arch.id, note: NOTE }]);
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('dialog', { name: TITLE })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('climb page: the same link sends the climb\'s wall id, with no note key when the field is blank', async ({ page }) => {
  const errors = collectErrors(page);
  const bodies: unknown[] = [];
  await serve(page, bodies);
  await page.goto('/climb/c1');
  await page.locator('[data-missing-climb]').click();
  const sheet = page.getByRole('dialog', { name: TITLE });
  await sheet.getByRole('button', { name: 'Send' }).click();
  await expect(sheet.getByText('Thanks. Sent to the gym team.')).toBeVisible();
  expect(bodies).toEqual([{ gym: 'sst', wallId: 'w1' }]);
  expect(errors).toEqual([]);
});

test('a refused note shows its line and keeps the note', async ({ page }) => {
  const bodies: unknown[] = [];
  await serve(page, bodies, { post: (r) => json(r, { error: 'note_not_allowed' }, 400) });
  await page.goto('/climb/c1');
  await page.locator('[data-missing-climb]').click();
  const sheet = page.getByRole('dialog', { name: TITLE });
  await sheet.getByRole('textbox').fill(NOTE);
  await sheet.getByRole('button', { name: 'Send' }).click();
  await expect(sheet.getByRole('alert')).toHaveText("That note has words that aren't allowed. Change them and try again.");
  await expect(sheet.getByRole('textbox')).toHaveValue(NOTE);
});

test('a lost connection shows the connection line and keeps the note', async ({ page }) => {
  const bodies: unknown[] = [];
  await serve(page, bodies, { post: (r) => r.abort() });
  await page.goto('/climb/c1');
  await page.locator('[data-missing-climb]').click();
  const sheet = page.getByRole('dialog', { name: TITLE });
  await sheet.getByRole('textbox').fill(NOTE);
  await sheet.getByRole('button', { name: 'Send' }).click();
  await expect(sheet.getByRole('alert')).toHaveText("Couldn't send. Check your connection and try again.");
  await expect(sheet.getByRole('textbox')).toHaveValue(NOTE);
});

test('signed out: no link on the wall sheet or the climb page', async ({ page }) => {
  await serve(page, [], { me: null });
  await openArch(page);
  await expect(page.getByRole('dialog').first()).toBeVisible();
  await expect(page.locator('[data-missing-climb]')).toHaveCount(0);
  await page.goto('/climb/c1');
  await expect(page.getByText('Comp Wall 15').first()).toBeVisible();
  await expect(page.locator('[data-missing-climb]')).toHaveCount(0);
});

test('admin queue: a Missing climb item shows its wall, gym, reason and note, with only Seen', async ({ page }) => {
  const errors = collectErrors(page);
  await mockFeed(page);
  await mockProfile(page, ME);
  await page.route('**/api/admin/reports', (r) =>
    json(r, { items: [{ targetType: 'missing_climb', targetId: 'w1', label: 'The Arch, SST', held: false, reports: [{ reason: 'missing_climb', note: NOTE, at: T }] }] }),
  );
  await page.goto('/admin/reports');
  const card = page.locator('li', { hasText: 'The Arch, SST' }).first();
  await expect(card).toContainText('Missing climb');
  await expect(card).toContainText('Not in the app');
  await expect(card).toContainText(NOTE);
  await expect(card.getByRole('button')).toHaveText(['Seen']);
  expect(errors).toEqual([]);
});
