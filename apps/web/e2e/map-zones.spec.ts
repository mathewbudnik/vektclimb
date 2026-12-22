import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { accentFor, familyOfZone, type GymPayload } from '@vekt/shared';
import { waitForMapReady } from './ready';
import { climbsText } from '../src/map/zoneText';

// The map-first gym view behind its switch (?mapfirst=1): zone edges in wall colours with counts, no climb marks at gym zoom.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const graded = (wallId: string) => gym.climbs.filter((c) => c.wallId === wallId && c.gradeNumeric !== null).length;

async function holdGym(page: Page) {
  // A menu still fading out would pass the check below before the hold lands.
  await expect(page.locator('[data-gym-menu]')).toHaveCount(0);
  const box = (await page.locator('[data-control="gym"]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.locator('[data-gym-menu]')).toBeVisible();
  await page.mouse.up();
}

async function serve(page: Page) {
  await page.route('**/api/me?gym=*', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' }));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
}

test('switch off: no zone edges, no counts', async ({ page }) => {
  await serve(page);
  await page.goto('/?view=individual&mapfirst=0');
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

  // Counts are the payload's graded climbs per zone, with their unit; a count that would sit on another is left out, never wrong.
  // The opening view has none: they come in with the first zoom.
  await expect(page.locator('[data-zone-count]')).toHaveCount(0);
  await zoomToCounts(page);
  const counts = await page.locator('[data-zone-count]').evaluateAll((els) => els.map((el) => ({ id: el.getAttribute('data-zone-count')!, text: el.textContent })));
  expect(counts.length).toBeGreaterThanOrEqual(8);
  for (const c of counts) expect(c.text).toBe(climbsText(graded(c.id)));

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
/** The zone counts come in past the opening zoom (MapFirstLayer.tsx COUNTS_FROM): wheel in at the middle of the map until they show. */
async function zoomToCounts(page: Page) {
  const box = (await page.locator('[data-map-viewport]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 6 && (await page.locator('[data-zone-count]').count()) === 0; i++) {
    await page.mouse.wheel(0, -200);
    await page.waitForTimeout(400); // the wheel's zoom settles
  }
  await expect(page.locator('[data-zone-count]').first()).toBeAttached();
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
    await zoomToCounts(page);
    const hit = page.locator('[data-zone-count] [data-count-zone]').first();
    await expect(hit).toBeAttached();
    const c = await centreOf(hit);
    await page.mouse.click(c.x, c.y);
    await expect(page.locator('[data-map-overlay="zone"]')).toBeAttached({ timeout: 5000 });
    await expect(page.locator('[data-map-climb-row]').first()).toBeAttached();
  });

  test('a tap on a mark opens the glass climb sheet over the map, and no old sheet; the map stays live under it', async ({ page }) => {
    await serveGameOff(page);
    await zoomToRows(page);
    const [first] = await clearMarks(page);
    await page.mouse.click(first!.x, first!.y);
    await expect(page.locator('[data-sheet="climb"]')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/climb/${first!.id}`);
    await expect(page.locator('[data-focus-chip]')).toHaveCount(0);
    await expect(page.locator('[data-wall-sheet]')).toHaveCount(0);
    // Under the glass sheet the map is not inert, and its controls stay mounted (the dock fades while a sheet is up).
    await expect(page.locator('[data-map-region][inert]')).toHaveCount(0);
    await expect(page.locator('[data-map-first-hud]')).toBeAttached();
    await expect(page.locator('[data-dock-bar]')).toBeAttached();
    await expect(page.locator('[data-left-climb]').first()).toBeVisible();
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

  // On a phone the owner could not open a climb after sending it: it took no touch, so a hold fell through to its wall's
  // card, and a second hold then selected the whole page (2026-12-19).
  test('a sent climb still opens: on a tap, and when a hold on it lets go, with no petals and no zone card', async ({ page }) => {
    await serveGameOff(page);
    await zoomToRows(page);
    const id = await flickSend(page);
    const mark = page.locator('[data-sent-climb]');
    await expect(mark).toHaveCount(1);
    const sheet = page.locator(`[data-sheet="climb"] [data-climb-sheet="${id}"]`);
    const at = await centreOf(mark);
    await page.mouse.click(at.x, at.y);
    await expect(sheet).toBeVisible();
    await page.locator('[data-sheet="climb"] [data-control="close"]').click();
    await expect(page.locator('[data-sheet="climb"]')).toHaveCount(0);
    const again = await centreOf(mark);
    await page.mouse.move(again.x, again.y);
    await page.mouse.down();
    await page.waitForTimeout(700); // past the petals' hold and the zone card's
    await expect(page.locator('[data-petal-menu], [data-zone-card]')).toHaveCount(0);
    await page.mouse.up();
    await expect(sheet).toBeVisible();
    await expect(page.locator('[data-sent-climb]')).toHaveCount(1);
  });

  test('a send still on the phone (no signal) reads Sent in the climb’s sheet, so it is not logged twice', async ({ page }) => {
    await serveGameOff(page);
    await page.route('**/api/log', (r) => r.abort());
    await zoomToRows(page);
    const id = await flickSend(page);
    await expect(page.locator('[data-log-phase="queued"]')).toBeVisible({ timeout: 15_000 });
    const at = await centreOf(page.locator(`[data-sent-hit][data-climb-id="${id}"]`));
    await page.mouse.click(at.x, at.y);
    await expect(page.locator(`[data-climb-sheet="${id}"]`)).toBeVisible();
    await expect(page.locator('[data-log-state]')).toHaveAttribute('data-log-state', 'sent');
  });

  test('where rows cross, a climb still to be logged takes the tap, not a sent one', async ({ page }) => {
    await serveGameOff(page);
    const everyOther = gym.walls.flatMap((w) =>
      gym.climbs.filter((c) => c.wallId === w.id).sort((x, y) => (x.spatialIndex ?? 0) - (y.spatialIndex ?? 0)).filter((_, i) => i % 2).map((c) => c.id),
    );
    await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: everyOther }));
    await page.goto('/?view=individual&mapfirst=1');
    await waitForMapReady(page);
    // The Arch, whose two legs stand close enough for their rows to cross.
    const arch = await centreOf(page.locator('[data-structure]', { hasText: 'Arch' }).first());
    await page.mouse.move(arch.x + 60, arch.y + 130);
    let seen = 0;
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, -600);
      await page.waitForTimeout(800); // the camera settles
      const marks = await page.locator('[data-left-climb]').evaluateAll((els) =>
        els.flatMap((e) => {
          const r = e.getBoundingClientRect();
          const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return at?.closest('[data-chip-wall]') ? [Boolean(at.closest('[data-sent-hit], [data-sent-climb]'))] : [];
        }),
      );
      seen += marks.length;
      expect(marks.filter(Boolean), 'unsent climbs under a sent one').toHaveLength(0);
    }
    expect(seen).toBeGreaterThan(5);
  });

  // iOS itself cannot be driven here: this only checks the rule that stops it (a hold on an empty layer selects the page).
  test('the zone card and the clear layer behind it cannot be selected as text', async ({ page }) => {
    await serveGameOff(page);
    await page.goto('/?view=individual&mapfirst=1');
    await waitForMapReady(page);
    await zoomToRows(page);
    await page.locator('[data-control="place"]').click();
    await expect(page.locator('[data-zone-card]')).toBeVisible();
    const select = await page.locator('[data-menu-scrim], [data-zone-card]').evaluateAll((els) =>
      els.map((e) => getComputedStyle(e).userSelect || getComputedStyle(e).getPropertyValue('-webkit-user-select')),
    );
    expect(select).toEqual(['none', 'none']);
  });

  test('close in, the map speaks for one wall: its name at the top, no names on the map, the others dimmed but still tappable', async ({ page }) => {
    await serve(page);
    await page.goto('/?view=individual&mapfirst=1');
    await waitForMapReady(page);
    await expect(page.locator('[data-control="gym"]')).toBeVisible();
    await expect(page.locator('[data-control="place"]')).toHaveCount(0);
    await zoomToRows(page);
    const place = page.locator('[data-control="place"]');
    await expect(place).toBeVisible();
    await expect(page.locator('[data-control="gym"]')).toHaveCount(0);
    await expect(page.locator('[data-structure]')).toHaveCount(0);
    // One wall at full strength, and the button says that wall's name and count.
    const full = await page.locator('[data-map-climb-row]:not([data-beside])').evaluateAll((els) => [...new Set(els.map((x) => x.getAttribute('data-left-wall')!))]);
    expect(full).toHaveLength(1);
    const wall = gym.walls.find((w) => w.id === full[0])!;
    // The fixture has Plastic's bare names ("Zone 11"); the app says which structure it is ("Hummingbird 11").
    await expect(place).toContainText(new RegExp(`\\b${wall.name.match(/\d+/)![0]}\\b`));
    await expect(place).toContainText(climbsText(graded(wall.id)));
    await expect(page.locator('[data-map-climb-row][data-beside]').first()).toHaveCSS('opacity', '0.28');
    // A tap on it opens that wall's card.
    await place.click();
    await expect(page.locator(`[data-zone-card="${wall.id}"]`)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-zone-card]')).toHaveCount(0);
    // A dimmed climb still opens.
    const beside = await page.locator('[data-beside] [data-left-climb]').evaluateAll((els) =>
      els.flatMap((el) => {
        const b = el.getBoundingClientRect();
        const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
        return document.elementFromPoint(x, y)?.closest('[data-left-climb]') === el ? [{ x, y, id: el.getAttribute('data-climb-id')! }] : [];
      }),
    );
    expect(beside.length).toBeGreaterThan(0);
    await page.mouse.click(beside[0]!.x, beside[0]!.y);
    await expect.poll(() => new URL(page.url()).pathname).toBe(`/climb/${beside[0]!.id}`);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-sheet]')).toHaveCount(0);
    // The whole gym again: the gym's name is back at the top and the structures' on the map.
    await page.locator('[data-control="back"]').click();
    await expect(page.locator('[data-control="gym"]')).toBeVisible();
    await expect(place).toHaveCount(0);
    await expect(page.locator('[data-structure]').first()).toBeAttached();
  });

  // ---- Wave 2: the bar takes the dock's place while it shows ----
  /** Hold the mark nearest the middle and let go on Send; the mark's id. */
  async function flickSend(page: Page) {
    const vp = page.viewportSize()!;
    const marks = await clearMarks(page);
    const best = marks.reduce((m, k) => (Math.hypot(k.x - vp.width / 2, k.y - vp.height / 2) < Math.hypot(m.x - vp.width / 2, m.y - vp.height / 2) ? k : m));
    await page.mouse.move(best.x, best.y);
    await page.mouse.down();
    await expect(page.locator('[data-petal="send"]')).toBeVisible();
    const at = await centreOf(page.locator('[data-petal="send"] [data-petal-label]'));
    await page.mouse.move(at.x, at.y, { steps: 6 });
    await expect(page.locator('[data-petal="send"][data-petal-hover]')).toBeVisible();
    await page.mouse.up();
    return best.id;
  }

  test('after a flick the dock turns into the log, in its place; Undo turns it back', async ({ page }) => {
    await serveGameOff(page);
    await zoomToRows(page);
    await flickSend(page);
    const bar = page.locator('[data-log-bar="send"]');
    await expect(bar).toBeVisible();
    await expect(page.locator('[data-dock-bar][data-dock-away]')).toBeAttached();
    // The dock takes no taps while the bar is in its place, and the bar's foot is the dock's: 20 px off the bottom.
    await expect(page.locator('[data-dock-bar]')).toHaveCSS('pointer-events', 'none');
    await expect.poll(async () => { const b = (await bar.boundingBox())!; return Math.round(page.viewportSize()!.height - (b.y + b.height)); }).toBe(20);
    // Its words are inside its pills, where they can be read.
    for (const at of ['[data-log-bar-title]', '[data-log-bar-sub]'])
      await expect.poll(async () => { const [b, w] = [(await bar.boundingBox())!, (await page.locator(at).boundingBox())!]; return w.width > 0 && w.y >= b.y && w.y + w.height <= b.y + b.height; }).toBe(true);
    await page.locator('[data-log-undo]').click();
    await expect(bar).toHaveCount(0);
    await expect(page.locator('[data-dock-bar][data-dock-away]')).toHaveCount(0);
    await expect(page.locator('[data-dock-bar]')).toHaveCSS('opacity', '1');
    await expect(page.locator('[data-dock-bar]')).not.toHaveCSS('pointer-events', 'none');
  });

  /** Drags the log down by `dy` px in `steps` moves, `gap` ms apart, from inside the page: a mouse is slower than a thumb. */
  const flickLog = (page: Page, dy: number, steps: number, gap: number) =>
    page.evaluate(
      async ([dy, steps, gap]) => {
        Element.prototype.setPointerCapture = () => {}; // a made-up pointer cannot be captured
        const el = document.querySelector('[data-log-details]')!;
        const r = el.getBoundingClientRect();
        const ev = (type: string, y: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: r.x + 40, clientY: r.y + 25 + y, bubbles: true, cancelable: true, button: 0 }));
        ev('pointerdown', 0);
        for (let i = 1; i <= steps!; i++) {
          await new Promise((done) => setTimeout(done, gap));
          ev('pointermove', (dy! * i) / steps!);
        }
        ev('pointerup', dy!);
      },
      [dy, steps, gap] as const,
    );

  test('a nudge on the log springs back; a flick down keeps the send, posts it and gives the dock back', async ({ page }) => {
    await serveGameOff(page);
    const posts: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/log') posts.push(r.url());
    });
    await zoomToRows(page);
    await flickSend(page);
    const log = page.locator('[data-log-bar="send"]');
    await expect(log).toBeVisible();
    await flickLog(page, 18, 6, 30);
    await page.waitForTimeout(300);
    await expect(log).toBeVisible();
    expect(posts).toHaveLength(0);
    await flickLog(page, 32, 4, 8);
    await expect(log).toHaveCount(0);
    await expect.poll(() => posts.length).toBe(1);
    await expect(page.locator('[data-sent-climb]')).toHaveCount(1);
    await expect(page.locator('[data-log-dock]')).toHaveCount(0);
    await expect(page.locator('[data-dock-bar][data-dock-away]')).toHaveCount(0);
  });

  test('the log starts and ends on the dock’s own pills, to the pixel', async ({ page }) => {
    await serveGameOff(page);
    await zoomToRows(page);
    const pills = () => page.evaluate(() => [...document.querySelectorAll('[data-dock-bar] button')].map((e) => e.getBoundingClientRect()).map((r) => [r.x, r.y, r.width, r.height]));
    const dock = await pills();
    await flickSend(page);
    await expect(page.locator('[data-log-undo]')).toBeVisible();
    await page.waitForTimeout(600); // the log has landed
    // The last frame the log is drawn in, as Undo turns it back; and what the page itself had to draw on the way.
    const { last, pageDrawn } = await page.evaluate(async () => {
      let at: number[][] = [];
      let pageDrawn = 0;
      new MutationObserver((l) => (pageDrawn += l.length)).observe(document.querySelector('[data-log-dock]')!, { subtree: true, attributes: true, attributeFilter: ['style'] });
      document.querySelector<HTMLElement>('[data-log-undo]')!.click();
      for (;;) {
        await new Promise((done) => requestAnimationFrame(done));
        const log = document.querySelector('[data-log-dock]');
        if (!log) return { last: at, pageDrawn };
        at = [...log.children].map((e) => e.getBoundingClientRect()).map((r) => [r.x, r.y, r.width, r.height]);
      }
    });
    expect(last).toHaveLength(2);
    last.forEach((r, i) => r.forEach((v, k) => expect(Math.abs(v - dock[i]![k]!)).toBeLessThan(1)));
    // The compositor plays it: the page sets its pieces off and puts them down, and writes no style on the frames between.
    expect(pageDrawn).toBeLessThan(40);
  });

  test('"Add details" on the bar opens the climb sheet at its rating', async ({ page }) => {
    await serveGameOff(page);
    await zoomToRows(page);
    const id = await flickSend(page);
    await page.locator('[data-log-details]').click();
    await expect(page.locator('[data-sheet="climb"]')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/climb/${id}`);
    expect(new URL(page.url()).hash).toBe('#rate');
  });

  test('a send that cannot go out waits: a glass pill above the bar says how many are waiting', async ({ page }) => {
    await serveGameOff(page);
    await page.route('**/api/log', (r) => r.abort('internetdisconnected')); // the last route added is the one that answers
    await zoomToRows(page);
    await flickSend(page);
    const pill = page.locator('[data-queue-pill]');
    await expect(pill).toHaveText('1 send waiting to sync', { timeout: 12_000 });
    // The bar says so plainly (the pill says why), and the pill rises with the bar, 10 px clear of it.
    await expect(page.locator('[data-log-bar-sub]')).toHaveText('On this phone, not synced yet');
    const gap = async () => {
      const [p, b] = [await pill.boundingBox(), await page.locator('[data-log-bar]').boundingBox()];
      return p && b ? Math.round(b.y - (p.y + p.height)) : null;
    };
    await expect.poll(gap).toBe(10);
  });

  /** What a tap at the middle of `el` would land on: a box is there even when a sheet is drawn over it. */
  const hits = (page: Page, el: string) =>
    page.evaluate((sel) => {
      const r = document.querySelector(sel)?.getBoundingClientRect();
      return r ? (document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest(sel) ?? null) !== null : false;
    }, el);

  test('with a climb sheet open, the log shows over it: Undo can be tapped, and the sheet stays and still works', async ({ page }) => {
    await serveGameOff(page);
    await zoomToRows(page);
    const [first] = await clearMarks(page);
    await page.mouse.click(first!.x, first!.y);
    await expect(page.locator('[data-sheet="climb"]')).toBeVisible();
    await page.waitForTimeout(700); // the sheet comes to rest
    // Another climb's mark, still clear of the sheet, with room for the petals.
    const marks = (await clearMarks(page)).filter((m) => m.id !== first!.id);
    const mark = marks.sort((a, b) => Math.abs(a.x - page.viewportSize()!.width / 2) - Math.abs(b.x - page.viewportSize()!.width / 2))[0]!;
    expect(mark, 'a mark clear of the sheet').toBeTruthy();
    await page.mouse.move(mark.x, mark.y);
    await page.mouse.down();
    await expect(page.locator('[data-petal="send"]')).toBeVisible();
    const at = await centreOf(page.locator('[data-petal="send"] [data-petal-label]'));
    await page.mouse.move(at.x, at.y, { steps: 6 });
    await expect(page.locator('[data-petal="send"][data-petal-hover]')).toBeVisible();
    await page.mouse.up();
    await expect(page.locator('[data-log-bar="send"]')).toBeAttached();
    await expect.poll(() => hits(page, '[data-log-undo]'), { timeout: 3000 }).toBe(true);
    await expect.poll(() => hits(page, '[data-log-details]'), { timeout: 1000 }).toBe(true);
    // At the foot of the screen, where the dock was (owner's pick, 2026-12-19).
    await expect.poll(async () => { const b = (await page.locator('[data-log-bar="send"]').boundingBox())!; return Math.round(page.viewportSize()!.height - (b.y + b.height)); }).toBe(20);
    // The sheet under it keeps its own controls.
    expect(await hits(page, '[data-sheet="climb"] [data-control="close"]')).toBe(true);
    const undo = await centreOf(page.locator('[data-log-undo]'));
    await page.mouse.click(undo.x, undo.y);
    await expect(page.locator('[data-log-dock]')).toHaveCount(0);
    await expect(page.locator(`[data-left-climb][data-climb-id="${mark.id}"]`)).toHaveCount(1);
    await expect(page.locator('[data-sheet="climb"]')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/climb/${first!.id}`);
  });

  for (const ms of [300, 700])
    test(`signed out, a ${ms} ms press says to sign in, and letting go opens nothing`, async ({ page }) => {
      await page.clock.install();
      await serveGameOff(page);
      await page.route('**/api/me?gym=*', (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' }));
      await zoomToRows(page);
      const [mark] = await clearMarks(page);
      await page.mouse.move(mark!.x, mark!.y);
      await page.mouse.down();
      await page.clock.fastForward(ms);
      await expect(page.locator('[data-log-bar="note"]')).toContainText('Sign in to log climbs');
      await page.mouse.up();
      await page.waitForTimeout(400);
      await expect(page.locator('[data-sheet]')).toHaveCount(0);
      expect(new URL(page.url()).pathname).toBe('/');
      await expect(page.locator('[data-log-bar="note"]')).toBeVisible();
    });

  test('while the account has not loaded, a 300 ms press opens the climb and never says to sign in', async ({ page }) => {
    await page.clock.install();
    await serveGameOff(page);
    await page.route('**/api/me?gym=*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
    await zoomToRows(page);
    const [mark] = await clearMarks(page);
    await page.mouse.move(mark!.x, mark!.y);
    await page.mouse.down();
    await page.clock.fastForward(300);
    await page.mouse.up();
    await expect(page.locator('[data-sheet="climb"]')).toBeVisible();
    await expect(page.locator('[data-log-bar]')).toHaveCount(0);
  });

  test('a gym switch while the bar is up never leaves the dock away', async ({ page }) => {
    await serveGameOff(page);
    // No walls for Memorial here: the map gives way to its "no walls" panel, which takes the bar off mid-show.
    await page.route('**/api/gyms/memorial', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_found"}' }));
    await zoomToRows(page);
    await flickSend(page);
    await expect(page.locator('[data-log-bar="send"]')).toBeVisible();
    // Close in, the button at the top names the wall: the gym name is back with the whole gym.
    await page.locator('[data-control="back"]').click();
    // A hold on the gym name opens the switch menu (a tap opens the gym sheet); the gyms are checkable rows (menuitemradio).
    await holdGym(page);
    await page.locator('[data-gym-menu] [role="menuitemradio"]', { hasText: 'Memorial City' }).click();
    await expect(page.locator('[data-gym-missing]')).toBeVisible();
    await holdGym(page);
    await page.locator('[data-gym-menu] [role="menuitemradio"]', { hasText: 'Silver Street' }).click();
    await waitForMapReady(page);
    await expect(page.locator('[data-log-bar]')).toHaveCount(0);
    await expect(page.locator('[data-dock-bar][data-dock-away]')).toHaveCount(0);
    await expect(page.locator('[data-dock-bar]')).toHaveCSS('opacity', '1');
    await expect(page.locator('[data-dock-bar]')).not.toHaveCSS('pointer-events', 'none');
  });
});

// ---- Phone fixes (owner's first run on a real iPhone, 2026-12-14) ----
test.describe('switch on: a tap never takes the map away', () => {
  /** A point on a wall's face that no count, name or mark covers. */
  const bareWall = (page: Page) =>
    page.evaluate(() => {
      for (const w of document.querySelectorAll('[data-layer="base"] [data-walls] > [data-wall-id]')) {
        const r = w.getBoundingClientRect();
        for (let fy = 0.3; fy < 0.8; fy += 0.1)
          for (let fx = 0.3; fx < 0.8; fx += 0.1) {
            const [x, y] = [r.left + r.width * fx, r.top + r.height * fy];
            if (x < 40 || x > innerWidth - 40 || y < 120 || y > innerHeight - 140) continue;
            const el = document.elementFromPoint(x, y);
            if (el?.closest('[data-wall-id]') === w && !el.closest('[data-zoom-wall],[data-zoom-structure],[data-chip-wall]')) return { x, y };
          }
      }
      return null;
    });

  test('a tap on a wall opens no wall sheet and no tile, and the controls and the camera still answer', async ({ page }) => {
    await serve(page);
    await page.goto('/?view=individual&mapfirst=1');
    await waitForMapReady(page);
    await page.waitForTimeout(600);
    const at = (await bareWall(page))!;
    expect(at).not.toBeNull();
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(900);
    await expect(page.locator('[data-wall-sheet]')).toHaveCount(0);
    await expect(page.locator('[data-climb-tile]')).toHaveCount(0);
    await expect(page.locator('[data-map-region][inert]')).toHaveCount(0);
    await expect(page.locator('[data-map-first-hud]')).toBeAttached();
    // The map still pans.
    const wall = page.locator('[data-layer="base"] [data-walls] > [data-wall-id]').first();
    const before = (await wall.boundingBox())!.x;
    const vp = page.viewportSize()!;
    await page.mouse.move(vp.width / 2, vp.height / 2);
    await page.mouse.down();
    await page.mouse.move(vp.width / 2 + 60, vp.height / 2, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(700);
    expect(Math.abs((await wall.boundingBox())!.x - before)).toBeGreaterThan(5);
  });

  test('a failed gym-state request opens no gym sheet over the map', async ({ page }) => {
    await serve(page);
    await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ status: 503, body: 'down' }));
    await page.goto('/?view=individual&mapfirst=1');
    await waitForMapReady(page);
    await page.waitForTimeout(1500);
    await expect(page.locator('[data-gym-sheet]')).toHaveCount(0);
    await expect(page.locator('[data-map-first-hud]')).toBeAttached();
  });
});

test.describe('switch on: the load-in', () => {
  /** Milliseconds from the first wall being drawn to every wall being fully shown. */
  const wholeGymAfter = (page: Page) =>
    page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let t0 = -1;
          const tick = () => {
            const walls = [...document.querySelectorAll('[data-layer="base"] [data-walls] > [data-wall-id]')];
            const group = document.querySelector<SVGElement>('[data-layer="base"] [data-walls]');
            if (t0 < 0 && walls.length) t0 = performance.now();
            const shown = walls.length > 0 && group && getComputedStyle(group).visibility !== 'hidden' && Number(getComputedStyle(group).opacity) > 0.99 && walls.every((w) => Number(getComputedStyle(w).opacity) > 0.99);
            if (shown) return resolve(performance.now() - t0);
            requestAnimationFrame(tick);
          };
          tick();
        }),
    );

  test('the whole gym is up within a second', async ({ page }) => {
    await serve(page);
    const up = page.waitForFunction(() => document.querySelector('[data-layer="base"] [data-walls]') !== null);
    await page.goto('/?view=individual&mapfirst=1');
    await up;
    expect(await wholeGymAfter(page)).toBeLessThan(1000);
  });

  test('with reduced motion the gym is simply there', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await serve(page);
    const up = page.waitForFunction(() => document.querySelector('[data-layer="base"] [data-walls]') !== null);
    await page.goto('/?view=individual&mapfirst=1');
    await up;
    expect(await wholeGymAfter(page)).toBeLessThan(100);
  });
});
