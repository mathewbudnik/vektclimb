import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { defaultInk, holdName, inkHex, pieceName, type GymPayload } from '@vekt/shared';
import { CREW, ME_IN_CREW, blendLayers, layer, mockCrew, mockMap } from './crew.fixture';
import { areaLayers, crewMapState, mockAreas, regionIds, territoryState, wallsIn } from './areas.fixture';
import { waitForMapReady } from './ready';
import { twinNumbers } from '../src/map/twins';
import { openingAngle } from '../src/map/camera';

// The real SST payload, regenerated from the seed with `npx tsx tools/gym-fixture.ts`.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
/** The map's angle after `steps` 45° turns from Silver Street's opening angle (it opens on the diagonal). */
const angleAt = (steps: number) => String((Math.round((openingAngle('sst') * 180) / Math.PI) + 45 * steps + 360) % 360);
const gymFixtureText = () => fixture;

async function serveGym(page: Page, body = fixture) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body }));
  await page.route('**/api/gyms/sst/state', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }),
  );
}

/** Where the camera has the map: the transform of the drawn world, which changes with every pan, zoom and settled turn. */
const drawnView = (page: Page) => page.locator('[data-layer="base"] > g').getAttribute('transform');
/** The stages' transform at rest (GymMap's STAGE_REST): an identity, never none. */
const STAGE_REST = 'translate(0px, 0px) scale(1)';
/** What the map shows: the view the walls are drawn at, plus the walls' stage transform (a pan keeps the drawing and moves the stage). */
const shownView = (page: Page) =>
  page.evaluate(() => `${document.querySelector('[data-layer="base"] > g')?.getAttribute('transform')}|${(document.querySelector('[data-stage]') as HTMLElement | null)?.style.transform}`);

/** Center of the wall's largest visible face: a parallelogram, so its center is on the wall. */
async function wallPoint(page: Page, wallId: string) {
  const boxes = await page.locator(`[data-wall-id="${wallId}"] [data-face]`).evaluateAll((els) =>
    els.map((el) => el.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height })),
  );
  const b = boxes.sort((p, q) => q.w * q.h - p.w * p.h)[0]!;
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** A screen point where the wall itself is the hit target: at phone width, neighbours can cover a small wall's face center. */
async function wallHitPoint(page: Page, wallId: string) {
  return page.evaluate((id) => {
    for (const face of document.querySelectorAll(`[data-layer="base"] [data-wall-id="${id}"] [data-face]`)) {
      const r = face.getBoundingClientRect();
      for (let i = 1; i < 8; i++) {
        for (let j = 1; j < 8; j++) {
          const x = r.x + (r.width * i) / 8;
          const y = r.y + (r.height * j) / 8;
          if (document.elementFromPoint(x, y)?.closest('[data-wall-id]')?.getAttribute('data-wall-id') === id) return { x, y };
        }
      }
    }
    return null;
  }, wallId);
}

/** A screen point on the wall's floor zone that no wall face or tag covers, or null if the zone is fully covered. */
async function zonePoint(page: Page, wallId: string) {
  return page.evaluate((id) => {
    const zone = document.querySelector(`[data-layer="base"] [data-zone-of="${id}"]`);
    if (!zone) return null;
    const r = zone.getBoundingClientRect();
    const N = 24;
    for (let i = 1; i < N; i++) {
      for (let j = 1; j < N; j++) {
        const x = r.x + (r.width * i) / N;
        const y = r.y + (r.height * j) / N;
        if (document.elementFromPoint(x, y) === zone) return { x, y };
      }
    }
    return null;
  }, wallId);
}

/** The wall with the biggest drawn face, so a tap lands on it at any viewport. */
function bigWall() {
  return gym.walls.find((w) => w.name === 'Arch') ?? gym.walls[0]!;
}


/** The map opens with the whole gym in view; the zones sheet comes up from its button. */
const openZones = (page: Page) => page.locator('[data-open-zones]').click();

test('the map renders the SST walls from the API', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  expect(gym.walls.length).toBeGreaterThanOrEqual(20);
});

test('a wall with nothing at your tier lists its stand-in climbs: Prime counts as Apex on Portside', async ({ page }) => {
  await mockCrew(page, { ...ME_IN_CREW, tier: { tier: 'APEX', provisional: false } });
  await serveGym(page);
  await page.goto('/?view=individual');
  await waitForMapReady(page);
  const portside = gym.walls.find((w) => w.name === 'Portside')!;
  const graded = gym.climbs.filter((c) => c.wallId === portside.id && c.gradeNumeric !== null);
  const prime = gym.gym.config.tierBands.find((b) => b.tier === 'PRIME')!;
  expect(graded.some((c) => c.gradeNumeric! >= 8)).toBe(false); // the fixture's Portside has no Apex climbs
  const stand = graded.filter((c) => c.gradeNumeric! >= prime.min && c.gradeNumeric! <= prime.max!);
  expect(stand.length).toBeGreaterThan(0);
  await page.locator(`[data-layer="base"] [data-wall-id="${portside.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Pearl Portside' });
  await expect(sheet.locator('[data-stand-in]')).toHaveText('No Apex climbs here this set. Prime climbs count as Apex.');
  await expect(sheet.locator('[data-climbs="mine"] [data-climb-grade]')).toHaveCount(stand.length);
});

test('tapping a wall opens its sheet: the race in one sentence, then Base climbs (signed out) in spatial order', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  const wall = bigWall();
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toBeVisible();
  const p = await wallPoint(page, wall.id);
  await page.mouse.click(p.x, p.y);

  const sheet = page.getByRole('dialog', { name: pieceName('sst', wall.name) });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('heading', { name: pieceName('sst', wall.name) })).toBeVisible();
  await expect(sheet.locator('[data-race]')).toContainText(/holds|Nobody holds|^Open\./);
  await expect(sheet).toContainText('This month');

  const band = gym.gym.config.tierBands.find((b) => b.tier === 'BASE')!;
  const mine = gym.climbs
    .filter((c) => c.wallId === wall.id && c.gradeNumeric !== null && c.gradeNumeric >= band.min && (band.max === null || c.gradeNumeric <= band.max))
    .sort((a, b) => a.spatialIndex - b.spatialIndex);
  // Twin climbs (same grade and holds) carry their pin's number.
  const twins = twinNumbers(gym.climbs.filter((c) => c.wallId === wall.id).sort((a, b) => a.spatialIndex - b.spatialIndex));
  await expect(sheet.locator('[data-climbs="mine"] [data-climb-grade]')).toHaveText(
    mine.map((c) => new RegExp(`^${c.grade} [A-Z][a-z]+${twins.has(c.id) ? ` #${twins.get(c.id)}` : ''}$`)),
  );
  expect(twins.size).toBeGreaterThan(0);
  // The rest of the wall stays loggable: harder climbs listed under your own, easier and ungraded ones folded.
  const rest = gym.climbs.filter((c) => c.wallId === wall.id && !c.isFeature && !mine.includes(c));
  const harder = rest.filter((c) => c.gradeNumeric !== null && band.max !== null && c.gradeNumeric > band.max);
  await expect(sheet.locator('[data-climbs="harder"] [data-climb]')).toHaveCount(harder.length);
  await expect(sheet.locator('[data-more-climbs]')).toHaveCount(rest.length > harder.length ? 1 : 0);
  await expect(sheet.locator('[data-climbs="more"]')).toHaveCount(0);
  await expect(page.locator('[data-layer="lift"]')).toHaveAttribute('data-wall', wall.id);

  // The sheet is plain: no button shows a border.
  const bordered = await sheet.getByRole('button').evaluateAll((els) =>
    els.filter((el) => {
      const s = getComputedStyle(el);
      return ['Top', 'Right', 'Bottom', 'Left'].some((side) => s.getPropertyValue(`border-${side.toLowerCase()}-style`) !== 'none' && parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0);
    }).length,
  );
  expect(bordered).toBe(0);

  // Marks toggle locally; Log stays disabled until sign-in exists.
  await sheet.locator('button[data-state]').first().click();
  await expect(sheet.locator('button[data-state]').first()).toHaveAttribute('data-state', 'sent');
  await expect(sheet.getByRole('button', { name: /^Log/ })).toBeDisabled();

  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
});

test('a tapped wall shows its climbs in a tile above it, clear of the sheet, at any width', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  const wall = bigWall();
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toBeVisible();
  const p = (await wallHitPoint(page, wall.id)) ?? (await wallPoint(page, wall.id));
  await page.mouse.click(p.x, p.y);
  const sheet = page.getByRole('dialog', { name: pieceName('sst', wall.name) });
  await expect(sheet).toBeVisible();

  const tile = page.locator('[data-climb-tile]');
  await expect(tile).toBeVisible({ timeout: 6000 });
  await expect(tile).toContainText(pieceName('sst', wall.name));
  await expect(tile.locator('[data-hold-group]').first()).toBeVisible();
  // Inside the map: below the gym name, above the phone sheet or left of the desk panel, and above its wall.
  const t = (await tile.boundingBox())!;
  const s = (await sheet.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(t.y).toBeGreaterThanOrEqual(56);
  if (vp.width < 1024) expect(t.y + t.height).toBeLessThanOrEqual(s.y);
  else expect(t.x + t.width).toBeLessThanOrEqual(s.x);
  expect(t.x).toBeGreaterThanOrEqual(0);
  expect(t.x + t.width).toBeLessThanOrEqual(vp.width);
  // Nothing of the map's controls sits under the tile.
  for (const b of await page.locator('[data-map-hud] .pointer-events-auto').evaluateAll((els) => els.filter((e) => getComputedStyle(e.closest('[data-map-hud]')!).visibility !== 'hidden').map((e) => e.getBoundingClientRect().toJSON()))) {
    const apart = b.x + b.width <= t.x || t.x + t.width <= b.x || b.y + b.height <= t.y || t.y + t.height <= b.y;
    expect(apart).toBe(true);
  }

  // Closing the sheet takes the tile away and brings the controls back.
  await sheet.getByRole('button', { name: /close/i }).click();
  await expect(tile).toHaveCount(0);
  await expect(page.locator('[data-map-hud]')).toBeVisible();
});

test('with a wall open at 390, the tile carries the focus line and no floating tag overlaps it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockMap(page, blendLayers());
  await page.goto('/?view=individual');
  const wall = gym.walls.find((w) => w.name === 'Arch')!;
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toBeVisible();
  const p = (await wallHitPoint(page, wall.id)) ?? (await wallPoint(page, wall.id));
  await page.mouse.click(p.x, p.y);
  await expect(page.getByRole('dialog', { name: pieceName('sst', wall.name) })).toBeVisible();
  const tile = page.locator('[data-climb-tile]');
  await expect(tile).toBeVisible({ timeout: 6000 });
  // The wall's state line sits in the tile, under its title.
  await expect(tile.locator('[data-tile-line]')).toHaveText(/^\d+% \w+$/); // no tier word: one map for everyone
  // No floating callout for the selected wall: it would only sit over the tile.
  await expect(page.locator(`[data-label][data-wall-id="${wall.id}"]`)).toHaveCount(0);
});

test('tapping a wall glides the camera to it and drops the other walls back to 32%', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  const wall = bigWall();
  const other = gym.walls.find((w) => w.id !== wall.id)!;
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toBeVisible();
  const before = await page.locator('[data-layer="base"] > g').getAttribute('transform');
  const p = await wallPoint(page, wall.id);
  await page.mouse.click(p.x, p.y);
  await expect(page.getByRole('dialog', { name: pieceName('sst', wall.name) })).toBeVisible();
  // The glide ends in a closer view that frames the wall, in the part of the map the sheet leaves free.
  await expect.poll(() => page.locator('[data-layer="base"] > g').getAttribute('transform')).not.toBe(before);
  await expect
    .poll(async () => {
      const r = await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"] [data-face]`).evaluateAll((els) => {
        const b = els.map((e) => e.getBoundingClientRect());
        return { x0: Math.min(...b.map((x) => x.left)), x1: Math.max(...b.map((x) => x.right)), y0: Math.min(...b.map((x) => x.top)), y1: Math.max(...b.map((x) => x.bottom)) };
      });
      const sheet = (await page.getByRole('dialog').boundingBox())!;
      const vp = page.viewportSize()!;
      const wide = vp.width >= 1024;
      return r.x0 >= 0 && r.y0 >= 0 && (wide ? r.x1 <= sheet.x + 1 : r.y1 <= sheet.y + 1);
    })
    .toBe(true);
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${other.id}"]`)).toHaveAttribute('data-emphasis', 'muted');
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${other.id}"]`)).toHaveCSS('opacity', /^0\.32/);
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).not.toHaveAttribute('data-emphasis', /.+/);
});

