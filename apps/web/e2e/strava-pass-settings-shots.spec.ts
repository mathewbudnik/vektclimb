import { test } from '@playwright/test';
import { CREW, ME, ME_IN_CREW, mockCrew } from './crew.fixture';
import { mockProfile, ME as PME } from './profile.fixture';

// Strava pass, step 4: Settings (with the Crew section) and the Feed's Crew join, in both modes.
// Opt-in: SHOTS=1 npx playwright test strava-pass-settings-shots. Writes to $SHOTS_DIR (default docs/screenshots/strava-pass-rest).
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write screenshots');
const DIR = process.env.SHOTS_DIR ?? 'docs/screenshots/strava-pass-rest';

for (const theme of ['dark'] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme });
    test(`settings and crew ${theme}`, async ({ page }) => {
      const project = page.viewportSize()!.width < 768 ? 'mobile' : 'desktop';
      await mockProfile(page, { ...PME, crewId: "crew1" } as unknown as typeof PME);
      await mockCrew(page, ME_IN_CREW, CREW);
      await page.route('**/api/blocks', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ blocked: [] }) }));
      await page.goto('/settings');
      await page.locator('[data-settings-crew]').waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${DIR}/settings-${theme}-${project}.png` });
      for (const part of [1, 2]) {
        await page.locator('[data-settings-crew]').evaluate((el, n) => { const s = el.closest('.overflow-y-auto')!; s.scrollTop = (s.clientHeight - 80) * n; }, part);
        await page.waitForTimeout(200);
        await page.screenshot({ path: `${DIR}/settings-${part + 1}-${theme}-${project}.png` });
      }
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await mockProfile(page, PME);
      await mockCrew(page, ME, null);
      await page.evaluate(() => localStorage.setItem('vekt.unpark', 'crews'));
      await page.goto('/feed?view=crew');
      await page.locator('[data-crew-join]').waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/crew-join-${theme}-${project}.png` });
    });
  });
}
