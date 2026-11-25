import { test, type Page } from '@playwright/test';
import { CREW, ME_IN_CREW, mockCrew } from './crew.fixture';
import { mockAreas, regionIds } from './areas.fixture';

// MAP areas checkpoint screenshots, from mocked data. Opt-in: SHOTS=1 npx playwright test areas-shots
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

async function setup(page: Page) {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  await page.goto('/');
  await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
  await page.locator('[data-gym-sheet]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}
const shot = async (page: Page, name: string) => {
  const { width, height } = page.viewportSize()!;
  await page.screenshot({ path: `docs/checkpoints/shots/12-map-areas-${name}-${width}x${height}.png` });
};

test('shot the gym sheet', async ({ page }) => {
  await setup(page);
  await shot(page, 'gym');
});

test('shot an area, glided in', async ({ page }) => {
  await setup(page);
  await page.locator(`[data-area-row="${regionIds.find((r) => r === 'sst-r4487')}"]`).click();
  await page.locator('[data-sheet-view="area"]').waitFor();
  await page.waitForTimeout(1500);
  await shot(page, 'area');
});
