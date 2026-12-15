import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { accentFor, familyOfZone, type GymPayload } from '@vekt/shared';
import { waitForMapReady } from './ready';

// The map-first gym view behind its switch (?mapfirst=1): zone edges in wall colours with counts, no climb marks at gym zoom.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const graded = (wallId: string) => gym.climbs.filter((c) => c.wallId === wallId && c.gradeNumeric !== null).length;

async function serve(page: Page) {
  await page.route('**/api/me?gym=*', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' }));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
}

test('switch off: no zone edges, no counts', async ({ page }) => {
  await serve(page);
  await page.goto('/?view=individual');
  await waitForMapReady(page);
  await expect(page.locator('[data-zone-edges]')).toHaveCount(0);
  await expect(page.locator('[data-zone-edge]')).toHaveCount(0);
  await expect(page.locator('[data-zone-count]')).toHaveCount(0);
  await expect(page.locator('[data-map-overlay]')).toHaveCount(0);
});

test('switch on: each zone has its edge in its wall colour, counts match, no climb marks until zoomed', async ({ page }) => {
  await serve(page);
  await page.goto('/?view=individual&mapfirst=1');
  await waitForMapReady(page);
  await expect(page.locator('[data-zone-edges="gym"]')).toBeAttached();

  // One or more segments per zone, in the colour of its wall family at medium strength.
  for (const w of gym.walls) {
    const edge = page.locator(`[data-zone-edge="${w.id}"]`);
    expect(await edge.count(), w.name).toBeGreaterThan(0);
    await expect(edge.first(), w.name).toHaveAttribute('stroke', accentFor(familyOfZone('sst', w.name)!, 'medium'));
  }

  // Counts are the payload's graded climbs per zone; a count that would sit on another is left out, never wrong.
  const counts = await page.locator('[data-zone-count]').evaluateAll((els) => els.map((el) => ({ id: el.getAttribute('data-zone-count')!, text: el.textContent })));
  expect(counts.length).toBeGreaterThanOrEqual(8);
  for (const c of counts) expect(c.text).toBe(String(graded(c.id)));

  // Gym view: no climb marks.
  await expect(page.locator('[data-climbs-left]')).toHaveCount(0);

  // Zoomed in, the climb marks come back and the zone counts step aside.
  const box = (await page.locator('[data-map-viewport]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -400);
  await expect(page.locator('[data-zone-edges="zone"]')).toBeAttached();
  await expect(page.locator('[data-climbs-left]')).toBeAttached();
  await expect(page.locator('[data-zone-count]')).toHaveCount(0);
  await expect(page.locator('[data-zone-edge]').first()).toBeAttached();
});

test('switch on through localStorage', async ({ page }) => {
  await serve(page);
  await page.addInitScript(() => localStorage.setItem('vekt.mapfirst', '1'));
  await page.goto('/?view=individual');
  await waitForMapReady(page);
  await expect(page.locator('[data-zone-edges]')).toBeAttached();
});

// ---- Step 5: climbs in one row on the wall face, zoomed in ----
const json = (r: Route, body: unknown) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
/** The zone names (the way into the marks) are on the game-off map, as in petal-log.spec. */
async function serveGameOff(page: Page) {
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  await page.route('**/api/gyms/sst', (r) => json(r, { ...gym, gym: { ...gym.gym, game: false } }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: 1 }));
  await page.route('**/api/me?gym=*', (r) =>
    json(r, { id: 'u1', displayName: 'Moss Back', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: true }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } }),
  );
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [] }));
  await page.route('**/api/me/climbs?*', (r) => json(r, { climbs: {} }));
  await page.route('**/api/climbs/*', (r) => {
    const id = r.request().url().split('/').at(-1)!.split('?')[0]!;
    return json(r, { id, gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', gradeNumeric: 4, kind: 'boulder', holdColor: '#f5d90a', holdColor2: null, setDate: null, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 0, recentSenders: [], youSent: false, youProject: false, live: true, rating: { canRate: true, canVoteGrade: true, mine: null, stars: null, grade: null } });
  });
  await page.route('**/api/log', (r) => {
    const req = r.request().postDataJSON() as { sends: { clientId: string }[] };
    return json(r, { accepted: req.sends.map((x) => ({ clientId: x.clientId, ascentId: `a-${x.clientId}`, points: 100, kind: 'at', countsForTerritory: true, xp: 10 })), rejected: [], tier: { tier: 'BASE', provisional: true } });
  });
}
const centreOf = async (el: Locator) => {
  const b = (await el.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
/** Zoom in on the middle of the map (the map-first screen has no zone name pills to tap) and wait for the rows. */
async function zoomToRows(page: Page) {
  await page.goto('/?view=individual&mapfirst=1');
  await waitForMapReady(page);
  await expect(page.locator('[data-climbs-left] [data-map-climb-row]')).toHaveCount(0); // the gym view has no marks
  const vp = page.viewportSize()!;
  await page.mouse.move(vp.width / 2, vp.height / 2);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -400);
  await expect(page.locator('[data-left-climb]').first()).toBeVisible();
  await page.waitForTimeout(900); // the camera settles
}
/** The marks on screen that nothing sits over (a count's touch target can reach a crowded mark). */
const clearMarks = (page: Page) =>
  page.locator('[data-left-climb]').evaluateAll((els) =>
    els.flatMap((e) => {
      const r = e.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      const inside = x > 40 && x < innerWidth - 40 && y > 80 && y < innerHeight - 120;
      return inside && document.elementFromPoint(x, y)?.closest('[data-left-climb]') === e ? [{ id: e.getAttribute('data-climb-id')!, x, y }] : [];
    }),
  );
const spatial = new Map(gym.climbs.map((c) => [c.id, c.spatialIndex]));

test.describe('switch on: climbs in one row', () => {
  test('zoomed to a zone every row keeps wall order, apart, with no SVG chips', async ({ page }) => {
    await serveGameOff(page);
    await zoomToRows(page);
    await expect(page.locator('[data-climbs-left] svg, [data-left-climb] rect')).toHaveCount(0);
    const rows = await page.locator('[data-climbs-left] [data-map-climb-row]').evaluateAll((els) =>
      els.map((el) => ({
        ids: [...el.querySelectorAll('[data-left-climb]')].map((m) => m.getAttribute('data-climb-id')!),
        rects: [...el.querySelectorAll('[data-left-climb]')].map((m) => { const b = m.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }),
        grades: [...el.querySelectorAll('[data-left-climb]')].map((m) => [m.getAttribute('data-left-climb'), m.textContent]),
      })),
    );
    expect(rows.filter((r) => r.ids.length >= 4).length).toBeGreaterThan(0);
    for (const r of rows) {
      const idx = r.ids.map((id) => spatial.get(id)!);
      expect(idx.every((v, i) => i === 0 || v > idx[i - 1]!) || idx.every((v, i) => i === 0 || v < idx[i - 1]!), 'wall order').toBe(true);
      for (const [g, t] of r.grades) expect(t!.trim()).toBe(g);
      for (const a of r.rects) for (const b of r.rects) if (a !== b) expect(Math.abs(a[0]! - b[0]!) >= a[2]! || Math.abs(a[1]! - b[1]!) >= a[3]!).toBe(true);
    }
    // Every number on a row that does not fit is its own count; the edge counts are only at the gym view.
    await expect(page.locator('[data-zone-count]')).toHaveCount(0);
  });

  test('a tap on a zone count closes in on that zone and its row shows', async ({ page }) => {
    await serveGameOff(page);
    await page.goto('/?view=individual&mapfirst=1');
    await waitForMapReady(page);
    await expect(page.locator('[data-map-overlay="gym"]')).toBeAttached();
    const hit = page.locator('[data-zone-count] [data-count-zone]').first();
    await expect(hit).toBeAttached();
    const c = await centreOf(hit);
    await page.mouse.click(c.x, c.y);
    await expect(page.locator('[data-map-overlay="zone"]')).toBeAttached({ timeout: 5000 });
    await expect(page.locator('[data-map-climb-row]').first()).toBeAttached();
  });

  test('a tap on a mark does what a chip tap does: the climb is picked', async ({ page }) => {
    await serveGameOff(page);
    await zoomToRows(page);
    const [first] = await clearMarks(page);
    const id = first!.id;
    await page.mouse.click(first!.x, first!.y);
    await expect(page.locator('[data-focus-chip]')).toBeAttached();
    await expect(page.locator('[data-climbs-left] [data-map-climb-row]')).toHaveCount(0); // the marks give way to the focus
    expect(id).toBeTruthy();
  });

  test('hold on a mark opens the radial log; slide to Send and the mark turns to a sent one', async ({ page }) => {
    await serveGameOff(page);
    await zoomToRows(page);
    // The mark nearest the middle of the screen has room for the menu.
    const vp = page.viewportSize()!;
    const marks = await clearMarks(page);
    const best = marks.reduce((m, k) => (Math.hypot(k.x - vp.width / 2, k.y - vp.height / 2) < Math.hypot(m.x - vp.width / 2, m.y - vp.height / 2) ? k : m));
    const id = best.id;
    const c = best;
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.waitForTimeout(350);
    await expect(page.locator('[data-petal-menu]')).toBeAttached();
    await expect(page.locator('[data-petal="send"]')).toBeVisible();
    const at = await centreOf(page.locator('[data-petal="send"] [data-petal-label]'));
    await page.mouse.move(at.x, at.y, { steps: 6 });
    await expect(page.locator('[data-petal="send"][data-petal-hover]')).toBeVisible();
    await page.mouse.up();
    await expect(page.locator('[data-log-bar="send"]')).toBeVisible();
    await expect(page.locator(`[data-left-climb][data-climb-id="${id}"]`)).toHaveCount(0);
    await expect(page.locator('[data-sent-climb]')).toHaveCount(1);
  });
});