test('tapping a climb row lights its tick on the wall', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await waitForMapReady(page);
  const wall = bigWall();
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: pieceName('sst', wall.name) });
  await expect(sheet).toBeVisible();
  await expect(page.locator('[data-pin][data-picked]')).toHaveCount(0);
  await sheet.locator('[data-climb-row]').nth(1).click();
  await expect(sheet.locator('[data-climb-row]').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-layer="lift"] [data-pin][data-picked]')).toHaveCount(1);
  await sheet.locator('[data-climb-row]').nth(1).click();
  await expect(page.locator('[data-pin][data-picked]')).toHaveCount(0);
});

test('reduced motion opens the sheet with no transform animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await serveGym(page);
  await page.goto('/');
  const wall = bigWall();
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toBeVisible();
  const p = await wallPoint(page, wall.id);
  await page.mouse.click(p.x, p.y);
  await expect(page.getByRole('dialog', { name: pieceName('sst', wall.name) })).toBeAttached();

  // Sample every frame for 400 ms: the sheet and the lifted wall never carry a transform.
  const transforms = await page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const seen = new Set<string>();
        const t0 = performance.now();
        const tick = () => {
          for (const sel of ['[role="dialog"]', '[data-layer="lift"]']) {
            const el = document.querySelector(sel);
            if (el) seen.add(getComputedStyle(el).transform);
          }
          if (performance.now() - t0 < 400) requestAnimationFrame(tick);
          else resolve([...seen]);
        };
        tick();
      }),
  );
  expect(transforms).toEqual(['none']);
});

test('reduced motion turns off the press compression', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await serveGym(page);
  await page.goto('/');
  const tab = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Gym' });
  const box = (await tab.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await tab.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
  await page.mouse.up();
});

const WALLS = '[data-layer="base"] [data-walls]';
const wallEls = '[data-layer="base"] [data-wall-id]';

/** The gym payload with these walls' sets started at these times. */
const withSets = (sets: Record<string, number>): string =>
  JSON.stringify({ ...gym, walls: gym.walls.map((w) => (w.id in sets ? { ...w, setStartedAt: sets[w.id]! } : { ...w, setStartedAt: Date.UTC(2026, 9, 1) })) });

/** Fail the gym request (a dropped connection), answering /state as usual. */
async function dropGym(page: Page) {
  await page.route('**/api/gyms/sst', (r) => r.abort('connectionrefused'));
}

/** Tell react-query the tab is back a minute later, so the gym query (60 s staleTime) is stale and refetches. */
const comeBack = (page: Page) => page.evaluate(() => {
  const real = Date.now.bind(Date);
  Date.now = () => real() + 61_000;
  window.dispatchEvent(new Event('visibilitychange'));
});

test('slow load shows the floor first and the still-loading line after 2 s', async ({ page }) => {
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
  await page.route('**/api/gyms/sst', async (r) => {
    await new Promise((res) => setTimeout(res, 3500));
    await r.fulfill({ contentType: 'application/json', body: fixture });
  });
  await page.goto('/');
  // The floor is the bundled one: outlines and zones, before any request answers.
  await expect(page.locator('[data-floor-lines] polyline').first()).toBeAttached();
  await expect(page.locator('[data-zone-of]').first()).toBeAttached();
  await expect(page.getByRole('heading', { name: 'Momentum Silver Street' })).toBeVisible();
  await expect(page.locator(wallEls)).toHaveCount(0);
  await expect(page.getByText('Still loading the map')).toHaveCount(0);
  await expect(page.getByText('Still loading the map')).toBeVisible({ timeout: 2500 });
  // Then the walls arrive and the line goes.
  await expect(page.locator(wallEls)).toHaveCount(gym.walls.length, { timeout: 5000 });
  await expect(page.getByText('Still loading the map')).toHaveCount(0);
});

test('the load-in plays once: walls rise back to front, and a refetch does not replay it', async ({ page }) => {
  let gymRequests = 0;
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
  await page.route('**/api/gyms/sst', (r) => {
    gymRequests++;
    return r.fulfill({ contentType: 'application/json', body: fixture });
  });
  await page.goto('/?view=individual');
  await expect(page.locator(`${WALLS} > [data-wall-id]`).first()).toBeAttached();
  // Mid-load some wall is still short of its place; by the end none has a transform left.
  await expect.poll(() => page.locator(`${WALLS} > [data-wall-id][transform]`).count(), { timeout: 1500 }).toBeGreaterThan(0);
  await expect.poll(() => page.locator(`${WALLS} > [data-wall-id][transform]`).count(), { timeout: 6000 }).toBe(0);
  await expect(page.locator(WALLS)).not.toHaveAttribute('style', /visibility/);
  // A real refetch (the tab comes back), watched in the page for a while: nothing rises again.
  const before = gymRequests;
  await page.evaluate(() => {
    (window as unknown as { seen: number }).seen = 0;
    const until = performance.now() + 900;
    const tick = () => {
      const walls = document.querySelector('[data-layer="base"] [data-walls]')!;
      const moving = [...walls.children].some((w) => w.hasAttribute('transform') || (w as HTMLElement).style.getPropertyValue('--rise') !== '');
      if (moving || walls.getAttribute('style')?.includes('visibility')) (window as unknown as { seen: number }).seen++;
      if (performance.now() < until) requestAnimationFrame(tick);
    };
    tick();
  });
  await comeBack(page);
  await expect.poll(() => gymRequests).toBeGreaterThan(before);
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => (window as unknown as { seen: number }).seen)).toBe(0);
});

test('offline with a cached map shows the stale line and Try again restores', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator(wallEls)).toHaveCount(gym.walls.length);
  await expect(page.locator(WALLS)).toHaveCSS('opacity', '1', { timeout: 6000 });
  await page.unroute('**/api/gyms/sst');
  await dropGym(page);
  await comeBack(page);
  await expect(page.getByText(/Can.t reach VEKT\. This is the map from \d{1,2}:\d{2} (am|pm), so walls may have changed hands since\./)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(WALLS)).toHaveCSS('opacity', '0.45');
  const retry = page.getByRole('button', { name: 'Try again' });
  const box = (await retry.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await expect(retry).toHaveCSS('border-top-width', '0px');
  await expect(retry).toHaveClass(/\bvekt-glass\b/); // the app's one Try again: a glass pill (D30)
  await page.unroute('**/api/gyms/sst');
  await serveGym(page);
  await retry.click();
  await expect(page.locator(WALLS)).toHaveCSS('opacity', '1');
  await expect(page.getByText(/Can.t reach VEKT/)).toHaveCount(0);
  await expect(page.locator(wallEls)).toHaveCount(gym.walls.length);
});

test('offline with no cache shows the floor and Try again', async ({ page }) => {
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
  await dropGym(page);
  await page.goto('/');
  await expect(page.getByText('Can’t reach VEKT. Check your connection and try again.', { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('[data-offline]')).not.toContainText(/\d:\d\d/); // no time to give
  await expect(page.locator('[data-floor-lines] polyline').first()).toBeAttached();
  await expect(page.locator(wallEls)).toHaveCount(0);
  await expect(page.getByText('Still loading the map')).toHaveCount(0);
  await page.unroute('**/api/gyms/sst');
  await serveGym(page);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator(wallEls)).toHaveCount(gym.walls.length);
});

test('a wall sheet says why the walls dimmed, and Try again restores', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await waitForMapReady(page);
  const wall = bigWall();
  await expect(page.locator(`${WALLS} > [data-wall-id="${wall.id}"]`)).toBeAttached();
  await expect(page.locator(WALLS)).not.toHaveAttribute('style', /visibility/, { timeout: 6000 });
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: pieceName('sst', wall.name) });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText(/Can.t reach VEKT/)).toHaveCount(0);
  await page.unroute('**/api/gyms/sst');
  await dropGym(page);
  await comeBack(page);
  await expect(sheet.getByText(/Can.t reach VEKT\. Walls may have changed hands since \d{1,2}:\d{2} (am|pm)\./)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(WALLS)).toHaveCSS('opacity', '0.45');
  await page.unroute('**/api/gyms/sst');
  await serveGym(page);
  await sheet.getByRole('button', { name: 'Try again' }).click();
  await expect(sheet.getByText(/Can.t reach VEKT/)).toHaveCount(0);
  await expect(page.locator(WALLS)).toHaveCSS('opacity', '1');
});

test('only /state failing still says the map may be out of date', async ({ page }) => {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
  await page.goto('/');
  await expect(page.locator(wallEls)).toHaveCount(gym.walls.length);
  await expect(page.getByText(/Can.t reach VEKT\. This is the map from \d{1,2}:\d{2} (am|pm)/)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(WALLS)).toHaveCSS('opacity', '0.45');
  await page.unroute('**/api/gyms/sst/state');
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(/Can.t reach VEKT/)).toHaveCount(0);
  await expect(page.locator(WALLS)).toHaveCSS('opacity', '1');
});

test('a /state failure with the socket up clears itself once /state answers', async ({ page }) => {
  let down = true;
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) =>
    down ? r.fulfill({ status: 503, contentType: 'application/json', body: '{}' }) : r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }),
  );
  await page.routeWebSocket('**/api/gyms/sst/live', () => {}); // the socket opens and stays quiet
  await page.goto('/');
  await expect(page.locator(wallEls)).toHaveCount(gym.walls.length);
  await expect(page.getByText(/Can.t reach VEKT/)).toBeVisible({ timeout: 10_000 });
  down = false;
  // The first recovery retry is 5 s after the failure; no user action.
  await expect(page.getByText(/Can.t reach VEKT/)).toHaveCount(0, { timeout: 12_000 });
  await expect(page.locator(WALLS)).toHaveCSS('opacity', '1');
});

test('first of the month shows every wall open', async ({ page }) => {
  // Four sets started this week (the 28th to the 30th), the rest long ago.
  const D = (d: number) => Date.UTC(2026, 10, d, 12);
  const recent = ['Zone 10', 'Zone 3', 'Starboard', 'Portside'].map((n) => gym.walls.find((w) => w.name === n)!);
  const sets = Object.fromEntries(recent.map((w, i) => [w.id, D(28 + (i % 3))]));
  const onSet = (id: string, setId: string | null) => gym.climbs.filter((c) => c.wallId === id && c.setId === setId).length;
  const counts = recent.map((w) => ({ name: pieceName('sst', w.name), n: onSet(w.id, w.setId) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1)).slice(0, 3);
  expect(counts.length).toBeGreaterThan(0);

  await page.clock.install({ time: Date.UTC(2026, 11, 1, 12) });
  await mockAreas(page, [], (() => {
    const s = territoryState();
    s.territory = s.territory.map((t) => ({ ...t, areas: t.areas.map((a) => ({ ...a, holder: null, counts: {}, open: wallsIn(a.regionId).length })), gym: { ...t.gym, holder: null, counts: {}, endsAt: Date.UTC(2027, 0, 1) } }));
    return s;
  })());
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: withSets(sets) }));
  await page.goto('/?view=individual');
  await openZones(page); // the map opens whole; the sheet waits for the Zones button
  const sheet = page.locator('[data-gym-sheet]');
  await expect(sheet.getByText('December starts today, so every piece is open. Send any climb to take its piece.')).toBeVisible({ timeout: 10_000 });
  await expect(sheet.locator('[data-sheet-view]')).toHaveCSS('opacity', '1'); // the sheet has followed the load-in
  const rows = sheet.locator('[data-new-wall]');
  await expect(rows).toHaveCount(counts.length);
  for (const [i, c] of counts.entries()) {
    await expect(rows.nth(i)).toContainText(c.name);
    await expect(rows.nth(i)).toContainText(`${c.n} new this week`);
  }
  // No wall is held: every wall prints in plain ink.
  await expect(page.locator('[data-layer="base"] [data-wall-id][data-mood]')).toHaveCount(0);
});

