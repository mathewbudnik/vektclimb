import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { INKS, TvCrewsSchema, defaultInk } from '@vekt/shared';
import { CREW, ME, ME_IN_CREW, mockCrew } from './crew.fixture';
import { areaLayers, crewMapState, wallsIn } from './areas.fixture';
import { gym, gymFixture } from './crew.fixture';
import { waitForMapReady } from './ready';

// The Crew Map: sections held by crews, one badge per section, no tier selector. Fixture: Low Tide (you), Granite, Driftwood;
// six sections: Arch is contested (Low Tide holds, Granite within 100), Zones 4–5 is open, the rest are held.
const ARCH = 'sst-r4488';
const OPEN = 'sst-r4490';
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function serve(page: Page, state = crewMapState(), gymBody = gymFixture) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymBody }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill(json({ layers: areaLayers(), asOf: Date.now(), ...state })));
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
}

const badge = (page: Page, id: string) => page.locator(`[data-area-markers] [data-area-id="${id}"]`);

/** A screen point where the wall itself is the hit target (a badge or a neighbour can cover its centre). */
async function wallHitPoint(page: Page, wallId: string) {
  return page.evaluate((id) => {
    for (const face of document.querySelectorAll(`[data-layer="base"] [data-wall-id="${id}"] [data-face]`)) {
      const r = face.getBoundingClientRect();
      for (let i = 1; i < 8; i++)
        for (let j = 1; j < 8; j++) {
          const x = r.x + (r.width * i) / 8;
          const y = r.y + (r.height * j) / 8;
          if (document.elementFromPoint(x, y)?.closest('[data-wall-id]')?.getAttribute('data-wall-id') === id) return { x, y };
        }
    }
    return null;
  }, wallId);
}

