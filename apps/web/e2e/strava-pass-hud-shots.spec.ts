import { test, type Page } from '@playwright/test';
import { CREW, ME_IN_CREW, mockCrew } from './crew.fixture';
import { areaLayers, crewMapState, mockAreas } from './areas.fixture';
import { waitForMapReady } from './ready';

// Strava pass, step 4: the Map HUD (Crew/Individual switch, status, legend, log ask, sections sheet) in both modes.
// Opt-in: SHOTS=1 npx playwright test strava-pass-hud-shots. Writes to $SHOTS_DIR (default docs/screenshots/strava-pass-rest).
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write screenshots');

const DIR = process.env.SHOTS_DIR ?? 'docs/screenshots/strava-pass-rest';

async function open(page: Page, errors: string[], query = '') {
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page, areaLayers(), crewMapState());
  await page.goto(`/${query}`);
  await waitForMapReady(page);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme });
    test(`map hud ${theme}`, async ({ page }) => {
      const errors: string[] = [];
      const project = page.viewportSize()!.width < 768 ? 'mobile' : 'desktop';
      const shot = (name: string) => page.screenshot({ path: `${DIR}/${name}-${theme}-${project}.png` });
      await open(page, errors);
      await shot('hud-crew');
      await page.getByRole('radio', { name: 'Individual' }).click();
      await page.waitForTimeout(900);
      await shot('hud-individual');
      await page.getByRole('radio', { name: 'Crew' }).click();
      await page.locator('[data-open-zones]').click();
      await page.waitForTimeout(900);
      await shot('sections-sheet');
      await page.getByRole('button', { name: 'Close walls' }).click();
      await page.getByRole('button', { name: 'Log a climb' }).click();
      await page.waitForTimeout(700);
      await shot('log-ask');
      console.log('console errors:', JSON.stringify(errors));
    });
  });
}