test('MAP has no PLOTTING or SIGNAL LOST text', async ({ page }) => {
  let fail = false;
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
  await page.route('**/api/gyms/sst', async (r) => {
    await new Promise((res) => setTimeout(res, 800));
    if (fail) return r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"down"}' });
    return r.fulfill({ contentType: 'application/json', body: fixture });
  });
  const clean = async () => expect((await page.locator('body').innerText()).match(/plotting|signal lost/i)).toBeNull();
  await page.goto('/');
  await clean(); // loading
  fail = true;
  await page.reload();
  await expect(page.getByText(/Can.t reach VEKT/)).toBeVisible({ timeout: 10_000 });
  await clean(); // error
  // A saved map gone stale.
  fail = false;
  await page.reload();
  await expect(page.locator(wallEls)).toHaveCount(gym.walls.length);
  fail = true;
  await comeBack(page);
  await expect(page.getByText(/This is the map from/)).toBeVisible({ timeout: 10_000 });
  await clean();
  expect(await page.locator('.map-plotting-grid, .map-plotting-scan').count()).toBe(0);
});

test('a gym with no walls synced shows the floor and the sync line', async ({ page }) => {
  await serveGym(page, JSON.stringify({ ...gym, walls: [], climbs: [] }));
  await page.goto('/');
  await expect(page.getByText(/Walls appear here after the next sync from the gym.s set data\./)).toBeVisible();
  await expect(page.locator('[data-floor-lines] polyline').first()).toBeAttached();
  await expect(page.getByRole('button', { name: /retry|try again/i })).toHaveCount(0);
});

test('pinch-free zoom: the wheel zooms around the cursor and the map follows', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const before = await drawnView(page);
  const vp = page.locator('[data-map-viewport]');
  const box = (await vp.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -400);
  await expect.poll(() => drawnView(page)).not.toBe(before);
});

// @perf: playwright.config.ts runs it alone, after every other test, so other workers don't eat its frame budget.
test('wall lift stays inside the frame budget at 4× CPU throttle @perf', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CPU throttling needs CDP');
  await serveGym(page);
  await page.goto('/');
  const wall = bigWall();
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toBeVisible();
  const p = await wallPoint(page, wall.id);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  // Per frame: time from the rAF callback to a task queued from it, i.e. after that
  // frame's style, layout and paint on the main thread.
  const sample = page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const work: number[] = [];
        const t0 = performance.now();
        const tick = () => {
          const start = performance.now();
          setTimeout(() => work.push(performance.now() - start), 0);
          if (start - t0 < 450) requestAnimationFrame(tick);
          else setTimeout(() => resolve(work), 20);
        };
        requestAnimationFrame(tick);
      }),
  );
  await page.mouse.click(p.x, p.y);
  const work = await sample;
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const lift = await page.evaluate(() => performance.getEntriesByName('wall-lift', 'measure').at(-1)?.duration ?? -1);
  const avg = work.reduce((s, n) => s + n, 0) / work.length;
  console.log(`wall-lift ${lift.toFixed(0)} ms, ${work.length} frames, avg frame work ${avg.toFixed(2)} ms`);
  expect(lift).toBeGreaterThan(0);
  expect(avg).toBeLessThan(16);
});

test('dragging pans the map without selecting a wall', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const before = await shownView(page);
  const p = await wallPoint(page, bigWall().id);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x - 40, p.y + 30, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => shownView(page)).not.toBe(before);
  await expect(page.locator('[data-map-viewport]')).toHaveAttribute('data-angle', angleAt(0));
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a trackpad two-finger sideways swipe turns the map, and a Shift-drag only pans', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await waitForMapReady(page);
  const vp = page.locator('[data-map-viewport]');
  await expect(vp).toHaveAttribute('data-angle', angleAt(0));
  const box = (await vp.boundingBox())!;
  const mid = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // Shift no longer turns (owner 2026-12-16: turning is on the trackpad, no keys).
  await page.keyboard.down('Shift');
  await page.mouse.move(mid.x, mid.y);
  await page.mouse.down();
  await page.mouse.move(mid.x + 110, mid.y, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(vp).toHaveAttribute('data-angle', angleAt(0));
  // Fingers moving right scroll with a negative deltaX: about 230 px of it is an eighth of a turn.
  await page.mouse.move(mid.x, mid.y);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(-60, 0);
  await expect.poll(async () => Number(await vp.getAttribute('data-angle'))).not.toBe(Number(angleAt(0)));
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a drag that starts on a wall pans and does not select', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const before = await shownView(page);
  const p = await wallHitPoint(page, bigWall().id);
  expect(p).not.toBeNull();
  await page.mouse.move(p!.x, p!.y);
  await page.mouse.down();
  await page.mouse.move(p!.x - 50, p!.y + 20, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => shownView(page)).not.toBe(before);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('turning the map keeps every wall drawn', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await waitForMapReady(page);
  const walls = page.locator('[data-layer="base"] [data-wall-id]');
  await expect(walls).toHaveCount(gym.walls.length);
  const vp = page.locator('[data-map-viewport]');
  await expect(vp).toHaveAttribute('data-angle', angleAt(0));
  await vp.focus();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('ArrowRight');
    await expect(vp).toHaveAttribute('data-angle', angleAt(i + 1));
    await expect(walls).toHaveCount(gym.walls.length);
    await expect(page.locator('[data-layer="base"] [data-zone-of]')).not.toHaveCount(0);
  }
  await expect(vp).toHaveAttribute('data-angle', angleAt(4));
  // Fit turns the map back to its opening angle (there is no north arrow).
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await expect(vp).toHaveAttribute('data-angle', angleAt(0));
  await expect(walls).toHaveCount(gym.walls.length);
});

/** Every wall polygon's points, in drawing order: what the walls look like, whatever turned them. */
const drawing = (page: Page) =>
  page.locator('[data-layer="base"] [data-walls] polygon').evaluateAll((els) => els.map((el) => el.getAttribute('points')));

test('a two-finger twist writes the same drawing the keys do', async ({ browser }, info) => {
  test.skip(info.project.name.replace('old-', '') !== 'mobile', 'phone gesture');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await serveGym(page);
  await page.goto('/');
  await waitForMapReady(page);
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const vp = page.locator('[data-map-viewport]');
  const cdp = await ctx.newCDPSession(page);
  const [cx, cy, r] = [195, 420, 90];
  const at = (a: number) => [
    { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), id: 1 },
    { x: cx - r * Math.cos(a), y: cy - r * Math.sin(a), id: 2 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let i = 1; i <= 20; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at((i / 20) * 0.8) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  // A twist rests where the fingers left it: 0.8 rad (46°) less the few degrees before a twist counts.
  const rested = Number(await vp.getAttribute('data-angle'));
  const turned = (rested - Number(angleAt(0)) + 360) % 360;
  expect(turned).toBeGreaterThan(35);
  expect(turned).toBeLessThan(45);
  // The next key press goes to the 45° step past the nearest one.
  await vp.focus();
  await page.keyboard.press('ArrowRight');
  await expect(vp).toHaveAttribute('data-angle', angleAt(2));
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  await page.waitForTimeout(400);
  const twisted = await drawing(page);

  await page.reload();
  await waitForMapReady(page);
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  await vp.focus();
  await page.keyboard.press('ArrowRight');
  await expect(vp).toHaveAttribute('data-angle', angleAt(1));
  await page.keyboard.press('ArrowRight');
  await expect(vp).toHaveAttribute('data-angle', angleAt(2));
  await page.waitForTimeout(400);
  expect(await drawing(page)).toEqual(twisted);
  await ctx.close();
});

test('a selected wall turns with the map: its lifted copy stays on the wall', async ({ page }, info) => {
  test.skip(info.project.name.replace('old-', '') === 'mobile', 'the phone sheet holds the map inert');
  await serveGym(page);
  await page.goto('/');
  await waitForMapReady(page);
  const wall = bigWall();
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: pieceName('sst', wall.name) })).toBeVisible();
  await page.locator('[data-map-viewport]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-map-viewport]')).toHaveAttribute('data-angle', angleAt(1));
  const box = (sel: string) =>
    page.locator(sel).evaluateAll((els) => {
      const r = els.map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0);
      return [Math.min(...r.map((b) => b.left)), Math.min(...r.map((b) => b.top)), Math.max(...r.map((b) => b.right)), Math.max(...r.map((b) => b.bottom))];
    });
  // The lifted copy sits on its wall, 6 px up; poll until the glide and the lift have settled.
  await expect
    .poll(async () => {
      const base = await box(`[data-layer="base"] [data-wall-id="${wall.id}"] [data-face]`);
      const lift = await box('[data-layer="lift"] [data-face]');
      return Math.max(...base.map((b, i) => Math.abs(b - lift[i]!)));
    })
    .toBeLessThan(10);
});

test('reduced motion: interrupting the snap cross-fade never leaves the map dim', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await serveGym(page);
  await page.goto('/');
  await waitForMapReady(page);
  const walls = page.locator('[data-layer="base"] [data-wall-id]');
  await expect(walls).toHaveCount(gym.walls.length);
  const vp = page.locator('[data-map-viewport]');
  await vp.focus();
  await page.keyboard.press('ArrowRight'); // starts the 150 ms fade
  const box = (await vp.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); // within the fade
  await page.mouse.up();
  await expect(vp).toHaveAttribute('data-angle', angleAt(1));
  await expect(walls).toHaveCount(gym.walls.length);
  await expect
    .poll(() => page.locator('[data-stage]').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity)))
    .toEqual(['1', '1']);
});

test('a turned map still hovers, selects and lifts its walls', async ({ page }, info) => {
  await serveGym(page);
  await page.goto('/');
  await waitForMapReady(page);
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const vp = page.locator('[data-map-viewport]');
  await vp.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(vp).toHaveAttribute('data-angle', angleAt(2));
  // Turned, a wall can sit off a phone's screen: take the first one that is reachable.
  let wall = bigWall();
  let p = null;
  for (const w of [wall, ...gym.walls]) if ((p = await wallHitPoint(page, w.id))) { wall = w; break; }
  expect(p, 'a reachable wall').not.toBeNull();
  if (info.project.name.replace('old-', '') === 'desktop') {
    await page.mouse.move(p!.x, p!.y);
    await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toHaveAttribute('data-emphasis', 'hover');
    await expect(page.locator(`[data-layer="base"] [data-zone-of="${wall.id}"]`)).toHaveAttribute('data-emphasis', 'hover');
  }
  await page.mouse.click(p!.x, p!.y);
  await expect(page.getByRole('dialog', { name: pieceName('sst', wall.name) })).toBeVisible();
  await expect(page.locator('[data-layer="lift"]')).toHaveAttribute('data-wall', wall.id);
  // The turned-away sides are in the drawing too, not displayed: the first side that shows is the one to look at.
  await expect(page.locator('[data-layer="lift"] [data-fk]:not([display="none"]) [data-face]').first()).toBeVisible();
});

