import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { levelProgress, pieceName, type GymPayload, type LogRequest, type LogResponse } from '@vekt/shared';
import { fillStep } from '../src/helix/miniFrames';
import { ZERO_PROFILE } from './profile.fixture';
import { waitForMapReady } from './ready';

// The tab bar's Log button: from any tab it opens the Log screen (the map with the gym's climbs listed below); a row
// opens the climb's page. The wall sheet's logging is reached from the map, as a push or an inbox link opens it.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const SST = { latitude: 29.7712244, longitude: -95.3774621 };
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const piece = (raw: string) => gym.walls.find((w) => w.name === raw)!;

async function mockApi(page: Page) {
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  const posts: LogRequest[] = [];
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: 1 }));
  await page.route('**/api/me?gym=*', (r) =>
    json(r, {
      id: 'u1',
      displayName: 'Moss Back',
      birthYear: 1990,
      profileComplete: true,
      termsAccepted: true,
      tier: { tier: 'BASE', provisional: true },
      kaya: { linked: false },
      crewId: null,
      grade: { consistent: null, hardest: null },
    }),
  );
  await page.route('**/api/log', (r) => {
    const req = r.request().postDataJSON() as LogRequest;
    posts.push(req);
    const res: LogResponse = {
      accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at' as const, countsForTerritory: true, xp: 10 })),
      rejected: [],
      tier: { tier: 'BASE', provisional: true },
    };
    return json(r, res);
  });
  return { posts };
}

/** Console errors and page errors, other than a failed request to an /api/ route nobody mocked. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|\/api\//.test(m.text() + m.location().url)) errors.push(m.text());
  });
  return errors;
}

const logButton = (page: Page) => page.getByRole('button', { name: 'Log a climb' });
const list = (page: Page) => page.locator('[data-log-list]');
/** Open the wall's sheet on the map, the way an inbox link or a push does. */
async function pickPiece(page: Page, raw: string) {
  await page.goto(`/?gym=sst&wall=${piece(raw).id}`);
}

