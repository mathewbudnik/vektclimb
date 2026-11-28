import { test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LayerStateDTO } from '@vekt/shared';
import { renderRecapCard } from '../../worker/src/recap/card';
import { waitForMapReady } from './ready';

// Checkpoint 07 screenshots (fresh, stripped, Feature/FA, recap). Opt-in: SHOTS=1 npx playwright test sets-shots
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

const base = JSON.parse(readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
const byName = (n: string) => base.walls.find((w) => w.name === n)!;

/** Mocked set states: two fresh walls at different progress, two stripped, one with Features and a named FA. */
function mocked(): GymPayload {
  const g = structuredClone(base);
  const set = (name: string, over: Partial<GymPayload['walls'][number]>) => Object.assign(g.walls.find((w) => w.name === name)!, over);
  const now = Date.now();
  set('Arch', { setStatus: 'fresh', freshProgress: 7, freshTarget: 10, setStartedAt: now - 20 * 3_600_000 });
  set('Zone 1', { setStatus: 'fresh', freshProgress: 2, freshTarget: 12, setStartedAt: now - 6 * 3_600_000 });
  set('Zone 2', { setStatus: 'fresh', freshProgress: 11, freshTarget: 12, setStartedAt: now - 40 * 3_600_000 });
  for (const n of ['Portside', 'Zone 7']) {
    const w = set(n, { setStatus: 'stripped', setId: null, setStartedAt: null, freshProgress: 0, freshTarget: null });
    g.climbs = g.climbs.filter((c) => c.wallId !== w.id);
  }
  // Zone 3: Features on three tiers, one named.
  const z3 = byName('Zone 3').id;
  const mine = g.climbs.filter((c) => c.wallId === z3);
  const top = (lo: number, hi: number) => mine.filter((c) => (c.gradeNumeric ?? -1) >= lo && (c.gradeNumeric ?? -1) <= hi).sort((a, b) => b.gradeNumeric! - a.gradeNumeric!)[0];
  [top(0, 2), top(3, 4), top(5, 7)].forEach((c, i) => {
    if (!c) return;
    c.isFeature = true;
    if (i === 1) c.faName = 'Sunday Drive';
  });
  return g;
}
const gym = mocked();
const z3 = byName('Zone 3').id;
const who = (n: string) => ({ userId: n.toLowerCase(), displayName: `${n} Climber` });
const layer = (name: string, tier: LayerStateDTO['tier'], n: string, heldPct: number): LayerStateDTO => ({
  key: `${byName(name).id}:${tier}`, unit: byName(name).id, unitKind: 'wall', tier, holder: who(n), heldPct, contested: false, fading: false,
  standings: [{ ...who(n), live: 140 }, { ...who('Zed'), live: 90 }],
});
const LAYERS = [layer('Zone 3', 'CORE', 'Ada', 0.78), layer('Zone 4', 'CORE', 'Bo', 0.6), layer('Zone 5', 'CORE', 'Cy', 0.4), layer('Zone 8', 'CORE', 'Di', 0.7)];

const json = (r: { fulfill: (o: object) => Promise<void> }, body: unknown) =>
  r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });

async function setup(page: Page, path = '/') {
  await page.route('**/api/gyms/sst', (r) => json(r, gym));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: LAYERS, asOf: Date.now() }));
  await page.route('**/api/me?gym=*', (r) =>
    json(r, { id: 'u1', displayName: 'Moss Back', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } }),
  );
  await page.route('**/api/recap', (r) => json(r, { recaps: [{ setId: 'set-z3', wallId: z3, endedAt: Date.now() - 5 * 86_400_000 }] }));
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
  await page.goto(path);
  await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
  await waitForMapReady(page);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}
const shot = async (page: Page, name: string) => {
  const { width, height } = page.viewportSize()!;
  await page.screenshot({ path: `docs/checkpoints/shots/07-sets-${name}-${width}x${height}.png` });
};

test('shot map with fresh, stripped, feature', async ({ page }) => {
  await setup(page);
  await shot(page, 'map');
});

test('shot sheet with FA and recap link', async ({ page }) => {
  await setup(page);
  await page.locator(`[data-layer="base"] [data-wall-id="${z3}"]`).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  await page.locator('[data-recap-link]').waitFor();
  await page.locator('[data-features]').scrollIntoViewIfNeeded();
  await shot(page, 'sheet');
});

test('shot sheet of a fresh wall', async ({ page }) => {
  await setup(page);
  await page.locator(`[data-layer="base"] [data-wall-id="${byName('Arch').id}"]`).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  await shot(page, 'sheet-fresh');
});

test('shot TV with fresh and FA panels', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1920, 'the TV page is built for 1920×1080');
  await setup(page, '/tv/sst');
  await shot(page, 'tv');
});

test('shot recap card', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1920, 'rendered once');
  await page.setViewportSize({ width: 1080, height: 1920 });
  const end = Date.UTC(2026, 10, 18);
  const common = { tier: 'CORE' as const, setStart: end - 20 * 86_400_000, setEnd: end };
  for (const [name, d] of [
    ['recap', { ...common, user: 'Mara Okafor', wall: 'The Arch', heldPct: 0.78, xp: 1240, champion: true }],
    ['recap-b', { ...common, tier: 'PRIME' as const, user: 'Jon', wall: 'Cave Left Overhang', heldPct: 0.34, xp: 280, champion: false }],
  ] as const) {
    await page.setContent(`<body style="margin:0">${renderRecapCard(d)}</body>`);
    await page.screenshot({ path: `docs/checkpoints/shots/07-sets-${name}-1080x1920.png` });
  }
});