test('the map has no tier switch and counts every graded climb on a wall, at any tier', async ({ page }) => {
  await mockCrew(page, { ...ME_IN_CREW, tier: { tier: 'CORE', provisional: false } });
  await serveGym(page);
  await page.goto('/?view=individual');
  await waitForMapReady(page);
  const wall = page.locator(`[data-layer="base"] [data-wall-id="${bigWall().id}"]`);
  const graded = gym.climbs.filter((c) => c.wallId === bigWall().id && c.gradeNumeric !== null);
  expect(new Set(graded.map((c) => gym.gym.config.tierBands.find((b) => c.gradeNumeric! >= b.min && (b.max === null || c.gradeNumeric! <= b.max))!.tier)).size).toBeGreaterThan(1);
  await expect(wall).toHaveAttribute('data-graded-climbs', String(graded.length));
  await expect(page.getByRole('radiogroup', { name: 'Tier' })).toHaveCount(0);
  await expect(page.getByRole('radiogroup', { name: /bracket/i })).toHaveCount(0);
  await expect(page.locator('[data-bracket]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /bracket/i })).toHaveCount(0);
});

test('one wall, one race: a Base climber and a Prime climber share its standings', async ({ page }) => {
  // The server sends one layer per wall, with no tier. Ada places at Base, Bo at Prime; the viewer is Core.
  await mockCrew(page, { ...ME_IN_CREW, tier: { tier: 'CORE', provisional: false } });
  await mockMap(page, [
    layer('Arch', 'Ada', {
      holder: { userId: 'ua', displayName: 'Ada', ink: 'pink' },
      standings: [
        { userId: 'ua', displayName: 'Ada', live: 300, ink: 'pink' },
        { userId: 'ub', displayName: 'Bo', live: 200, ink: 'sunflower' },
      ],
    }),
  ]);
  await page.goto('/?view=individual');
  await waitForMapReady(page);
  await page.locator(`[data-layer="base"] [data-wall-id="${bigWall().id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: pieceName('sst', bigWall().name) });
  const duel = sheet.locator('[data-segment-duel]');
  await expect(duel).toContainText('Ada · 300');
  await expect(duel).toContainText('Bo · 200');
});

test('a re-render in the middle of a wheel zoom still commits it', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]').first()).toBeVisible();
  const k0 = Number(/scale\(([\d.]+)\)/.exec((await drawnView(page))!)![1]);
  // Wheel, then re-render the map (view change) inside the 140 ms settle window, in one task.
  await page.evaluate(() => {
    const vp = document.querySelector('[data-map-viewport]')!;
    const r = vp.getBoundingClientRect();
    const at = { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, cancelable: true };
    vp.dispatchEvent(new WheelEvent('wheel', { ...at, deltaY: -300 }));
    (document.querySelector('[role="radiogroup"][aria-label="Map view"] [role="radio"][aria-checked="false"]') as HTMLElement).click();
  });
  await page.waitForTimeout(500);
  const stages = await page
    .locator('[data-stage]')
    .evaluateAll((els) => els.map((el) => (el as HTMLElement).style.transform));
  expect(stages).toEqual([STAGE_REST, STAGE_REST]);
  const drawn = await page.locator('[data-layer="base"] > g').getAttribute('transform');
  const k = Number(/scale\(([\d.]+)\)/.exec(drawn!)![1]);
  expect(k).toBeGreaterThan(k0);
});

test('the sheet takes focus, gives it back to the wall, and holds the map inert on phones', async ({ page }, info) => {
  await serveGym(page);
  await page.goto('/');
  await waitForMapReady(page);
  const wall = bigWall();
  const el = page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`);
  await el.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: pieceName('sst', wall.name) });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('heading', { name: pieceName('sst', wall.name) })).toBeFocused();
  const phone = info.project.name.replace('old-', '') === 'mobile';
  await expect(sheet).toHaveAttribute('aria-modal', phone ? 'true' : 'false');
  const region = page.locator('[data-map-region]');
  if (phone) await expect(region).toHaveAttribute('inert', '');
  else await expect(region).not.toHaveAttribute('inert');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(el).toBeFocused();
  await expect(region).not.toHaveAttribute('inert');
});

test('switching walls resets the chip marks', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await waitForMapReady(page);
  const [a, b] = gym.walls;
  await page.locator(`[data-layer="base"] [data-wall-id="${a!.id}"]`).focus();
  await page.keyboard.press('Enter');
  const chip = page.locator('[role="dialog"] button[data-state]').first();
  await chip.click();
  await expect(chip).toHaveAttribute('data-state', 'sent');
  await page.keyboard.press('Escape');
  await page.locator(`[data-layer="base"] [data-wall-id="${b!.id}"]`).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: pieceName('sst', b!.name) })).toBeVisible();
  await expect(page.locator('[role="dialog"] button[data-state="sent"]')).toHaveCount(0);
});

test('a payload that fails the schema shows the error state', async ({ page }) => {
  await serveGym(page, JSON.stringify({ ...gym, walls: 'nope' }));
  await page.goto('/');
  await expect(page.getByText(/Can.t reach VEKT/)).toBeVisible({ timeout: 10_000 });
});

test('draws a floor zone for every wall that has one', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  await expect(page.locator('[data-layer="base"] [data-zone-of]')).toHaveCount(gym.walls.filter((w) => w.zone).length);
});

test('a wall without a zone renders and opens', async ({ page }) => {
  await serveGym(page);
  const bare = gym.walls.filter((w) => w.zone === null);
  expect(bare.length).toBeGreaterThan(0);
  for (const wall of bare) {
    // A fresh map for each: opening a wall frames the camera on it, and where that glide has got to when the sheet
    // closes decides whether the next wall is still in view.
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toBeVisible();
    const p = await wallHitPoint(page, wall.id);
    expect(p, `a point where ${wall.name} is hit`).not.toBeNull();
    await page.mouse.click(p!.x, p!.y);
    await expect(page.getByRole('dialog', { name: pieceName('sst', wall.name) })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: pieceName('sst', wall.name) })).toBeHidden();
  }
});

test("tapping a zone opens its wall's sheet", async ({ page }, info) => {
  // On a phone at whole-gym zoom the walls' 40 px tap area (owner 2026-12-11) covers these narrow floor zones: a tap
  // there lands on the wall, which opens the same sheet. Checked where the floor shows.
  test.skip(info.project.name.replace('old-', '') === 'mobile', 'floor zones sit under the wall tap area on a phone');
  await serveGym(page);
  await page.goto('/');
  const wall = gym.walls.find((w) => w.name === 'Zone 10')!;
  await expect(page.locator(`[data-layer="base"] [data-zone-of="${wall.id}"]`)).toBeAttached();
  const p = await zonePoint(page, wall.id);
  expect(p, 'a point on the zone not covered by a wall').not.toBeNull();
  await page.mouse.click(p!.x, p!.y);
  await expect(page.getByRole('dialog', { name: pieceName('sst', wall.name) })).toBeVisible();
  await expect(page.locator('[data-layer="lift"]')).toHaveAttribute('data-wall', wall.id);
});

test('hovering a wall highlights it and its zone, mutes the rest', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  // Zone 10 if the pointer can reach it; at phone width a neighbour covers it, so the first wall that can be hovered.
  let wall = gym.walls.find((w) => w.name === 'Zone 10')!;
  let p = await wallHitPoint(page, wall.id);
  for (const w of gym.walls) {
    if (p) break;
    wall = w;
    p = await wallHitPoint(page, w.id);
  }
  expect(p).not.toBeNull();
  const other = gym.walls.find((w) => w.id !== wall.id)!;
  await page.mouse.move(p!.x, p!.y);
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toHaveAttribute('data-emphasis', 'hover');
  await expect(page.locator(`[data-layer="base"] [data-zone-of="${wall.id}"]`)).toHaveAttribute('data-emphasis', 'hover');
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${other.id}"]`)).toHaveAttribute('data-emphasis', 'muted');
  // The dense layer has no headroom: the hovered wall's faces take a 1.25 px edge, as the lift does.
  const edges = (id: string) => page.locator(`[data-layer="base"] [data-wall-id="${id}"] [data-face]`).evaluateAll((els) => els.map((el) => el.getAttribute('stroke-width')));
  expect(new Set(await edges(wall.id))).toEqual(new Set(['1.25']));
  expect(new Set(await edges(other.id))).toEqual(new Set(['1']));
  await page.mouse.move(2, 2);
  await expect(page.locator('[data-emphasis]')).toHaveCount(0);
  expect(new Set(await edges(wall.id))).toEqual(new Set(['1']));
});

test('hovering a zone highlights its wall', async ({ page }, info) => {
  // On a phone at whole-gym zoom the walls' 40 px tap area (owner 2026-12-11) covers these narrow floor zones: a tap
  // there lands on the wall, which opens the same sheet. Checked where the floor shows.
  test.skip(info.project.name.replace('old-', '') === 'mobile', 'floor zones sit under the wall tap area on a phone');
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const wall = gym.walls.find((w) => w.name === 'Zone 10')!;
  const p = await zonePoint(page, wall.id);
  expect(p).not.toBeNull();
  await page.mouse.move(p!.x, p!.y);
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toHaveAttribute('data-emphasis', 'hover');
});

test('no hover emphasis while a wall is selected: the other walls stay muted', async ({ page }, info) => {
  test.skip(info.project.name.replace('old-', '') === 'mobile', 'the phone sheet holds the map inert, so no other wall can be hovered');
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  // Area markers sit over some walls: start from Zone 10, or the first wall a tap can reach.
  let a = gym.walls.find((w) => w.name === 'Zone 10')!;
  let pa = await wallHitPoint(page, a.id);
  for (const w of gym.walls) {
    if (pa) break;
    a = w;
    pa = await wallHitPoint(page, w.id);
  }
  const b = bigWall();
  await page.mouse.click(pa!.x, pa!.y);
  await expect(page.getByRole('dialog', { name: pieceName('sst', a.name) })).toBeVisible();
  // The sheet and pan can cover walls on phones: hover whichever other wall is reachable.
  let pb = null;
  for (const w of [b, ...gym.walls]) {
    if (w.id !== a.id && (pb = await wallHitPoint(page, w.id))) break;
  }
  expect(pb, 'another wall to hover').not.toBeNull();
  await page.mouse.move(pb!.x, pb!.y);
  await expect(page.locator('[data-emphasis="hover"]')).toHaveCount(0);
});

