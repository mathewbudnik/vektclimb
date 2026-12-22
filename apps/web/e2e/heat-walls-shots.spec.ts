import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { waitForMapReady } from './ready';

// Screenshots of the Traffic layer's heat for the owner (owner pick C2, 2026-12-18: a band on the floor at the foot of each
// climbing face, reaching further out where the wall is busier; the Arch a round patch inside its floor zone). Not a test of
// behaviour: it only fails if the map does not load or the page logs an error. It shoots the whole gym at the four quarter
// turns, then Hummingbird (Zone 7), the Arch, Pearl, Geo (Zones 21 and 22) and Comp Wall (Zone 13) close up, into
// docs/screenshots/heat-walls/c2/ with SHOTS=1 (HEAT_TAG names the files). HEAT_MOCK=area swaps the week of traffic across all of Silver
// Street for one busy area (two busy clusters, a quiet rest); HEAT_MOCK=heavy is a week when every wall is busy and three
// are busier (only those three should show: owner 2026-12-18, hotspots, not the whole gym glowing); HEAT_MOCK=all makes
// every climb equally busy, so there is no hotspot and every wall's band shows at once (a check for bleed between walls).
// The older files in docs/screenshots/heat-walls/ are the band/face/wash styles and the radial heat before them.
// The run will not start if port 4173 is taken (another session's server): pick a free one with E2E_PORT.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const json = (r: Route, body: unknown) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

// Two busy clusters on neighbouring walls (Zone 7 and Zone 12, Zone 6 beside them), a stretch on Zone 11, one lone busy
// climb on Zone 15, and every other wall quiet.
const BUSY: Record<string, (i: number, n: number) => number> = {
  'sst-w4493': (i, n) => (i < n * 0.6 ? 30 - i : 2),
  'sst-w4499': (i, n) => (i > n * 0.3 && i < n * 0.8 ? 26 : 1),
  'sst-w4487': (i) => (i < 3 ? 20 : 0),
  'sst-w4498': (i, n) => (i > n * 0.5 ? 22 : 0),
  'sst-w4502': (i) => (i === 4 ? 24 : 0),
};
const area: Record<string, number> = {};
for (const w of gym.walls) {
  const rule = BUSY[w.id];
  if (!rule) continue;
  const list = gym.climbs.filter((c) => c.wallId === w.id && c.gradeNumeric !== null);
  list.forEach((c, i) => {
    const n = rule(i, list.length);
    if (n > 0) area[c.id] = n;
  });
}

// A week across the whole gym: three hot zones (Hummingbird's Zone 7, Arch, Zone 17), several middling, a few dead, the
// rest a send or two here and there. Within a wall the counts wander (a fixed pseudo-random walk), so stretches differ.
const LEVEL: Record<string, number> = {
  'sst-w4493': 30,
  'sst-w4497': 26,
  'sst-w4505': 22,
  'sst-w4492': 10,
  'sst-w4489': 8,
  'sst-w4494': 11,
  'sst-w4500': 9,
  'sst-w4501': 12,
  'sst-w4507': 8,
  'sst-w4509': 10,
  'sst-w4503': 9,
  'sst-w4499': 13,
  'sst-w4490': 0,
  'sst-w4491': 0,
  'sst-w4511': 0,
  'sst-w4504': 0,
  'sst-w4510': 0,
};
const week: Record<string, number> = {};
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
for (const w of gym.walls) {
  const level = LEVEL[w.id] ?? 2;
  gym.climbs
    .filter((c) => c.wallId === w.id && c.gradeNumeric !== null)
    .forEach((c) => {
      const n = Math.round(level * (0.35 + 0.9 * rand()));
      if (n > 0) week[c.id] = n;
    });
}
// A heavy week: every climb 10 to 30 sends, Hummingbird's Zone 7, the Arch and Zone 17 about twice the rest.
const HEAVY: Record<string, number> = { 'sst-w4493': 30, 'sst-w4497': 26, 'sst-w4505': 24 };
const heavy: Record<string, number> = {};
for (const w of gym.walls) {
  const level = HEAVY[w.id] ?? 10 + ((w.id.charCodeAt(w.id.length - 1) * 7) % 11);
  gym.climbs
    .filter((c) => c.wallId === w.id && c.gradeNumeric !== null)
    .forEach((c) => {
      heavy[c.id] = Math.max(1, Math.round(level * (0.35 + 0.9 * rand())));
    });
}
const MOCK = (['area', 'all', 'heavy'] as const).find((m) => m === process.env.HEAT_MOCK) ?? 'gym';
const all = Object.fromEntries(gym.climbs.filter((c) => c.gradeNumeric !== null).map((c) => [c.id, 20]));
const counts = { gym: week, all, area, heavy }[MOCK];

async function serve(page: Page) {
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/me?gym=*', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' }));
  await page.route('**/api/gyms/sst/popularity', (r) => json(r, { since: new Date().toISOString(), climbs: counts }));
}

/** Open the map with the Traffic layer on. */
async function openTraffic(page: Page) {
  await page.goto('/?mapfirst=1');
  await waitForMapReady(page);
  await page.locator('[data-control="layers"]').click();
  await page.locator('[data-layers-menu] [data-menu-row]').filter({ hasText: 'Traffic' }).click();
  await expect(page.locator('[data-heat-canvas]')).toBeAttached();
  await page.waitForTimeout(700);
}

/** Turn the map a quarter turn to the right (two 45° steps). */
async function quarterTurn(page: Page) {
  const vp = page.locator('[data-map-viewport]');
  for (let i = 0; i < 2; i++) {
    const at = Number(await vp.getAttribute('data-angle'));
    await page.locator('[data-control="turn-right"]').click();
    await expect.poll(async () => Number(await vp.getAttribute('data-angle'))).toBe((at + 45) % 360);
  }
  await page.waitForTimeout(700);
}

/** Close in on a wall: wheel in over it. */
async function closeIn(page: Page, wallId: string) {
  const box = (await page.locator(`[data-layer="base"] [data-walls] > [data-wall-id="${wallId}"]`).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(1200);
}

test('Traffic heat', async ({ page }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  // The signed-out /api/me answers 401 on purpose: that one is not an error of the page.
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('status of 401') && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await serve(page);
  await openTraffic(page);
  const dir = `docs/screenshots/heat-walls/c2/${MOCK === 'gym' ? '' : `${MOCK}-`}${process.env.HEAT_TAG ?? 'c2'}-${info.project.name}`;
  // The map opens at 45°: one step left squares it up, then four quarter turns.
  const vp = page.locator('[data-map-viewport]');
  const opened = Number(await vp.getAttribute('data-angle'));
  if (opened % 90 !== 0) {
    await page.locator('[data-control="turn-left"]').click();
    await expect.poll(async () => Number(await vp.getAttribute('data-angle'))).toBe((opened + 315) % 360);
  }
  await page.waitForTimeout(700);
  for (let turn = 0; turn < 4; turn++) {
    if (process.env.SHOTS) await page.screenshot({ path: `${dir}-gym-${await vp.getAttribute('data-angle')}.png` });
    await quarterTurn(page);
  }
  const close: [string, string][] = [
    ['hummingbird', 'sst-w4493'],
    ['arch', 'sst-w4497'],
    ['pearl', 'sst-w4503'],
    ['geo', 'sst-w4509'],
    ['comp', 'sst-w4500'],
  ];
  for (const [name, wallId] of close) {
    await openTraffic(page);
    await closeIn(page, wallId);
    if (process.env.SHOTS) await page.screenshot({ path: `${dir}-${name}.png` });
  }
  expect(errors).toEqual([]);
});
