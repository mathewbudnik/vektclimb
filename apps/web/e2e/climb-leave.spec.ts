import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// D16: the app's one confirm. Leaving a setter climb page with changes not saved asks first, in the shared question
// (design/confirm.tsx, [data-confirm]): Stay keeps the page and the edit, Leave goes. Signed in as an admin through
// mocked /api/setter routes (reads only), the wall and climbs of setter-zone-gestures.spec.ts.
type Pt = [number, number];
type FloorWall = { id: string; name: string; polyline: Pt[]; zone: Pt[] | null; labelAt: Pt; parts?: unknown };
const floor = JSON.parse(readFileSync(new URL('../src/setter/sstFloor.fixture.json', import.meta.url), 'utf8')) as { walls: FloorWall[] };
const W = floor.walls.find((w) => w.id === 'sst-w4505')!;

const ME = { id: 'st-me', email: 'me@vekt.test', name: 'Mathew', role: 'admin', joined: true };
const COLORS = [{ id: 'co-blu', name: 'Blue', hex: '#3B7CF0', hex2: null, gradeStart: 3, gradeEnd: 4, sort: 0, family: 'cool' }];
const PINS: Pt[] = [[190, 586], [165, 585], [145, 571], [133, 540], [130, 500], [136, 463]];
const DAY = 86_400_000;
const CLIMBS = PINS.map((pin, i) => ({
  id: `cl-${i}`, setId: 'set-cur', wallId: W.id, colorId: 'co-blu', grade: 2 + i, status: 3, setterIds: [ME.id], tags: [], risk: 0, intensity: 0, complexity: 0,
  notes: null, name: null, gem: false, benchmark: false, points: null, pin, dateSet: Date.now() - 10 * DAY, live: true, stripped: false, version: 1,
  claimedBy: null, stretch: 0, pos: i,
}));

function answer(path: string): unknown {
  if (path === '/me') return { email: ME.email, gyms: [{ slug: 'sst', name: 'Silver Street', role: 'admin' }] };
  if (path === '/gyms/sst') return { slug: 'sst', name: 'Silver Street', role: 'admin', runByVekt: true, staleWeeks: 6, walls: [{ id: W.id, name: W.name, setDate: Date.now() - 10 * DAY, climbs: CLIMBS.length, pending: false, stale: false }], colors: COLORS, staff: [ME] };
  if (path === '/gyms/sst/tags') return [];
  if (path === '/gyms/sst/ropes') return { staleWeeksRope: null, limitWeeksRope: null, walls: [{ id: W.id, kind: 'boulder', anchorStart: null, anchorEnd: null, places: null, stretchSize: 4 }], blends: [], climbs: {} };
  if (path === '/gyms/sst/feedback') return { climbs: [] };
  if (path === '/media/status') return { enabled: false };
  if (path === `/walls/${W.id}`) {
    return {
      id: W.id, name: W.name, gymSlug: 'sst', polyline: W.polyline, zone: W.zone, labelAt: W.labelAt, pads: [], parts: W.parts ?? null,
      current: { id: 'set-cur', name: 'Set', setDate: Date.now() - 10 * DAY, notes: null, status: 'current', climbs: CLIMBS }, pending: null, past: [], ageDays: 10, rotationWeeks: 6, rev: 'r1',
    };
  }
  const one = CLIMBS.find((c) => path === `/climbs/${c.id}`);
  if (one) return one;
  if (/^\/climbs\/[^/]+\/walls$/.test(path)) return { walls: [{ id: W.id, name: W.name }], logged: false };
  return undefined;
}

async function serveSetter(page: Page) {
  await page.route('**/api/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' }));
  await page.route('**/api/setter/**', (r) => {
    if (r.request().method() !== 'GET') return r.fulfill({ status: 405, contentType: 'application/json', body: '{"error":"read_only"}' });
    const body = answer(new URL(r.request().url()).pathname.replace(/^\/api\/setter/, ''));
    if (body === undefined) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
}


test('leaving a climb with an unsaved edit asks first; Stay keeps it, Leave goes back to the wall', async ({ page }, info) => {
  await serveSetter(page);
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !/404|405/.test(m.text()) && errors.push(m.text()));
  await page.goto(`/setter/sst/climb/${CLIMBS[0]!.id}`);
  const name = page.getByRole('textbox', { name: 'Name' });
  if (!(await name.isVisible())) await page.getByRole('button', { name: /^Name/ }).first().click();
  await name.fill('Crimp line');
  await page.getByRole('link', { name: 'Back to the wall' }).click();
  const ask = page.locator('[data-confirm][data-ask="leave"]');
  await expect(ask).toContainText('Leave without saving?');
  await expect(ask.getByRole('alertdialog')).toBeVisible();
  await expect(ask.locator('[data-control="confirm-yes"]')).toHaveCSS('color', /rgb\((2[0-9]{2}|1[5-9][0-9]), /);
  await page.waitForTimeout(300);
  await page.screenshot({ path: info.outputPath('leave-ask.png') });
  await ask.getByRole('button', { name: 'Stay' }).click();
  await expect(page.locator('[data-confirm]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/climb\/cl-0$/);
  await expect(name).toHaveValue('Crimp line');
  await page.getByRole('link', { name: 'Back to the wall' }).click();
  await page.locator('[data-confirm]').getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(new RegExp(`/setter/sst/wall/${W.id}`));
  expect(errors).toEqual([]);
});

test('a move through history (the phone’s Back or Forward) asks too, and Stay keeps the page and the edit', async ({ page }) => {
  await serveSetter(page);
  // Two in-app entries, climb then wall, and back on the climb: the next history move stays inside the app.
  await page.goto(`/setter/sst/climb/${CLIMBS[0]!.id}`);
  await page.getByRole('link', { name: 'Back to the wall' }).click();
  await expect(page).toHaveURL(new RegExp(`/setter/sst/wall/${W.id}`));
  await page.goBack();
  await expect(page).toHaveURL(/\/climb\/cl-0$/);
  const name = page.getByRole('textbox', { name: 'Name' });
  if (!(await name.isVisible())) await page.getByRole('button', { name: /^Name/ }).first().click();
  await name.fill('Crimp line');
  await page.goForward();
  const ask = page.locator('[data-confirm][data-ask="leave"]');
  await expect(ask).toContainText('Leave without saving?');
  await ask.getByRole('button', { name: 'Stay' }).click();
  await expect(page.locator('[data-confirm]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/climb\/cl-0$/);
  await expect(name).toHaveValue('Crimp line');
});