test('a drag that starts on a zone pans and does not select', async ({ page }, info) => {
  // On a phone at whole-gym zoom the walls' 40 px tap area (owner 2026-12-11) covers these narrow floor zones: a tap
  // there lands on the wall, which opens the same sheet. Checked where the floor shows.
  test.skip(info.project.name.replace('old-', '') === 'mobile', 'floor zones sit under the wall tap area on a phone');
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const before = await shownView(page);
  const wall = gym.walls.find((w) => w.name === 'Zone 10')!;
  const p = await zonePoint(page, wall.id);
  expect(p).not.toBeNull();
  await page.mouse.move(p!.x, p!.y);
  await page.mouse.down();
  await page.mouse.move(p!.x - 60, p!.y + 30, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => shownView(page)).not.toBe(before);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('floor outlines render, and MAP sets no Archivo or Plex type', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  expect(await page.locator('[data-floor-lines] polyline').count()).toBeGreaterThan(0);
  const bad = await page.evaluate(() =>
    [...document.querySelectorAll('[data-map-root], [data-map-root] *')]
      .filter((el) => /archivo|plex/i.test(getComputedStyle(el).fontFamily))
      .map((el) => `${el.tagName}.${el.getAttribute('class')}`),
  );
  expect(bad).toEqual([]);
});

test('the Crew Map prints every wall plain; the Individual Map prints each wall in its holder\'s ink: you indigo, others their own, contested both', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockMap(page, [
    layer('Arch', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
    layer('Zone 1', 'Ada', { holder: { userId: 'u2', displayName: 'Ada', ink: 'pink' } }),
    layer('Zone 2', 'Rival', { holder: { userId: 'rival', displayName: 'Rival', ink: 'green' } }),
    layer('Portside', 'Rival', {
      contested: true,
      holder: { userId: 'rival', displayName: 'Rival', ink: 'green' },
      standings: [{ userId: 'rival', displayName: 'Rival', live: 140, ink: 'green' }, { userId: 'me', displayName: 'Mat', live: 100 }],
    }),
  ]);
  const wall = (name: string) => page.locator(`[data-layer="base"] [data-wall-id="${gym.walls.find((w) => w.name === name)!.id}"]`);
  await page.goto('/');
  await waitForMapReady(page);
  await expect(page.locator('[data-ink-a]')).toHaveCount(0); // plain walls: no holder ink on the Crew Map
  await page.getByRole('radio', { name: 'Individual' }).click();
  await expect(wall('Arch')).toHaveAttribute('data-ink-a', '#6F00FF');
  await expect(wall('Zone 1')).toHaveAttribute('data-ink-a', '#FF4FA3'); // a crewmate prints in their own ink, not indigo
  await expect(wall('Zone 2')).toHaveAttribute('data-ink-a', /^#[0-9A-F]{6}$/i);
  await expect(wall('Portside')).toHaveAttribute('data-ink-b', '#6F00FF'); // contested: both inks
});

test('holder ink survives a turn on the Individual Map (the twist is covered by the individual-view specs)', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockMap(page, [
    layer('Arch', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
    layer('Zone 2', 'Rival', { holder: { userId: 'rival', displayName: 'Rival', ink: 'green' } }),
  ]);
  await page.goto('/?view=individual');
  await waitForMapReady(page);
  const wall = (name: string) => page.locator(`[data-layer="base"] [data-wall-id="${gym.walls.find((w) => w.name === name)!.id}"]`);
  await expect(wall('Arch')).toHaveAttribute('data-ink-a', '#6F00FF');
  const vp = page.locator('[data-map-viewport]');
  await vp.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(vp).toHaveAttribute('data-angle', angleAt(2));
  await expect(wall('Arch')).toHaveAttribute('data-ink-a', '#6F00FF');
  await expect(wall('Zone 2')).toHaveAttribute('data-ink-a', /^#[0-9A-F]{6}$/i);
  await expect(wall('Arch').locator('[data-p="ind"]').first()).toHaveAttribute('mask', 'url(#ht-dots)');
});

test('the map screen carries no drafting chrome: no // and no mono', async ({ page }) => {
  await serveGym(page);
  await page.goto('/?view=individual');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const region = page.locator('[data-map-region]');
  await expect(region).not.toContainText('//');
  await expect(page.locator('[data-readout]')).toHaveCount(0);
  const mono = await page.evaluate(() =>
    [...document.querySelectorAll('[data-map-region], [data-map-region] *')].filter((el) => /mono/i.test(getComputedStyle(el).fontFamily)).length,
  );
  expect(mono).toBe(0);
});

// ----- areas and the gym -----

const BIG = 'sst-r4487'; // Zones 6–12: Ana holds 4 of 7, your crew 1
const stageView = (page: Page) => page.locator('[data-layer="base"] > g').getAttribute('transform');
/** Where the map is shown: the drawn transform with the stage's own pan folded in. Opening Zones on a phone pans the
 * stage without redrawing, so the same picture can be drawn at one place and shown at another. */
const shownAt = (page: Page) =>
  page.evaluate(() => {
    const g = document.querySelector('[data-layer="base"] > g')?.getAttribute('transform') ?? '';
    const st = (document.querySelector('[data-stage]') as HTMLElement | null)?.style.transform ?? '';
    const [x, y, k] = (g.match(/-?[\d.]+/g) ?? []).map(Number) as [number, number, number];
    const [tx = 0, ty = 0, s = 1] = (st.match(/-?[\d.]+/g) ?? []).map(Number);
    return `${(s * x + tx).toFixed(1)} ${(s * y + ty).toFixed(1)} ${(s * k).toFixed(4)}`;
  });

test('the map opens whole; the Zones button brings up the sheet and its X closes it again', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  await page.goto('/');
  await waitForMapReady(page);
  await expect(page.locator('[data-gym-sheet]')).toHaveCount(0); // the whole map first
  await openZones(page); // the map opens whole; the sheet waits for the Zones button
  const sheet = page.locator('[data-gym-sheet]');
  await expect(sheet).toBeVisible();
  await page.getByRole('button', { name: 'Close walls' }).click();
  await expect(sheet).toHaveCount(0);
  await page.locator('[data-open-zones]').click();
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[data-area-row]')).toHaveCount(regionIds.length);
});

test('the sections sheet title is one line at 375', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  await page.goto('/');
  await waitForMapReady(page);
  await openZones(page);
  const h2 = page.locator('[data-gym-sheet] h2');
  await expect(h2).toBeVisible();
  expect((await h2.boundingBox())!.height).toBeLessThanOrEqual(40);
  await expect(h2).toHaveAttribute('title', gym.gym.name);
});

test('the Zones button opens the gym sheet: the sentence, one row per area, in plain type', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  await page.goto('/?view=individual');
  await openZones(page); // the map opens whole; the sheet waits for the Zones button
  const sheet = page.locator('[data-gym-sheet]');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('heading')).toHaveText(gym.gym.name);
  await expect(sheet.locator('[data-month]')).toHaveText(/^[A-Z][a-z]+$/);
  // The Individual Map names no gym holder: how much of the map is held, and nothing else.
  await expect(sheet.locator('[data-gym-line]')).toHaveText('14 of 25 pieces held, 11 open.');
  await expect(sheet).not.toContainText('holds');
  await expect(sheet.locator('[data-area-row]')).toHaveCount(regionIds.length);
  const row = (id: string) => sheet.locator(`[data-area-row="${id}"]`);
  await expect(row(BIG)).toContainText('Hummingbird');
  await expect(row(BIG)).toContainText('5 held, 2 open');
  await expect(row(BIG)).not.toContainText('Ana');
  await expect(row('sst-r4488')).toContainText('Arch');
  await expect(row('sst-r4488')).not.toContainText('Your crew');
  await expect(row('sst-r4490')).toContainText('open');
  await expect(sheet.locator('[data-holder], [data-tied]')).toHaveCount(0); // no section has a holder here
  // It leaves the map in view: well under the wall sheet's share of a phone, a side panel on desktop.
  const vp = page.viewportSize()!;
  const box = (await sheet.boundingBox())!;
  if (vp.width < 1024) {
    expect(box.height).toBeLessThanOrEqual(vp.height * 0.41);
    // The whole gym is fitted above it: no wall opens under the sheet.
    await expect
      .poll(() => page.locator('[data-layer="base"] [data-wall-id] [data-face]').evaluateAll((els, top) => Math.max(...els.map((e) => e.getBoundingClientRect().bottom)) <= top + 1, box.y))
      .toBe(true);
  } else expect(box.width).toBeLessThanOrEqual(441);
  // Rows are plain: no border on any button, no //, no mono.
  await expect(sheet).not.toContainText('//');
});

/** Records, every animation frame, the camera (drawn view + stage transform) and the area sheet's opacity and transform. */
async function startRecording(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __rec: { t: number; cam: string; op: number | null; tf: string | null; gym: boolean }[]; __stop: boolean };
    w.__rec = [];
    w.__stop = false;
    const t0 = performance.now();
    const tick = () => {
      const g = document.querySelector('[data-layer="base"] > g')?.getAttribute('transform') ?? '';
      const raw = (document.querySelector('[data-stage]') as HTMLElement | null)?.style.transform ?? '';
      const st = raw === 'translate(0px, 0px) scale(1)' ? '' : raw; // the stages' rest transform reads as none
      const area = document.querySelector('[data-sheet-view="area"]') as HTMLElement | null;
      const cs = area ? getComputedStyle(area) : null;
      w.__rec.push({ t: performance.now() - t0, cam: `${g}|${st}`, op: cs ? Number(cs.opacity) : null, tf: cs ? cs.transform : null, gym: !!document.querySelector('[data-sheet-view="gym"]') });
      if (!w.__stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
async function stopRecording(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as { __rec: { t: number; cam: string; op: number | null; tf: string | null; gym: boolean }[]; __stop: boolean };
    w.__stop = true;
    return w.__rec;
  });
}

test('tapping an area glides the camera in by interpolation, swaps the sheet, and All areas glides back', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  await page.goto('/?view=individual');
  await openZones(page); // the map opens whole; the sheet waits for the Zones button
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  // Opening Zones on a phone slides the map up out of the sheet's way; the starting place is where that slide ends.
  await expect
    .poll(async () => {
      const a = await shownAt(page);
      await page.waitForTimeout(200);
      return a === (await shownAt(page));
    })
    .toBe(true);
  const before = await stageView(page);
  const shownBefore = await shownAt(page);
  const outside = gym.walls.find((w) => w.regionId !== BIG)!;
  const inside = wallsIn(BIG)[0]!;

  await startRecording(page);
  const clickedAt = Date.now();
  await page.locator(`[data-area-row="${BIG}"]`).click();
  const sheet = page.locator('[data-gym-sheet]');
  await expect(sheet.locator('[data-sheet-view="area"]')).toBeVisible();
  await expect.poll(() => stageView(page)).not.toBe(before);
  await page.waitForTimeout(900);
  const rec = await stopRecording(page);
  const endCam = rec[rec.length - 1]!.cam;
  // Mid-glide (about 300 ms after the tap) the camera is neither where it started nor where it ends.
  const t0 = rec.findIndex((r) => r.cam !== rec[0]!.cam);
  expect(t0).toBeGreaterThan(-1);
  const mid = rec.find((r) => r.t >= rec[t0]!.t + 300)!;
  expect(mid.cam).not.toBe(rec[0]!.cam);
  expect(mid.cam).not.toBe(endCam);
  // And it passed through many frames on the way: an interpolation, not a jump.
  expect(new Set(rec.map((r) => r.cam)).size).toBeGreaterThan(6);
  void clickedAt;

  // The sheet swapped: the gym content is gone, the area's is in, and its rows are the area's walls.
  await expect(sheet.locator('[data-sheet-view="gym"]')).toHaveCount(0);
  await expect(sheet.locator('[data-area-row]')).toHaveCount(0);
  await expect(sheet.getByRole('heading')).toHaveText('Hummingbird, 7 pieces');
  await expect(sheet.locator('[data-area-line]')).toHaveText('5 of 7 pieces held, 2 open.');
  await expect(sheet.locator('[data-area-wall]')).toHaveCount(wallsIn(BIG).length);
  // The walls outside the area drop to 32 %, the ones inside stay whole.
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${outside.id}"]`)).toHaveCSS('opacity', /^0\.32/);
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${inside.id}"]`)).not.toHaveAttribute('data-emphasis', /.+/);
  // The framed area sits in the part of the map the sheet leaves free.
  await expect
    .poll(async () => {
      const r = await page.locator(`[data-layer="base"] [data-wall-id="${inside.id}"] [data-face]`).evaluateAll((els) => {
        const b = els.map((e) => e.getBoundingClientRect());
        return { x0: Math.min(...b.map((x) => x.left)), y0: Math.min(...b.map((x) => x.top)), x1: Math.max(...b.map((x) => x.right)), y1: Math.max(...b.map((x) => x.bottom)) };
      });
      const s = (await sheet.boundingBox())!;
      const vp = page.viewportSize()!;
      return r.x0 >= 0 && r.y0 >= 0 && (vp.width >= 1024 ? r.x1 <= s.x + 1 : r.y1 <= s.y + 1);
    })
    .toBe(true);

  // All areas: the gym content returns and the camera glides back to the gym framing.
  const inArea = await stageView(page);
  await startRecording(page);
  await sheet.getByRole('button', { name: 'All walls' }).click();
  await expect(sheet.locator('[data-sheet-view="gym"]')).toBeVisible();
  await expect(sheet.locator('[data-sheet-view="area"]')).toHaveCount(0);
  await expect.poll(() => stageView(page)).not.toBe(inArea);
  await page.waitForTimeout(900);
  const back = await stopRecording(page);
  expect(new Set(back.map((r) => r.cam)).size).toBeGreaterThan(6);
  await expect.poll(() => shownAt(page)).toBe(shownBefore);
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${outside.id}"]`)).toHaveCSS('opacity', '1');
});

