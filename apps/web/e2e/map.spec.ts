import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { CREW, ME_IN_CREW, layer, mockCrew, mockMap } from './crew.fixture';

// The real SST payload, regenerated from the seed with `npx tsx tools/gym-fixture.ts`.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;

async function serveGym(page: Page, body = fixture) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body }));
  await page.route('**/api/gyms/sst/state', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }),
  );
}

/** Where the camera has the map: the transform of the drawn world, which changes with every pan, zoom and settled turn. */
const drawnView = (page: Page) => page.locator('[data-layer="base"] > g').getAttribute('transform');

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

test('the map renders the SST walls from the API', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  expect(gym.walls.length).toBeGreaterThanOrEqual(20);
});

test('tapping a wall opens its sheet: the race in one sentence, then the tier\'s climbs in spatial order', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  const wall = bigWall();
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toBeVisible();
  const p = await wallPoint(page, wall.id);
  await page.mouse.click(p.x, p.y);

  const sheet = page.getByRole('dialog', { name: wall.name });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('heading', { name: wall.name })).toBeVisible();
  await expect(sheet.locator('[data-race]')).toContainText(/holds|Nobody holds/);
  await expect(sheet).toContainText('Tier 1, this month');

  const band = gym.gym.config.tierBands.find((b) => b.tier === 'BASE')!;
  const mine = gym.climbs
    .filter((c) => c.wallId === wall.id && c.gradeNumeric !== null && c.gradeNumeric >= band.min && (band.max === null || c.gradeNumeric <= band.max))
    .sort((a, b) => a.spatialIndex - b.spatialIndex);
  await expect(sheet.locator('[data-climb-grade]')).toHaveText(mine.map((c) => new RegExp(`^${c.grade} [A-Z][a-z]+$`)));
  const other = gym.climbs.filter((c) => c.wallId === wall.id).length - mine.length;
  if (other > 0) await expect(sheet.locator('[data-other-tiers]')).toHaveText(`${other} more in other tiers`);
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

test('tapping a wall glides the camera to it and drops the other walls back to 32%', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  const wall = bigWall();
  const other = gym.walls.find((w) => w.id !== wall.id)!;
  await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toBeVisible();
  const before = await page.locator('[data-layer="base"] > g').getAttribute('transform');
  const p = await wallPoint(page, wall.id);
  await page.mouse.click(p.x, p.y);
  await expect(page.getByRole('dialog', { name: wall.name })).toBeVisible();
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
  const wall = bigWall();
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: wall.name });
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
  await expect(page.getByRole('dialog', { name: wall.name })).toBeAttached();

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
  const tab = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'STACK' });
  const box = (await tab.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await tab.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
  await page.mouse.up();
});

test('loading, error with retry, and empty states', async ({ page }) => {
  let fail = true;
  await page.route('**/api/gyms/sst', async (r) => {
    await new Promise((res) => setTimeout(res, 400));
    if (fail) return r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"down"}' });
    return r.fulfill({ contentType: 'application/json', body: fixture });
  });
  await page.route('**/api/gyms/sst/state', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }),
  );
  await page.goto('/');
  await expect(page.getByText('PLOTTING SST')).toBeVisible();
  await expect(page.getByText('SIGNAL LOST')).toBeVisible({ timeout: 10_000 });
  fail = false;
  await page.getByRole('button', { name: 'RETRY' }).click();
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);

  await page.unroute('**/api/gyms/sst');
  await serveGym(page, JSON.stringify({ ...gym, walls: [], climbs: [] }));
  await page.reload();
  await expect(page.getByText('NO WALLS YET')).toBeVisible();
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

test('wall lift stays inside the frame budget at 4× CPU throttle', async ({ page, browserName }) => {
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
  const before = await drawnView(page);
  const p = await wallPoint(page, bigWall().id);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x - 40, p.y + 30, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => drawnView(page)).not.toBe(before);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a drag that starts on a wall pans and does not select', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const before = await drawnView(page);
  const p = await wallHitPoint(page, bigWall().id);
  expect(p).not.toBeNull();
  await page.mouse.move(p!.x, p!.y);
  await page.mouse.down();
  await page.mouse.move(p!.x - 50, p!.y + 20, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => drawnView(page)).not.toBe(before);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('turning the map keeps every wall drawn', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  const walls = page.locator('[data-layer="base"] [data-wall-id]');
  await expect(walls).toHaveCount(gym.walls.length);
  const vp = page.locator('[data-map-viewport]');
  await expect(vp).toHaveAttribute('data-angle', '45');
  await vp.focus();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('ArrowRight');
    await expect(vp).toHaveAttribute('data-angle', String((45 + 45 * (i + 1)) % 360));
    await expect(walls).toHaveCount(gym.walls.length);
    await expect(page.locator('[data-layer="base"] [data-zone-of]')).not.toHaveCount(0);
  }
  await expect(vp).toHaveAttribute('data-angle', '225');
  await page.getByRole('button', { name: 'Reset map direction' }).click();
  await expect(vp).toHaveAttribute('data-angle', '45');
  await expect(walls).toHaveCount(gym.walls.length);
});

