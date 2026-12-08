import { expect, test, type Page, type Route } from '@playwright/test';
import type { LogRequest } from '@vekt/shared';
import { waitForMapReady } from './ready';
import { ME, mockProfile } from './profile.fixture';
import { gym, gymFixture, layer } from './crew.fixture';

// Strava pass, step 4: the wall sheet, the log and the tick moment in both modes. Opt-in:
// SHOTS=1 npx playwright test strava-pass-shots. Writes to $SHOTS_DIR (default docs/screenshots/strava-pass-rest).
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write screenshots');

const SST = { latitude: 29.7712244, longitude: -95.3774621 };
const DIR = process.env.SHOTS_DIR ?? 'docs/screenshots/strava-pass-rest';
const json = (r: Route, body: unknown) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });

const shot = async (page: Page, name: string, theme: string) => {
  const project = page.viewportSize()!.width < 768 ? 'mobile' : 'desktop';
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${DIR}/${name}-${theme}-${project}.png` });
};

async function openArch(page: Page) {
  await mockProfile(page, ME);
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymFixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [layer('Arch', 'n1')], asOf: 1 }));
  await page.route('**/api/log', (r) => {
    const req = r.request().postDataJSON() as LogRequest;
    return json(r, {
      accepted: req.sends.map((s, i) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at', countsForTerritory: true, xp: 40, sentOnTry: i === 0 ? 1 : 3 })),
      rejected: [],
      tier: { tier: 'CORE', provisional: false },
    });
  });
  await page.goto('/');
  await waitForMapReady(page);
  const wall = gym.walls.find((w) => w.name === 'Arch')!;
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog');
  await sheet.waitFor();
  await page.waitForTimeout(500);
  return sheet;
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.use({ geolocation: SST, permissions: ['geolocation'], colorScheme: theme });

    test(`wall sheet, log and tick moment ${theme}`, async ({ page }) => {
      const sheet = await openArch(page);
      await shot(page, 'wall-sheet', theme);
      const chips = sheet.locator('button[data-state]');
      await chips.nth(0).click();
      await chips.nth(1).click();
      await chips.nth(1).click();
      await page.waitForTimeout(300);
      await shot(page, 'log-picked', theme);
      await sheet.getByRole('button', { name: /^LOG \d/i }).click();
      const tick = page.locator('[data-tick-moment]');
      await expect(tick).toBeVisible({ timeout: 8000 });
      await page.waitForTimeout(2500);
      await shot(page, 'tick-moment', theme);
    });
  });
}