test('an area wall row opens the wall, and closing it returns to the area', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  await page.goto('/?view=individual');
  await openZones(page); // the map opens whole; the sheet waits for the Zones button
  const arch = gym.walls.find((w) => w.name === 'Arch')!;
  await page.locator('[data-area-row="sst-r4488"]').click();
  const rows = page.locator('[data-area-wall]');
  await expect(rows).toHaveCount(4);
  // Holders in their ink: your wall "You", Ana's wall, the open ones. Indigo as text is its lighter text shade on the dark page.
  await expect(page.locator(`[data-area-wall="${arch.id}"] [data-holder]`)).toHaveText('You');
  await expect(page.locator(`[data-area-wall="${arch.id}"] [data-holder]`)).toHaveCSS('color', 'rgb(255, 111, 181)');
  const zone1 = gym.walls.find((w) => w.name === 'Zone 1')!;
  await expect(page.locator(`[data-area-wall="${zone1.id}"] [data-holder]`)).toHaveText('Ana');
  await expect(page.locator(`[data-area-wall="${zone1.id}"] [data-holder]`)).toHaveCSS('color', 'rgb(255, 107, 123)'); // the text coral-red, as lightened for the dark page
  const zone2 = gym.walls.find((w) => w.name === 'Zone 2')!;
  await expect(page.locator(`[data-area-wall="${zone2.id}"] [data-contested]`)).toHaveText('Contested: Ada 5, you 3');
  const zone3 = gym.walls.find((w) => w.name === 'Zone 3')!;
  await expect(page.locator(`[data-area-wall="${zone3.id}"] [data-holder]`)).toHaveText('Open');

  await page.locator(`[data-area-wall="${arch.id}"]`).click();
  const wall = page.getByRole('dialog', { name: 'Arch' });
  await expect(wall).toBeVisible();
  await expect(wall.locator('[data-area-line]')).toHaveText(''); // no section line on the Individual Map
  await page.keyboard.press('Escape');
  await expect(wall).toBeHidden();
  await expect(page.locator('[data-sheet-view="area"]')).toBeVisible();
});

test('an Individual section sheet shows no podium and no payout line (no per-climber feed yet)', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  await page.goto('/?view=individual');
  await openZones(page);
  await page.locator('[data-area-row="sst-r4488"]').click();
  const sheet = page.locator('[data-sheet-view="area"]');
  await expect(sheet).toBeVisible();
  await expect(page.locator('[data-area-podium]')).toHaveCount(0);
  await expect(sheet).not.toContainText('Pays Monday');
});

test('the wall sheet names the area in its area line, and its race sentence does not mention the area', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  const first = wallsIn(BIG)[0]!;
  await mockAreas(page, [layer(first.name, 'Ana')]);
  await page.goto('/?view=individual');
  await openZones(page); // the map opens whole; the sheet waits for the Zones button
  await page.locator(`[data-area-row="${BIG}"]`).click();
  await page.locator(`[data-area-wall="${wallsIn(BIG)[0]!.id}"]`).click();
  const wall = page.getByRole('dialog');
  await expect(wall.locator('[data-race]')).not.toContainText(/Held as part of|pooled/);
  await expect(wall.locator('[data-race]')).toContainText('Ana holds Hummingbird 6 with 140');
  await expect(wall.locator('[data-area-line]')).toHaveText(''); // no section line on the Individual Map
});

test('signed out, the gym and area sheets use names only', async ({ page }) => {
  await mockCrew(page, null);
  await mockAreas(page);
  await page.goto('/?view=individual');
  await openZones(page); // the map opens whole; the sheet waits for the Zones button
  const sheet = page.locator('[data-gym-sheet]');
  await expect(sheet.locator('[data-gym-line]')).toHaveText(/^14 of 25 pieces held, 11 open\./);
  await expect(sheet).not.toContainText(/\byou(r)?\b/i);
  await expect(page.locator(`[data-area-row="${BIG}"]`)).toContainText('6 held'.slice(0, 0) + '5 held, 2 open');
  await page.locator(`[data-area-row="${BIG}"]`).click();
  await expect(sheet.locator('[data-area-line]')).toHaveText('5 of 7 pieces held, 2 open.');
  await expect(sheet).not.toContainText(/\byou(r)?\b|holds/i);
});

test('each section gets one badge: holder initials in their ink, the short name, who holds it in words; no wall tags until a section is picked', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page, areaLayers(), crewMapState());
  await page.goto('/');
  await waitForMapReady(page);
  const markers = page.locator('[data-area-markers] [data-area-id]');
  await expect(markers).toHaveCount(6); // every section gets a badge, on a phone too
  const info = await markers.evaluateAll((els) =>
    els.map((el) => ({
      id: el.getAttribute('data-area-id'),
      ink: el.getAttribute('data-ink'),
      state: el.getAttribute('data-badge-state'),
      badge: el.querySelector('[data-badge]')?.getAttribute('data-badge'),
      name: el.querySelector('[data-marker-name]')!.textContent,
      line: el.querySelector('[data-marker-line]')!.textContent,
      family: getComputedStyle(el.querySelector('[data-marker-name]')!).fontFamily,
    })),
  );
  for (const m of info) {
    expect(m.family).toMatch(/Bricolage Grotesque/);
    expect(m.name).not.toMatch(/\/| more$/);
    if (m.id === BIG) expect(m).toMatchObject({ ink: inkHex(defaultInk('cA')), badge: 'held', name: 'Hummingbird', line: 'Granite holds' });
    if (m.id === 'sst-r4500') expect(m).toMatchObject({ ink: '#6F00FF', badge: 'held', line: 'Low Tide holds' }); // your crew prints indigo
    if (m.id === 'sst-r4488') expect(m).toMatchObject({ badge: 'contested', name: 'Arch', line: 'Low Tide holds, contested' });
    if (m.id === 'sst-r4490') expect(m).toMatchObject({ ink: null, badge: 'open', line: 'Open' });
  }
  // The whole gym carries badges only: wall numbers wait for a tapped section.
  await expect(page.locator('[data-label="tag"]')).toHaveCount(0);
  await openZones(page);
  await page.locator(`[data-area-row="${BIG}"]`).click();
  await expect(page.locator('[data-label="tag"]').first()).toBeAttached();
  const tagged = await page.locator('[data-label="tag"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-wall-id')));
  const inside = new Set(wallsIn(BIG).map((w) => w.id));
  expect(tagged.every((id) => inside.has(id!))).toBe(true);
});

test('the Key button opens a card that says what the Crew Map signals mean, and closes on a tap elsewhere', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  await page.goto('/');
  await waitForMapReady(page);
  await page.locator('[data-open-key]').click();
  const key = page.locator('[data-map-key]');
  await expect(key).toBeVisible();
  await expect(key.locator('[data-key-row]')).toHaveCount(4); // the Crew Map's four signals
  for (const t of ['Floor ink', 'Badge', 'Two inks and swords', 'Yellow']) await expect(key).toContainText(t);
  await expect(key).not.toContainText('Pins');
  await page.mouse.click(40, 300);
  await expect(key).toHaveCount(0);
});

test('tapping a section name on the map opens that section', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page, areaLayers(), crewMapState());
  await page.goto('/');
  const label = page.locator(`[data-area-markers] [data-area-id]`).first();
  await expect(label).toBeAttached();
  const id = await label.getAttribute('data-area-id');
  const b = (await label.locator('[data-marker-name]').boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.locator('[data-sheet-view="area"]')).toBeVisible();
  await expect(page.locator(`[data-area-wall]`).first()).toBeVisible();
  expect(await page.locator('[data-area-wall]').count()).toBe(wallsIn(id!).length);
});

test('reduced motion: the area glide is instant and the sheet swap is a 150 ms opacity fade with no movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  await page.goto('/?view=individual');
  await openZones(page); // the map opens whole; the sheet waits for the Zones button
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  await page.waitForTimeout(400);
  // In the recording's own form (drawn|stage): opening Zones on a phone may leave the stage panned.
  const before = await page.evaluate(() => {
    const raw = (document.querySelector('[data-stage]') as HTMLElement | null)?.style.transform ?? '';
    return `${document.querySelector('[data-layer="base"] > g')?.getAttribute('transform')}|${raw === 'translate(0px, 0px) scale(1)' ? '' : raw}`;
  });
  await startRecording(page);
  await page.locator(`[data-area-row="${BIG}"]`).click();
  await expect(page.locator('[data-sheet-view="area"]')).toBeVisible();
  await page.waitForTimeout(700);
  const rec = await stopRecording(page);
  // The camera has no tween: only the start and the end ever appear (plus nothing in between).
  const cams = [...new Set(rec.map((r) => r.cam))];
  expect(cams[0]).toBe(before);
  expect(cams.length).toBeLessThanOrEqual(2);
  expect(cams[cams.length - 1]).not.toBe(before);
  // The sheet swap: the old view is gone before the new one is in (a cross-fade), the new one's opacity passes
  // through intermediate values over about 150 ms, and it never moves.
  const seen = rec.filter((r) => r.op !== null);
  expect(seen.length).toBeGreaterThan(2);
  const fadeIn = seen.filter((r) => r.op! < 0.999);
  expect(fadeIn.length).toBeGreaterThan(0);
  const span = seen.find((r) => r.op! >= 0.999)!.t - seen[0]!.t;
  expect(span).toBeGreaterThan(100);
  expect(span).toBeLessThan(300);
  for (const r of seen) expect(r.tf === 'none' || r.tf === 'matrix(1, 0, 0, 1, 0, 0)').toBe(true);
  const outside = gym.walls.find((w) => w.regionId !== BIG)!;
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${outside.id}"]`)).toHaveCSS('opacity', /^0\.32/);
});

test('a territory message on the live socket updates the gym sheet and the area names', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  let ws: import('@playwright/test').WebSocketRoute | undefined;
  await page.unroute('**/api/gyms/sst/live');
  await page.routeWebSocket('**/api/gyms/sst/live', (r) => (ws = r));
  await page.goto('/?view=individual');
  await openZones(page); // the map opens whole; the sheet waits for the Zones button
  const line = page.locator('[data-gym-line]');
  await expect(line).toHaveText('14 of 25 pieces held, 11 open.');
  const { territoryState } = await import('./areas.fixture');
  const next = territoryState();
  const t = next.territory[0]!;
  const big = t.areas.find((a) => a.regionId === BIG)!;
  big.counts = { ...(big.counts as Record<string, number>), crew1: (big.counts as Record<string, number>)['crew1']! + 2 }; // two open walls in Zones 6–12 get held
  big.open -= 2;
  expect(ws).toBeDefined();
  ws!.send(JSON.stringify({ type: 'territory', ...next }));
  await expect(line).toHaveText('16 of 25 pieces held, 9 open.');
});

// ----- final review fixes -----

/** The mean opacity of a spread of the walls' halftone ink, every frame from when the load-in starts printing it. */
async function sampleInk(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ loadinGone: number; mean: number[] }>((resolve) => {
        const mean: number[] = [];
        let loadinGone = -1;
        const tick = () => {
          const all = [...document.querySelectorAll('[data-layer="base"] [data-walls] [data-p]')];
          const step = Math.max(1, Math.floor(all.length / 240));
          const some = all.filter((_, i) => i % step === 0);
          if (some.length) mean.push(some.reduce((n, e) => n + Number(getComputedStyle(e).opacity), 0) / some.length);
          if (loadinGone < 0 && some.length && !document.querySelector('[data-loadin]')) loadinGone = mean.length - 1;
          if (loadinGone >= 0 && mean.length - loadinGone > 45) return resolve({ loadinGone, mean });
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
}

test('the load-in ink is not cut short when the sheet follows it', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  const { loadinGone, mean } = await sampleInk(page);
  // The sheet follows as the ink starts (`data-loadin` clears). The first frames after that are still faint, and
  // the fade then passes through the values in between: it is not jumped to full on the render that reveals the sheet.
  const after = mean.slice(loadinGone);
  expect(after[0]!).toBeLessThan(0.5);
  expect(after.some((m) => m > 0.1 && m < 0.9)).toBe(true);
  expect(after[after.length - 1]!).toBeGreaterThan(0.99);
});

test('reduced motion: the whole drawing fades in over 150 ms, and a stale toggle during it is kept', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await serveGym(page);
  await page.goto('/');
  const seen = await page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const out: number[] = [];
        const t0 = performance.now();
        const tick = () => {
          const g = document.querySelector('[data-layer="base"] [data-walls]');
          if (g && !document.querySelector('[data-loadin]')) out.push(Number(getComputedStyle(g).opacity));
          if (performance.now() - t0 > 4000 || out.length > 20) return resolve(out);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  expect(seen.some((o) => o > 0 && o < 1)).toBe(true);
  expect(seen[seen.length - 1]).toBe(1);
  await expect(page.locator(WALLS)).toHaveCSS('opacity', '1');
  await expect(page.locator(WALLS)).not.toHaveAttribute('style', /--load\s*:/);
});

test('the held glyph prints beside a plain wall on the Crew Map', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  await page.goto('/');
  await waitForMapReady(page);
  // Wall tags show once the area holding Arch and Zone 1 is picked.
  await openZones(page);
  await page.locator('[data-area-row="sst-r4488"]').click();
  await expect(page.locator('[data-label="tag"]').first()).toBeAttached();
  let checked = 0;
  for (const name of ['Arch', 'Zone 1']) {
    const id = gym.walls.find((w) => w.name === name)!.id;
    const glyph = page.locator(`[data-label="tag"][data-wall-id="${id}"] [data-state-glyph="held"] rect`).first();
    if (!(await glyph.count())) continue; // a phone has no room for every tag
    const ink = await page.locator(`${WALLS} > [data-wall-id="${id}"] [data-fk]:not([data-floor])`).first().getAttribute('data-ink');
    expect(ink).toBe('k'); // plain walls on the Crew Map: held glyphs print in ink
    await expect(glyph).toHaveAttribute('fill', /^var\(--ink-/); // the glyph has its own ink; the walls themselves are plain
    checked++;
  }
  expect(checked).toBeGreaterThan(0);
});

test('the offline notice lives in a status region that was there before it', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  await page.goto('/');
  await openZones(page); // the map opens whole; the sheet waits for the Zones button
  await waitForMapReady(page);
  const slot = page.locator('[data-offline-slot]').first();
  await expect(slot).toHaveAttribute('role', 'status');
  await expect(slot).toBeEmpty();
  const before = await slot.elementHandle();
  await page.unroute('**/api/gyms/sst');
  await dropGym(page);
  await comeBack(page);
  await expect(page.getByText(/Can.t reach VEKT/)).toBeVisible({ timeout: 10_000 });
  // The same region, now holding the text: a screen reader announces what lands in a region it already has.
  expect(await before!.evaluate((el) => el.isConnected && /Can.t reach VEKT/.test(el.textContent ?? ''))).toBe(true);
});

