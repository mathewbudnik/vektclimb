import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { inkHex, type GymPayload } from '@vekt/shared';
import { waitForMapReady } from './ready';

// The Territory layer on the map-first map (owner 2026-12-19): held walls wear their holder's ink, a bar shows the gym's shares.
const gym = JSON.parse(readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const ME = { id: 'me', displayName: 'Moss Back', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, ink: 'pink', grade: { consistent: null, hardest: null } };
const ME_ON = { userId: 'me', displayName: 'Moss Back', ink: 'pink' };
const ANA = { userId: 'ana', displayName: 'Ana', ink: 'teal' };
const ROOK = { userId: 'char-rook', displayName: 'Rook', ink: 'aqua', character: true };
const ARCH = 'sst-w4497';
const held = (unit: string, holder: object, standings: object[]) => ({ key: unit, unit, unitKind: 'wall', tier: 'CORE', holder, heldPct: 0.6, contested: false, fading: false, standings });
const LAYERS = [
  held(ARCH, ME_ON, [{ ...ME_ON, live: 200.4 }, { ...ANA, live: 90 }]),
  ...['sst-w4492', 'sst-w4488', 'sst-w4489'].map((id) => held(id, ANA, [{ ...ANA, live: 310 }, { ...ME_ON, live: 120 }])),
  held('sst-w4508', ROOK, [{ ...ROOK, live: 150 }]),
];
const TERRITORY = { territory: [{ areas: [], gym: { holder: null, counts: {}, endsAt: Date.now() + 1e9 } }], sides: {}, timeZone: 'America/Chicago' };

async function open(page: Page, o: { game?: boolean; signedIn?: boolean; layers?: object[] } = {}) {
  const { game = true, signedIn = true, layers = LAYERS } = o;
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  await page.route('**/api/gyms/sst', (r) => json(r, { ...gym, gym: { ...gym.gym, game } }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers, asOf: Date.now(), ...TERRITORY }));
  await page.route('**/api/me?gym=*', (r) => (signedIn ? json(r, ME) : json(r, { error: 'unauthorized' }, 401)));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [], flashedIds: [] }));
  await page.goto('/?mapfirst=1');
  await waitForMapReady(page);
}
const row = (page: Page) => page.locator('[data-layers-menu] [data-menu-row]').filter({ hasText: 'Territory' });
async function territory(page: Page) {
  await page.locator('[data-control="layers"]').click();
  await row(page).click();
  await expect(page.locator('[data-control="layers"]')).toHaveAttribute('data-layer-on', 'territory');
}
const top = (page: Page, id: string) => page.locator(`[data-zone-edge="${id}"]`).first();
const bar = (page: Page) => page.locator('[data-territory-bar]');

test('no Territory row where the game is off', async ({ page }) => {
  await open(page, { game: false });
  await page.locator('[data-control="layers"]').click();
  await expect(page.locator('[data-layers-menu]')).toBeVisible();
  await expect(row(page)).toHaveCount(0);
});

test('held walls take their holder’s ink and the rest keep the gym’s colours; off again, nothing is left', async ({ page }) => {
  await open(page);
  const own = { arch: await top(page, ARCH).getAttribute('stroke'), free: await top(page, 'sst-w4507').getAttribute('stroke') };
  await territory(page);
  await expect(top(page, ARCH)).toHaveAttribute('stroke', inkHex('pink'));
  await expect(top(page, 'sst-w4492')).toHaveAttribute('stroke', inkHex('teal'));
  await expect(top(page, 'sst-w4508')).toHaveAttribute('stroke', inkHex('aqua'));
  expect(await top(page, 'sst-w4507').getAttribute('stroke')).toBe(own.free);
  await page.locator('[data-control="layers"]').click();
  await row(page).click();
  await expect(top(page, ARCH)).toHaveAttribute('stroke', own.arch!);
  await expect(bar(page)).toHaveCount(0);
});

test('the bar: you first, a game character says so; names go, a tap brings them back, a name shows only their walls', async ({ page }) => {
  await open(page);
  const freeArch = await top(page, ARCH).getAttribute('stroke');
  await territory(page);
  await expect(page.locator('[data-share-name]')).toHaveText([/You\s*4%/, /Ana\s*12%/, /Rook \(game\)\s*4%/]);
  await expect(page.locator('[data-share]')).toHaveCount(3);
  const box = (await bar(page).boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect(bar(page)).toHaveAttribute('data-names', 'false', { timeout: 6000 });
  await bar(page).locator('button').first().click();
  await expect(bar(page)).toHaveAttribute('data-names', 'true');
  await page.locator('[data-share-name="ana"]').click();
  await expect(top(page, ARCH)).toHaveAttribute('stroke', freeArch!);
  await expect(top(page, 'sst-w4492')).toHaveAttribute('stroke', inkHex('teal'));
  await page.locator('[data-share-name="ana"]').click();
  await expect(top(page, ARCH)).toHaveAttribute('stroke', inkHex('pink'));
});

test('close in the bar goes, and the button at the top has the wall’s score; the whole gym brings the bar back', async ({ page }) => {
  await open(page);
  await page.goto('/?mapfirst=1&wall=sst-w4492');
  await waitForMapReady(page);
  await expect(page.locator('[data-control="place"]')).toBeVisible();
  await expect(page.locator('[data-wall-score]')).toHaveCount(0);
  await territory(page);
  await expect(page.locator('[data-wall-score]')).toHaveText(/Ana 310\s*You 120/);
  await expect(bar(page)).toHaveCSS('opacity', '0');
  await page.locator('[data-control="back"]').click();
  await expect(bar(page)).toHaveCSS('opacity', '1');
  await expect(bar(page)).toHaveAttribute('data-names', 'true');
});

test('every held wall a game character’s: three names on one line, and the top button clear of the others', async ({ page }) => {
  const who = ['Pebble', 'Marlow', 'Vesper'].map((n) => ({ userId: `char-${n}`, displayName: n, ink: 'teal', character: true }));
  await open(page, { layers: ['sst-w4497', 'sst-w4492', 'sst-w4488'].map((id, i) => held(id, who[i]!, [{ ...who[i]!, live: 1240 }, { ...ME_ON, live: 1110 }])) });
  await territory(page);
  const names = page.locator('[data-share-name]');
  await expect(names).toHaveText([/You\s*0%/, /\(game\)\s*4%/, /\(game\)\s*4%/]);
  const boxes = await names.evaluateAll((els) => els.map((e) => ({ y: e.getBoundingClientRect().y, cut: [...e.querySelectorAll('span')].some((s) => s.scrollWidth > s.clientWidth) })));
  expect(new Set(boxes.map((b) => b.y)).size).toBe(1);
  expect(boxes.some((b) => b.cut)).toBe(false);
  await page.goto('/?mapfirst=1&wall=sst-w4492');
  await waitForMapReady(page);
  await territory(page);
  await expect(page.locator('[data-wall-score]')).toHaveText(/Marlow \(game\) 1240\s*You 1110/);
  const place = (await page.locator('[data-control="place"]').boundingBox())!;
  expect(place.x + place.width).toBeLessThan((await page.locator('[data-control="back"]').boundingBox())!.x);
});

test('signed out: the bar has no you', async ({ page }) => {
  await open(page, { signedIn: false });
  await territory(page);
  await expect(page.locator('[data-share-name]')).toHaveText([/Ana/, /Rook/, /Moss Back/]); // the fixture's "me" is just another climber here
});