test.describe('Log from anywhere', () => {
  // A first visit: no map view picked yet, so the app's own default (Individual) is what these run on.
  test.use({ geolocation: SST, permissions: ['geolocation'], storageState: { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'vekt.gym', value: 'sst' }] }] } });

  for (const path of ['/', '/stack', '/feed', '/profile']) {
    test(`from ${path}: Log opens the map with the gym's climbs listed; a row opens the climb, and Back comes back to the list`, async ({ page }) => {
      const errors = watchErrors(page);
      await mockApi(page);
      await page.goto(path);
      if (path === '/') await waitForMapReady(page);
      await expect(logButton(page)).toBeVisible();
      await logButton(page).click();
      await expect(list(page)).toBeVisible();
      await expect(page).toHaveURL((u) => u.pathname === '/' && u.search.includes('log='));
      const row = list(page).locator('[data-log-row]').first();
      const id = await row.getAttribute('data-log-row');
      await row.click();
      await expect(page).toHaveURL((u) => u.pathname === `/climb/${id}`);
      await page.goBack();
      await expect(list(page)).toBeVisible();
      expect(errors).toEqual([]);
    });
  }

  test('a zone tapped on the map narrows the list to it, and the list keeps it through a climb page and Back', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    // Zone names are on the game-off map.
    await page.route('**/api/gyms/sst', (r) => json(r, { ...gym, gym: { ...gym.gym, game: false } }));
    await page.goto('/?log=true');
    await waitForMapReady(page);
    const all = await list(page).locator('[data-log-row]').count();
    const label = page.locator('[data-zone-label]').first();
    const name = (await label.textContent())!.trim();
    await label.click();
    await expect(list(page).locator('[data-log-title]')).toHaveText(name);
    await expect(page).toHaveURL((u) => u.search.includes('zone='));
    const some = await list(page).locator('[data-log-row]').count();
    expect(some).toBeGreaterThan(0);
    expect(some).toBeLessThan(all);
    await list(page).locator('[data-log-row]').first().click();
    await page.goBack();
    await expect(list(page).locator('[data-log-title]')).toHaveText(name);
    await list(page).locator('[data-log-clear]').click();
    await expect(list(page).locator('[data-log-row]')).toHaveCount(all);
    expect(errors).toEqual([]);
  });

  test('the lost-wall report: Take it back opens that piece’s sheet, ready to log', async ({ page }, info) => {
    const errors = watchErrors(page);
    await mockApi(page);
    const lost = piece('Zone 15');
    await page.route('**/api/me/inbox?gym=*', (r) =>
      json(r, {
        unread: 1,
        items: [{ id: 'lost:1', kind: 'wall_taken', at: Date.now() - 3_600_000, title: `Pebble (game character) took ${pieceName('sst', 'Zone 15')}`, detail: '1 more send takes it back', href: `/?gym=sst&wall=${lost.id}`, cta: 'Take it back' }],
      }),
    );
    await page.route('**/api/me/inbox/seen', (r) => json(r, { ok: true }));
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/inbox');
      await page.locator('[data-inbox-cta]').click();
      const sheet = page.getByRole('dialog', { name: pieceName('sst', 'Zone 15') });
      await expect(sheet).toBeVisible();
      await expect(sheet.locator('[data-climbs] button').first()).toBeVisible(); // climbs to log, one tap away
      await expect(page).toHaveURL((u) => u.pathname === '/');
      await page.waitForTimeout(700); // the camera settles on the piece
      await page.screenshot({ path: `docs/screenshots/step5-2026-12-04/take-it-back-opens-piece-${scheme}-${info.project.name}.png` });
    }
    expect(errors).toEqual([]);
  });

  test('the tab bar’s Log steps aside while a piece’s sheet is open, and marks survive', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    await page.goto('/');
    await waitForMapReady(page);
    await pickPiece(page, 'Zone 15');
    const sheet = page.getByRole('dialog', { name: 'Comp Wall 15' });
    await expect(sheet).toBeVisible();
    await expect(logButton(page)).toBeHidden();
    await sheet.locator('button[data-state]').first().click();
    await expect(sheet.locator('button[data-state="sent"]')).toHaveCount(1);
    await sheet.getByRole('button', { name: 'Close wall' }).click();
    await expect(logButton(page)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('the same piece twice in a row opens its sheet both times', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    await page.goto('/');
    await waitForMapReady(page);
    for (let i = 0; i < 2; i++) {
      await pickPiece(page, 'Zone 15');
      const sheet = page.getByRole('dialog', { name: 'Comp Wall 15' });
      await expect(sheet).toBeVisible();
      await sheet.getByRole('button', { name: 'Close wall' }).click();
      await expect(sheet).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });

  test('Back from the Log list goes back where you were', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    await page.goto('/stack');
    await logButton(page).click();
    await expect(list(page)).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL((u) => u.pathname === '/stack');
    await expect(list(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('marking and logging from a picked piece works for a signed-in climber', async ({ page }) => {
    const errors = watchErrors(page);
    const { posts } = await mockApi(page);
    await page.goto('/profile');
    await pickPiece(page, 'Arch');
    const sheet = page.getByRole('dialog', { name: 'Arch', exact: true });
    await expect(sheet).toBeVisible();
    const chips = sheet.locator('button[data-state]:not([aria-label*="ungraded"])');
    await chips.nth(0).click();
    await chips.nth(1).click();
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(sheet.locator('[data-log-result]')).toContainText('+20 XP');
    await expect(sheet.locator('[data-log-result]')).toContainText('2 sent, saved');
    expect(posts).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test('Flash toggles a sent climb to a flash, and the log carries it', async ({ page }) => {
    const errors = watchErrors(page);
    const { posts } = await mockApi(page);
    await page.goto('/feed');
    await pickPiece(page, 'Arch');
    const sheet = page.getByRole('dialog', { name: 'Arch', exact: true });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('[data-flash-toggle]')).toHaveCount(0); // idle rows have none
    const chip = sheet.locator('button[data-state]:not([aria-label*="ungraded"])').first();
    await chip.click();
    await expect(chip).toHaveText('Sent');
    const flash = sheet.locator('[data-flash-toggle]');
    await flash.click();
    await expect(chip).toHaveText('Flash');
    await expect(flash).toHaveCount(0); // once flashed, the main chip says so
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    await expect(sheet.locator('[data-log-result]')).toContainText('1 sent, saved');
    expect(posts).toHaveLength(1);
    expect(posts[0]!.sends[0]).toMatchObject({ isFlash: true });
    await expect(sheet.locator('[data-flash-toggle]')).toHaveCount(0); // saved rows have none
    expect(errors).toEqual([]);
  });

  test('a harder climb is listed under your own and logs; easier ones open from a fold', async ({ page }) => {
    const errors = watchErrors(page);
    const { posts } = await mockApi(page);
    await page.goto('/');
    await pickPiece(page, 'Zone 12');
    const sheet = page.getByRole('dialog', { name: 'Hummingbird 12' });
    const base = gym.gym.config.tierBands.find((b) => b.tier === 'BASE')!;
    const onWall = gym.climbs.filter((c) => c.wallId === piece('Zone 12').id && !c.isFeature);
    const harder = onWall.filter((c) => c.gradeNumeric !== null && c.gradeNumeric > base.max!);
    const more = onWall.filter((c) => c.gradeNumeric === null || c.gradeNumeric < base.min);
    expect(harder.length).toBeGreaterThan(0);
    await expect(sheet.locator('[data-harder-head]')).toContainText('Harder than Base');
    await expect(sheet.locator('[data-climbs="harder"] [data-climb]')).toHaveCount(harder.length);
    const fold = sheet.locator('[data-more-climbs]');
    if (more.length > 0) {
      await expect(fold).toHaveAttribute('aria-expanded', 'false');
      await fold.click();
      await expect(sheet.locator('[data-climbs="more"] [data-climb]')).toHaveCount(more.length);
      await fold.click();
      await expect(sheet.locator('[data-climbs="more"]')).toHaveCount(0);
    } else await expect(fold).toHaveCount(0);
    const row = sheet.locator('[data-climbs="harder"] [data-climb]').first();
    await row.locator('button[data-state]').click();
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    await expect(sheet.locator('[data-log-result]')).toContainText('1 sent, saved');
    expect(harder.map((c) => c.id)).toContain(posts[0]!.sends[0]!.climbId);
    expect(errors).toEqual([]);
  });

  test('ungraded climbs sit behind a fold that opens and closes', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    await page.goto('/');
    const wall = gym.walls.find((w) => gym.climbs.some((c) => c.wallId === w.id && !c.isFeature && c.gradeNumeric === null))!;
    const ungraded = gym.climbs.filter((c) => c.wallId === wall.id && !c.isFeature && c.gradeNumeric === null);
    await pickPiece(page, wall.name);
    const sheet = page.locator('[data-wall-sheet]');
    const fold = sheet.locator('[data-more-climbs]');
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await expect(fold).toContainText(`${ungraded.length} ungraded climb`);
    await fold.click();
    await expect(sheet.locator('[data-climbs="more"] [data-climb]')).toHaveCount(ungraded.length);
    // A marked climb keeps the fold open, so nothing is logged unseen.
    await sheet.locator('[data-climbs="more"] [data-climb] button[data-state]').first().click();
    await fold.click();
    await expect(sheet.locator('[data-climbs="more"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('the payoff says what the send did: the grade, a new hardest, the wall, XP and who is next', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    let logged = false;
    page.on('request', (r) => {
      if (r.url().endsWith('/api/log')) logged = true;
    });
    await page.route('**/api/me?gym=*', (r) =>
      json(r, {
        id: 'u1',
        displayName: 'Moss Back',
        birthYear: 1990,
        profileComplete: true,
        termsAccepted: true,
        tier: { tier: 'BASE', provisional: false },
        kaya: { linked: false },
        crewId: null,
        grade: { consistent: 2, hardest: logged ? 4 : 3 },
      }),
    );
    const row = (rank: number, userId: string, displayName: string, veks: number) => ({ rank, userId, displayName, grade: { consistent: null, hardest: null }, sends: 1, veks, result: null });
    await page.route('**/api/gyms/sst/league*', (r) =>
      json(r, { gym: 'sst', week: 'this', floor: 0, floors: ['Bronze', 'Silver'], up: 1, down: 0, endsAt: Date.now() + 86_400_000, rows: [row(1, 'a', 'Ana', 140), row(2, 'b', 'Bo', 96), row(3, 'u1', 'Moss Back', 70)], me: { floor: 0, maxFloor: 0, rank: 3 }, lastResult: null }),
    );
    await page.goto('/');
    await pickPiece(page, 'Zone 12');
    const sheet = page.locator('[data-wall-sheet]');
    const harder = gym.climbs.filter((c) => c.wallId === piece('Zone 12').id).sort((a, b) => a.spatialIndex - b.spatialIndex).find((c) => c.gradeNumeric !== null && c.gradeNumeric > gym.gym.config.tierBands.find((b) => b.tier === 'BASE')!.max!)!;
    await sheet.locator(`[data-climb="${harder.id}"] button[data-state]`).click();
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    // No points number over the wall: only what the log did.
    await expect(page.locator('[data-payoff]')).toHaveText('Held · first send here');
    const moment = page.locator('[data-tick-moment]');
    await expect(moment.getByRole('heading')).toHaveText('Hummingbird 12', { timeout: 6000 });
    await expect(moment.locator('[data-tick-take] [data-tick-status-word]')).toHaveText('Held');
    await expect(moment.locator('[data-tick-take] [data-tick-detail]')).toHaveText('first send here');
    await expect(moment.locator('[data-tick-grade]')).toHaveText('GradeV4New hardest');
    await expect(moment.locator('[data-tick-tile="XP"]')).toContainText('+10');
    await expect(moment.locator('[data-tick-pass]')).toHaveText('27 XP to 2nd');
    await expect(moment.locator('[data-tick-division]')).toHaveText('Bronze3rd27 XP to 2nd');
    // The sheet leaves the wall in view above it on a phone, and sits in the side panel on desktop.
    const box = (await moment.boundingBox())!;
    const view = page.viewportSize()!;
    if (view.width < 1024) expect(box.y).toBeGreaterThan(view.height * 0.25);
    else expect(box.x).toBeGreaterThan(view.width * 0.6);
    await moment.getByRole('button', { name: 'Continue' }).click();
    await expect(moment).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('a first-time climber: the wall, XP and how far the next level is, with no rank yet', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    await page.route('**/api/me/profile', (r) => json(r, ZERO_PROFILE));
    await page.route('**/api/gyms/sst/league*', (r) => json(r, { gym: 'sst', week: 'this', floor: 0, floors: ['Bronze', 'Silver'], up: 0, down: 0, endsAt: Date.now() + 86_400_000, rows: [], me: null, lastResult: null }));
    await page.goto('/');
    await pickPiece(page, 'Zone 12');
    const sheet = page.locator('[data-wall-sheet]');
    await sheet.locator('[data-climbs="mine"] button[data-state]').first().click();
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    const moment = page.locator('[data-tick-moment]');
    await expect(moment.getByRole('heading')).toHaveText('Hummingbird 12', { timeout: 6000 });
    await expect(moment.locator('[data-tick-take] [data-tick-status-word]')).toHaveText('Held');
    await expect(moment.locator('[data-tick-tile="XP"]')).toContainText('+10');
    await expect(moment.locator('[data-tick-level]')).toHaveText('Level1');
    await expect(moment.locator('[data-tick-next]')).toHaveText('90 to go');
    await expect(moment.locator('[data-tick-levelup]')).toHaveCount(0);
    await expect(moment.locator('[data-tick-pass]')).toHaveCount(0);
    await expect(moment.locator('[data-tick-grade]')).toHaveCount(0); // no "new hardest" on a first send
    expect(errors).toEqual([]);
  });

  /** Log one of your own climbs on Zone 12 with this level before it and this XP paid per send; returns the sheet. */
  async function logWithLevel(page: Page, level: { level: number; xp: number; xpToNext: number }, xpEach: number) {
    await mockApi(page);
    await page.route('**/api/me/profile', (r) => json(r, { ...ZERO_PROFILE, ...level }));
    await page.route('**/api/gyms/sst/league*', (r) => json(r, { gym: 'sst', week: 'this', floor: 0, floors: ['Bronze', 'Silver'], up: 0, down: 0, endsAt: Date.now() + 86_400_000, rows: [], me: null, lastResult: null }));
    await page.route('**/api/log', (r) => {
      const req = r.request().postDataJSON() as LogRequest;
      const res: LogResponse = {
        accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at' as const, countsForTerritory: true, xp: xpEach })),
        rejected: [],
        tier: { tier: 'BASE', provisional: true },
      };
      return json(r, res);
    });
    await page.goto('/');
    await pickPiece(page, 'Zone 12');
    const sheet = page.locator('[data-wall-sheet]');
    await sheet.locator('[data-climbs="mine"] button[data-state]').first().click();
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    const moment = page.locator('[data-tick-moment]');
    await expect(moment.getByRole('heading')).toHaveText('Hummingbird 12', { timeout: 6000 });
    return moment;
  }

  /** Record every frame the mini helix shows, from page load, into window.__helixFrames. */
  async function recordHelixFrames(page: Page) {
    await page.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { __helixFrames: string[] }).__helixFrames = seen;
      const note = (el: Element) => {
        const name = el.getAttribute('data-frame');
        if (name && seen[seen.length - 1] !== name) seen.push(name);
      };
      new MutationObserver((records) => {
        for (const r of records) {
          if (r.type === 'attributes' && r.target instanceof Element && r.target.hasAttribute('data-mini-helix')) note(r.target);
          for (const n of r.addedNodes) if (n instanceof Element) n.querySelectorAll('[data-mini-helix]').forEach(note);
        }
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-frame'] });
    });
  }

  /** Record every text the Level stat shows, from page load, into window.__levels. */
  async function recordLevels(page: Page) {
    await page.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { __levels: string[] }).__levels = seen;
      new MutationObserver(() => {
        const t = document.querySelector('[data-tick-level]')?.textContent;
        if (t && seen[seen.length - 1] !== t) seen.push(t);
      }).observe(document, { subtree: true, childList: true, characterData: true });
    });
  }

  const helixFrames = (page: Page) => page.evaluate(() => (window as unknown as { __helixFrames: string[] }).__helixFrames);
  const frameOf = (progress: number) => `f${String(fillStep(progress)).padStart(2, '0')}`;

  test('the mini helix fills in place of the level bar when XP is paid', async ({ page }) => {
    const errors = watchErrors(page);
    await recordHelixFrames(page);
    // Level 4 runs from 900 to 1600 XP: 1250 is half way, 1320 is 60 percent.
    const moment = await logWithLevel(page, { level: 4, xp: 1250, xpToNext: 350 }, 70);
    const helix = moment.locator('[data-mini-helix]');
    await expect(helix).toBeVisible();
    await expect(helix).toHaveAttribute('data-done', '', { timeout: 5000 });
    const first = frameOf(levelProgress(1250));
    const last = frameOf(levelProgress(1320));
    await expect(helix).toHaveAttribute('data-frame', last);
    // It played: a frame between the first and the last was shown on the way.
    const seen = await helixFrames(page);
    expect(seen[0]).toBe(first);
    expect(seen.some((name) => name !== first && name !== last)).toBe(true);
    await expect(moment.locator('[data-tick-level]')).toHaveText('Level4');
    await expect(moment.locator('[data-send-hold]')).toHaveCount(1);
    await expect(moment.locator('[data-tick-next]')).toHaveText('280 to go');
    await expect(moment.locator('[data-tick-levelup]')).toHaveCount(0);
    await expect(moment.locator('[data-tick-level] .bg-hair')).toHaveCount(0);
    // With the gauge too, the wall stays in view above the sheet on a phone (owner, 2026-12-04).
    if (page.viewportSize()!.width < 1024) expect((await moment.boundingBox())!.y).toBeGreaterThan(page.viewportSize()!.height * 0.2);
    expect(errors).toEqual([]);
  });

  test('a level up spins the mini helix and ends full, the ruler on the next level', async ({ page }) => {
    const errors = watchErrors(page);
    await recordHelixFrames(page);
    await recordLevels(page);
    const moment = await logWithLevel(page, { level: 4, xp: 1590, xpToNext: 10 }, 25);
    const helix = moment.locator('[data-mini-helix]');
    await expect(helix).toHaveAttribute('data-done', '', { timeout: 5000 });
    await expect(helix).toHaveAttribute('data-frame', 'f50');
    // The spin really played before the end frame, not a jump straight to it.
    const seen = await helixFrames(page);
    expect(seen.some((name) => /^s\d\d$/.test(name))).toBe(true);
    await expect(moment.locator('[data-tick-level]')).toHaveText('Level5');
    await expect(moment.locator('[data-tick-next]')).toHaveText('885 to go');
    await expect(moment.locator('[data-tick-ruler-top]')).toHaveText('LV 6');
    await expect(moment.locator('[data-tick-ruler-xp]')).toHaveText('1615');
    await expect(moment.locator('[data-tick-levelup]')).toHaveCount(1);
    // The level ticks over as the helix spins: it shows 4 while filling, never 5 before the spin.
    expect(await page.evaluate(() => (window as unknown as { __levels: string[] }).__levels)).toEqual(['Level4', 'Level5']);
    expect(errors).toEqual([]);
  });

  test('crossing two levels plays one fill and shows the final level', async ({ page }) => {
    const errors = watchErrors(page);
    // 0 to 600 XP: level 1 to level 3 (400 to 900), 40 percent into it.
    const moment = await logWithLevel(page, { level: 1, xp: 0, xpToNext: 100 }, 600);
    const helix = moment.locator('[data-mini-helix]');
    await expect(helix).toHaveAttribute('data-done', '', { timeout: 5000 });
    await expect(helix).toHaveAttribute('data-frame', 'f50');
    await expect(moment.locator('[data-tick-level]')).toHaveText('Level3');
    await expect(moment.locator('[data-tick-next]')).toHaveText('300 to go');
    await expect(moment.locator('[data-tick-levelup]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('switching theme mid-play finishes on the new theme without fetching undecoded frames', async ({ page }) => {
    const errors = watchErrors(page);
    const darkFrames: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/assets/helix-mini/dark/')) darkFrames.push(req.url());
    });
    const moment = await logWithLevel(page, { level: 4, xp: 1590, xpToNext: 10 }, 25);
    const helix = moment.locator('[data-mini-helix]');
    // Wait until the spin is on screen, then flip the theme.
    await expect(helix).toHaveAttribute('data-frame', /^s\d\d$/, { timeout: 5000 });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await expect(helix).toHaveAttribute('data-done', '', { timeout: 1000 });
    await expect(helix).toHaveAttribute('data-frame', 'f50');
    const img = helix.locator('img');
    await expect(img).toHaveAttribute('src', /\/helix-mini\/dark\//);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    await page.waitForTimeout(700);
    expect(darkFrames.length).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('a repeat that pays no XP leaves the mini helix still', async ({ page }) => {
    const errors = watchErrors(page);
    const moment = await logWithLevel(page, { level: 4, xp: 1250, xpToNext: 350 }, 0);
    const helix = moment.locator('[data-mini-helix]');
    await expect(helix).toBeVisible();
    const first = await helix.getAttribute('data-frame');
    await page.waitForTimeout(1500);
    expect(await helix.getAttribute('data-frame')).toBe(first);
    expect(first).toBe(frameOf(0.5));
    expect(errors).toEqual([]);
  });

  test('with reduced motion the mini helix shows its last frame at once', async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const moment = await logWithLevel(page, { level: 4, xp: 1250, xpToNext: 350 }, 70);
    const helix = moment.locator('[data-mini-helix]');
    await expect(helix).toHaveAttribute('data-done', '', { timeout: 100 });
    await expect(helix).toHaveAttribute('data-frame', 'f30');
    expect(errors).toEqual([]);
  });

  test('Continue mid-play closes the sheet cleanly', async ({ page }) => {
    const errors = watchErrors(page);
    const moment = await logWithLevel(page, { level: 4, xp: 1590, xpToNext: 10 }, 25);
    await expect(moment.locator('[data-mini-helix]')).toBeVisible();
    await page.waitForTimeout(800);
    await moment.getByRole('button', { name: 'Continue' }).click();
    await expect(moment).toHaveCount(0);
    await page.waitForTimeout(1500);
    expect(errors).toEqual([]);
  });

  test('the Individual map opens first; picking Crew is remembered', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.getByRole('radio', { name: 'Individual' })).toBeChecked();
    await page.getByRole('radio', { name: 'Crew' }).click();
    await expect(page).toHaveURL(/view=crew/);
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.getByRole('radio', { name: 'Crew' })).toBeChecked();
    expect(errors).toEqual([]);
  });

  test('after a log the piece on the map is in your colour, in the view the app opens on', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    const wall = piece('Zone 12');
    let logged = false;
    page.on('request', (r) => {
      if (r.url().endsWith('/api/log')) logged = true;
    });
    const mine = { key: `${wall.id}:BASE`, unit: wall.id, unitKind: 'wall', tier: 'BASE', holder: { userId: 'u1', displayName: 'Moss Back' }, heldPct: 1, contested: false, fading: false, standings: [{ userId: 'u1', displayName: 'Moss Back', live: 100 }] };
    await page.route('**/api/gyms/sst/state', (r) => json(r, { asOf: 1, layers: logged ? [mine] : [] }));
    await page.goto('/profile');
    await pickPiece(page, 'Zone 12');
    const sheet = page.locator('[data-wall-sheet]');
    // Your ink on a wall you hold is indigo, printed only on the Individual map.
    const inked = page.locator(`[data-wall-id="${wall.id}"][data-ink-a="#6F00FF"]`);
    await expect(inked).toHaveCount(0);
    await sheet.locator('[data-climbs="mine"] button[data-state]').first().click();
    await sheet.getByRole('button', { name: 'LOG 1' }).click();
    await expect(page.locator('[data-tick-moment]')).toBeVisible({ timeout: 6000 });
    await expect(inked.first()).toBeAttached({ timeout: 6000 });
    expect(errors).toEqual([]);
  });

  test('one map for everyone: no tier pills and no bracket button', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    await page.goto('/');
    await waitForMapReady(page);
    await expect(page.locator('[data-bracket]')).toHaveCount(0);
    await expect(page.getByRole('radiogroup', { name: 'Tier' })).toHaveCount(0);
    await expect(page.getByRole('radiogroup', { name: /bracket/i })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('a game character is always labelled: on the piece it holds, and when you take the piece from it', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    const wall = piece('Zone 12');
    const pebble = { userId: 'char-sst-base-1', displayName: 'Pebble', character: true };
    const me = { userId: 'u1', displayName: 'Moss Back' };
    let logged = false;
    page.on('request', (r) => {
      if (r.url().endsWith('/api/log')) logged = true;
    });
    const layer = (holder: typeof me, standings: object[]) => ({ key: `${wall.id}:BASE`, unit: wall.id, unitKind: 'wall', tier: 'BASE', holder, heldPct: 0.6, contested: true, fading: false, standings });
    await page.route('**/api/gyms/sst/state', (r) =>
      json(r, { asOf: 1, layers: [logged ? layer(me, [{ ...me, live: 200 }, { ...pebble, live: 100 }]) : layer(pebble, [{ ...pebble, live: 100 }])] }),
    );
    await page.goto('/');
    await pickPiece(page, 'Zone 12');
    const sheet = page.locator('[data-wall-sheet]');
    await expect(sheet).toContainText('Pebble (game character)');
    // Not a person: nothing to report. The menu's button is "More for <name>"; "Report a missing climb" (K23) is about the wall, not its holder.
    await expect(sheet.getByRole('button', { name: /More for|More about|Report(?! a missing climb)|Block/ })).toHaveCount(0);
    await expect(sheet.locator('[data-person-menu]')).toHaveCount(0);
    const chips = sheet.locator('[data-climbs="mine"] button[data-state]');
    await chips.nth(0).click();
    await chips.nth(1).click();
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    const moment = page.locator('[data-tick-moment]');
    await expect(moment.locator('[data-tick-take] [data-tick-status-word]')).toHaveText('Taken', { timeout: 6000 });
    await expect(moment.locator('[data-tick-take] [data-tick-detail]')).toHaveText('from Pebble (game character)');
    expect(errors).toEqual([]);
  });

  test('losing a piece to a game character: the sheet names it, labelled, and says what takes it back', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    const wall = piece('Zone 12');
    const pebble = { userId: 'char-sst-base-1', displayName: 'Pebble', character: true };
    await page.route('**/api/gyms/sst/state', (r) =>
      json(r, { asOf: 1, layers: [{ key: `${wall.id}:BASE`, unit: wall.id, unitKind: 'wall', tier: 'BASE', holder: pebble, heldPct: 0.6, contested: true, fading: false, standings: [{ ...pebble, live: 200 }, { userId: 'u1', displayName: 'Moss Back', live: 140 }] }] }),
    );
    await page.goto('/');
    await pickPiece(page, 'Zone 12');
    const sheet = page.locator('[data-wall-sheet]');
    await expect(sheet).toContainText('Pebble (game character) holds Hummingbird 12');
    await expect(sheet).toContainText('one send takes it');
    expect(errors).toEqual([]);
  });
});