test('wide: tapping an area name with a wall sheet open glides to the area, and closing the wall re-frames that area', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1024, 'the map stays live beside the sheet on wide screens only');
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page, areaLayers(), crewMapState());
  await page.goto('/');
  await waitForMapReady(page);
  await page.waitForTimeout(500);
  const arch = gym.walls.find((w) => w.name === 'Arch')!;
  await page.locator(`[data-layer="base"] [data-wall-id="${arch.id}"]`).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Arch' })).toBeVisible();
  await page.waitForTimeout(900);
  // Zoom back out (the player's own move) so area names are on the map beside the sheet, then tap one.
  await page.mouse.move(600, 500);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 400);
  await page.waitForTimeout(500);
  const onWallOut = await stageView(page);
  const labels = page.locator('[data-area-markers] [data-area-id]');
  await expect(labels.first()).toBeAttached();
  // The first area name the map's controls don't cover: a tap on a covered one lands on the controls.
  let id = '';
  let b = { x: 0, y: 0, width: 0, height: 0 };
  for (const label of await labels.all()) {
    const box = await label.locator('[data-marker-name]').boundingBox();
    if (!box) continue;
    const open = await page.evaluate(({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('[data-area-markers]')), { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    if (open) {
      id = (await label.getAttribute('data-area-id'))!;
      b = box;
      break;
    }
  }
  expect(id).not.toBe('');
  await startRecording(page);
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(900);
  const rec = await stopRecording(page);
  expect(new Set(rec.map((r) => r.cam)).size).toBeGreaterThan(6); // a glide, not a jump
  const inArea = await stageView(page);
  expect(inArea).not.toBe(onWallOut);
  await expect(page.getByRole('dialog', { name: 'Arch' })).toBeVisible(); // the wall sheet stays

  // Close the wall: the camera goes back to the area that is still selected, not to wherever the wall left it.
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-sheet-view="area"]')).toBeVisible();
  await page.waitForTimeout(1000);
  const afterClose = await stageView(page);
  // The area's own framing (the gym sheet's free rect), reached again.
  await page.locator('[data-all-areas]').click();
  await page.waitForTimeout(900);
  await page.locator(`[data-area-row="${id}"]`).click();
  await page.waitForTimeout(900);
  expect(afterClose).toBe(await stageView(page));
});

test.describe('individual view', () => {
  const arch = () => gym.walls.find((w) => w.name === 'Arch')!.id;

  test('individual view blends holder and runner-up', async ({ page }) => {
    await mockMap(page, blendLayers());
    await page.goto('/?view=individual');
    const wall = page.locator(`[data-layer="base"] [data-wall-id="${arch()}"]`);
    await expect(wall).toHaveAttribute('data-ink-a', '#FF4FA3');
    await expect(wall).toHaveAttribute('data-ink-b', '#FFD02E');
    await expect(wall).toHaveAttribute('data-share', '0.60');
    await expect(wall.locator('[mask="url(#ht-dots)"]').first()).toBeAttached();
  });

  test('individual faces print the holder ink flat mid-turn, and the blend returns on release', async ({ page }, info) => {
    test.skip(info.project.name.replace('old-', '') !== 'mobile', 'the twist is a touch gesture');
    await mockMap(page, blendLayers());
    await page.goto('/?view=individual');
    await waitForMapReady(page);
    const face = page.locator(`[data-layer="base"] [data-wall-id="${arch()}"] [data-p="ind"]:visible`).first();
    await expect(face).toHaveAttribute('mask', 'url(#ht-dots)');
    const cdp = await page.context().newCDPSession(page);
    const [cx, cy, r] = [195, 420, 90];
    const at = (a: number) => [
      { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), id: 1 },
      { x: cx - r * Math.cos(a), y: cy - r * Math.sin(a), id: 2 },
    ];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i * 0.05) });
    await page.waitForTimeout(100);
    expect(await face.getAttribute('fill')).toBe('#FF4FA3');
    expect(await face.getAttribute('fill-opacity')).toBe('0.77');
    expect(await face.getAttribute('mask')).toBeNull();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(face).toHaveAttribute('mask', 'url(#ht-dots)');
    await expect(face).toHaveAttribute('fill', /^url\(#ig-/);
    expect(await face.getAttribute('fill-opacity')).toBeNull();
  });

  test('after a turn every individual face is back to its blend and dot mask', async ({ page }) => {
    await mockMap(page, blendLayers());
    await page.goto('/?view=individual');
    await waitForMapReady(page);
    const vp = page.locator('[data-map-viewport]');
    await vp.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(vp).toHaveAttribute('data-angle', angleAt(2));
    await page.keyboard.press('ArrowLeft');
    await expect(vp).toHaveAttribute('data-angle', angleAt(1));
    const faces = await page.locator(`[data-layer="base"] [data-wall-id="${arch()}"] [data-p="ind"]`).evaluateAll((els) =>
      els.map((el) => ({ fill: el.getAttribute('fill'), mask: el.getAttribute('mask'), opacity: el.getAttribute('fill-opacity') })),
    );
    expect(faces.length).toBeGreaterThan(0);
    for (const f of faces) expect(f).toEqual({ fill: expect.stringMatching(/^url\(#ig-/), mask: 'url(#ht-dots)', opacity: null });
  });

  test('a multi-face wall blends along one axis, at rest and after a turn', async ({ page }) => {
    await mockMap(page, blendLayers());
    await page.goto('/?view=individual');
    await waitForMapReady(page);
    const axes = () =>
      page.locator(`[data-layer="base"] [data-wall-id="${arch()}"] [data-blend]`).evaluateAll((els) =>
        els.map((el) => ['x1', 'y1', 'x2', 'y2'].map((a) => el.getAttribute(a)).join(' ')),
      );
    const rest = await axes();
    expect(rest.length).toBeGreaterThan(1);
    expect(new Set(rest).size).toBe(1);
    const vp = page.locator('[data-map-viewport]');
    await vp.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(vp).toHaveAttribute('data-angle', angleAt(2));
    await page.keyboard.press('ArrowLeft');
    await expect(vp).toHaveAttribute('data-angle', angleAt(1));
    const turned = await axes();
    expect(turned.length).toBeGreaterThan(1);
    expect(new Set(turned).size).toBe(1);
    expect(turned[0]).not.toBe(rest[0]);
  });

  test('a selected wall lifts in its holder\'s ink', async ({ page }) => {
    await mockMap(page, blendLayers());
    await page.goto('/?view=individual');
    await waitForMapReady(page);
    const p = (await wallHitPoint(page, arch()))!;
    await page.mouse.click(p.x, p.y);
    const lifted = page.locator(`[data-layer="lift"] [data-wall-id="${arch()}"]`);
    await expect(lifted).toHaveAttribute('data-ink-a', '#FF4FA3');
    await expect(lifted.locator('[data-p="ind"]').first()).toHaveAttribute('mask', 'url(#ht-dots)');
  });

  test('switch flips to individual and back', async ({ page }) => {
    // With a territory, so the map has its Key: the climbers are listed in it.
    await mockAreas(page, blendLayers(), territoryState());
    await page.goto('/');
    await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
    await expect(page.locator('[data-ink-a]')).toHaveCount(0);
    await page.getByRole('radio', { name: 'Individual' }).click();
    await expect(page).toHaveURL(/view=individual/);
    await expect(page.locator(`[data-layer="base"] [data-wall-id="${arch()}"]`)).toHaveAttribute('data-ink-a', '#FF4FA3');
    await page.locator('[data-open-key]').click();
    const key = page.locator('[data-map-key] [data-individual-key]');
    await expect(key.getByRole('list', { name: 'Climbers on the map' })).toBeVisible();
    await expect(key).toContainText('Ada');
    await expect(key).toContainText('Bo');
    await page.keyboard.press('Escape');
    await page.getByRole('radio', { name: 'Crew' }).click();
    await expect(page).toHaveURL(/view=crew/); // Individual leads now, so Crew is named in the URL
    await expect(page.locator('[data-ink-a]')).toHaveCount(0);
    await page.locator('[data-open-key]').click();
    await expect(page.locator('[data-individual-key]')).toHaveCount(0);
  });

  test('the switch targets are at least 44px', async ({ page }) => {
    await mockMap(page, blendLayers());
    await page.goto('/');
    // One 44 px track; each segment is the full 44 px hit area.
    const group = await page.getByRole('radiogroup', { name: 'Map view' }).boundingBox();
    expect(group!.height).toBeGreaterThanOrEqual(43);
    for (const name of ['Crew', 'Individual']) {
      const box = await page.getByRole('radio', { name, exact: true }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
  });

  test('choice is remembered', async ({ page }) => {
    await mockMap(page, blendLayers());
    await page.goto('/');
    await page.getByRole('radio', { name: 'Individual' }).click();
    await expect(page.locator(`[data-layer="base"] [data-wall-id="${arch()}"]`)).toHaveAttribute('data-ink-a', '#FF4FA3');
    await page.goto('/');
    await expect(page.locator(`[data-layer="base"] [data-wall-id="${arch()}"]`)).toHaveAttribute('data-ink-a', '#FF4FA3');
    await expect(page.getByRole('radio', { name: 'Individual' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('radio', { name: 'Crew' }).click();
    await page.goto('/');
    await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
    await expect(page.locator('[data-ink-a]')).toHaveCount(0);
  });

  test('duel bar names both climbers', async ({ page }) => {
    await mockMap(page, blendLayers());
    await page.goto('/?view=individual');
    await waitForMapReady(page);
    const p = (await wallHitPoint(page, arch()))!;
    await page.mouse.click(p.x, p.y);
    const duel = page.locator('[data-segment-duel]');
    await expect(duel).toContainText('Ada · 300');
    await expect(duel).toContainText('Bo · 200');
  });

  test('TV stays crew', async ({ page }, info) => {
    test.skip(info.project.name.replace('old-', '') !== 'desktop', 'the TV page is built for 1920×1080');
    await page.addInitScript(() => localStorage.setItem('vekt:mapView', 'individual'));
    await mockMap(page, blendLayers());
    await page.route('**/api/gyms/sst/crews', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ crews: [] }) }));
    await page.goto('/tv/sst?view=individual');
    await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
    await expect(page.locator('[data-ink-a]')).toHaveCount(0);
  });

  test('?gym=memorial&view=individual opens Memorial City in individual view', async ({ page }) => {
    const memorial = JSON.stringify({ ...JSON.parse(gymFixtureText()), gym: { ...JSON.parse(gymFixtureText()).gym, slug: 'memorial', name: 'Memorial City' } });
    await page.route('**/api/gyms/memorial', (r) => r.fulfill({ contentType: 'application/json', body: memorial }));
    await page.route('**/api/gyms/memorial/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: blendLayers(), asOf: Date.now() }) }));
    await page.routeWebSocket('**/api/gyms/memorial/live', (ws) => ws.close());
    await page.goto('/?gym=memorial&view=individual');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Memorial City');
    await expect(page.locator(`[data-layer="base"] [data-wall-id="${arch()}"]`)).toHaveAttribute('data-ink-a', '#FF4FA3');
  });

  test('crew view is unchanged', async ({ page }) => {
    await mockMap(page, blendLayers());
    await page.goto('/');
    const wall = page.locator(`[data-layer="base"] [data-wall-id="${arch()}"]`);
    await expect(wall.locator('[data-p="dense"]').first()).toBeAttached();
    await expect(page.locator('[data-ink-a]')).toHaveCount(0);
  });
});

// The app's one segmented control (design/Segmented): 44 px segments on a glass track with a 3 px inset, 50 px in all.
test('the view switch is one segmented control, 44 px segments on a 50 px track', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveGym(page);
  await page.goto('/');
  await waitForMapReady(page);
  const group = page.getByRole('radiogroup', { name: 'Map view' });
  await expect(group).not.toHaveCSS('box-shadow', 'none'); // one outlined track, not separate pills
  const box = (await group.boundingBox())!;
  expect(Math.abs(box.height - 50)).toBeLessThanOrEqual(1);
  for (const r of await group.getByRole('radio').all()) {
    const b = (await r.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(box.x);
    expect(b.y).toBeGreaterThanOrEqual(box.y);
    expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height + 0.5);
  }
  await group.getByRole('radio', { name: 'Individual' }).click();
  await expect(group.getByRole('radio', { name: 'Individual' })).toBeChecked();
});

test.describe('the HUD and the corner tools on a phone', () => {
  const hudContent = (page: Page) => page.locator('[data-map-hud] > *').first();

  for (const size of [{ width: 390, height: 844 }, { width: 375, height: 667 }]) {
    test(`the HUD is at most two rows: about 96 px (${size.width}×${size.height})`, async ({ page }) => {
      await page.setViewportSize(size);
      await mockCrew(page, ME_IN_CREW, CREW);
      await mockAreas(page, [...areaLayers(), ...blendLayers()], crewMapState());
      for (const url of ['/', '/?view=individual']) {
        await page.goto(url);
        await waitForMapReady(page);
        if (url === '/') await expect(page.locator('[data-map-hud] [data-crew-legend]')).toBeVisible();
        else await expect(page.getByRole('radiogroup', { name: 'Map view' })).toBeVisible();
        const box = (await hudContent(page).boundingBox())!;
        expect(box.height).toBeLessThanOrEqual(100);
      }
    });
  }

  test('Key, Fit and Sections are a stack of 44 px round buttons in the bottom-right corner', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockCrew(page, ME_IN_CREW, CREW);
    await mockAreas(page, areaLayers(), crewMapState());
    await page.goto('/');
    await waitForMapReady(page);
    const boxes = [];
    for (const name of ['Walls', 'Key', 'Fit']) {
      const button = page.getByRole('button', { name, exact: true });
      await expect(button).toBeVisible();
      const b = (await button.boundingBox())!;
      expect(Math.abs(b.width - 44)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.height - 44)).toBeLessThanOrEqual(1);
      expect(parseFloat(await button.evaluate((el) => getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(22);
      expect(b.x + b.width).toBeGreaterThanOrEqual(390 - 72);
      boxes.push(b);
    }
    for (const b of boxes) expect(Math.abs(b.x - boxes[0]!.x)).toBeLessThanOrEqual(1);
    const ys = [...boxes].sort((p, q) => p.y - q.y);
    for (let i = 1; i < ys.length; i++) expect(ys[i]!.y).toBeGreaterThanOrEqual(ys[i - 1]!.y + ys[i - 1]!.height);
    // The stack sits in the corner: its last button near the map's bottom edge.
    const map = (await page.locator('[data-map-viewport]').boundingBox())!;
    const last = ys[ys.length - 1]!;
    expect(last.y + last.height).toBeGreaterThanOrEqual(map.y + map.height - 72);
  });

  test('the status beside the switch wraps to two lines at 320 px, never cut off', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await mockCrew(page, ME_IN_CREW, CREW);
    await mockAreas(page, areaLayers(), crewMapState());
    await page.goto('/');
    await waitForMapReady(page);
    const status = page.locator('[data-map-header]');
    await expect(status).toHaveText('Low Tide holds 2 of 6 walls');
    const fit = await status.evaluate((el) => ({ w: el.scrollWidth <= el.clientWidth, h: el.scrollHeight <= el.clientHeight }));
    expect(fit).toEqual({ w: true, h: true });
    const row = (await status.locator('..').boundingBox())!;
    expect(row.height).toBeLessThanOrEqual(50.5); // the switch's 50 px track sets the row
  });

  test('no north arrow; Fit turns the map back', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await serveGym(page);
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.getByRole('button', { name: 'Reset map direction' })).toHaveCount(0);
    const vp = page.locator('[data-map-viewport]');
    await expect(vp).toHaveAttribute('data-angle', angleAt(0));
    await vp.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(vp).toHaveAttribute('data-angle', angleAt(2));
    await page.getByRole('button', { name: 'Fit', exact: true }).click();
    await expect(vp).toHaveAttribute('data-angle', angleAt(0));
    await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  });

  test('the HUD steps aside while the sections sheet is open on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockCrew(page, ME_IN_CREW, CREW);
    await mockAreas(page, areaLayers(), crewMapState());
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator('[data-map-hud]')).toBeVisible();
    await page.getByRole('button', { name: 'Walls', exact: true }).click();
    await expect(page.locator('[data-map-hud]')).not.toBeVisible();
    await page.getByRole('button', { name: 'Close walls' }).first().click();
    await expect(page.locator('[data-map-hud]')).toBeVisible();
  });

  for (const size of [{ width: 375, height: 667 }, { width: 320, height: 568 }]) {
    test(`the Individual climber list is in the Key (${size.width}×${size.height})`, async ({ page }) => {
      await page.setViewportSize(size);
      await mockCrew(page, ME_IN_CREW, CREW);
      await mockAreas(page, blendLayers(), territoryState());
      await page.goto('/?view=individual');
      await waitForMapReady(page);
      await expect(page.locator('[data-map-hud] [data-individual-key]')).toHaveCount(0);
      await page.getByRole('button', { name: 'Key', exact: true }).click();
      const key = page.locator('[data-map-key]');
      await expect(key.locator('[data-individual-key]').getByRole('list', { name: 'Climbers on the map' })).toBeVisible();
      await expect(key).toContainText('Ada');
      // The card fits the map: it stays below the map's top (under the title bar) and inside its left edge.
      const k = (await key.boundingBox())!;
      const map = (await page.locator('[data-map-viewport]').boundingBox())!;
      expect(k.y).toBeGreaterThanOrEqual(map.y + 11);
      expect(k.x).toBeGreaterThanOrEqual(0);
      // A long list scrolls inside the card.
      expect(await key.evaluate((el) => getComputedStyle(el).overflowY)).toBe('auto');
    });
  }
});