test.describe('Crew Map', () => {
  test.beforeEach(async ({ page }) => {
    await mockCrew(page, ME_IN_CREW, CREW);
    await serve(page);
  });

  test('the Crew Map opens by default with no tier selector and the crew header', async ({ page }) => {
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.getByRole('radio', { name: 'Crew' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radiogroup', { name: 'Tier' })).toHaveCount(0);
    await expect(page.locator('[data-map-header]')).toHaveText('Low Tide holds 2 of 6 walls');
    await expect(page.locator('[data-crew-legend] li')).toHaveCount(3);
    await expect(page.locator('[data-area-markers] [data-area-id]')).toHaveCount(6);
  });

  test('an open section shows a dashed badge reading Open', async ({ page }) => {
    await page.goto('/');
    await waitForMapReady(page);
    const b = badge(page, OPEN);
    await expect(b.locator('[data-badge="open"]')).toBeAttached();
    await expect(b.locator('[data-marker-line]')).toHaveText('Open');
    await expect(b).toHaveAttribute('aria-label', /, open$/);
  });

  test('a contested section badge has swords and names its holder', async ({ page }) => {
    await page.goto('/');
    await waitForMapReady(page);
    const b = badge(page, ARCH);
    await expect(b.locator('[data-badge="contested"]')).toBeAttached();
    await expect(b.locator('[data-marker-line]')).toHaveText('Low Tide holds, contested');
    await expect(b).toHaveAttribute('aria-label', 'Arch, contested, Low Tide and Granite');
    await expect(b).toHaveAttribute('data-badge-state', 'Contested');
  });

  test('tapping a section badge rings it citron and opens the section sheet with crew standings', async ({ page }) => {
    await page.goto('/');
    await waitForMapReady(page);
    await badge(page, ARCH).click();
    await expect(badge(page, ARCH).locator('[data-selected-ring]')).toBeAttached();
    const sheet = page.locator('[data-gym-sheet]');
    await expect(sheet.getByRole('heading', { level: 2 })).toContainText('Arch');
    const standings = sheet.locator('[data-section-standings]');
    await expect(standings.locator('[data-standing-row]')).toHaveCount(2);
    await expect(standings).toContainText('Your crew');
    await expect(standings).toContainText('Granite');
    await expect(sheet.locator('[data-section-added]')).toContainText('You');
  });

  test('tapping a wall on the Crew Map says which section it counts toward', async ({ page }) => {
    await page.goto('/');
    await waitForMapReady(page);
    // Any Arch-section wall a finger can reach: at phone width the Arch badge covers the Arch wall itself.
    let p: { x: number; y: number } | null = null;
    for (const w of wallsIn(ARCH)) if ((p = await wallHitPoint(page, w.id))) break;
    expect(p).not.toBeNull();
    await page.mouse.click(p!.x, p!.y);
    await expect(page.locator('[data-area-line]')).toHaveText(/^Counts toward the Arch\.$/);
    expect(wallsIn(ARCH).length).toBeGreaterThan(0);
  });

  test('switching to Individual shows no tier selector and no section badges', async ({ page }) => {
    await page.goto('/');
    await waitForMapReady(page);
    await page.getByRole('radio', { name: 'Individual' }).click();
    await expect(page.locator('[data-map-header]')).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Tier' })).toHaveCount(0);
    await expect(page.locator('[data-area-markers] [data-area-id]')).toHaveCount(0);
    await expect(page.locator('[data-crew-legend]')).toHaveCount(0);
    await expect(page.locator('[data-map-header]')).toHaveText(/^\d+ held( · \d+ contested)?$/);
  });

  test('the map key lists the crew signals on Crew and the individual signals on Individual', async ({ page }) => {
    await page.goto('/');
    await waitForMapReady(page);
    await page.locator('[data-open-key]').click();
    const key = page.locator('[data-map-key]');
    await expect(key.locator('[data-key-row]')).toHaveCount(4);
    await expect(key).toContainText('Floor ink');
    await expect(key).not.toContainText('Pins');
    await expect(key).toContainText('Badge');
    await expect(key).not.toContainText('Bounty');
    await page.keyboard.press('Escape');
    await page.getByRole('radio', { name: 'Individual' }).click();
    await page.locator('[data-open-key]').click();
    await expect(key.locator('[data-key-row]')).toHaveCount(6);
    await expect(key).toContainText('Wall ink');
    await expect(key).toContainText('Trophy bounty');
    await expect(key).toContainText('Lightning bounty');
    await expect(key).not.toContainText('Floor ink');
  });

  test('tapping Sections closes an open Key, so the key never covers the sheet', async ({ page }) => {
    await page.goto('/');
    await waitForMapReady(page);
    await page.locator('[data-open-key]').click();
    await expect(page.locator('[data-map-key]')).toHaveCount(1);
    await page.locator('[data-open-zones]').click();
    await expect(page.locator('[data-gym-sheet]')).toBeVisible();
    await expect(page.locator('[data-map-key]')).toHaveCount(0);
  });

  test('the Sections button opens the gym sheet with a row per section', async ({ page }) => {
    await page.goto('/');
    await waitForMapReady(page);
    await page.locator('[data-open-zones]').click();
    await expect(page.locator('[data-gym-sheet]')).toBeVisible();
    await expect(page.locator('[data-gym-sheet] [data-area-row]')).toHaveCount(6);
  });
});

// Arch is Granite's (500 to Low Tide's 400). You hold Portside (350 to Driftwood's 250), so two sends take Arch, and then Portside goes to Driftwood.
const PORTSIDE = 'sst-r4503';
const costState = () => {
  const state = crewMapState();
  const std = (side: string, raw: number) => ({ side, raw, repeat: 0, adjusted: raw, held: 1 });
  const keep = (id: string) => state.crewMap.sections.find((x) => x.regionId === id)!;
  const sections = [
    { ...keep(ARCH), holder: 'cA', contested: false, challenger: null, standings: [std('cA', 500), std('crew1', 400)], contributions: [] },
    { ...keep(PORTSIDE), holder: 'crew1', contested: false, challenger: null, standings: [std('crew1', 350), std('cB', 250)], contributions: [] },
    { ...keep(OPEN), holder: null, contested: false, challenger: null, standings: [], contributions: [] },
  ];
  return { ...state, crewMap: { ...state.crewMap, sections } };
};

test('a section sheet says what it takes, and what it costs', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await serve(page, costState());
  await page.goto('/');
  await waitForMapReady(page);
  await badge(page, ARCH).click();
  const stats = page.locator('[data-gym-sheet] [data-section-stats]');
  await expect(stats.locator('[data-section-sentence]')).toContainText('2 sends takes the Arch.');
  await expect(stats.locator('[data-section-sentence]')).toContainText('The Pearl would go to');
  await expect(stats.locator('[data-section-bar]')).toBeVisible();
});

test('a signed-out section sheet shows the scores and the bar, and no sentence about sends', async ({ page }) => {
  await mockCrew(page, null);
  await serve(page);
  await page.goto('/');
  await waitForMapReady(page);
  await badge(page, ARCH).click();
  const sheet = page.locator('[data-gym-sheet]');
  await expect(sheet.locator('[data-section-stats]')).toBeVisible();
  await expect(sheet.locator('[data-section-bar]')).toBeVisible();
  await expect(sheet.locator('[data-section-sentence]')).toHaveCount(0);
  await expect(sheet).not.toContainText(/send/i);
});

test('picking a crew ink in Crew recolours that crew\'s sections for other viewers', async ({ browser, page, baseURL }, info) => {
  const picked = INKS.find((i) => i.id !== defaultInk('crew1') && i.id !== defaultInk('cA'))!;
  const server = { ink: null as string | null }; // what the "server" has stored for Low Tide
  const state = () => crewMapState({ crew1: server.ink });

  // Member A: on the Crew screen, picks the ink.
  await mockCrew(page, ME_IN_CREW, CREW);
  await page.unroute('**/api/crews/mine*');
  await page.route('**/api/crews/mine*', (r) => r.fulfill(json({ ...CREW, ink: server.ink })));
  await page.route('**/api/crews/ink', (r) => ((server.ink = (r.request().postDataJSON() as { ink: string }).ink), r.fulfill(json({ ok: true }))));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymFixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill(json({ layers: areaLayers(), asOf: Date.now(), ...state() })));
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());

  // Viewer B: another climber in a different crew, in their own context.
  const other = await browser.newContext({
    ...info.project.use,
    baseURL,
    storageState: { cookies: [], origins: [{ origin: new URL(baseURL!).origin, localStorage: [{ name: 'vekt.gym', value: 'sst' }, { name: 'vekt:mapView', value: 'crew' }] }] },
  });
  const b = await other.newPage();
  await mockCrew(b, { ...ME, id: 'u9', crewId: 'cB' }, { ...CREW, id: 'cB', name: 'Driftwood' });
  await b.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymFixture }));
  await b.route('**/api/gyms/sst/state', (r) => r.fulfill(json({ layers: areaLayers(), asOf: Date.now(), ...state() })));
  await b.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());

  await b.goto('/');
  await waitForMapReady(b);
  await expect(b.locator(`[data-floor-ink="${picked.hex}"]`)).toHaveCount(0);

  await page.goto('/settings');
  await page.getByRole('radiogroup', { name: 'Crew ink' }).getByRole('radio', { name: picked.name }).click();
  await expect.poll(() => server.ink).toBe(picked.id);

  await b.reload();
  await waitForMapReady(b);
  // Low Tide holds Arch (contested) and Zones 6 area: B sees them in the picked ink.
  await expect(b.locator(`[data-floor-ink="${picked.hex}"]`).first()).toBeAttached();
  await expect(b.locator(`[data-area-markers] [data-area-id="sst-r4500"]`)).toHaveAttribute('data-ink', picked.hex);
  await other.close();
});

