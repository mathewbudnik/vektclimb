import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { ClimbScoutDTO, ClimbTag, GymPayload, LogRequest, LogResponse, MyTags } from '@vekt/shared';
import { waitForMapReady } from './ready';

// The tag step on the after-logging sheet: "What did it use?" after a send, merged with the scout step.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const SST = { latitude: 29.7712244, longitude: -95.3774621 };
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const zone12 = gym.walls.find((w) => w.name === 'Zone 12')!;
// Zone 12's Base climbs (V0 to V2), easiest first: the climber's own, under [data-climbs="mine"].
const mine = gym.climbs.filter((c) => c.wallId === zone12.id && !c.isFeature && c.gradeNumeric !== null && c.gradeNumeric <= 2).sort((a, b) => a.gradeNumeric! - b.gradeNumeric!);
const easy = mine[0]!;
const hard = mine[mine.length - 1]!;

const scoutOpen: ClimbScoutDTO = { scouts: 1, cap: 5, lockedAt: null, consensusGrade: null, consensusStyles: [], youScouted: false, canScout: false };
const noTags = { terrain: [], hold: [], movement: [] };

type Put = { climbId: string; body: ClimbTag };

/**
 * Signed in at Silver Street; every log is accepted and counts. `own` marks climbs already tagged (a saved PUT
 * tags one too); `usual` is the player's usual picks; `scout` opens scouting on every climb; `offline` drops tag PUTs.
 */
async function mockApi(page: Page, opts: { own?: Record<string, ClimbTag>; usual?: Partial<MyTags['usual']>; scout?: boolean; offline?: boolean } = {}) {
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  const puts: Put[] = [];
  const votes: unknown[] = [];
  const tagGets: string[] = [];
  await page.route('**/api/gyms/sst', (r) => (opts.scout ? json(r, { ...gym, climbs: gym.climbs.map((c) => ({ ...c, scout: scoutOpen })) }) : r.fulfill({ contentType: 'application/json', body: fixture })));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: 1 }));
  await page.route('**/api/gyms/sst/league*', (r) => json(r, { gym: 'sst', week: 'this', floor: 0, floors: ['Bronze', 'Silver'], up: 0, down: 0, endsAt: Date.now() + 86_400_000, rows: [], me: null, lastResult: null }));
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
    const res: LogResponse = {
      accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at' as const, countsForTerritory: true, xp: 10 })),
      rejected: [],
      tier: { tier: 'BASE', provisional: true },
    };
    return json(r, res);
  });
  await page.route('**/api/me/tags?*', (r) => {
    const ids = (new URL(r.request().url()).searchParams.get('climbs') ?? '').split(',');
    tagGets.push(...ids);
    const saved = (id: string) => puts.filter((p) => p.climbId === id).at(-1)?.body ?? opts.own?.[id] ?? null;
    const body: MyTags = { climbs: Object.fromEntries(ids.map((id) => [id, { own: saved(id), common: noTags }])), usual: { ...noTags, ...opts.usual } };
    return json(r, body);
  });
  await page.route('**/api/climbs/*/tag', (r) => {
    if (opts.offline) return r.abort('internetdisconnected');
    puts.push({ climbId: decodeURIComponent(r.request().url().split('/').at(-2)!), body: r.request().postDataJSON() as ClimbTag });
    return json(r, { ok: true });
  });
  await page.route('**/api/climbs/*/scout', (r) => {
    votes.push(r.request().postDataJSON());
    return json(r, { scoutNo: 2, scoutsSoFar: 2, locked: false, xp: 15 });
  });
  return { puts, votes, tagGets };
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