/** Every wall polygon's points, in drawing order: what the walls look like, whatever turned them. */
const drawing = (page: Page) =>
  page.locator('[data-layer="base"] [data-walls] polygon').evaluateAll((els) => els.map((el) => el.getAttribute('points')));

test('a two-finger twist writes the same drawing the keys do', async ({ browser }, info) => {
  test.skip(info.project.name !== 'mobile', 'phone gesture');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await serveGym(page);
  await page.goto('/');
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
  // 0.8 rad (46°) of twist lands on the next 45° step.
  await expect(vp).toHaveAttribute('data-angle', '90');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const twisted = await drawing(page);

  await page.reload();
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  await vp.focus();
  await page.keyboard.press('ArrowRight');
  await expect(vp).toHaveAttribute('data-angle', '90');
  await page.waitForTimeout(400);
  expect(await drawing(page)).toEqual(twisted);
  await ctx.close();
});

test('a selected wall turns with the map: its lifted copy stays on the wall', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'the phone sheet holds the map inert');
  await serveGym(page);
  await page.goto('/');
  const wall = bigWall();
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: wall.name })).toBeVisible();
  await page.locator('[data-map-viewport]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-map-viewport]')).toHaveAttribute('data-angle', '90');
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
  const walls = page.locator('[data-layer="base"] [data-wall-id]');
  await expect(walls).toHaveCount(gym.walls.length);
  const vp = page.locator('[data-map-viewport]');
  await vp.focus();
  await page.keyboard.press('ArrowRight'); // starts the 150 ms fade
  const box = (await vp.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); // within the fade
  await page.mouse.up();
  await expect(vp).toHaveAttribute('data-angle', '90');
  await expect(walls).toHaveCount(gym.walls.length);
  await expect
    .poll(() => page.locator('[data-stage]').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity)))
    .toEqual(['1', '1']);
});

test('a turned map still hovers, selects and lifts its walls', async ({ page }, info) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const vp = page.locator('[data-map-viewport]');
  await vp.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(vp).toHaveAttribute('data-angle', '135');
  // Turned, a wall can sit off a phone's screen: take the first one that is reachable.
  let wall = bigWall();
  let p = null;
  for (const w of [wall, ...gym.walls]) if ((p = await wallHitPoint(page, w.id))) { wall = w; break; }
  expect(p, 'a reachable wall').not.toBeNull();
  if (info.project.name === 'desktop') {
    await page.mouse.move(p!.x, p!.y);
    await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toHaveAttribute('data-emphasis', 'hover');
    await expect(page.locator(`[data-layer="base"] [data-zone-of="${wall.id}"]`)).toHaveAttribute('data-emphasis', 'hover');
  }
  await page.mouse.click(p!.x, p!.y);
  await expect(page.getByRole('dialog', { name: wall.name })).toBeVisible();
  await expect(page.locator('[data-layer="lift"]')).toHaveAttribute('data-wall', wall.id);
  await expect(page.locator('[data-layer="lift"] [data-face]').first()).toBeVisible();
});

test('the tier selector re-weights which climbs the map emphasizes', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  const wall = page.locator(`[data-layer="base"] [data-wall-id="${bigWall().id}"]`);
  const count = (t: string) =>
    gym.climbs.filter((c) => {
      if (c.wallId !== bigWall().id || c.gradeNumeric === null) return false;
      const b = gym.gym.config.tierBands.find((x) => c.gradeNumeric! >= x.min && (x.max === null || c.gradeNumeric! <= x.max));
      return b?.tier === t;
    }).length;
  await expect(page.getByRole('radio', { name: /Base/ })).toHaveAttribute('aria-checked', 'true');
  await expect(wall).toHaveAttribute('data-tier-climbs', String(count('BASE')));
  await page.getByRole('radio', { name: /Prime/ }).click();
  await expect(wall).toHaveAttribute('data-tier-climbs', String(count('PRIME')));
});

