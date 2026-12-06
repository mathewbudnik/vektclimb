import { test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LayerStateDTO } from '@vekt/shared';
import { board, rows } from './fixtures/league';

// STACK checkpoint screenshots from mocked data. Opt-in: SHOTS=1 npx playwright test stack-shots
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

const ME = { id: 'me', displayName: 'Mat', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const L = (name: string, tier: LayerStateDTO['tier'], holder: string, o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: `${gym.walls.find((w) => w.name === name)!.id}:${tier}`, unit: gym.walls.find((w) => w.name === name)!.id, unitKind: 'wall', tier,
  holder: { userId: holder, displayName: holder }, heldPct: 0.5, contested: false, fading: false, standings: [], ...o,
});
const LAYERS = [
  L('Arch', 'CORE', 'me', { heldPct: 0.64 }), L('Zone 2', 'CORE', 'me', { heldPct: 0.41 }), L('Zone 3', 'CORE', 'me', { heldPct: 0.28 }),
  L('Portside', 'CORE', 'bo', { heldPct: 0.52, contested: true }), L('Zone 1', 'CORE', 'cy', { heldPct: 0.8, fading: true }),
  L('Starboard', 'CORE', 'di', { heldPct: 0.7 }),
  L('Arch', 'BASE', 'bo', { heldPct: 0.9 }), L('Zone 1', 'BASE', 'me', { heldPct: 0.6 }),
  L('Arch', 'PRIME', 'cy', { heldPct: 0.55 }), L('Zone 2', 'APEX', 'di', { heldPct: 0.3 }),
];

async function open(page: Page, signedIn: boolean) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: LAYERS, asOf: Date.now() }) }));
  await page.route('**/api/gyms/sst/league*', (r) => {
    const floor = new URL(r.request().url()).searchParams.get('floor');
    const b = floor === '3' ? board({ floor: 3, rows: rows(8, null), up: 2, down: 2 }) : board();
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(b) });
  });
  await page.route('**/api/me?gym=*', (r) => signedIn ? r.fulfill({ contentType: 'application/json', body: JSON.stringify(ME) }) : r.fulfill({ status: 401, body: '{}' }));
  await page.goto('/stack');
  await page.locator('[data-board] [data-row]').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}
const shot = async (page: Page, name: string) => {
  const { width, height } = page.viewportSize()!;
  await page.screenshot({ path: `docs/checkpoints/shots/09-stack-${name}-${width}x${height}.png` });
};

test('shot signed in with layers', async ({ page }) => { await open(page, true); await shot(page, 'signed-in'); });
test('shot signed out', async ({ page }) => { await open(page, false); await shot(page, 'signed-out'); });
test('shot another floor picked', async ({ page }) => {
  await open(page, true);
  await page.locator('[data-divisions-open]').click();
  await page.locator('[data-division-row="3"]').click();
  await page.getByRole('heading', { name: 'Platinum League', exact: true }).waitFor();
  await page.waitForTimeout(600);
  await shot(page, 'floor-picked');
});
