import { test, type Page } from '@playwright/test';
import { CREW, ME, ME_IN_CREW, gymEvents, layer, mockCrew, mockMap } from './crew.fixture';

// CREW checkpoint screenshots from mocked data. Opt-in: SHOTS=1 npx playwright test crew-shots
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

const json = (body: unknown) => ({ contentType: 'application/json', body: JSON.stringify(body) });

async function shot(page: Page, name: string, ready: string) {
  await page.locator(ready).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const { width, height } = page.viewportSize()!;
  await page.screenshot({ path: `docs/checkpoints/shots/11-crew-${name}-${width}x${height}.png` });
}

test('shot no crew', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('vekt.unpark', 'crews'));
  await mockCrew(page, ME);
  await page.goto('/crew');
  await shot(page, 'none', '[data-crew-form]');
});

test('shot in a crew', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await page.goto('/crew');
  await shot(page, 'joined', '[data-crew-score]');
});

test('shot in a crew, feed', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await page.goto('/crew');
  await page.locator('[data-feed]').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await shot(page, 'feed', '[data-feed-item]');
});

test('shot replay mid-sequence', async ({ page }) => {
  const layers = [layer('Arch', 'Bo'), layer('Zone 4', 'Mat'), layer('Portside', 'Mat', { contested: true }), layer('Zone 1', 'Ada')];
  await page.clock.install();
  await mockCrew(page, ME);
  await mockMap(page, layers);
  await page.addInitScript(() => localStorage.setItem('vekt.lastVisit', String(Date.now() - 6 * 3_600_000)));
  await page.route('**/api/replay**', (r) => r.fulfill(json({ events: gymEvents().reverse() })));
  await page.goto('/');
  await page.locator('[data-replay="playing"]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.clock.runFor(1560);
  await page.waitForTimeout(100);
  await shot(page, 'replay', '[data-replay="playing"]');
});

test('shot TV crews', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1920, 'the TV page is built for 1920×1080');
  await page.clock.install();
  await mockMap(page, [layer('Arch', 'Ada'), layer('Portside', 'Bo', { contested: true }), layer('Zone 1', 'Cy')]);
  await page.route('**/api/gyms/sst/crews', (r) =>
    r.fulfill(json({ crews: [{ id: 'c1', name: 'Low Tide', points: 7, walls: 4 }, { id: 'c2', name: 'Chalk Ghosts', points: 5, walls: 3 }, { id: 'c3', name: 'Dead Hang Society', points: 4, walls: 2 }, { id: 'c4', name: 'Sloper Sunday', points: 2, walls: 1 }, { id: 'c5', name: 'Beta Spray', points: 0, walls: 0 }] })),
  );
  await page.goto('/tv/sst');
  await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
  await page.clock.runFor(700);
  await shot(page, 'tv', 'text=Low Tide');
});
