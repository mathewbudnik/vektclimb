import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { waitForMapReady } from './ready';

// The map-first layers menu (behind ?mapfirst=1): rows per sign-in state, Thermal (the popularity layer) fetched only once it is on, one layer at a time.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const ids = gym.climbs.filter((c) => c.gradeNumeric !== null).slice(0, 40).map((c) => c.id);
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const ME = { id: 'u1', displayName: 'Moss Back', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };

async function serve(page: Page, signedIn: boolean) {
  const hits: string[] = [];
  page.on('request', (r) => /\/api\/(gyms\/sst\/(popularity|friends-tonight)|me\/projects)/.test(r.url()) && hits.push(new URL(r.url()).pathname));
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/me?gym=*', (r) => (signedIn ? json(r, ME) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: ids.slice(0, 5), flashedIds: ids.slice(0, 2) }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.route('**/api/gyms/sst/popularity', (r) => json(r, { since: new Date().toISOString(), climbs: Object.fromEntries(ids.map((id, i) => [id, i + 1])) }));
  await page.route('**/api/gyms/sst/friends-tonight', (r) => json(r, { climbs: { [ids[6]!]: 1 }, sends: 1, climbers: 1 }));
  await page.route('**/api/me/projects', (r) => json(r, { open: [], sent: [], tries: 0 }));
  return hits;
}
const open = async (page: Page, url = '/?mapfirst=1') => {
  await page.goto(url);
  await waitForMapReady(page);
};
const menu = (page: Page) => page.locator('[data-layers-menu]');
const rows = (page: Page) => page.locator('[data-layers-menu] [data-menu-row]');

test('switch off: no layers pill and no menu', async ({ page }) => {
  await serve(page, true);
  await open(page, '/?mapfirst=0');
  await expect(page.locator('[data-control="layers"]')).toHaveCount(0);
  await expect(menu(page)).toHaveCount(0);
});

test('signed in: four rows in order, with details; no "All layers"', async ({ page }) => {
  await serve(page, true);
  await open(page);
  await page.locator('[data-control="layers"]').click();
  await expect(menu(page)).toBeVisible();
  await expect(rows(page)).toHaveCount(4);
  await expect(rows(page)).toHaveText([/Thermal/, /Friends tonight\s*1 send/, /Mine\s*5/, /Projects\s*0/]);
  await expect(page.getByText('All layers')).toHaveCount(0);
});

test('signed out: Thermal only', async ({ page }) => {
  await serve(page, false);
  await open(page);
  await page.locator('[data-control="layers"]').click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('Thermal');
});

test('Thermal: no request until it is turned on, then exactly one; one layer at a time; the pill names it', async ({ page }) => {
  const hits = await serve(page, true);
  await open(page);
  const pop = () => hits.filter((h) => h.endsWith('/popularity')).length;
  await page.locator('[data-control="layers"]').click();
  await expect(menu(page)).toBeVisible();
  expect(pop()).toBe(0);
  await rows(page).filter({ hasText: 'Thermal' }).click();
  await expect(menu(page)).toHaveCount(0);
  await expect(page.locator('[data-control="layers"]')).toHaveAttribute('data-layer-on', 'popularity');
  await expect(page.locator('[data-heat-canvas]')).toBeAttached();
  await expect.poll(pop).toBe(1);
  // Another layer replaces it; back to it is not a second request (cached).
  await page.locator('[data-control="layers"]').click();
  await rows(page).filter({ hasText: 'Mine' }).click();
  await expect(page.locator('[data-control="layers"]')).toHaveAttribute('data-layer-on', 'mine');
  await page.locator('[data-control="layers"]').click();
  await expect(rows(page).filter({ hasText: 'Mine' })).toHaveAttribute('aria-checked', 'true');
  await expect(rows(page).filter({ hasText: 'Thermal' })).toHaveAttribute('aria-checked', 'false');
  // Tapping the active row turns it off.
  await rows(page).filter({ hasText: 'Mine' }).click();
  await expect(page.locator('[data-control="layers"]')).not.toHaveAttribute('data-layer-on', /.+/);
  await expect(page.locator('[data-heat-canvas]')).toHaveCount(0);
  expect(pop()).toBe(1);
});

test('Escape and a tap outside close the menu and change nothing', async ({ page }) => {
  await serve(page, true);
  await open(page);
  await page.locator('[data-control="layers"]').click();
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await page.locator('[data-control="layers"]').click();
  await expect(menu(page)).toBeVisible();
  await page.locator('[data-menu-scrim]').click({ position: { x: 20, y: 120 } });
  await expect(menu(page)).toHaveCount(0);
  await expect(page.locator('[data-control="layers"]')).not.toHaveAttribute('data-layer-on', /.+/);
});

test('layers start off on every load', async ({ page }) => {
  await serve(page, true);
  await open(page);
  await page.locator('[data-control="layers"]').click();
  await rows(page).filter({ hasText: 'Mine' }).click();
  await expect(page.locator('[data-control="layers"]')).toHaveAttribute('data-layer-on', 'mine');
  await page.reload();
  await waitForMapReady(page);
  await expect(page.locator('[data-control="layers"]')).not.toHaveAttribute('data-layer-on', /.+/);
});
