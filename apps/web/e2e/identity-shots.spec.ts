import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { board, rows } from './fixtures/league';
import { ME, PROGRESS, mockProfile } from './profile.fixture';

// Identity pass screenshots (map floor halftone, division card) from mocked data, Light and Dark.
// Opt-in: SHOTS=identity-before (or -after) npx playwright test identity-shots --project=mobile --project=desktop
const tag = process.env.SHOTS ?? '';
test.skip(!tag.startsWith('identity'), 'set SHOTS=identity-before|identity-after to write screenshots');

const gymFixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const json = (body: unknown) => ({ contentType: 'application/json', body: JSON.stringify(body) });

async function serve(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('vekt.theme', t), theme);
  await mockProfile(page, ME, { ...PROGRESS, division: { floor: 2, maxFloor: 3, rank: 6, veksThisWeek: 175, promotions: 3, podiums: 2, floorPlayers: 41, totalPlayers: 250 } });
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymFixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill(json({ layers: [], asOf: Date.now() })));
  await page.route('**/api/gyms/sst/league?*', (r) => r.fulfill(json(board())));
  await page.route('**/api/me/inbox?gym=*', (r) => r.fulfill(json({ items: [], unread: 0 })));
  await page.route('**/api/me/sessions', (r) => r.fulfill(json({ sessions: [], weeks: [] })));
  await page.route('**/api/reports/mine', (r) => r.fulfill(json({ items: [] })));
  await page.route('**/api/blocks', (r) => r.fulfill(json({ blocked: [] })));
}

const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
};

async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  const { width } = page.viewportSize()!;
  await page.screenshot({ path: `docs/screenshots/identity/${tag}-${name}-${width}.png` });
}

for (const theme of ['light', 'dark'] as const) {
  test(`map ${theme}`, async ({ page }) => {
    const errors = errorsOf(page);
    await serve(page, theme);
    await page.goto('/');
    await page.locator('[data-map-viewport] [data-fk]').first().waitFor({ state: 'attached' });
    await shot(page, `map-${theme}`);
    // Drag the map: the floor halftone must travel with it.
    const vp = page.locator('[data-map-viewport]');
    const b = (await vp.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 3);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 90, b.y + b.height / 3 + 60, { steps: 12 });
    await page.mouse.up();
    await shot(page, `map-dragged-${theme}`);
    test.info().annotations.push({ type: 'errors', description: JSON.stringify(errors) });
  });

  test(`you ${theme}`, async ({ page }) => {
    const errors = errorsOf(page);
    await serve(page, theme);
    await page.goto('/profile');
    await page.locator('[data-division-card]').waitFor();
    await page.locator('[data-division-card]').scrollIntoViewIfNeeded();
    await shot(page, `you-${theme}`);
    test.info().annotations.push({ type: 'errors', description: JSON.stringify(errors) });
  });

  test(`divisions ${theme}`, async ({ page }) => {
    const errors = errorsOf(page);
    await serve(page, theme);
    await page.route('**/api/gyms/sst/league?*', (r) => r.fulfill(json(board({ rows: rows(12, 6), me: { floor: 2, maxFloor: 3, rank: 6 } }))));
    await page.goto('/stack');
    await page.locator('[data-divisions-open]').waitFor();
    await shot(page, `divisions-${theme}`);
    test.info().annotations.push({ type: 'errors', description: JSON.stringify(errors) });
  });
}

// Every division's card, both themes: each material carries its own ink.
for (const theme of ['light', 'dark'] as const) {
  test(`all nine cards ${theme}`, async ({ page }) => {
    test.skip(page.viewportSize()!.width > 640, 'phone width');
    for (let floor = 0; floor < 9; floor++) {
      await serve(page, theme);
      await mockProfile(page, ME, { ...PROGRESS, division: { floor, maxFloor: Math.min(8, floor + 1), rank: 6, veksThisWeek: 175, promotions: 3, podiums: 2, floorPlayers: 41, totalPlayers: 250 } });
      await page.route('**/api/gyms/sst/league?*', (r) => r.fulfill(json(board({ floor, up: floor < 8 ? 4 : 0 }))));
      await page.goto('/profile');
      const card = page.locator('[data-division-card]');
      await card.waitFor();
      await page.waitForTimeout(300);
      await card.screenshot({ path: `docs/screenshots/identity/${tag}-card-${floor}-${theme}.png` });
    }
  });
}

// Divisions: the board, the all-divisions sheet, and (desktop) the stack beside it, on a few floors.
for (const theme of ['light', 'dark'] as const) {
  test(`ladder ${theme}`, async ({ page }) => {
    const errors = errorsOf(page);
    await serve(page, theme);
    await page.route('**/api/gyms/sst/league?*', (r) => {
      const f = new URL(r.request().url()).searchParams.get('floor');
      const floor = f == null ? 4 : Number(f);
      return r.fulfill(json(board({ floor, rows: rows(12, floor === 4 ? 6 : null), me: { floor: 4, maxFloor: 5, rank: 6 }, tierCounts: [41, 36, 30, 24, 18, 12, 7, 4, 1] })));
    });
    await page.goto('/stack');
    await page.locator('[data-divisions-open]').waitFor();
    await page.locator('[data-board] [data-row]').first().waitFor();
    await shot(page, `ladder-board-${theme}`);
    const wide = page.viewportSize()!.width >= 1024;
    if (wide) {
      await page.locator('[data-map-layer] [data-map]').waitFor({ state: 'attached' });
      await page.waitForTimeout(900);
      await shot(page, `ladder-open-${theme}`);
      await page.locator('[data-plane="7"]').click();
      await page.waitForTimeout(1100);
      await shot(page, `ladder-terranova-${theme}`);
    } else {
      await page.locator('[data-divisions-open]').click();
      await page.locator('[data-divisions-sheet]').waitFor();
      await shot(page, `ladder-open-${theme}`);
      await page.locator('[data-division-row="7"]').click();
      await page.getByRole('heading', { name: 'Terranova League', exact: true }).waitFor();
      await shot(page, `ladder-terranova-${theme}`);
    }
    expect(errors).toEqual([]);
  });
}
