import { test, type Page, type TestInfo } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { mockAreas, territoryState, wallsIn } from './areas.fixture';
import { waitForMapReady } from './ready';

// MAP states checkpoint screenshots. Opt-in: SHOTS=1 npx playwright test map-states-shots
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;

test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

const shot = async (page: Page, name: string) => {
  const { width, height } = page.viewportSize()!;
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `docs/checkpoints/shots/12-map-states-${name}-${width}x${height}.png` });
};
/** Phone shots only, except the one the brief wants wide too. */
const phoneOnly = (info: TestInfo) => test.skip(info.project.name !== 'mobile', 'phone only');

const walls = '[data-layer="base"] [data-wall-id]';
/** Tell react-query the tab is back a minute later, so the gym query (60 s staleTime) is stale and refetches. */
const comeBack = (page: Page) => page.evaluate(() => {
  const real = Date.now.bind(Date);
  Date.now = () => real() + 61_000;
  window.dispatchEvent(new Event('visibilitychange'));
});

test('shot loading and still loading', async ({ page }, info) => {
  phoneOnly(info);
  await page.route('**/api/gyms/sst', () => {}); // never answers
  await page.goto('/');
  await page.locator('[data-floor-lines] polyline').first().waitFor({ state: 'attached' });
  await shot(page, 'loading');
  await page.getByText('Still loading the map').waitFor({ timeout: 4000 });
  await shot(page, 'still-loading');
});

test('shot offline with a cached map', async ({ page }, info) => {
  phoneOnly(info);
  await mockAreas(page);
  await page.goto('/');
  await page.locator(walls).first().waitFor();
  await page.waitForTimeout(2500);
  await page.unroute('**/api/gyms/sst');
  await page.route('**/api/gyms/sst', (r) => r.abort('connectionrefused'));
  await comeBack(page);
  await page.getByText(/Can.t reach VEKT/).waitFor({ timeout: 10_000 });
  await shot(page, 'offline-cached');
});

test('shot offline with a wall sheet open', async ({ page }) => {
  await mockAreas(page);
  await page.goto('/');
  await waitForMapReady(page);
  await page.locator(walls).first().waitFor();
  await page.waitForTimeout(2500);
  const arch = gym.walls.find((w) => w.name === 'Arch')!;
  await page.locator(`[data-layer="base"] [data-wall-id="${arch.id}"]`).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog', { name: 'Arch' }).waitFor();
  await page.unroute('**/api/gyms/sst');
  await page.route('**/api/gyms/sst', (r) => r.abort('connectionrefused'));
  await comeBack(page);
  await page.getByText(/Walls may have changed hands since/).waitFor({ timeout: 10_000 });
  await shot(page, 'offline-wall');
});

test('shot offline with no cache', async ({ page }, info) => {
  phoneOnly(info);
  await page.route('**/api/gyms/sst', (r) => r.abort('connectionrefused'));
  await page.goto('/');
  await page.getByText(/Can.t reach VEKT/).waitFor({ timeout: 10_000 });
  await shot(page, 'offline-empty');
});

test('shot no walls', async ({ page }, info) => {
  phoneOnly(info);
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...gym, walls: [], climbs: [] }) }));
  await page.goto('/');
  await page.getByText(/Walls appear here/).waitFor();
  await shot(page, 'no-walls');
});

test('shot first day', async ({ page }) => {
  const D = (d: number) => Date.UTC(2026, 10, d, 12);
  const sets = Object.fromEntries(['Zone 10', 'Zone 3', 'Starboard', 'Portside'].map((n, i) => [gym.walls.find((w) => w.name === n)!.id, D(28 + (i % 3))]));
  const body = JSON.stringify({ ...gym, walls: gym.walls.map((w) => ({ ...w, setStartedAt: sets[w.id] ?? Date.UTC(2026, 9, 1) })) });
  const state = territoryState();
  state.territory = state.territory.map((t) => ({ ...t, areas: t.areas.map((a) => ({ ...a, holder: null, counts: {}, open: wallsIn(a.regionId).length })), gym: { ...t.gym, holder: null, counts: {}, endsAt: Date.UTC(2027, 0, 1) } }));
  await page.clock.install({ time: Date.UTC(2026, 11, 1, 12) });
  await mockAreas(page, [], state);
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body }));
  await page.goto('/');
  await page.getByRole('radio', { name: /Core/ }).click();
  await page.getByText(/starts today/).waitFor({ timeout: 10_000 });
  await page.waitForTimeout(1500);
  await shot(page, 'first-day');
});
