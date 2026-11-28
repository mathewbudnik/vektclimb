import { test, type Page } from '@playwright/test';
import { CREW, ME_IN_CREW, mockCrew } from './crew.fixture';
import { areaLayers, crewMapState, mockAreas } from './areas.fixture';
import { waitForMapReady } from './ready';

// The Crew Map click-through screenshots, from mocked data. Opt-in: SHOTS=1 npx playwright test crew-map-shots
test.skip(!process.env.SHOTS, 'set SHOTS=1 to write screenshots');

const OUT = 'docs/screenshots/two-maps';
const errors: string[] = [];

async function open(page: Page, query = '') {
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page, areaLayers(), crewMapState());
  await page.goto(`/${query}`);
  await waitForMapReady(page);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}

test('crew map, section sheet, individual and key', async ({ page }, info) => {
  const phone = info.project.name === 'mobile';
  await open(page);
  await page.screenshot({ path: `${OUT}/${phone ? 'crew-390' : 'crew-desktop'}.png` });
  if (!phone) return;
  await page.locator('[data-open-key]').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/key-crew-390.png` });
  await page.keyboard.press('Escape');
  await page.locator('[data-area-markers] [data-badge-state="Contested"]').click();
  await page.locator('[data-sheet-view="area"]').waitFor();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/section-sheet-390.png` });
  await page.getByRole('button', { name: 'Close sections' }).click();
  await page.getByRole('radio', { name: 'Individual' }).click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/individual-390.png` });
  await page.getByRole('radio', { name: 'Crew' }).click();
  await page.waitForTimeout(500);
  console.log('console errors:', JSON.stringify(errors));
});
