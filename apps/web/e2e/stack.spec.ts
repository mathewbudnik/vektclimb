import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LayerStateDTO, LiveMessage } from '@vekt/shared';

// STACK: four tier planes from the gym footprint, one sentence for the focused tier, live updates. All data is mocked.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const wallId = (name: string) => gym.walls.find((w) => w.name === name)!.id;

const ME = { id: 'me', displayName: 'Mat', birthYear: 1990, profileComplete: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null };
const layer = (name: string, tier: LayerStateDTO['tier'], holder: string, o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: `${wallId(name)}:${tier}`, unit: wallId(name), unitKind: 'wall', tier,
  holder: { userId: holder, displayName: `${holder} Climber` }, heldPct: 0.5, contested: false, fading: false, standings: [], ...o,
});
const LAYERS = [
  layer('Arch', 'CORE', 'me', { heldPct: 0.64 }),
  layer('Portside', 'CORE', 'me', { heldPct: 0.41, contested: true }),
  layer('Zone 1', 'CORE', 'bo', { heldPct: 0.9, fading: true }),
  layer('Zone 2', 'BASE', 'me', { heldPct: 0.99 }),
];

async function serve(page: Page, signedIn = true, layers = LAYERS) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers, asOf: Date.now() }) }));
  await page.route('**/api/me', (r) =>
    signedIn ? r.fulfill({ contentType: 'application/json', body: JSON.stringify(ME) }) : r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' }),
  );
}

test('four planes; your tier is focused; tapping CORE focuses it', async ({ page }) => {
  await serve(page, true);
  await page.goto('/stack');
  await expect(page.locator('[data-plane]')).toHaveCount(4);
  await expect(page.locator('[data-plane="CORE"]')).toHaveAttribute('aria-current', 'true');
  await page.locator('[data-plane="BASE"] [data-hit]').click();
  await expect(page.locator('[data-plane="BASE"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('[data-plane="CORE"]')).not.toHaveAttribute('aria-current');
  await page.locator('[data-plane="CORE"] [data-hit]').click();
  await expect(page.locator('[data-plane="CORE"]')).toHaveAttribute('aria-current', 'true');
});

test('planes carry no blur or glow', async ({ page }) => {
  await serve(page, true);
  await page.goto('/stack');
  const styles = await page.locator('[data-plane]').evaluateAll((els) =>
    els.flatMap((el) => [el, ...el.querySelectorAll('*')]).map((e) => { const s = getComputedStyle(e); return [s.filter, s.boxShadow]; }),
  );
  for (const [filter, shadow] of styles) {
    expect(filter).not.toMatch(/blur|drop-shadow/);
    expect(shadow === 'none' || !/\d+px \d+px \d+px/.test(shadow!)).toBe(true);
  }
});

test('signed in: one sentence for the focused tier; a live diff updates it', async ({ page }) => {
  await serve(page, true);
  let ws: WebSocketRoute | undefined;
  await page.routeWebSocket('**/api/gyms/sst/live', (s) => {
    ws = s;
    s.send(JSON.stringify({ type: 'snapshot', layers: LAYERS, asOf: Date.now() } satisfies LiveMessage));
  });
  await page.goto('/stack');
  await expect(page.locator('[data-tally]')).toHaveText('In Core you hold two of the three held walls, your strongest at 64%, with one contested and one fading.');
  const before = LAYERS[2]!;
  const after = { ...before, holder: { userId: 'me', displayName: 'Mat' }, heldPct: 0.88, fading: false };
  ws!.send(JSON.stringify({ type: 'diff', diffs: [{ key: before.key, before, after, flipped: true }] } satisfies LiveMessage));
  await expect(page.locator('[data-tally]')).toHaveText('In Core you hold all three held walls, your strongest at 88%, with one contested.');
});

test('tapping another plane changes the sentence', async ({ page }) => {
  await serve(page, true);
  await page.goto('/stack');
  await page.locator('[data-plane="BASE"] [data-hit]').click();
  await expect(page.locator('[data-tally]')).toHaveText('In Base you hold the only held wall, at 99%.');
});

test('signed in holding nothing: you hold none', async ({ page }) => {
  await serve(page, true, [layer('Arch', 'CORE', 'bo')]);
  await page.goto('/stack');
  await expect(page.locator('[data-tally]')).toHaveText('In Core you do not hold the only held wall.');
});

test('signed out: a sentence without you, and a sign-in link to /onboarding', async ({ page }) => {
  await serve(page, false);
  await page.goto('/stack');
  await expect(page.locator('[data-plane]')).toHaveCount(4);
  await expect(page.locator('[data-tally]')).toHaveText('In Base, one wall is held.');
  await expect(page.getByRole('link', { name: 'Sign in to hold a wall' })).toHaveAttribute('href', '/onboarding');
});

test('no progress bar, no slashes, no mono labels; your tier is underlined in cobalt', async ({ page }) => {
  await serve(page, true);
  await page.goto('/stack');
  await expect(page.locator('[data-plane]')).toHaveCount(4);
  const text = await page.locator('main, #root').first().innerText();
  expect(text).not.toContain('//');
  expect(text).not.toMatch(/\bYOU\b|EXPLODED/);
  await expect(page.locator('.vekt-mono')).toHaveCount(0);
  await expect(page.locator('[role="progressbar"], progress, meter')).toHaveCount(0);
  await expect(page.locator('[data-plane="CORE"] rect[fill="#2B59C3"]')).toHaveCount(1);
  await expect(page.locator('[data-plane]:not([data-plane="CORE"]) rect[fill="#2B59C3"]')).toHaveCount(0);
  await expect(page.locator('[data-plane="CORE"] [data-wall]:has(polygon[fill^="url(#ht-"])').first()).toBeAttached();
});

const transforms = (page: Page) =>
  page.locator('[data-plane]').evaluateAll((els) => els.map((e) => e.getAttribute('transform')));

test('intro: planes fan open from a collapsed stack on first paint', async ({ page }) => {
  await serve(page, true);
  await page.goto('/stack');
  await page.locator('[data-plane]').first().waitFor();
  await page.waitForTimeout(50);
  const early = await transforms(page);
  await page.waitForTimeout(700);
  const end = await transforms(page);
  expect(early).not.toEqual(end);
});

test('reduced motion: a tier change jumps to the end state and only crossfades', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await serve(page, true);
  await page.goto('/stack');
  await expect(page.locator('[data-plane="CORE"]')).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(300);
  const before = await transforms(page);
  await page.locator('[data-plane="BASE"] [data-hit]').click();
  await expect(page.locator('[data-plane="BASE"]')).toHaveAttribute('aria-current', 'true');
  const now = await transforms(page);
  await page.waitForTimeout(60);
  expect(now).not.toEqual(before); // the fan moved...
  expect(await transforms(page)).toEqual(now); // ...but instantly: nothing tweens afterwards
  await expect.poll(() => page.locator('[data-plane="BASE"]').evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
});
