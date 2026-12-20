import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// The setter entry sheet's close guard (glass integration, 2026-12-15). With a tap not saved, the sheet's Close, a tap
// on the dim page and Escape ask "Close without saving?" first, and the sheet stays where it is while it asks
// (setter/Sheet.tsx onRequestClose). Before, the sheet slid away and came back up with the question.
// Signed in as an admin through mocked /api/setter routes: one wall with a planned set of two unfinished climbs.
type Pt = [number, number];
type FloorWall = { id: string; name: string; polyline: Pt[]; zone: Pt[] | null; labelAt: Pt; parts?: unknown };
const floor = JSON.parse(readFileSync(new URL('../src/setter/sstFloor.fixture.json', import.meta.url), 'utf8')) as { walls: FloorWall[] };
const W = floor.walls.find((w) => w.id === 'sst-w4505')!;

const ME = { id: 'st-me', email: 'me@vekt.test', name: 'Mathew', role: 'admin', joined: true };
const COLORS = [{ id: 'co-blu', name: 'Blue', hex: '#3B7CF0', hex2: null, gradeStart: 3, gradeEnd: 4, sort: 0, family: 'cool' }];
const TAGS = [
  ['holds-crimp', 'Crimp', 'grip', 'hand-paper'],
  ['terrain-slab', 'Slab', 'style', 'arrow-up'],
  ['movement-dyno', 'Dyno', 'movement', 'child'],
].map(([key, name, type, icon], i) => ({ id: `tag-${i}`, key, name, type, color: '#6e56cf', icon, builtin: true, retired: false }));
const climb = (pos: number) => ({
  id: `cl-${pos}`, setId: 'set-new', wallId: W.id, colorId: 'co-blu', grade: 3, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0,
  notes: null, name: null, gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1,
  claimedBy: ME.id, stretch: 0, pos,
});
const CLIMBS = [climb(0), climb(1)];

function answer(path: string): unknown {
  if (path === '/me') return { email: ME.email, gyms: [{ slug: 'sst', name: 'Silver Street', role: 'admin' }] };
  if (path === '/gyms/sst') {
    return { slug: 'sst', name: 'Silver Street', role: 'admin', runByVekt: true, staleWeeks: 6, walls: [{ id: W.id, name: W.name, setDate: null, climbs: 0, pending: true, stale: false }], colors: COLORS, staff: [ME] };
  }
  if (path === '/gyms/sst/tags') return TAGS;
  if (path === '/gyms/sst/ropes') return { staleWeeksRope: null, limitWeeksRope: null, walls: [{ id: W.id, kind: 'boulder', anchorStart: null, anchorEnd: null, places: null, stretchSize: 4 }], blends: [], climbs: {} };
  if (path === '/media/status') return { enabled: false };
  if (path === `/walls/${W.id}`) {
    return {
      id: W.id, name: W.name, gymSlug: 'sst', polyline: W.polyline, zone: W.zone, labelAt: W.labelAt, pads: [], parts: W.parts ?? null,
      current: null, pending: { id: 'set-new', name: 'Reset', setDate: Date.now(), notes: null, status: 'pending', climbs: CLIMBS }, past: [], ageDays: null, rotationWeeks: 6, rev: 'r1',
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
    const url = new URL(r.request().url());
    const body = r.request().method() === 'GET' ? answer(url.pathname.replace(/^\/api\/setter/, '')) : {};
    if (body === undefined) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_mocked"}' });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
}

const dialog = (page: Page) => page.locator('[role="dialog"][aria-label="Finish climb"]');
const sheetOf = (page: Page) => dialog(page).locator('[data-sheet="setter"]');

async function openEntry(page: Page): Promise<Locator> {
  await serveSetter(page);
  await page.goto(`/setter/sst/wall/${W.id}?set=set-new`);
  // On a phone the climb is a card to swipe to; on a computer it is in the list.
  await page.locator('[data-swipe-card="cl-0"] button, [data-climb-card="cl-0"] button').first().click();
  const sheet = sheetOf(page);
  await expect(sheet.getByRole('button', { name: 'Crimp', exact: true })).toBeVisible();
  return sheet;
}

/** Runs `act`, then for 700 ms (the old slide-away took 220 ms, the slide back a spring after it) samples every frame:
 *  the sheet's lowest top edge, and whether the sheet or the dim page behind it was ever missing. */
async function watchWhile(page: Page, act: () => Promise<void>) {
  await page.evaluate(() => {
    const w = window as unknown as { __watch: { top0: number; maxTop: number; gone: number; scrimGone: number; stop: boolean } };
    const sheet = () => document.querySelector('[role="dialog"][aria-label="Finish climb"] [data-sheet="setter"]');
    const top0 = sheet()!.getBoundingClientRect().top;
    w.__watch = { top0, maxTop: top0, gone: 0, scrimGone: 0, stop: false };
    const tick = () => {
      const el = sheet();
      if (!el) w.__watch.gone += 1;
      else w.__watch.maxTop = Math.max(w.__watch.maxTop, el.getBoundingClientRect().top);
      if (!document.querySelector('[role="dialog"][aria-label="Finish climb"] [data-sheet-scrim]')) w.__watch.scrimGone += 1;
      if (!w.__watch.stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await act();
  await page.waitForTimeout(700);
  return page.evaluate(() => {
    const w = window as unknown as { __watch: { top0: number; maxTop: number; gone: number; scrimGone: number; stop: boolean } };
    w.__watch.stop = true;
    return w.__watch;
  });
}

test('a climb with a tap not saved asks before it closes, and the sheet stays where it is while it asks', async ({ page }) => {
  const sheet = await openEntry(page);
  // One Close in the sheet, its header's: the climb's own × is left out inside a sheet.
  await expect(sheet.getByRole('button', { name: 'Close', exact: true })).toHaveCount(1);
  await sheet.getByRole('button', { name: 'Crimp', exact: true }).click();
  await expect(sheet.getByRole('button', { name: 'Crimp', exact: true })).toHaveAttribute('aria-pressed', 'true');

  const ways: [string, () => Promise<void>][] = [
    ['Close', () => sheet.locator('[data-control="close"]').click()],
    ['the dim page', () => dialog(page).locator('[data-sheet-scrim]').click({ position: { x: 20, y: 20 } })],
    ['Escape', () => page.keyboard.press('Escape')],
  ];
  for (const [way, act] of ways) {
    const seen = await watchWhile(page, act);
    expect(seen.gone, `${way}: the sheet never leaves`).toBe(0);
    expect(seen.scrimGone, `${way}: the dim page never leaves`).toBe(0);
    expect(seen.maxTop - seen.top0, `${way}: the sheet never moves down`).toBeLessThan(2);
    await expect(sheet.getByRole('alert'), way).toContainText('Close without saving?');
    await expect(sheet.getByRole('alert'), `${way}: the question is on the screen`).toBeInViewport();
    // The tap is still there.
    await expect(sheet.getByRole('button', { name: 'Crimp', exact: true }), way).toHaveAttribute('aria-pressed', 'true');
    await sheet.getByRole('button', { name: 'Keep editing' }).click();
    await expect(sheet.getByRole('alert'), way).toHaveCount(0);
  }

  // Closing for real from the question.
  await sheet.locator('[data-control="close"]').click();
  await sheet.getByRole('alert').getByRole('button', { name: 'Close' }).click();
  await expect(dialog(page)).toHaveCount(0);
});

test('a climb with nothing changed closes straight away, with no question', async ({ page }) => {
  const sheet = await openEntry(page);
  await sheet.locator('[data-control="close"]').click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText('Close without saving?')).toHaveCount(0);
});
