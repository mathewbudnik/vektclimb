import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { waitForMapReady } from './ready';

// A tapped wall opens where its climbs can be seen, whichever way the map was turned (map/turnToSee.ts).
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const WALL = 'sst-w4502'; // Comp Wall 15: edge-on at the turn a phone opens the gym at

test('a wall that stands edge-on opens turned to its climbs', async ({ page }) => {
  await page.route('**/api/me?gym=*', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' }));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
  await page.goto('/?view=individual&mapfirst=1');
  await waitForMapReady(page);
  const at = await page.evaluate((id) => {
    for (const el of document.querySelectorAll(`[data-wall-id="${id}"]`)) {
      const b = el.getBoundingClientRect();
      for (let i = 1; i < 14; i++)
        for (let j = 1; j < 14; j++) {
          const [x, y] = [b.x + (b.width * i) / 14, b.y + (b.height * j) / 14];
          if (document.elementFromPoint(x, y)?.closest('[data-wall-id]') === el) return { x, y };
        }
    }
    return null;
  }, WALL);
  await page.mouse.click(at!.x, at!.y);
  const all = gym.climbs.filter((c) => c.wallId === WALL && c.gradeNumeric !== null).length;
  const ids = gym.climbs.filter((c) => c.wallId === WALL).map((c) => c.id);
  const seen = () => page.locator('[data-left-climb]').evaluateAll((els, mine) => els.filter((e) => mine.includes(e.getAttribute('data-climb-id')!)).length, ids);
  await expect.poll(seen).toBeGreaterThanOrEqual(Math.ceil(all * 0.75));
});
