import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LogRequest, Profile } from '@vekt/shared';
import { ME, PROGRESS } from './profile.fixture';

// First slice (2026-11-24 reset): log a climb → tick moment → map and You update.
// Opt-in screenshots: SHOTS=1 npx playwright test slice-shots --project=mobile
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const SST = { latitude: 29.7712244, longitude: -95.3774621 };
const json = (r: Route, body: unknown) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });

const shot = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  const { width, height } = page.viewportSize()!;
  await page.screenshot({ path: `docs/checkpoints/shots/slice-${name}-${width}x${height}.png` });
};

test.use({ geolocation: SST, permissions: ['geolocation'] });

test('log two climbs, celebrate, then the wall and You update', async ({ page }) => {
  const arch = gym.walls.find((w) => w.name === 'Arch')!;
  let profile: Profile = { ...PROGRESS };
  let logged = 0;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) =>
    json(r, {
      asOf: 1,
      layers: [
        {
          key: `${arch.id}:CORE`, unit: arch.id, unitKind: 'wall', tier: 'CORE',
          holder: { userId: 'r1', displayName: 'Ana' }, heldPct: 0.62, contested: false, fading: false,
          standings: [
            { userId: 'r1', displayName: 'Ana', live: 420 },
            { userId: 'me', displayName: 'Mat', live: 310 },
            { userId: 'r2', displayName: 'Jules', live: 180 },
          ],
        },
      ],
    }),
  );
  await page.route('**/api/me?gym=*', (r) => json(r, ME));
  await page.route('**/api/me/profile', (r) => json(r, profile));
  await page.route('**/api/log', (r) => {
    const req = r.request().postDataJSON() as LogRequest;
    logged += req.sends.length;
    profile = { ...profile, xp: profile.xp + req.sends.length * 10, xpToNext: profile.xpToNext - req.sends.length * 10 };
    return json(r, {
      accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at', countsForTerritory: true })),
      rejected: [],
      tier: { tier: 'CORE', provisional: false },
    });
  });

  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await shot(page, '1-map');

  await page.locator(`[data-layer="base"] [data-wall-id="${arch.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog');
  await sheet.waitFor();
  await page.waitForTimeout(400);
  await shot(page, '2-sheet');

  const rows = sheet.locator('button[data-state]:not([aria-label*="ungraded"])');
  await rows.nth(0).click(); // sent
  await rows.nth(1).click();
  await rows.nth(1).click(); // flash
  await expect(sheet.getByRole('button', { name: 'LOG 2' })).toBeEnabled();
  await shot(page, '3-picked');

  // LOG: the map reacts first (band, flood, wave), then the tick moment celebrates it.
  await sheet.getByRole('button', { name: 'LOG 2' }).click();
  await expect(page.locator('[data-layer="base"] [data-band]').first()).toBeAttached();
  await page.waitForTimeout(400);
  await shot(page, '4-reaction');
  const moment = page.locator('[data-tick-moment]');
  await expect(moment).toBeVisible({ timeout: 6000 });
  await expect(moment.getByRole('heading')).toHaveText('Climbs logged!');
  await page.waitForTimeout(1600);
  await shot(page, '5-moment');

  await moment.getByRole('button', { name: 'Continue' }).click();
  await expect(moment).toHaveCount(0);
  await expect(sheet.locator('[data-log-result]')).toContainText('saved');
  await page.waitForTimeout(300);
  await shot(page, '6-saved');
  expect(logged).toBe(2);

  await page.getByRole('link', { name: 'You' }).click();
  // the level bar counts down to the next level: 20 XP fewer to go
  await expect(page.locator('[data-xp]')).toHaveText(`${(PROGRESS.xpToNext - 20).toLocaleString('en-US')} XP`);
  await page.waitForTimeout(300);
  await shot(page, '7-you');
  expect(errors).toEqual([]);
});