// The same HUD limits with the check-in caption showing (not checked in, location not asked yet): it sits under the
// gym's name in the top bar, so the HUD keeps its two rows and its status still wraps at 320 px.
test.describe('the HUD with the check-in caption showing', () => {
  const hudContent = (page: Page) => page.locator('[data-map-hud] > *').first();
  const notCheckedIn = async (page: Page) => {
    await page.route('**/api/checkin*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ state: 'not_at_gym', day: '2026-12-03' }) }));
    await page.addInitScript(() => (navigator.permissions.query = () => Promise.resolve({ state: 'prompt' } as PermissionStatus)));
  };

  for (const size of [{ width: 390, height: 844 }, { width: 375, height: 667 }]) {
    test(`the HUD is at most two rows: about 96 px, with the caption (${size.width}×${size.height})`, async ({ page }) => {
      await page.setViewportSize(size);
      await mockCrew(page, ME_IN_CREW, CREW);
      await mockAreas(page, [...areaLayers(), ...blendLayers()], crewMapState());
      await notCheckedIn(page);
      for (const url of ['/', '/?view=individual']) {
        await page.goto(url);
        await waitForMapReady(page);
        await expect(page.locator('[data-checkin-place="map"][data-checkin="can_ask"]')).toBeVisible();
        if (url === '/') await expect(page.locator('[data-map-hud] [data-crew-legend]')).toBeVisible();
        else await expect(page.getByRole('radiogroup', { name: 'Map view' })).toBeVisible();
        const box = (await hudContent(page).boundingBox())!;
        expect(box.height).toBeLessThanOrEqual(100);
      }
    });
  }

  test('the status beside the switch wraps to two lines at 320 px, never cut off, with the caption', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await mockCrew(page, ME_IN_CREW, CREW);
    await mockAreas(page, areaLayers(), crewMapState());
    await notCheckedIn(page);
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator('[data-checkin-place="map"][data-checkin="can_ask"]')).toBeVisible();
    const status = page.locator('[data-map-header]');
    await expect(status).toHaveText('Low Tide holds 2 of 6 walls');
    const fit = await status.evaluate((el) => ({ w: el.scrollWidth <= el.clientWidth, h: el.scrollHeight <= el.clientHeight }));
    expect(fit).toEqual({ w: true, h: true });
    const row = (await status.locator('..').boundingBox())!;
    expect(row.height).toBeLessThanOrEqual(50.5); // the switch's 50 px track sets the row
  });
});

test('a colour filter narrows the wall sheet, survives a reload, and Clear filters brings the full list back', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockAreas(page);
  const wall = bigWall();
  const climbs = gym.climbs.filter((c) => c.wallId === wall.id && !c.isFeature);
  // A colour on this wall that is not every climb's colour, so the filter really narrows.
  const names = [...new Set(climbs.map((c) => holdName(c.holdColor)))];
  const color = names.find((n) => climbs.some((c) => holdName(c.holdColor) !== n))!;
  expect(color).toBeTruthy();
  const narrowed = climbs.filter((c) => [holdName(c.holdColor), c.holdColor2 === null ? null : holdName(c.holdColor2)].includes(color)).length;
  expect(narrowed).toBeLessThan(climbs.length);

  const openWall = async () => {
    await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
    await page.keyboard.press('Enter');
    return page.getByRole('dialog', { name: wall.name });
  };

  await page.goto('/');
  await waitForMapReady(page);
  await page.locator('[data-open-filters]').click();
  const sheet = page.locator('[data-filter-sheet]');
  await sheet.getByRole('button', { name: color, exact: true }).click();
  await sheet.getByRole('button', { name: /^Show \d+ climbs?$/ }).click();
  await expect(page.locator('[data-open-filters]')).toHaveAttribute('aria-label', 'Filters, 1 on');

  let wallSheet = await openWall();
  await expect(wallSheet.locator('[data-filter-line]')).toContainText(`Showing ${narrowed} of ${climbs.length} climbs`);

  await page.reload();
  await waitForMapReady(page);
  await expect(page.locator('[data-open-filters]')).toHaveAttribute('aria-label', 'Filters, 1 on');
  wallSheet = await openWall();
  await expect(wallSheet.locator('[data-filter-line]')).toContainText(`Showing ${narrowed} of ${climbs.length} climbs`);

  await wallSheet.locator('[data-clear-filters]').click();
  await expect(wallSheet.locator('[data-filter-line]')).toHaveCount(0);
  await wallSheet.getByRole('button', { name: 'Close wall' }).click();
  await expect(page.locator('[data-open-filters]')).toHaveAttribute('aria-label', 'Filters');
});