/** Opens Zone 12, marks these climbs sent and logs them; returns the after-logging sheet. `again` logs from the map already open. */
async function logClimbs(page: Page, climbIds: string[], again = false) {
  if (!again) await page.goto('/');
  await waitForMapReady(page);
  await page.locator(`[data-layer="base"] [data-wall-id="${zone12.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.locator('[data-wall-sheet]');
  for (const id of climbIds) await sheet.locator(`[data-climb="${id}"] button[data-state]`).click();
  await sheet.getByRole('button', { name: `LOG ${climbIds.length}` }).click();
  const moment = page.locator('[data-tick-moment]');
  await expect(moment.getByRole('heading')).toHaveText('Hummingbird 12', { timeout: 6000 });
  return moment;
}

/** To another tab and back to the map, in the same app session (the query cache stays; the wall sheet starts over). */
async function leaveAndComeBack(page: Page) {
  await page.getByRole('link', { name: 'You' }).click();
  await expect(page).toHaveURL(/\/profile/);
  await page.getByRole('link', { name: 'Map' }).click();
}

const tagStep = (page: Page) => page.locator('[data-tag-step]');
const chip = (page: Page, name: string) => tagStep(page).getByRole('button', { name, exact: true });

test.describe('the tag step', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('after a log it asks what the climb used, and each tap saves the whole row', async ({ page }) => {
    const errors = watchErrors(page);
    const { puts } = await mockApi(page);
    await logClimbs(page, [easy.id]);
    await expect(tagStep(page)).toContainText('What did it use?');
    await expect(tagStep(page)).toContainText(easy.grade);
    for (const label of ['Holds', 'Movement']) await expect(tagStep(page).locator(`[data-tag-row]`, { hasText: label })).toBeVisible();
    // Terrain is optional: no wall knows it yet, so it waits behind "+ Terrain".
    await expect(tagStep(page).locator('[data-tag-row="terrain"]')).toHaveCount(0);
    await tagStep(page).getByRole('button', { name: '+ Terrain' }).click();
    await expect(tagStep(page).locator('[data-tag-row="terrain"]')).toContainText('Terrain');
    await expect(tagStep(page).getByRole('button', { name: '+ Terrain' })).toHaveCount(0);
    await expect(tagStep(page)).not.toContainText(/style|archetype|helix/i);
    await chip(page, 'Crimp').click();
    await expect(chip(page, 'Crimp')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => puts.at(-1)).toEqual({ climbId: easy.id, body: { terrain: null, hold: 'holds-crimp', movement: null } });
    await chip(page, 'Heel hook').click();
    await expect.poll(() => puts.at(-1)).toEqual({ climbId: easy.id, body: { terrain: null, hold: 'holds-crimp', movement: 'movement-heel-hook' } });
    // Tapping the chosen chip again clears it.
    await chip(page, 'Crimp').click();
    await expect(chip(page, 'Crimp')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => puts.at(-1)).toEqual({ climbId: easy.id, body: { terrain: null, hold: null, movement: 'movement-heel-hook' } });
    expect(errors).toEqual([]);
  });

  test('More shows all six of a row', async ({ page }) => {
    const errors = watchErrors(page);
    const { puts } = await mockApi(page);
    await logClimbs(page, [easy.id]);
    const holds = tagStep(page).locator('[data-tag-row="hold"]');
    await expect(holds.getByRole('button')).toHaveCount(4);
    await holds.getByRole('button', { name: 'More' }).click();
    await expect(holds.getByRole('button')).toHaveCount(6);
    await holds.getByRole('button', { name: 'Pocket' }).click();
    await expect.poll(() => puts.at(-1)?.body.hold).toBe('holds-pocket');
    expect(errors).toEqual([]);
  });

  test('Continue does not wait for a save', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page);
    let release = () => {};
    let seen = false;
    await page.route('**/api/climbs/*/tag', async (r) => {
      seen = true;
      await new Promise<void>((done) => (release = done));
      await json(r, { ok: true }).catch(() => undefined);
    });
    const moment = await logClimbs(page, [easy.id]);
    await chip(page, 'Crimp').click();
    await expect.poll(() => seen).toBe(true);
    await moment.getByRole('button', { name: 'Continue' }).click();
    await expect(moment).toHaveCount(0);
    release();
    expect(errors).toEqual([]);
  });

  test('two climbs: the harder one first, "1 more to tag", and Skip moves on', async ({ page }) => {
    const errors = watchErrors(page);
    const { puts } = await mockApi(page);
    const moment = await logClimbs(page, [easy.id, hard.id]);
    await expect(tagStep(page)).toContainText(hard.grade);
    await expect(moment.locator('[data-tag-more]')).toHaveText('1 more to tag');
    await chip(page, 'Crimp').click();
    await expect.poll(() => puts.at(-1)?.climbId).toBe(hard.id);
    await tagStep(page).getByRole('button', { name: 'Skip' }).click();
    await expect(tagStep(page)).toContainText(easy.grade);
    await expect(chip(page, 'Crimp')).toHaveAttribute('aria-pressed', 'false');
    await expect(moment.locator('[data-tag-more]')).toHaveCount(0);
    await tagStep(page).getByRole('button', { name: 'Skip' }).click();
    await expect(tagStep(page)).toHaveCount(0);
    await expect(moment.getByRole('button', { name: 'Continue' })).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('a climb already tagged is not asked again', async ({ page }) => {
    const errors = watchErrors(page);
    const { tagGets } = await mockApi(page, { own: { [hard.id]: { terrain: null, hold: 'holds-jug', movement: null } } });
    const moment = await logClimbs(page, [easy.id, hard.id]);
    await expect(tagStep(page)).toContainText(easy.grade);
    await expect(moment.locator('[data-tag-more]')).toHaveCount(0);
    expect(tagGets.sort()).toEqual([easy.id, hard.id].sort());
    expect(errors).toEqual([]);
  });

  test('a scout target already tagged is still asked, its tags chosen and its terrain row open', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page, { scout: true, own: { [easy.id]: { terrain: 'terrain-roof', hold: 'holds-crimp', movement: null } } });
    await logClimbs(page, [easy.id]);
    await expect(tagStep(page)).toContainText('Be one of the first 5 to scout');
    await expect(chip(page, 'Roof')).toHaveAttribute('aria-pressed', 'true');
    await expect(chip(page, 'Crimp')).toHaveAttribute('aria-pressed', 'true');
    await expect(tagStep(page).getByRole('button', { name: '+ Terrain' })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('at 375 px each row keeps its three chips and More on one line', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const errors = watchErrors(page);
    await mockApi(page);
    await logClimbs(page, [easy.id]);
    await tagStep(page).getByRole('button', { name: '+ Terrain' }).click();
    for (const key of ['terrain', 'hold', 'movement']) {
      const tops = await tagStep(page).locator(`[data-tag-row="${key}"] button`).evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      expect(tops, key).toHaveLength(4);
      expect(new Set(tops).size, `${key} wraps`).toBe(1);
      const cut = await tagStep(page).locator(`[data-tag-row="${key}"] [data-chip-name]`).evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
      expect(cut, `${key} chip names cut off`).toEqual([]);
    }
    expect(errors).toEqual([]);
  });

  test('a climb tagged a moment ago is not asked again when logged again', async ({ page }) => {
    const errors = watchErrors(page);
    const { puts, tagGets } = await mockApi(page);
    let moment = await logClimbs(page, [easy.id]);
    await chip(page, 'Crimp').click();
    await expect.poll(() => puts.length).toBe(1);
    await moment.getByRole('button', { name: 'Continue' }).click();
    await expect(moment).toHaveCount(0);
    await leaveAndComeBack(page);
    moment = await logClimbs(page, [easy.id], true);
    await expect(moment.locator('[data-tick-tile="XP"]')).toBeVisible();
    await expect.poll(() => tagGets.length).toBe(2); // asked the server again, not an older answer
    await page.waitForTimeout(500);
    await expect(tagStep(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('offline, a climb tagged on this phone is not asked again', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page, { offline: true });
    let moment = await logClimbs(page, [easy.id]);
    await chip(page, 'Crimp').click();
    await moment.getByRole('button', { name: 'Continue' }).click();
    await leaveAndComeBack(page);
    moment = await logClimbs(page, [easy.id], true);
    await expect(moment.locator('[data-tick-tile="XP"]')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(tagStep(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('at 375 px, long usual picks show two chips and More, never a cut name', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const errors = watchErrors(page);
    await page.emulateMedia({ colorScheme: 'light' });
    await mockApi(page, { usual: { movement: ['movement-compression', 'movement-drop-knee', 'movement-heel-hook'] } });
    await logClimbs(page, [easy.id]);
    const row = tagStep(page).locator('[data-tag-row="movement"]');
    await expect(row.getByRole('button', { name: 'Compression' })).toBeVisible();
    const names = await row.locator('[data-chip-name]').evaluateAll((els) => els.map((e) => ({ text: e.textContent, cut: e.scrollWidth > e.clientWidth })));
    expect(names.filter((n) => n.cut)).toEqual([]);
    expect(names.length).toBeGreaterThanOrEqual(2);
    const tops = await row.getByRole('button').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size, 'one line').toBe(1);
    await expect(row.getByRole('button', { name: 'More' })).toBeVisible();
    await page.screenshot({ path: 'docs/screenshots/tag-step/long-names-light-375.png' });
    expect(errors).toEqual([]);
  });

  test('a climb whose chips were all cleared is asked again', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page, { own: { [easy.id]: { terrain: null, hold: null, movement: null } } });
    await logClimbs(page, [easy.id]);
    await expect(tagStep(page)).toContainText(easy.grade);
    await expect(chip(page, 'Crimp')).toHaveAttribute('aria-pressed', 'false');
    expect(errors).toEqual([]);
  });

  test('a send still queued offline is asked too, with no scout step; its tag lands after the send', async ({ page }, info) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ colorScheme: 'light' });
    await mockApi(page, { scout: true });
    // Routes added later win: while `down`, the log and every tag call fail as offline. The tag PUT answers
    // 403 no_send until the send is on the server, as the worker does.
    const events: string[] = [];
    const puts: Put[] = [];
    let down = true;
    let logged = false;
    await page.route('**/api/log', (r) => {
      if (down) {
        events.push('log offline');
        return r.abort('internetdisconnected');
      }
      const req = r.request().postDataJSON() as LogRequest;
      logged = true;
      events.push('log accepted');
      const res: LogResponse = {
        accepted: req.sends.map((s) => ({ clientId: s.clientId, ascentId: `a-${s.clientId}`, points: 100, kind: 'at' as const, countsForTerritory: true, xp: 10 })),
        rejected: [],
        tier: { tier: 'BASE', provisional: true },
      };
      return json(r, res);
    });
    await page.route('**/api/me/tags?*', (r) => (down ? r.abort('internetdisconnected') : r.fallback()));
    await page.route('**/api/climbs/*/tag', (r) => {
      if (down) {
        events.push('tag offline');
        return r.abort('internetdisconnected');
      }
      if (!logged) {
        events.push('tag no_send');
        return json(r, { error: 'no_send' }, 403);
      }
      events.push('tag saved');
      puts.push({ climbId: decodeURIComponent(r.request().url().split('/').at(-2)!), body: r.request().postDataJSON() as ClimbTag });
      return json(r, { ok: true });
    });
    const moment = await logClimbs(page, [easy.id]);
    await expect(moment.locator('[data-tick-status="queued"]')).toBeVisible();
    await expect(tagStep(page)).toContainText('What did it use?');
    await expect(tagStep(page)).toContainText(easy.grade);
    await expect(tagStep(page)).not.toContainText('scout');
    await expect(tagStep(page).getByRole('button', { name: 'Send scout' })).toHaveCount(0);
    await expect(tagStep(page)).not.toContainText(/style|archetype|helix/i);
    await chip(page, 'Crimp').click();
    await expect(chip(page, 'Crimp')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => events).toContain('tag offline');
    if (info.project.name === 'mobile') await page.screenshot({ path: 'docs/screenshots/tag-step/queued-light-390.png' });
    // The network is back: the send syncs, then the tag follows it.
    down = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => puts, { timeout: 10_000 }).toEqual([{ climbId: easy.id, body: { terrain: null, hold: 'holds-crimp', movement: null } }]);
    expect(events.indexOf('log accepted')).toBeGreaterThan(-1);
    expect(events.indexOf('tag saved')).toBeGreaterThan(events.indexOf('log accepted'));
    expect(errors).toEqual([]);
  });

  test('every climb already tagged: no step at all', async ({ page }) => {
    const errors = watchErrors(page);
    await mockApi(page, { own: { [easy.id]: { terrain: null, hold: 'holds-jug', movement: null } } });
    const moment = await logClimbs(page, [easy.id]);
    await expect(moment.locator('[data-tick-tile="XP"]')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(tagStep(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('scout target: tags then Continue sends no vote', async ({ page }) => {
    const errors = watchErrors(page);
    const { puts, votes } = await mockApi(page, { scout: true });
    const moment = await logClimbs(page, [easy.id]);
    await expect(tagStep(page)).toContainText('Be one of the first 5 to scout');
    await chip(page, 'Crimp').click();
    await chip(page, 'Heel hook').click();
    await expect.poll(() => puts.at(-1)?.body).toEqual({ terrain: null, hold: 'holds-crimp', movement: 'movement-heel-hook' });
    await moment.getByRole('button', { name: 'Continue' }).click();
    await expect(moment).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(votes).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('scout target: grade and tags then Send scout sends one vote with the hold and movement', async ({ page }) => {
    const errors = watchErrors(page);
    const { votes } = await mockApi(page, { scout: true });
    const moment = await logClimbs(page, [easy.id]);
    const step = tagStep(page);
    await expect(step.getByRole('button', { name: 'Send scout' })).toBeDisabled();
    await step.getByRole('button', { name: 'Harder' }).click();
    await tagStep(page).getByRole('button', { name: '+ Terrain' }).click();
    await chip(page, 'Slab').click(); // terrain is saved as a tag but never voted
    await chip(page, 'Crimp').click();
    await chip(page, 'Heel hook').click();
    await step.getByRole('button', { name: 'Send scout' }).click();
    await expect(moment.locator('[data-scout-result]')).toHaveText('+15 XP scout');
    await expect(tagStep(page)).toHaveCount(0);
    expect(votes).toEqual([{ gradeOffset: 1, styles: ['holds-crimp', 'movement-heel-hook'] }]);
    expect(errors).toEqual([]);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`screenshots, ${theme}`, async ({ page }, info) => {
      const errors = watchErrors(page);
      await page.emulateMedia({ colorScheme: theme });
      await mockApi(page, { scout: true });
      const moment = await logClimbs(page, [easy.id, hard.id]);
      await chip(page, 'Crimp').click();
      await chip(page, 'Heel hook').click();
      await page.waitForTimeout(1500); // the slide-in and count-ups settle
      const dir = 'docs/screenshots/tag-step';
      await page.screenshot({ path: `${dir}/step-${theme}-${info.project.name}.png` });
      await tagStep(page).getByRole('button', { name: 'Skip' }).click();
      await page.screenshot({ path: `${dir}/next-${theme}-${info.project.name}.png` });
      await moment.getByRole('button', { name: 'Continue' }).click();
      await expect(moment).toHaveCount(0);
      await page.screenshot({ path: `${dir}/after-continue-${theme}-${info.project.name}.png` });
      expect(errors).toEqual([]);
    });
  }
});