test('a re-render in the middle of a wheel zoom still commits it', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]').first()).toBeVisible();
  const k0 = Number(/scale\(([\d.]+)\)/.exec((await drawnView(page))!)![1]);
  // Wheel, then re-render the map (tier change) inside the 140 ms settle window, in one task.
  await page.evaluate(() => {
    const vp = document.querySelector('[data-map-viewport]')!;
    const r = vp.getBoundingClientRect();
    const at = { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, cancelable: true };
    vp.dispatchEvent(new WheelEvent('wheel', { ...at, deltaY: -300 }));
    (document.querySelector('[role="radio"][aria-checked="false"]') as HTMLElement).click();
  });
  await page.waitForTimeout(500);
  const stages = await page
    .locator('[data-stage]')
    .evaluateAll((els) => els.map((el) => (el as HTMLElement).style.transform));
  expect(stages).toEqual(['', '']);
  const drawn = await page.locator('[data-layer="base"] > g').getAttribute('transform');
  const k = Number(/scale\(([\d.]+)\)/.exec(drawn!)![1]);
  expect(k).toBeGreaterThan(k0);
});

test('the sheet takes focus, gives it back to the wall, and holds the map inert on phones', async ({ page }, info) => {
  await serveGym(page);
  await page.goto('/');
  const wall = bigWall();
  const el = page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`);
  await el.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: wall.name });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('heading', { name: wall.name })).toBeFocused();
  const phone = info.project.name === 'mobile';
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
  const [a, b] = gym.walls;
  await page.locator(`[data-layer="base"] [data-wall-id="${a!.id}"]`).focus();
  await page.keyboard.press('Enter');
  const chip = page.locator('[role="dialog"] button[data-state]').first();
  await chip.click();
  await expect(chip).toHaveAttribute('data-state', 'sent');
  await page.keyboard.press('Escape');
  await page.locator(`[data-layer="base"] [data-wall-id="${b!.id}"]`).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: b!.name })).toBeVisible();
  await expect(page.locator('[role="dialog"] button[data-state="sent"]')).toHaveCount(0);
});

test('a payload that fails the schema shows the error state', async ({ page }) => {
  await serveGym(page, JSON.stringify({ ...gym, walls: 'nope' }));
  await page.goto('/');
  await expect(page.getByText('SIGNAL LOST')).toBeVisible({ timeout: 10_000 });
});

test('draws a floor zone for every wall that has one', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  await expect(page.locator('[data-layer="base"] [data-zone-of]')).toHaveCount(gym.walls.filter((w) => w.zone).length);
});

test('a wall without a zone renders and opens', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  const bare = gym.walls.filter((w) => w.zone === null);
  expect(bare.length).toBeGreaterThan(0);
  for (const wall of bare) {
    await expect(page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`)).toBeVisible();
    const p = await wallHitPoint(page, wall.id);
    expect(p, `a point where ${wall.name} is hit`).not.toBeNull();
    await page.mouse.click(p!.x, p!.y);
    await expect(page.getByRole('dialog', { name: wall.name })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: wall.name })).toBeHidden();
  }
});

test("tapping a zone opens its wall's sheet", async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  const wall = gym.walls.find((w) => w.name === 'Zone 10')!;
  await expect(page.locator(`[data-layer="base"] [data-zone-of="${wall.id}"]`)).toBeAttached();
  const p = await zonePoint(page, wall.id);
  expect(p, 'a point on the zone not covered by a wall').not.toBeNull();
  await page.mouse.click(p!.x, p!.y);
  await expect(page.getByRole('dialog', { name: wall.name })).toBeVisible();
  await expect(page.locator('[data-layer="lift"]')).toHaveAttribute('data-wall', wall.id);
});

