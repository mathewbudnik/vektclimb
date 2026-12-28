import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// The card belt on Silver Street's setting map, as the live build has it (VITE_BELT, the default e2e build): a setter
// opens the Map tab, taps a wall, taps a climb, turns the belt, opens the middle card. While Plastic runs the gym the
// map is look-only: the card opens, but nothing on it changes a climb. The server is a small read-only stand-in.
type Climb = { id: string; wallId: string; grade: string };
const gym = JSON.parse(readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8')) as { climbs: Climb[] };
const floor = JSON.parse(readFileSync(new URL('../src/setter/sstFloor.fixture.json', import.meta.url), 'utf8')) as unknown;
const DATE = '2026-12-18';
const W = 'sst-w4490';
const COLORS = [{ id: 'co-red', name: 'Red', hex: '#f5001d', hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' }];

async function serve(page: Page, runByVekt: boolean) {
  const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/**', (r) => r.fulfill(json({ error: 'not_mocked' }, 404)));
  await page.route('**/api/gyms/sst', (r) => r.fulfill(json(gym)));
  await page.route('**/api/setter/**', (r) => {
    const path = new URL(r.request().url()).pathname.replace('/api/setter', '');
    if (path === '/me') return r.fulfill(json({ email: 'me@vekt.test', gyms: [{ slug: 'sst', name: 'Silver Street', role: 'setter' }] }));
    if (path === '/gyms/sst') return r.fulfill(json({ slug: 'sst', name: 'Silver Street', role: 'setter', runByVekt, staleWeeks: 6, walls: [], colors: COLORS, staff: [] }));
    if (path === '/gyms/sst/floor') return r.fulfill(json(floor));
    if (path === '/gyms/sst/ropes') return r.fulfill(json({ staleWeeksRope: null, limitWeeksRope: null, walls: [], blends: [], climbs: {} }));
    if (path === '/gyms/sst/due') return r.fulfill(json({ today: DATE, over: 0, day: null, walls: [] }));
    if (path === `/gyms/sst/day/${DATE}`) return r.fulfill(json({ date: DATE, rev: 'd', me: 'me', targets: null, maxGrade: 10, walls: [], clashes: [], staff: [], names: {}, warnings: [], colors: COLORS }));
    if (path === '/gyms/sst/plans/reset') return r.fulfill(json({ walls: [] }));
    if (path === '/gyms/sst/jobs') return r.fulfill(json({ rev: 'r0', me: 'me', admin: false, timezone: 'America/Chicago', names: { me: 'Mathew Test' }, jobs: [] }));
    return r.fulfill(json({ error: 'not_mocked' }, 404));
  });
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
}

const line = (page: Page) => page.locator('[data-day-line]');
const middleCard = (page: Page) => page.locator('[data-belt-card][aria-selected="true"]');
/** A climb on the wall clear of the words at the top and the belt at the foot. */
const aClimb = (page: Page) =>
  page.locator(`[data-tap][data-chip-wall="${W}"]`).evaluateAll((els) => els.map((e) => ({ id: e.getAttribute('data-tap')!, b: e.getBoundingClientRect() })).filter(({ b }) => b.y > 170 && b.y < innerHeight - 260 && b.x > 60 && b.right < innerWidth - 70).map((e) => e.id)[0]!);

/** The Map tab at Silver Street, a wall tapped, then one of its climbs: the belt comes up on that climb. */
async function toBelt(page: Page, runByVekt: boolean) {
  await serve(page, runByVekt);
  await page.goto('/setter/sst');
  await expect(page.locator('[data-day-board]')).toBeVisible();
  await expect(line(page)).toHaveText(runByVekt ? 'Tap the wall you’re working on' : 'Tap a wall');
  await expect(page.locator('[data-belt]')).toHaveCount(0);
  await page.locator(`[data-setter-label="${W}"]`).click();
  await page.waitForTimeout(1600); // the camera's glide to the wall
  const id = await aClimb(page);
  await page.locator(`[data-tap="${id}"]`).click();
  await expect(page.locator('[data-belt]')).toBeVisible();
  await expect(middleCard(page)).toHaveAttribute('data-id', id);
  return id;
}

test('Silver Street: tap a wall, tap a climb, turn the belt, open the middle card', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !/404|WebSocket/.test(m.text()) && errors.push(m.text()));
  const first = await toBelt(page, true);
  const climb = gym.climbs.find((c) => c.id === first)!;
  await expect(middleCard(page)).toHaveAttribute('aria-label', new RegExp(`^${climb.grade}, `));
  // A swipe to the left turns the belt on to another climb.
  await page.waitForTimeout(600); // the belt's rise into place
  const b = (await page.locator('[data-belt]').boundingBox())!;
  const y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width / 2 + 120, y);
  await page.mouse.down();
  for (let s = 1; s <= 12; s++) await page.mouse.move(b.x + b.width / 2 + 120 - s * 25, y);
  await page.mouse.up();
  await expect(middleCard(page)).not.toHaveAttribute('data-id', first);
  await page.waitForTimeout(800); // it settles
  const now = (await middleCard(page).getAttribute('data-id'))!;
  const label = (await middleCard(page).getAttribute('aria-label'))!;
  // A tap on the middle card opens it, with its grade and a way to change it.
  await middleCard(page).click();
  const info = page.locator('[data-belt-info]');
  await expect(info).toBeVisible();
  await expect(info).toContainText(label.split(', ')[0]!);
  await expect(info.getByRole('button', { name: 'Change' })).toBeVisible();
  // A tap on the card puts it back on the belt, still on the same climb. The tap lands on the grade, top left: Strip from
  // here and Change sit over the card's middle.
  await page.waitForTimeout(400);
  await info.getByRole('button', { name: 'Back to the cards' }).click({ position: { x: 30, y: 40 } });
  await expect(info).toHaveCount(0);
  await expect(middleCard(page)).toHaveAttribute('data-id', now);
  expect(errors).toEqual([]);
});

test('while Plastic runs the gym the belt is look-only: the card opens without Change', async ({ page }) => {
  await serve(page, false);
  await page.goto('/setter/sst');
  await expect(page.locator('[data-note]')).toHaveText('View only. This gym still follows Plastic.');
  await toBelt(page, false);
  await middleCard(page).click();
  const info = page.locator('[data-belt-info]');
  await expect(info).toBeVisible();
  await expect(info.getByRole('button', { name: 'Change' })).toHaveCount(0);
  await expect(page.locator('[data-undo]')).toHaveCount(0);
});
