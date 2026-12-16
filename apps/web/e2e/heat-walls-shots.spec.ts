import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { waitForMapReady } from './ready';

// Screenshots of the Traffic layer's heat on one busy area, for the owner to compare the wall-hugging heat styles
// (owner 2026-12-16: "a shape that spreads along the walls"). Not a test of behaviour: it only fails if the map does not load.
// HEAT_STYLES=band,face,wash picks which styles to shoot (each is `?heat=<style>`); the files go to docs/screenshots/heat-walls/.
// The `before-*` files are the old radial heat, shot with this spec and HEAT_STYLES=before on origin/main's HeatCanvas.tsx and
// MapFirstLayer.tsx (a6e756a3): on this branch `before` is not a style and falls back to the default, so do not re-shoot them here.
// HEAT_MOCK=gym swaps the one-area mock for a week of traffic across all of Silver Street (owner 2026-12-16: "exaggerate the
// zones that are quite popular"), into docs/screenshots/heat-walls/gym-traffic/; HEAT_TAG names the files in place of the style.
// There `before-*` is the wall heat before the Traffic contrast (ec4ae491's mapLayers.ts and wallHeat.ts), `after-*` this one.
// The run reuses any server already on port 4173, even another session's: check the port is free first.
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
const MOCK = process.env.HEAT_MOCK === 'gym' ? 'gym' : 'area';
const counts = MOCK === 'gym' ? week : area;

async function serve(page: Page) {
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/me?gym=*', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' }));
  await page.route('**/api/gyms/sst/popularity', (r) => json(r, { since: new Date().toISOString(), climbs: counts }));
}

const styles = (process.env.HEAT_STYLES ?? 'band,face,wash').split(',');

for (const style of styles)
  test(`heat style ${style}`, async ({ page }, info) => {
    const errors: string[] = [];
    // The signed-out /api/me answers 401 on purpose: that one is not an error of the page.
    page.on('console', (m) => m.type() === 'error' && !m.text().includes('status of 401') && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await serve(page);
    await page.goto(`/?mapfirst=1&heat=${style}`);
    await waitForMapReady(page);
    await page.locator('[data-control="layers"]').click();
    await page.locator('[data-layers-menu] [data-menu-row]').filter({ hasText: 'Traffic' }).click();
    await expect(page.locator('[data-heat-canvas]')).toBeAttached();
    await page.waitForTimeout(700);
    const dir = `docs/screenshots/heat-walls/${MOCK === 'gym' ? 'gym-traffic/' : ''}${process.env.HEAT_TAG ?? style}-${info.project.name}`;
    await page.screenshot({ path: `${dir}-gym.png` });
    // Close in on Zone 7, the busiest stretch.
    const box = (await page.locator('[data-layer="base"] [data-walls] > [data-wall-id="sst-w4493"]').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 1; i++) await page.mouse.wheel(0, -400);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${dir}-close.png` });
    expect(errors).toEqual([]);
  });
