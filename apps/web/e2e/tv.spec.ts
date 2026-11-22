import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LayerStateDTO } from '@vekt/shared';

// The gym TV: read-only, 1920×1080, tiers cycle every 20 s, SIGNAL LOST after 2 min without a live socket.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const id = (name: string) => gym.walls.find((w) => w.name === name)!.id;
const who = (n: string) => ({ userId: n.toLowerCase(), displayName: `${n} Climber` });
const layer = (name: string, n: string, o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: `${id(name)}:BASE`, unit: id(name), unitKind: 'wall', tier: 'BASE', holder: who(n), heldPct: 0.7,
  contested: false, fading: false, standings: [{ ...who(n), live: 140 }, { ...who('Zed'), live: 90 }], ...o,
});
const LAYERS = [layer('Arch', 'Ada'), layer('Portside', 'Bo', { heldPct: 0.52, contested: true }), layer('Zone 1', 'Ada', { fading: true })];

test.skip(({ viewport }) => (viewport?.width ?? 0) < 1920, 'the TV page is built for 1920×1080');

async function serve(page: Page) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: LAYERS, asOf: Date.now() }) }),
  );
  // The socket never opens: the page must cope on polling alone.
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
}

test('fits 1920×1080 with no scrollbar and no tab bar', async ({ page }) => {
  await serve(page);
  await page.goto('/tv/sst');
  await expect(page.getByTestId('tv-tier')).toHaveText('BASE');
  const m = await page.evaluate(() => {
    const d = document.documentElement;
    return { sw: d.scrollWidth, cw: d.clientWidth, sh: d.scrollHeight, ch: d.clientHeight };
  });
  expect(m.sw).toBeLessThanOrEqual(m.cw);
  expect(m.sh).toBeLessThanOrEqual(m.ch);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByText('NO CREWS YET')).toBeVisible();
  await expect(page.getByTestId('tv-holder-BASE')).toContainText('Ada Climber');
});

test('the tier label changes every 20 s', async ({ page }) => {
  await page.clock.install();
  await serve(page);
  await page.goto('/tv/sst');
  const tier = page.getByTestId('tv-tier');
  await expect(tier).toHaveText('BASE');
  await page.clock.runFor(20_000);
  await expect(tier).toHaveText('CORE');
  await page.clock.runFor(20_000);
  await expect(tier).toHaveText('PRIME');
});

test('shows SIGNAL LOST // RETRYING when the live socket stays down for 2 min', async ({ page }) => {
  await page.clock.install();
  await serve(page);
  await page.goto('/tv/sst');
  await expect(page.getByTestId('tv-tier')).toBeVisible();
  await expect(page.getByText('SIGNAL LOST')).toHaveCount(0);
  await page.clock.runFor(60_000);
  await expect(page.getByText('SIGNAL LOST')).toHaveCount(0);
  await page.clock.runFor(61_000);
  await expect(page.getByText('SIGNAL LOST // RETRYING')).toBeVisible();
});