test('the TV still shows the crew view', async ({ page }, info) => {
  test.skip(info.project.name.replace('old-', '') !== 'desktop', 'the TV page is built for 1920×1080');
  await mockCrew(page, null);
  await serve(page);
  await page.route('**/api/gyms/sst/crews', (r) => r.fulfill(json(TvCrewsSchema.parse({ crews: [{ id: 'crew1', name: 'Low Tide', points: 7, walls: 3 }, { id: 'cA', name: 'Granite', points: 5, walls: 2 }] }))));
  await page.goto('/tv/sst');
  await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
  await expect(page.getByTestId('tv-title')).toBeVisible();
  await expect(page.locator('[data-area-markers] [data-area-id]')).toHaveCount(0);
  await expect(page.getByRole('radiogroup', { name: 'Map view' })).toHaveCount(0);
  // The crew view: the crews panel, the top holders, and the walls print the holding side's ink.
  const crews = page.getByRole('heading', { name: 'Crews' }).locator('xpath=ancestor::*[self::section or self::div][1]');
  await expect(crews).toContainText('Low Tide');
  await expect(crews).toContainText('Granite');
  await expect(page.getByTestId('tv-holders')).toBeVisible();
  const arch = gym.walls.find((w) => w.name === 'Arch')!;
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${arch.id}"]`)).toHaveAttribute('data-mood', 'held');
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${arch.id}"] [data-fk]:not([data-floor])`).first()).toHaveAttribute('data-ink', 'c'); // the TV forces "mine": every held wall prints in c
});

const withPads = () => JSON.stringify({ ...gym, gym: { ...gym.gym, pads: JSON.parse(readFileSync(new URL('../../worker/data/sst-pads.json', import.meta.url), 'utf8')) } });

test.describe('Pads on the Crew Map', () => {
  test.beforeEach(async ({ page }) => {
    await mockCrew(page, ME_IN_CREW, CREW);
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    (page as Page & { errors?: string[] }).errors = errors;
  });

  // The Memorial City payload has no `pads`: the fixture gym (also without any) stands in for it.
  test('Memorial City has no pads and draws floors as before', async ({ page }) => {
    await serve(page);
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator('[data-floor-pad]')).toHaveCount(0);
    await expect(page.locator('[data-floor-section]').first()).toBeAttached();
    expect((page as Page & { errors?: string[] }).errors).toEqual([]);
  });

  test('a held section fills its traced pad, with its lip', async ({ page }) => {
    await serve(page, crewMapState(), withPads());
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator(`[data-floor-pad="${ARCH}"]`)).toHaveCount(1);
    await expect(page.locator('[data-floor-lip]').first()).toBeAttached();
    expect((page as Page & { errors?: string[] }).errors).toEqual([]);
  });
});
