import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LogRequest } from '@vekt/shared';
import { board } from './fixtures/league';
import { CREW, ME_IN_CREW, mockCrew } from './crew.fixture';
import { ME as PROFILE_ME, mockGameOn, mockProfile } from './profile.fixture';
import { areaLayers, crewMapState, mockAreas } from './areas.fixture';
import { waitForMapReady } from './ready';

// Every screen off the map, in both modes, against mocked data. With SHOTS=1 it writes docs/screenshots/theme-modes/<screen>-<theme>-<project>.png.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const SST = { latitude: 29.7712244, longitude: -95.3774621 };
const json = (r: Route, body: unknown) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
const THEMES = ['dark'] as const;

const shot = async (page: Page, screen: string, theme: string) => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const project = test.info().project.name;
  if (process.env.SHOTS) await page.screenshot({ path: `docs/screenshots/theme-modes/${screen}-${theme}-${project}.png`, fullPage: true });
};

const bg = (page: Page, sel: string) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor);

async function mockMap(page: Page) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: 1 }));
  await page.route('**/api/gyms/sst/league*', (r) => json(r, board()));
  await page.route('**/api/auth/providers', (r) => json(r, { google: true, magicLink: false, preview: true }));
}

for (const theme of THEMES) {
  test.describe(theme, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
    });

    test('stack', async ({ page }) => {
      await mockMap(page);
      await mockCrew(page, ME_IN_CREW);
      await page.goto('/stack');
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 18, 20)');
      await page.locator('[data-board] [data-row]').first().waitFor();
      await shot(page, 'stack', theme);
    });

    test('maps and section sheet', async ({ page }) => {
      await mockCrew(page, ME_IN_CREW, CREW);
      await mockAreas(page, areaLayers(), crewMapState());
      await page.goto('/');
      await waitForMapReady(page);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(700);
      await shot(page, 'crew-map', theme);
      if (theme === 'dark') {
        // An unheld wall face is a tile, not the canvas.
        const fills = await page.locator('[data-layer="base"] [data-fk] > polygon:first-child').evaluateAll((els) => els.map((e) => getComputedStyle(e).fill));
        expect(fills).toContain('rgb(28, 28, 31)'); // dark --tile #1C1C1F (Strava pass)
      }
      await page.locator('[data-area-markers] [data-badge-state="Contested"]').click();
      await page.locator('[data-sheet-view="area"]').waitFor();
      await page.waitForTimeout(900);
      await shot(page, 'section-sheet', theme);
      await page.getByRole('button', { name: 'Close walls' }).click();
      await page.getByRole('radio', { name: 'Individual' }).click();
      await page.waitForTimeout(900);
      await shot(page, 'individual-map', theme);
    });

    test('crew', async ({ page }) => {
      await mockCrew(page, ME_IN_CREW, CREW);
      await page.goto('/settings'); // the Crew tab became Feed; the crew itself lives in Settings
      await page.locator('[data-settings-crew] [data-roster]').waitFor();
      await shot(page, 'crew', theme);
    });

    test('profile', async ({ page }) => {
      await mockProfile(page, PROFILE_ME);
      await mockGameOn(page);
      await page.goto('/profile');
      await page.locator('[data-level]').first().waitFor();
      await shot(page, 'profile', theme);
    });

    test('settings', async ({ page }) => {
      await mockProfile(page, PROFILE_ME);
      await page.route('**/api/auth/providers', (r) => json(r, { google: false, magicLink: false, preview: true }));
      await page.goto('/settings');
      await expect(page.getByLabel('Display name').last()).toHaveValue('Mat');
      await shot(page, 'settings', theme);
    });

    test('privacy', async ({ page }) => {
      await page.route('**/api/**', (r) => r.abort());
      await page.goto('/privacy');
      await expect(page.getByRole('heading').first()).toBeVisible();
      await shot(page, 'privacy', theme);
    });

    test('signed out', async ({ page }) => {
      await page.route('**/api/auth/providers', (r) => json(r, { google: true, magicLink: false, preview: true }));
      await mockCrew(page, null);
      await page.goto('/onboarding');
      await page.locator('form[aria-label="Preview sign-in"]').waitFor();
      await shot(page, 'signed-out', theme);
    });

    test.describe('send moment', () => {
      test.use({ geolocation: SST, permissions: ['geolocation'] });
      test('sheet, button and tick moment', async ({ page }) => {
        await mockMap(page);
        await page.route('**/api/me?gym=*', (r) => json(r, { ...PROFILE_ME, displayName: 'Moss Back' }));
        await page.route('**/api/log', (r) => {
          const req = r.request().postDataJSON() as LogRequest;
          return json(r, {
            accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at', countsForTerritory: true })),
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
        await page.evaluate(() => document.fonts.ready);
        const chips = sheet.locator('button[data-state]');
        await chips.nth(0).click();
        await chips.nth(1).click();
        await page.waitForTimeout(400);
        await shot(page, 'wall-sheet', theme);

        if (theme === 'dark') {
          // Tiles lift off the canvas.
          const body = await bg(page, 'body');
          const sheetBg = await sheet.evaluate((e) => getComputedStyle(e).backgroundColor);
          expect(sheetBg).not.toBe(body);
          // The primary button keeps its indigo and white text.
          const log = sheet.getByRole('button', { name: /^Log \d/ });
          expect(await log.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 79, 163)'); // --indigo, pink since 2026-12-20
          expect(await log.evaluate((e) => getComputedStyle(e).color)).toBe('rgb(26, 11, 61)');
        }

        await sheet.getByRole('button', { name: /^Log \d/ }).click();
        await page.locator('[data-tick-moment]').waitFor();
        await page.waitForTimeout(1800);
        await shot(page, 'tick-moment', theme);
      });
    });
  });
}
