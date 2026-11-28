import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LogRequest } from '@vekt/shared';
import { waitForMapReady } from './ready';

// LOG checkpoint screenshots. Opt-in: SHOTS=1 npx playwright test log-shots
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const SST = { latitude: 29.7712244, longitude: -95.3774621 };
const json = (r: Route, body: unknown) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });

test.skip(!process.env.SHOTS, 'set SHOTS=1 to write checkpoint screenshots');

const shot = async (page: Page, name: string) => {
  const { width, height } = page.viewportSize()!;
  await page.screenshot({ path: `docs/checkpoints/shots/04-log-${name}-${width}x${height}.png` });
};

async function setup(page: Page, opts: { offline?: () => boolean } = {}) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: 1 }));
  await page.route('**/api/me?gym=*', (r) =>
    json(r, {
      id: 'u1',
      displayName: 'Moss Back',
      birthYear: 1990,
      profileComplete: true, termsAccepted: true,
      tier: { tier: 'CORE', provisional: false },
      kaya: { linked: false },
      crewId: null,
      grade: { consistent: null, hardest: null },
    }),
  );
  await page.route('**/api/log', (r) => {
    if (opts.offline?.()) return r.abort('internetdisconnected');
    const req = r.request().postDataJSON() as LogRequest;
    return json(r, {
      accepted: req.sends.map((s) => ({
        clientId: s.clientId,
        ascentId: `a-${s.clientId}`,
        points: s.geo ? 100 : 0,
        kind: 'at',
        countsForTerritory: Boolean(s.geo),
        ...(s.geo ? {} : { reason: 'unverified' }),
      })),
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
  await chips.nth(0).click(); // sent
  await chips.nth(1).click(); // flash
  await chips.nth(1).click();
  await page.waitForTimeout(400);
  return sheet;
}

test.describe('granted', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('shot sheet + payoff', async ({ page }) => {
    const sheet = await setup(page);
    await shot(page, 'sheet');
    await sheet.getByRole('button', { name: /^LOG 3/ }).click();
    await page.waitForTimeout(260);
    await shot(page, 'payoff');
    await expect(page.locator('[data-payoff]')).toHaveCount(0);
    await shot(page, 'saved');
  });

  test('shot waiting to sync', async ({ page, context }) => {
    let offline = false;
    const sheet = await setup(page, { offline: () => offline });
    offline = true;
    await context.setOffline(true);
    await sheet.getByRole('button', { name: /^LOG 3/ }).click();
    await expect(page.locator('[data-queue-banner]')).toBeVisible();
    await expect(page.locator('[data-payoff]')).toHaveCount(0);
    await shot(page, 'waiting');
  });
});

test('shot unverified notice', async ({ page }) => {
  const sheet = await setup(page);
  await sheet.getByRole('button', { name: /^LOG 3/ }).click();
  await expect(sheet.locator('[data-log-notice]')).toBeVisible();
  await expect(page.locator('[data-payoff]')).toHaveCount(0);
  await shot(page, 'unverified');
});

test("shot another player's sends", async ({ page }) => {
  let offline = true;
  const sheet = await setup(page, { offline: () => offline });
  await sheet.getByRole('button', { name: /^LOG 3/ }).click();
  await expect(page.locator('[data-queue-banner]')).toBeVisible();
  await page.route('**/api/me?gym=*', (r) =>
    json(r, {
      id: 'u2',
      displayName: 'Second Climber',
      birthYear: 1990,
      profileComplete: true, termsAccepted: true,
      tier: { tier: 'BASE', provisional: true },
      kaya: { linked: false },
      crewId: null,
      grade: { consistent: null, hardest: null },
    }),
  );
  await page.reload();
  offline = false;
  await expect(page.locator('[data-queue-others]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await shot(page, 'others');
});
