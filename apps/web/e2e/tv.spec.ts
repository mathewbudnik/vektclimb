import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LayerStateDTO } from '@vekt/shared';

// The gym TV: read-only, 1920×1080, one map for every climber, signal lost after 2 min without a live socket.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const id = (name: string) => gym.walls.find((w) => w.name === name)!.id;
const who = (n: string) => ({ userId: n.toLowerCase(), displayName: `${n} Climber` });
const layer = (name: string, n: string, o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: id(name), unit: id(name), unitKind: 'wall', holder: who(n), heldPct: 0.7,
  contested: false, fading: false, standings: [{ ...who(n), live: 140 }, { ...who('Zed'), live: 90 }], ...o,
});
const LAYERS = [layer('Arch', 'Ada'), layer('Portside', 'Bo', { heldPct: 0.52, contested: true }), layer('Zone 1', 'Ada', { fading: true })];

test.skip(({ viewport }) => (viewport?.width ?? 0) < 1920, 'the TV page is built for 1920×1080');

type Feed = { stateOk: boolean; gymFails: number };

/** `feed.stateOk` false makes /state fail (no polling data); `gymFails` fails that many /api/gyms/sst calls first. */
async function serve(page: Page, feed: Feed = { stateOk: true, gymFails: 0 }) {
  await page.route('**/api/gyms/sst', (r) =>
    feed.gymFails-- > 0 ? r.fulfill({ status: 500, body: 'no' }) : r.fulfill({ contentType: 'application/json', body: fixture }),
  );
  await page.route('**/api/gyms/sst/state', (r) =>
    feed.stateOk
      ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: LAYERS, asOf: Date.now() }) })
      : r.fulfill({ status: 503, body: 'no' }),
  );
}

async function closedSocket(page: Page) {
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
}

test('fits 1920×1080 with no scrollbar and no tab bar', async ({ page }) => {
  await serve(page);
  await closedSocket(page);
  await page.goto('/tv/sst');
  await expect(page.getByTestId('tv-title')).toHaveText(gym.gym.name);
  const m = await page.evaluate(() => {
    const d = document.documentElement;
    return { sw: d.scrollWidth, cw: d.clientWidth, sh: d.scrollHeight, ch: d.clientHeight };
  });
  expect(m.sw).toBeLessThanOrEqual(m.cw);
  expect(m.sh).toBeLessThanOrEqual(m.ch);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByText('No crews yet.')).toBeVisible();
  // Top holders across the one map: Ada holds two walls, Bo one.
  await expect(page.getByTestId('tv-holders').locator('li')).toHaveText([/^1Ada Climber2 walls$/, /^2Bo Climber1 wall$/]);
});

test('the map shows short tags only; per-wall readouts live in the right column', async ({ page }) => {
  await serve(page);
  await closedSocket(page);
  await page.goto('/tv/sst');
  await expect(page.locator('[data-label="tag"]').first()).toBeAttached();
  await expect(page.locator('[data-label="tag"]', { hasText: /held|contested|fading|\/\//iu })).toHaveCount(0);
  await expect(page.locator('[data-label="focus"]')).toHaveCount(0);
  await expect(page.locator(`[data-label="tag"][data-wall-id="${id('Portside')}"]`)).toHaveAttribute('data-glyph', 'contested');
  const rows = page.getByTestId('tv-walls').locator('li');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('Portside');
  await expect(rows.first()).toContainText('52% contested');
  await expect(page.getByTestId('tv-walls')).toContainText('70% fading');
  await expect(page.getByTestId('tv-walls')).toContainText('Arch');
});

test('the TV shows one map: no tier cycles through it', async ({ page }) => {
  await page.clock.install();
  await serve(page);
  await closedSocket(page);
  await page.goto('/tv/sst');
  const title = page.getByTestId('tv-title');
  await expect(title).toHaveText(gym.gym.name);
  await page.clock.runFor(20_000);
  await expect(title).toHaveText(gym.gym.name);
  await expect(page.getByText(/^(Base|Core|Prime|Apex)$/)).toHaveCount(0);
});

test('a closed socket alone is not signal lost while polling still delivers', async ({ page }) => {
  await page.clock.install();
  await serve(page);
  await closedSocket(page);
  await page.goto('/tv/sst');
  await expect(page.getByTestId('tv-title')).toBeVisible();
  await page.clock.runFor(150_000);
  await expect(page.getByText('Signal lost')).toHaveCount(0);
});

test('an open but silent socket with no polling data shows signal lost after 2 min, and clears when data returns', async ({ page }) => {
  const feed: Feed = { stateOk: true, gymFails: 0 };
  await page.clock.install();
  await serve(page, feed);
  // Accepts the connection, then says nothing: a half-open socket.
  await page.routeWebSocket('**/api/gyms/sst/live', () => {});
  await page.goto('/tv/sst');
  await expect(page.getByTestId('tv-title')).toBeVisible();
  feed.stateOk = false;
  await page.clock.runFor(60_000);
  await expect(page.getByText('Signal lost')).toHaveCount(0);
  await page.clock.runFor(100_000);
  await expect(page.getByText('Signal lost, retrying')).toBeVisible();
  feed.stateOk = true;
  await page.clock.runFor(31_000);
  await expect(page.getByText('Signal lost')).toHaveCount(0);
  await expect(page.getByText(/^Live/)).toBeVisible();
});

test('a failed first gym load retries and the map renders', async ({ page }) => {
  await page.clock.install();
  await serve(page, { stateOk: true, gymFails: 1 });
  await closedSocket(page);
  await page.goto('/tv/sst');
  await expect(page.getByTestId('tv-title')).toBeVisible();
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(0);
  await page.clock.runFor(1_500);
  await expect(page.locator('[data-layer="base"] [data-wall-id]').first()).toBeVisible();
});