test('hovering a wall highlights it and its zone, mutes the rest', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const wall = gym.walls.find((w) => w.name === 'Zone 10')!;
  const other = gym.walls.find((w) => w.id !== wall.id)!;
  const p = await wallHitPoint(page, wall.id);
  expect(p).not.toBeNull();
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

test('hovering a zone highlights its wall', async ({ page }) => {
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
  test.skip(info.project.name === 'mobile', 'the phone sheet holds the map inert, so no other wall can be hovered');
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const [a, b] = [gym.walls.find((w) => w.name === 'Zone 10')!, bigWall()];
  const pa = await wallHitPoint(page, a.id);
  await page.mouse.click(pa!.x, pa!.y);
  await expect(page.getByRole('dialog', { name: a.name })).toBeVisible();
  // The sheet and pan can cover walls on phones: hover whichever other wall is reachable.
  let pb = null;
  for (const w of [b, ...gym.walls]) {
    if (w.id !== a.id && (pb = await wallHitPoint(page, w.id))) break;
  }
  expect(pb, 'another wall to hover').not.toBeNull();
  await page.mouse.move(pb!.x, pb!.y);
  await expect(page.locator('[data-emphasis="hover"]')).toHaveCount(0);
});

test('a drag that starts on a zone pans and does not select', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const before = await drawnView(page);
  const wall = gym.walls.find((w) => w.name === 'Zone 10')!;
  const p = await zonePoint(page, wall.id);
  expect(p).not.toBeNull();
  await page.mouse.move(p!.x, p!.y);
  await page.mouse.down();
  await page.mouse.move(p!.x - 60, p!.y, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => drawnView(page)).not.toBe(before);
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

test('walls print in their holder\'s ink: you and crew cobalt, others vermilion, contested both', async ({ page }) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockMap(page, [
    layer('Arch', 'BASE', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
    layer('Zone 1', 'BASE', 'Ada', { holder: { userId: 'u2', displayName: 'Ada' } }),
    layer('Zone 2', 'BASE', 'Rival'),
    layer('Portside', 'BASE', 'Rival', { contested: true }),
  ]);
  await page.goto('/');
  const dense = (name: string, ink: string) =>
    page.locator(`[data-layer="base"] [data-wall-id="${gym.walls.find((w) => w.name === name)!.id}"] [data-dense][fill="url(#ht-d-${ink})"]`);
  await expect(dense('Arch', 'c').first()).toBeAttached();
  await expect(dense('Arch', 'v')).toHaveCount(0);
  await expect(dense('Zone 1', 'c').first()).toBeAttached(); // a crewmate
  await expect(dense('Zone 2', 'v').first()).toBeAttached();
  await expect(dense('Portside', 'c').first()).toBeAttached();
  await expect(dense('Portside', 'v').first()).toBeAttached();
});

test('holder ink survives a turn, by keys and by twist', async ({ page }, info) => {
  await mockCrew(page, ME_IN_CREW, CREW);
  await mockMap(page, [
    layer('Arch', 'BASE', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
    layer('Zone 2', 'BASE', 'Rival'),
    layer('Portside', 'BASE', 'Rival', { contested: true }),
  ]);
  await page.goto('/');
  const wall = (name: string) => page.locator(`[data-layer="base"] [data-wall-id="${gym.walls.find((w) => w.name === name)!.id}"]`);
  const dense = (name: string, ink: string) => wall(name).locator(`[data-dense][fill="url(#ht-d-${ink})"]`);
  await expect(dense('Arch', 'c').first()).toBeAttached();
  const vp = page.locator('[data-map-viewport]');
  await vp.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(vp).toHaveAttribute('data-angle', '135');
  await expect(dense('Arch', 'c').first()).toBeAttached();
  await expect(dense('Arch', 'v')).toHaveCount(0);
  await expect(dense('Zone 2', 'v').first()).toBeAttached();
  await expect(dense('Portside', 'c').first()).toBeAttached();
  await expect(dense('Portside', 'v').first()).toBeAttached();

  if (info.project.name !== 'mobile') return;
  // Mid-twist the screens are flat tones in the holder's ink; on release the print screens return.
  const ctx = page.context();
  const cdp = await ctx.newCDPSession(page);
  const [cx, cy, r] = [195, 420, 90];
  const at = (a: number) => [
    { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), id: 1 },
    { x: cx - r * Math.cos(a), y: cy - r * Math.sin(a), id: 2 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i * 0.05) });
  await page.waitForTimeout(100);
  const flat = (name: string) => wall(name).locator('[data-p="thin"]:visible').first().getAttribute('fill');
  expect(await flat('Arch')).toBe('#2B59C3');
  expect(await flat('Zone 2')).toBe('#E84A27');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(dense('Arch', 'c').first()).toBeAttached();
  await expect(dense('Zone 2', 'v').first()).toBeAttached();
  expect(await wall('Arch').locator('[data-p="thin"]').first().getAttribute('fill')).toBe('url(#ht-t-c)');
});

test('the map screen carries no drafting chrome: plain tier names, no // and no mono', async ({ page }) => {
  await serveGym(page);
  await page.goto('/');
  await expect(page.locator('[data-layer="base"] [data-wall-id]')).toHaveCount(gym.walls.length);
  const region = page.locator('[data-map-region]');
  await expect(region).not.toContainText('//');
  await expect(page.locator('[data-readout]')).toHaveCount(0);
  await expect(page.getByRole('radio')).toHaveText([/^Base\s*V/, /^Core\s*V/, /^Prime\s*V/, /^Apex\s*V/]);
  const mono = await page.evaluate(() =>
    [...document.querySelectorAll('[data-map-region], [data-map-region] *')].filter((el) => /mono/i.test(getComputedStyle(el).fontFamily)).length,
  );
  expect(mono).toBe(0);
});
