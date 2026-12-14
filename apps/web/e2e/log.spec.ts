import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Bounty, ClimbScoutDTO, GymClimb, GymPayload, LogRequest, LogResponse, LogTake } from '@vekt/shared';
import { layer } from './crew.fixture';
import { territoryState } from './areas.fixture';
import { waitForMapReady } from './ready';

// LOG end to end against a mocked API: geolocation granted, denied, and offline.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const SST = { latitude: 29.7712244, longitude: -95.3774621 };
const json = (r: Route, body: unknown, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** Signed-in, profile done, and a /api/log that marks sends without a position unverified. */
async function mockApi(page: Page, layers: unknown[] | (() => unknown[]) = []) {
  // The push ask is done, so no spec here depends on the browser's notification default (notifications.spec.ts covers the ask).
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  const posts: LogRequest[] = [];
  /** `offline` drops /api/log; `user` is who /api/me says is signed in; `status` forces an error answer. */
  const net = {
    offline: false,
    user: 'u1',
    status: 200,
    closed: false,
    /** Adds scouting state to the gym's climbs, by their order on the wall. */
    scout: null as null | ((c: GymClimb, i: number) => ClimbScoutDTO | undefined),
    /** Weekly bounties in the gym payload. */
    bounties: null as null | Bounty[],
    /** The Arch is a fresh set (a first ascent can still be open). */
    freshArch: false,
    /** Bounty rewards the /api/log answer carries, by request. */
    logBounties: null as null | ((req: LogRequest) => LogResponse['bounties']),
    /** Walls the /api/log answer says it took from a climber. */
    takes: null as null | LogTake[],
    /** The first /api/log answer takes only the first send; the rest are rate limited (a partly answered LOG). */
    partialFirst: false,
    /** The state answer carries a territory, so the Zones sheet exists. */
    territory: false,
    /** How long /api/log takes to answer, ms. */
    logDelayMs: 0,
    /** /api/me answers 401: nobody is signed in. */
    signedOut: false,
    /** The /api/me/weeks answer, from the ascent ids the log has been answered with so far; null leaves the request unanswered. */
    weeks: null as null | ((ascentIds: string[]) => unknown),
  };
  await page.route('**/api/gyms/sst', (r) => {
    if (!net.scout && !net.bounties && !net.freshArch) return r.fulfill({ contentType: 'application/json', body: fixture });
    const withExtras: GymPayload = {
      ...gym,
      walls: net.freshArch ? gym.walls.map((w) => (w.name === 'Arch' ? { ...w, setStatus: 'fresh' as const, freshProgress: 0, freshTarget: 5 } : w)) : gym.walls,
      climbs: net.scout ? gym.climbs.map((c, i) => ({ ...c, scout: net.scout!(c, i) })) : gym.climbs,
      ...(net.bounties ? { bounties: net.bounties } : {}),
    };
    return json(r, withExtras);
  });
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: typeof layers === 'function' ? layers() : layers, asOf: 1, ...(net.territory ? territoryState() : {}) }));
  await page.route('**/api/me?gym=*', (r) =>
    net.signedOut ? json(r, { error: 'unauthorized' }, 401) : json(r, {
      id: net.user,
      displayName: 'Moss Back',
      birthYear: 1990,
      profileComplete: true, termsAccepted: true,
      tier: { tier: 'BASE', provisional: true },
      kaya: { linked: false },
      crewId: null,
      grade: { consistent: null, hardest: null },
    }),
  );
  await page.route('**/api/me/weeks', (r) => {
    if (!net.weeks) return r.fallback();
    return json(r, net.weeks(posts.flatMap((p) => p.sends.map((s) => `a-${s.clientId}`))));
  });
  await page.route('**/api/log', async (r) => {
    if (net.logDelayMs) await new Promise((done) => setTimeout(done, net.logDelayMs));
    // Routed requests skip Playwright's offline emulation, so the mock drops them itself.
    if (net.offline) return r.abort('internetdisconnected');
    if (net.status !== 200) return json(r, { error: 'unauthorized' }, net.status);
    const req = r.request().postDataJSON() as LogRequest;
    posts.push(req);
    const limited = net.partialFirst && posts.length === 1 ? req.sends.slice(1) : [];
    const res: LogResponse = {
      accepted: req.sends.filter((s) => !limited.includes(s)).map((s) => {
        const counts = Boolean(s.geo) && !net.closed;
        return {
          clientId: s.clientId,
          ascentId: `a-${s.clientId}`,
          points: counts ? 100 : 0,
          kind: 'at' as const,
          countsForTerritory: counts,
          xp: 10, // paid whether or not the send counts for territory
          ...(counts ? {} : { reason: net.closed ? ('outside_hours' as const) : ('unverified' as const) }),
        };
      }),
      rejected: limited.map((s) => ({ clientId: s.clientId, reason: 'rate_limited' as const })),
      tier: { tier: 'BASE', provisional: true },
      ...(net.logBounties ? { bounties: net.logBounties(req) } : {}),
      ...(net.takes ? { takes: net.takes } : {}),
    };
    return json(r, res);
  });
  return { posts, net };
}

const scoutState = (over: Partial<ClimbScoutDTO> = {}): ClimbScoutDTO => ({
  scouts: 0,
  cap: 5,
  lockedAt: null,
  consensusGrade: null,
  consensusStyles: [],
  youScouted: false,
  canScout: false, // as the server says before your first send: the scout step must not depend on it
  ...over,
});

/** Opens the Arch sheet and marks its first two graded climbs. */
const loadedIn = waitForMapReady;

async function tapTwo(page: Page) {
  await loadedIn(page);
  const wall = gym.walls.find((w) => w.name === 'Arch')!;
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: wall.name });
  await expect(sheet).toBeVisible();
  const chips = sheet.locator('button[data-state]:not([aria-label*="ungraded"])');
  await chips.nth(0).click();
  await chips.nth(1).click();
  await expect(sheet.getByRole('button', { name: 'LOG 2' })).toBeEnabled();
  return sheet;
}

test.describe('the phone is at another gym', () => {
  test.use({ geolocation: { latitude: 29.785187, longitude: -95.5588956 }, permissions: ['geolocation'] });

  test('LOG asks once; Keep logs at the selected gym', async ({ page }) => {
    const { posts } = await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    const ask = sheet.locator('[data-wrong-gym]');
    await expect(ask).toContainText('You’re at Memorial City.');
    for (const name of ['Switch to Memorial City', 'Keep Silver Street']) {
      const box = await ask.getByRole('button', { name }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    expect(posts).toHaveLength(0);
    await ask.getByRole('button', { name: 'Keep Silver Street' }).click();
    await expect(sheet.locator('[data-log-result]')).toContainText('2 sent, saved');
    await expect(ask).toHaveCount(0);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.gym).toBe('sst');
  });

  test('Switch changes the gym and logs nothing at the wrong one', async ({ page }) => {
    const { posts } = await mockApi(page);
    await page.route('**/api/gyms/memorial**', (r) => json(r, { error: 'gym_not_found' }, 404));
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await sheet.getByRole('button', { name: 'Switch to Memorial City' }).click();
    await expect(sheet).toBeHidden();
    expect(posts).toHaveLength(0);
    expect(await page.evaluate(() => JSON.stringify(localStorage))).toContain('memorial');
  });
});

test.describe('geolocation granted at the gym', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('tap 2 chips, LOG → payoff plays, the sends sync and the banner clears', async ({ page }) => {
    const { posts } = await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();

    await expect(page.locator('[data-payoff]')).toBeVisible();
    await expect(sheet.locator('[data-log-result]')).toContainText('+20 XP');
    await expect(sheet.locator('[data-log-result]')).toContainText('2 sent, saved');
    await expect(page.locator('[data-queue-banner]')).toBeHidden();
    await expect(page.locator('[data-payoff]')).toHaveCount(0); // ≤ 900 ms, then gone
    expect(posts).toHaveLength(1);
    expect(posts[0]!.sends).toHaveLength(2);
    expect(posts[0]!.sends[0]!.geo).toMatchObject({ lat: SST.latitude, lng: SST.longitude });
    await expect(sheet.locator('[data-log-notice]')).toHaveCount(0);
  });

  test('a logged flash reads "Flashed" on its row, a send reads "Sent"', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.locator('button[data-state="sent"]').first().click(); // second tap on the first chip: a flash
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(sheet.locator('[data-climb-sent="flash"]')).toHaveText('Flashed');
    await expect(sheet.locator('[data-climb-sent="sent"]')).toHaveText('Sent');
  });
});

// The tick moment shows only what the server answered: points when sends count, the reason when none do,
// and no number at all while offline.
test.describe('the tick moment is honest about the outcome', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });
  const moment = (page: Page) => page.locator('[data-tick-moment]');

  test('all counting: XP and climbs from the server; one score name, so no Points tile', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).getByRole('heading')).toHaveText('Arch', { timeout: 6000 });
    await expect(moment(page).locator('[data-tick-tile="Points"]')).toHaveCount(0);
    await expect(moment(page).locator('[data-tick-tile="XP"]')).toContainText('+20');
    await expect(moment(page).locator('[data-tick-tile="Climbs"]')).toContainText('2');
    await expect(moment(page).locator('[data-tick-note]')).toHaveCount(0);
  });

  /** This week's Monday and the days of it so far, as YYYY-MM-DD. */
  const thisWeek = () => {
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const monday = new Date();
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const day = (n: number) => iso(new Date(monday.getTime() + n * 86_400_000));
    return { weekStart: day(0), days: [day(0), day(1), day(2)] };
  };
  /** A goal of 3 with 3 sessions, the newest holding `newest`; the other two hold ascents the log did not make. */
  const weeksBody = (newest: string[]) => {
    const { weekStart, days } = thisWeek();
    return {
      goal: 3,
      nextGoal: null,
      streak: 2,
      bestStreak: 2,
      weeks: [
        {
          weekStart,
          goal: 3,
          sessions: 3,
          met: true,
          sessionDays: [
            { day: days[0], gym: 'sst', ascentIds: ['old-1'] },
            { day: days[1], gym: 'sst', ascentIds: ['old-2'] },
            { day: days[2], gym: 'sst', ascentIds: newest },
          ],
          sends: 4,
          flashes: 0,
          hardest: null,
        },
      ],
    };
  };

  test('a log that meets the goal shows one Week goal row', async ({ page }) => {
    const { net } = await mockApi(page);
    net.weeks = (ids) => weeksBody(ids);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-goal]')).toHaveCount(1, { timeout: 6000 });
    await expect(moment(page).locator('[data-tick-goal]')).toContainText('3 of 3 sessions');
    await expect(moment(page).locator('[data-tick-goal]')).toContainText('2-week streak');
  });

  test('a week whose newest session is not this log shows no Week goal row', async ({ page }) => {
    const { net } = await mockApi(page);
    net.weeks = () => weeksBody(['not-this-log']);
    await page.goto('/');
    const sheet = await tapTwo(page);
    // The weeks query starts once the log is answered: wait for its answer, and a frame to render it, before asserting nothing shows.
    const weeksAnswered = page.waitForResponse('**/api/me/weeks');
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await weeksAnswered;
    await expect(moment(page).locator('[data-tick-tile="XP"]')).toContainText('+20', { timeout: 6000 });
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await expect(moment(page).locator('[data-tick-goal]')).toHaveCount(0);
  });

  test('an open wall: "Held · first send here" over the wall, and as status and detail in the head', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(page.locator('[data-payoff-line]')).toHaveText('Held · first send here');
    await expect(moment(page).locator('[data-tick-take] [data-tick-status-word]')).toHaveText('Held', { timeout: 6000 });
    await expect(moment(page).locator('[data-tick-take] [data-tick-detail]')).toHaveText('first send here');
  });

  test('short of the holder: the gap in sends, "Behind / 2 sends to take it"', async ({ page }) => {
    const ana = { userId: 'ana', displayName: 'Ana' };
    await mockApi(page, [layer('Arch', 'Ana', { standings: [{ ...ana, live: 300 }, { userId: 'u1', displayName: 'Moss Back', live: 0 }] })]);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-take] [data-tick-status-word]')).toHaveText('Behind', { timeout: 6000 });
    await expect(moment(page).locator('[data-tick-take] [data-tick-detail]')).toHaveText('2 sends to take it');
  });

  test('outside hours: the take line is dropped once the server says it did not count', async ({ page }) => {
    const { net } = await mockApi(page);
    net.closed = true;
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-note]')).toBeVisible({ timeout: 6000 });
    await expect(moment(page).locator('[data-tick-take]')).toHaveCount(0);
  });

  test('outside hours: the map payoff drops its take line once the answer says it did not count', async ({ page }) => {
    const { net } = await mockApi(page);
    net.closed = true;
    net.logDelayMs = 250;
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(page.locator('[data-payoff-line]')).toHaveText('Held · first send here'); // predicted while the answer is pending
    // Some moment while the payoff is still up has no line.
    await page.waitForFunction(() => document.querySelector('[data-payoff]') && !document.querySelector('[data-payoff-line]'), null, { timeout: 1500 });
  });

  test('queued offline: no take line', async ({ page, context }) => {
    const { net } = await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await context.setOffline(true);
    net.offline = true;
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-status="queued"]')).toBeVisible({ timeout: 6000 });
    await expect(moment(page).locator('[data-tick-take]')).toHaveCount(0);
  });

  test('outside hours: no points, the XP it paid, the reason, still celebrates the log', async ({ page }) => {
    const { net } = await mockApi(page);
    net.closed = true;
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).getByRole('heading')).toHaveText('Arch', { timeout: 6000 });
    await expect(moment(page).locator('[data-tick-tile="Climbs"]')).toContainText('2');
    await expect(moment(page).locator('[data-tick-status-word]')).toHaveText('Saved');
    await expect(moment(page).locator('[data-tick-note]')).toHaveText('Walls need a same-day check-in');
    await expect(moment(page).locator('[data-tick-tile="Points"]')).toHaveCount(0);
    // XP is paid per new climb whether or not it took territory.
    await expect(moment(page).locator('[data-tick-tile="XP"]')).toContainText('+20');
  });

  test('offline: saved, counts once synced, no points number', async ({ page, context }) => {
    const { net } = await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await context.setOffline(true);
    net.offline = true;
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-status="queued"]')).toHaveText('Saved, counts once synced.', { timeout: 6000 });
    await expect(moment(page).locator('[data-tick-tile="Climbs"]')).toContainText('2');
    await expect(moment(page).locator('[data-tick-tile="Points"]')).toHaveCount(0);
    await expect(moment(page).locator('[data-tick-tile="XP"]')).toHaveCount(0);
    await expect(moment(page)).not.toContainText('+');
  });
});

test.describe('scout and lock', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });
  const moment = (page: Page) => page.locator('[data-tick-moment]');

  test('a counting send offers the scout step: Harder + one style posts and pays +15 XP', async ({ page }) => {
    const { net } = await mockApi(page);
    net.scout = () => scoutState({ scouts: 1 });
    const votes: unknown[] = [];
    await page.route('**/api/climbs/*/scout', (r) => {
      votes.push(r.request().postDataJSON());
      return json(r, { scoutNo: 2, scoutsSoFar: 2, locked: false, xp: 15 });
    });
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    const step = moment(page).locator('[data-scout-step]');
    await expect(step).toBeVisible({ timeout: 6000 });
    await expect(step).toContainText('Be one of the first 5 to scout');
    await step.getByRole('button', { name: 'Harder' }).click();
    await expect(step.getByRole('button', { name: 'Harder' })).toHaveAttribute('aria-pressed', 'true');
    await step.getByRole('button', { name: 'Crimp' }).click();
    await step.getByRole('button', { name: 'Send scout' }).click();
    await expect(moment(page).locator('[data-scout-result]')).toHaveText('+15 XP scout');
    expect(votes).toEqual([{ gradeOffset: 1, styles: ['holds-crimp'] }]);
  });

  test('on a 375×667 phone Continue stays on screen and the scout step is reached by scrolling the sheet above it', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const { net } = await mockApi(page);
    net.scout = () => scoutState({ scouts: 1 });
    await page.route('**/api/climbs/*/scout', (r) => json(r, { scoutNo: 2, scoutsSoFar: 2, locked: false, xp: 15 }));
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-scout-step]')).toBeVisible({ timeout: 6000 });
    await page.waitForTimeout(1500); // the sheet slides in and count-ups settle before the layout reads below
    const box = async (name: string) => (await moment(page).getByRole('button', { name }).boundingBox())!;
    // The sheet stops at the wall sheet's height so the wall stays in view (owner, 2026-12-13); its rows scroll.
    const sheetTop = (await moment(page).boundingBox())!.y;
    expect(sheetTop).toBeGreaterThan(667 * 0.25);
    const cont = await box('Continue');
    expect(cont.y + cont.height).toBeLessThanOrEqual(667);
    // The scout step is taller than what shows at this size, so each control is reached by scrolling the sheet.
    for (const name of ['Harder', 'Send scout']) {
      await moment(page).getByRole('button', { name }).scrollIntoViewIfNeeded();
      const b = await box(name);
      expect(b.y).toBeGreaterThanOrEqual(sheetTop);
      expect(Math.floor(b.y + b.height)).toBeLessThanOrEqual(cont.y);
    }
  });

  test('outside hours: no scout step', async ({ page }) => {
    const { net } = await mockApi(page);
    net.scout = () => scoutState();
    net.closed = true;
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-note]')).toBeVisible({ timeout: 6000 });
    await expect(moment(page).locator('[data-scout-step]')).toHaveCount(0);
  });

  test('the wall sheet shows the scout count, and locked results', async ({ page }) => {
    const { net } = await mockApi(page);
    // The Arch's BASE rows are V0, V1 and V2: one open, one confirmed, one that climbers moved.
    net.scout = (c) =>
      c.gradeNumeric === 2
        ? scoutState({ scouts: 1 })
        : c.gradeNumeric === 1
          ? scoutState({ scouts: 5, lockedAt: 1, consensusGrade: 3, consensusStyles: ['holds-crimp', 'terrain-slab'], canScout: false })
          : scoutState({ scouts: 5, lockedAt: 1, consensusGrade: 0, canScout: false });
    await page.goto('/');
    await loadedIn(page);
    const wall = gym.walls.find((w) => w.name === 'Arch')!;
    await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: wall.name });
    await expect(sheet.locator('[data-climb-scout]', { hasText: 'Scout: 1 of 5' }).first()).toBeVisible();
    await expect(sheet.locator('[data-climb-scout]', { hasText: 'Climbers say V3 (set V1) · Crimp, Slab' })).toHaveCount(1);
    await expect(sheet.locator('[data-climb-scout]', { hasText: 'Confirmed V0' }).first()).toBeVisible();
  });
});

test('no location on the tick moment: the XP still shows, and the note says how to count next time', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  const sheet = await tapTwo(page);
  await sheet.getByRole('button', { name: 'LOG 2' }).click();
  await expect(page.locator('[data-tick-moment]').locator('[data-tick-tile="XP"]')).toContainText('+20', { timeout: 6000 });
  await expect(page.locator('[data-tick-moment]').locator('[data-tick-tile="Points"]')).toHaveCount(0);
  await expect(page.locator('[data-tick-moment]').locator('[data-tick-note]')).toHaveText('Walls need a same-day check-in');
});

test('+ Try with no signal waits on the phone, keeps its count through a reload, and saves once back online', async ({ page }, testInfo) => {
  await mockApi(page);
  // A server that counts tries; dropped while offline, as the /api/log mock does.
  const tries = new Map<string, number>();
  const posts: { climbId: string; delta: number; at?: number }[] = [];
  let offline = true;
  await page.route('**/api/climbs/*/tries', (r) => {
    if (offline) return r.abort('internetdisconnected');
    const climbId = r.request().url().split('/').at(-2)!;
    const body = r.request().postDataJSON() as { delta: number; at?: number };
    posts.push({ climbId, ...body });
    tries.set(climbId, Math.max(0, (tries.get(climbId) ?? 0) + body.delta));
    return json(r, { tries: tries.get(climbId) });
  });
  await page.route('**/api/me/climbs?*', (r) =>
    json(r, { climbs: Object.fromEntries([...tries].map(([id, n]) => [id, { tries: n, project: false }])) }),
  );
  const openArch = async () => {
    await loadedIn(page);
    const wall = gym.walls.find((w) => w.name === 'Arch')!;
    await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: wall.name });
    await sheet.locator('[data-climb-row]').first().click();
    return sheet;
  };
  await page.goto('/');
  let sheet = await openArch();
  const tapped = Date.now();
  await sheet.locator('[data-try]').click();
  await sheet.locator('[data-try]').click();
  await expect(sheet.locator('[data-tries]')).toHaveText('2 tries');
  expect(posts).toHaveLength(0);

  await page.reload();
  sheet = await openArch();
  await expect(sheet.locator('[data-tries]')).toHaveText('2 tries');

  offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => posts.length).toBe(2);
  expect(posts.map((p) => p.delta)).toEqual([1, 1]);
  for (const p of posts) expect(p.at).toBeGreaterThanOrEqual(tapped);
  await expect(sheet.locator('[data-tries]')).toHaveText('2 tries');
  await page.reload();
  sheet = await openArch();
  await expect(sheet.locator('[data-tries]')).toHaveText('2 tries');
  expect(posts).toHaveLength(2);
  await page.screenshot({ path: testInfo.outputPath('offline-tries-saved.png') });
});

test('marks made signed out come back on their wall after signing in', async ({ page }) => {
  const { net } = await mockApi(page);
  net.signedOut = true;
  await page.goto('/');
  await loadedIn(page);
  const wall = gym.walls.find((w) => w.name === 'Arch')!;
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: wall.name });
  const chips = sheet.locator('button[data-state]:not([aria-label*="ungraded"])');
  await chips.nth(0).click();
  await chips.nth(1).click();
  await expect(sheet).toContainText('Your marks wait here while you sign in.');
  await expect(sheet.getByRole('link', { name: 'Sign in to log' })).toBeVisible();

  // Back from sign-in: the map reopens the Arch with both marks, ready to log.
  net.signedOut = false;
  await page.goto('/');
  await expect(sheet).toBeVisible({ timeout: 10_000 });
  await expect(sheet.getByRole('button', { name: 'LOG 2' })).toBeEnabled();

  // Once back, they are not kept again: the next visit opens the map whole.
  await page.goto('/');
  await loadedIn(page);
  await expect(sheet).toHaveCount(0);
});

test('an unverified log\'s notice sits above the climb rows, in the list', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await mockApi(page);
  await page.goto('/');
  const sheet = await tapTwo(page);
  await sheet.getByRole('button', { name: 'LOG 2' }).click();
  const notice = sheet.locator('[data-log-notice]');
  await expect(notice).toBeVisible();
  const row = sheet.locator('[data-climb-row]').first();
  const [n, r] = [await notice.boundingBox(), await row.boundingBox()];
  expect(n!.y).toBeLessThan(r!.y);
  const sameScroller = await notice.evaluate((el, rowEl) => {
    const scroller = (e: Element) => { for (let p = e.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p; return null; };
    return scroller(el) !== null && scroller(el) === scroller(rowEl as Element);
  }, await row.elementHandle());
  expect(sameScroller).toBe(true);
});

test('an unverified notice is brought into view when the list was scrolled down', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 600 });
  await mockApi(page);
  await page.goto('/');
  const sheet = await tapTwo(page);
  const scrolled = await sheet.locator('[data-climbs="mine"]').evaluate((ul) => {
    for (let p = ul.parentElement; p; p = p.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) { p.scrollTop = p.scrollHeight; return p.scrollTop; }
    }
    return -1;
  });
  expect(scrolled).toBeGreaterThan(0);
  await sheet.getByRole('button', { name: 'LOG 2' }).click();
  await expect(sheet.locator('[data-log-notice]')).toBeInViewport();
});

test('geolocation denied: an unverified notice, and no crash', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (e) => errors.push(e));
  const { posts } = await mockApi(page);
  await page.goto('/');
  const sheet = await tapTwo(page);
  await sheet.getByRole('button', { name: 'LOG 2' }).click();

  await expect(page.locator('[data-payoff]')).toBeVisible();
  await expect(sheet.locator('[data-log-notice]')).toContainText('Unverified location');
  await expect(sheet.locator('[data-log-notice]')).toContainText('no territory');
  await expect(sheet.locator('[data-log-notice]')).toContainText('allow location for VEKT');
  // No territory, so no "+0": the bar shows the XP the server still paid.
  await expect(sheet.locator('[data-log-result]')).toContainText('+20 XP');
  await expect(sheet.locator('[data-log-result]')).toContainText('2 sent, saved');
  await expect(sheet.locator('[data-log-result]')).not.toContainText('+0');
  expect(posts[0]!.sends.every((s) => s.geo === null)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('offline', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('LOG still plays the payoff; 2 sends wait, then sync once back online', async ({ page, context }) => {
    const { posts, net } = await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await context.setOffline(true);
    net.offline = true;
    await sheet.getByRole('button', { name: 'LOG 2' }).click();

    await expect(page.locator('[data-payoff]')).toBeVisible();
    await expect(page.locator('[data-queue-banner]')).toHaveText('2 sends waiting to sync');
    await expect(sheet.locator('[data-log-result]')).toContainText('queued');
    expect(posts).toHaveLength(0);

    net.offline = false;
    await context.setOffline(false);
    await expect(page.locator('[data-queue-banner]')).toBeHidden();
    expect(posts).toHaveLength(1);
    expect(posts[0]!.sends).toHaveLength(2);
  });
});

test('reduced motion: the payoff is a fade of the line, the wall does not move', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockApi(page);
  await page.goto('/');
  const sheet = await tapTwo(page);
  await sheet.getByRole('button', { name: 'LOG 2' }).click();
  const payoff = page.locator('[data-payoff]');
  await expect(payoff).toBeVisible();
  // No points number over the wall. The predicted line may already be gone: this log has no position, so the server says it did not count.
  expect((await payoff.textContent().catch(() => '')) ?? '').not.toMatch(/\+\d/);
  expect(await payoff.locator('svg').count()).toBe(0);
});

test.describe('the app closes while the position is still coming', () => {
  test('the sends were already saved: after a reload they sync without a position', async ({ page }) => {
    // A permission prompt nobody answers: getCurrentPosition never calls back.
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = () => {};
    });
    const { posts } = await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(page.locator('[data-payoff]')).toBeVisible();
    await expect(page.locator('[data-queue-banner]')).toHaveText('2 sends waiting to sync');
    expect(posts).toHaveLength(0);

    await page.reload(); // the app "closes" mid-wait
    await expect(page.locator('[data-queue-banner]')).toHaveText('2 sends waiting to sync');
    // After the ~5 s wait for a position, they post without one.
    await expect(page.locator('[data-queue-banner]')).toBeHidden({ timeout: 15_000 });
    expect(posts).toHaveLength(1);
    expect(posts[0]!.sends.map((s) => s.geo)).toEqual([null, null]);
  });
});

test.describe('one device, two players', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test("another player's queued sends are held, never posted, and can be discarded", async ({ page }) => {
    const { posts, net } = await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    net.offline = true; // /api/log unreachable, so u1's sends stay queued
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(page.locator('[data-queue-banner]')).toHaveText('2 sends waiting to sync');

    net.user = 'u2'; // someone else signs in on this phone
    await page.reload();
    net.offline = false;
    const others = page.locator('[data-queue-others]');
    await expect(others).toContainText('2 sends from another player on this device');
    await expect(page.locator('[data-queue-banner]')).toHaveCount(0);
    await page.waitForTimeout(1500);
    expect(posts).toHaveLength(0);
    await others.getByRole('button', { name: 'Discard' }).click();
    await expect(others).toHaveCount(0);
    expect(posts).toHaveLength(0);
  });
});

test.describe('the session expired', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('a 401 keeps the sends queued and asks to sign in', async ({ page }) => {
    const { net } = await mockApi(page);
    net.status = 401;
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    const banner = page.locator('[data-queue-banner]');
    await expect(banner).toContainText('2 sends waiting to sync');
    await expect(banner.getByRole('link', { name: 'Sign in to sync' })).toBeVisible();
    await expect(sheet.locator('[data-log-result]')).toContainText('queued');
  });
});

// The log reaction: a rival holds the Arch with far more than two sends, so nothing flips and nothing stays on the wall.
const arch = gym.walls.find((w) => w.name === 'Arch')!;
const heldByRival = [
  {
    key: arch.id,
    unit: arch.id,
    unitKind: 'wall',
    holder: { userId: 'rival', displayName: 'Ana' },
    heldPct: 0.9,
    contested: false,
    fading: false,
    standings: [{ userId: 'rival', displayName: 'Ana', live: 100_000 }],
  },
];
/** The map's walls without the persistent bands (the one thing a log adds that a reload doesn't show). */
const mapMarkup = (page: Page) =>
  page.evaluate(() => {
    const walls = document.querySelector('[data-layer="base"] [data-walls]')!.cloneNode(true) as Element;
        // Attribute order depends on when the layers arrived, not on what is drawn.
    for (const e of walls.querySelectorAll('*')) {
      const attrs = [...e.attributes].map((x) => [x.name, x.value] as const).sort(([m], [n]) => m.localeCompare(n));
      for (const [n] of attrs) e.removeAttribute(n);
      for (const [n, v] of attrs) e.setAttribute(n, v);
    }
    return walls.outerHTML;
  });

test.describe('the log reaction', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });

  test('log reaction ends in the same render as a fresh load', async ({ page }) => {
    await mockApi(page, heldByRival);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(page.locator('[data-wave]').first()).toBeAttached(); // the reaction has started (plain walls: no face band any more)
    await expect(page.locator('[data-wave]')).toHaveCount(0, { timeout: 6000 }); // the reaction has ended
    await page.locator('[data-tick-moment]').getByRole('button', { name: 'Continue' }).click(); // then the celebration
    await sheet.getByRole('button', { name: 'Close wall' }).click(); // the sheet's wash is selection, not the reaction
    await expect(page.locator('[data-layer="base"] [data-emphasis]')).toHaveCount(0); // selection wash gone
    await settledView(page); // the camera's ease back inside has landed: a frame in flight draws at a rounded angle
    const after = await mapMarkup(page);
    // the wall's own copy carries a band, the layers it moved are back at rest
    expect(await page.locator('[data-react] [data-flood], [data-react] [data-wall-id] [data-flood]').count()).toBe(0);
    await page.reload();
    await page.locator('[data-layer="base"] [data-wall-id]').first().waitFor();
    await loadedIn(page);
    const fresh = await mapMarkup(page);
    const at = [...after].findIndex((c, i) => c !== fresh[i]);
    expect(at < 0 && after.length === fresh.length ? 'same' : `differs at ${at}: ${after.slice(Math.max(0, at - 120), at + 120)} <> ${fresh.slice(Math.max(0, at - 120), at + 120)}`).toBe('same');
  });

  test('two quick logs do not leave a wall offset', async ({ page }) => {
    await mockApi(page, heldByRival);
    await page.goto('/');
    const sheet = await tapTwo(page);
    const log = sheet.getByRole('button', { name: /^log/i });
    await log.click();
    // a second send marked and logged while the first reaction is still playing
    const rows = sheet.locator('button[data-state="idle"]');
    await rows.first().click();
    await page.waitForTimeout(150);
    await log.click();
    await expect(page.locator('[data-wave]').first()).toBeAttached(); // the second reaction has started
    await expect(page.locator('[data-wave]')).toHaveCount(0, { timeout: 6000 });
    const offsets = await page.evaluate(() => {
      const moved = (e: Element) => e.getAttribute('transform') || e.getAttribute('data-svg-origin') || '';
      const react = [...document.querySelectorAll('[data-react]')].map(moved);
      const walls = [...document.querySelectorAll('[data-layer="base"] [data-walls] > [data-wall-id]')].map(moved);
      const waves = document.querySelectorAll('[data-wave]').length;
      return { react, walls, waves };
    });
    expect(offsets.react.every((t) => t === '')).toBe(true);
    expect(offsets.walls.every((t) => t === '')).toBe(true);
    expect(offsets.waves).toBe(0);
  });

  test('the server answers: the sheet sentence shows the new truth and the predicted flood is gone', async ({ page }) => {
    let logged = false;
    const youHold = [{ ...heldByRival[0]!, holder: { userId: 'u1', displayName: 'Moss Back' }, standings: [{ userId: 'u1', displayName: 'Moss Back', live: 200 }] }];
    await mockApi(page, () => (logged ? youHold : [{ ...heldByRival[0]!, standings: [{ userId: 'rival', displayName: 'Ana', live: 150 }] }]));
    await page.goto('/');
    const sheet = await tapTwo(page);
    await expect(sheet.locator('[data-race]')).toContainText('Ana holds the Arch with 150');
    logged = true;
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(sheet.locator('[data-race]')).toContainText('You hold the Arch with 200');
    await expect(page.locator('[data-flood]')).toHaveCount(0, { timeout: 6000 }); // settled by the answer, before the 8 s fallback
  });

  test('a send the rival still outranks leaves no flood, and reduced motion prints the band without a wave', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockApi(page, heldByRival);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    // Reduced motion draws no wave: the tick moment is the first thing that shows the log landed.
    await expect(page.locator('[data-tick-moment]')).toBeVisible();
    await expect(page.locator('[data-wave]')).toHaveCount(0);
    // Only then: no flood, and none arrives late.
    for (let i = 0; i < 5; i++) {
      await expect(page.locator('[data-flood]')).toHaveCount(0);
      await page.waitForTimeout(100);
    }
  });
});

// ----- final review fixes -----

const drawn = (page: Page) => page.locator('[data-layer="base"] > g').getAttribute('transform');
/** The drawn view once it has stopped moving. */
async function settledView(page: Page) {
  let last = '';
  let same = 0;
  for (let i = 0; i < 40; i++) {
    const now = (await drawn(page)) ?? '';
    same = now === last ? same + 1 : 0;
    // Three equal readings in a row (450 ms): one stalled frame can make two match mid-move.
    if (same >= 2 && !(await page.locator('[data-stage]').first().evaluate((el) => (el as HTMLElement).style.transform))) return now;
    last = now;
    await page.waitForTimeout(150);
  }
  return last;
}
const scaleOf = (t: string) => Number(/scale\(([\d.]+)\)/.exec(t)![1]);
const translateOf = (t: string) => /translate\(([-\d.]+) ([-\d.]+)\)/.exec(t)!.slice(1).map(Number) as [number, number];

// @perf: it times a second LOG into the first one's camera ride, so it runs alone, after the rest (playwright.config.ts).
test('two logs in quick succession leave the camera at its rest zoom @perf', async ({ page }) => {
  await mockApi(page, heldByRival);
  await page.goto('/');
  const sheet = await tapTwo(page);
  const rest = await settledView(page);
  await sheet.getByRole('button', { name: 'LOG 2' }).click();
  const chips = sheet.locator('button[data-state]:not([aria-label*="ungraded"])');
  await chips.nth(0).click(); // the two logged climbs have left the list
  await chips.nth(1).click();
  await sheet.getByRole('button', { name: 'LOG 2' }).click(); // inside the first reaction's camera ride
  await expect(page.locator('[data-wave]')).toHaveCount(0, { timeout: 6000 });
  const after = await settledView(page);
  expect(scaleOf(after)).toBeCloseTo(scaleOf(rest), 3);
  const [x0, y0] = translateOf(rest);
  const [x1, y1] = translateOf(after);
  expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThan(1);
});

test('a log during the wall glide still ends framed on the wall', async ({ page }) => {
  await mockApi(page, heldByRival);
  const arch = gym.walls.find((w) => w.name === 'Arch')!;
  const open = async () => {
    await page.goto('/');
    await loadedIn(page);
    await page.locator(`[data-layer="base"] [data-wall-id="${arch.id}"]`).focus();
    await page.keyboard.press('Enter');
  };
  // The framing the glide ends at when nothing interrupts it.
  await open();
  await expect(page.getByRole('dialog', { name: arch.name })).toBeVisible();
  await page.waitForTimeout(800);
  const framed = await settledView(page);

  // The same, but marking two sends and logging in the same task the sheet appears in, 0.5 s glide barely begun.
  await open();
  await page.evaluate(async () => {
    while (!document.querySelector('[role="dialog"] footer button')) await new Promise((r) => requestAnimationFrame(r));
    const sheet = document.querySelector('[role="dialog"]')!;
    const chips = sheet.querySelectorAll<HTMLButtonElement>('button[data-state]:not([aria-label*="ungraded"])');
    chips[0]!.click();
    chips[1]!.click();
    const log = sheet.querySelector<HTMLButtonElement>('footer button')!;
    for (let i = 0; i < 20 && log.disabled; i++) await new Promise((r) => requestAnimationFrame(r));
    log.click();
  });
  await expect(page.locator('[data-wave]').first()).toBeAttached();
  await expect(page.locator('[data-wave]')).toHaveCount(0, { timeout: 6000 });
  const after = await settledView(page);
  expect(scaleOf(after)).toBeCloseTo(scaleOf(framed), 3);
  const [x0, y0] = translateOf(framed);
  const [x1, y1] = translateOf(after);
  expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThan(1);
});

// Territory bounties on the phone. Mocked gym payload and log answers; the viewer is a BASE climber.
// (These live here, not in map.spec.ts, because this file owns the log mocks.)
test.describe('bounties', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });
  const moment = (page: Page) => page.locator('[data-tick-moment]');
  const arch = gym.walls.find((w) => w.name === 'Arch')!;
  const portside = gym.walls.find((w) => w.name === 'Portside')!;
  const baseClimbs = gym.climbs.filter((c) => c.wallId === arch.id && c.gradeNumeric !== null && c.gradeNumeric <= 2);
  const target = baseClimbs[0]!;
  const bounty = (over: Partial<Bounty>): Bounty => ({
    id: 'sst:2026-11-23:BASE:c1',
    tier: 'BASE',
    kind: 'climb',
    wallId: arch.id,
    climbId: target.id,
    sealed: false,
    rewardXp: 50,
    shareXp: 10,
    fullTaken: false,
    youClaimed: null,
    ...over,
  });
  const answers = (kind: 'full' | 'share', xp: number, sealed = false) => (req: LogRequest) =>
    req.sends.filter((s) => s.climbId === target.id).map((s) => ({ bountyId: 'sst:2026-11-23:BASE:c1', clientId: s.clientId, kind, xp, sealed }));

  test('markers and lists show your tier only; sealed shows no number', async ({ page }) => {
    const { net } = await mockApi(page);
    net.bounties = [
      bounty({ id: 'sst:2026-11-23:BASE:h1', kind: 'hold', climbId: null, rewardXp: 40 }),
      bounty({ id: 'sst:2026-11-23:BASE:c1', sealed: true, rewardXp: null }),
      bounty({ id: 'sst:2026-11-23:CORE:c1', tier: 'CORE', wallId: portside.id, climbId: 'x', rewardXp: 50 }),
    ];
    net.territory = true;
    await page.goto('/?view=individual');
    await loadedIn(page);
    await expect(page.locator('[data-bounty-marker]')).toHaveCount(1);
    await expect(page.locator(`[data-bounty-marker="${arch.id}"]`)).toHaveAttribute('data-bounty-kinds', 'hold climb');
    await expect(page.locator(`[data-bounty-marker="${portside.id}"]`)).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath('bounty-marker.png') });
    const pin = (await page.locator(`[data-bounty-marker="${arch.id}"] rect`).boundingBox())!;
    const around = { x: pin.x - 60, y: pin.y - 60, width: pin.width + 120, height: pin.height + 120 };
    await page.screenshot({ path: `docs/screenshots/map-polish/bounty-pin-${test.info().project.name}.png`, clip: around });

    // Zones sheet: a Bounties row with this tier's two, and the sealed one shows no number.
    await page.locator('[data-open-zones]').click();
    await page.locator('[data-bounties-row]').click();
    await expect(page.locator('[data-bounties-row]')).toContainText('2 this week');
    await expect(page.locator('[data-bounty-row]')).toHaveCount(2);
    await expect(page.locator('[data-bounty-flag]')).toHaveText('Sealed');
    await expect(page.locator('[data-bounties-list]')).toContainText("Hold this at Wednesday's close: +40");
    await page.locator('[data-bounty-row]').first().click();

    // Wall sheet: the hold line and the climb row's flag.
    const sheet = page.getByRole('dialog', { name: arch.name });
    await expect(sheet.locator('[data-bounty-hold]')).toHaveText("Hold this at Wednesday's close: +40");
    await expect(sheet.locator(`[data-climb="${target.id}"] [data-climb-bounty]`)).toHaveText('Sealed');
    expect(await sheet.innerText()).not.toMatch(/Bounty \+/);
    await page.screenshot({ path: test.info().outputPath('bounty-sheet.png') });
  });

  test('an open climb bounty reads "Bounty +50" on its row', async ({ page }) => {
    const { net } = await mockApi(page);
    net.bounties = [bounty({})];
    await page.goto('/');
    await loadedIn(page);
    await page.locator(`[data-layer="base"] [data-wall-id="${arch.id}"]`).focus();
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: arch.name });
    await expect(sheet.locator(`[data-climb="${target.id}"] [data-climb-bounty]`)).toHaveText('Bounty +50');
    await expect(sheet.locator('[data-bounty-hold]')).toHaveCount(0);
  });

  test('log a bounty climb: a Bounty row, Pending with no number, then the answer plays "Bounty +50"', async ({ page }) => {
    const { net } = await mockApi(page);
    net.bounties = [bounty({})];
    net.logBounties = answers('full', 50);
    net.logDelayMs = 3000; // the tick moment opens after the payoff, so the answer must come later than that
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    const beat = moment(page).locator('[data-tick-bounty="climb"]');
    await expect(beat).toHaveText('BountyPending', { timeout: 6000 });
    expect(await moment(page).innerText()).not.toMatch(/\+\d/);
    await expect(moment(page).locator('[data-tick-bounty="full"]')).toHaveText('Bounty+50', { timeout: 6000 });
    await expect(beat).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath('bounty-beat.png') });
  });

  test('a sealed reward counts up to its number after the answer, never before', async ({ page }) => {
    const { net } = await mockApi(page);
    net.bounties = [bounty({ sealed: true, rewardXp: null })];
    net.logBounties = answers('full', 100, true);
    net.logDelayMs = 3000; // the tick moment opens after the payoff, so the answer must come later than that
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-bounty="climb"]')).toBeVisible({ timeout: 6000 });
    expect(await moment(page).innerText()).not.toMatch(/100/);
    const line = moment(page).locator('[data-tick-bounty="full"]');
    await expect(line).toHaveAttribute('data-sealed', '', { timeout: 6000 });
    await expect(line).toHaveText('Bounty+100', { timeout: 6000 });
  });

  test('claiming a sealed bounty refreshes the gym: its row stops saying "Sealed" without a reload', async ({ page }) => {
    const { net } = await mockApi(page);
    net.bounties = [bounty({ sealed: true, rewardXp: null })];
    // The server's answer also changes what the next gym payload says.
    net.logBounties = (req) => {
      net.bounties = [bounty({ sealed: true, rewardXp: 100, fullTaken: true, youClaimed: 'full' })];
      return answers('full', 100, true)(req);
    };
    await page.goto('/');
    const sheet = await tapTwo(page);
    await expect(sheet.locator(`[data-climb="${target.id}"] [data-climb-bounty]`)).toHaveText('Sealed');
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-bounty="full"]')).toHaveText('Bounty+100', { timeout: 6000 });
    await moment(page).getByRole('button', { name: 'Continue' }).click();
    await page.locator(`[data-layer="base"] [data-wall-id="${arch.id}"]`).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: arch.name }).locator(`[data-climb="${target.id}"] [data-climb-bounty]`)).toHaveText('Bounty +100');
  });

  test('a late sender gets a "Bounty share +10" row', async ({ page }) => {
    const { net } = await mockApi(page);
    net.bounties = [bounty({ fullTaken: true })];
    net.logBounties = answers('share', 10);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-bounty="share"]')).toHaveText('Bounty share+10', { timeout: 6000 });
  });

  test('the answer after Continue arrives as a toast with the same line', async ({ page }) => {
    const { net } = await mockApi(page);
    net.bounties = [bounty({})];
    net.logBounties = answers('full', 50);
    net.logDelayMs = 5000;
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-bounty="climb"]')).toBeVisible({ timeout: 6000 });
    await moment(page).getByRole('button', { name: 'Continue' }).click();
    await expect(moment(page)).toHaveCount(0);
    await expect(page.locator('[data-bounty-toast]')).toHaveText('Bounty! +50', { timeout: 10_000 });
  });

  test('logged offline: a Bounty / Pending row, then back online the flush pays out as a toast, once', async ({ page, context }) => {
    const { net, posts } = await mockApi(page);
    net.bounties = [bounty({})];
    net.logBounties = answers('full', 50);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await context.setOffline(true);
    net.offline = true;
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-bounty="climb"]')).toHaveText('BountyPending', { timeout: 6000 });
    await moment(page).getByRole('button', { name: 'Continue' }).click();
    await expect(page.locator('[data-bounty-toast]')).toHaveCount(0);
    await context.setOffline(false);
    net.offline = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    const toast = page.locator('[data-bounty-toast]');
    await expect(toast).toHaveText('Bounty! +50', { timeout: 8000 });
    expect(posts).toHaveLength(1);
    await expect(toast).toHaveCount(0, { timeout: 8000 }); // it goes away and does not come back
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(1000);
    await expect(toast).toHaveCount(0);
  });

  test('a partly answered LOG (second send rate limited): the bounty won in that flush still toasts, once', async ({ page }) => {
    const { net, posts } = await mockApi(page);
    net.bounties = [bounty({})];
    net.logBounties = answers('full', 50);
    net.partialFirst = true;
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    const toast = page.locator('[data-bounty-toast]');
    await expect(toast).toHaveText('Bounty! +50', { timeout: 10_000 });
    await expect.poll(() => posts.length).toBe(2); // the limited send retried
    await expect(toast).toHaveCount(0, { timeout: 8000 });
    await page.waitForTimeout(1500);
    await expect(toast).toHaveCount(0);
  });

  test('long row labels (First ascent, Bounty share, Terranova) fit at phone width, unclipped', async ({ page }) => {
    test.skip(page.viewportSize()!.width > 500, 'phone width only');
    await page.emulateMedia({ colorScheme: 'light' });
    const { net } = await mockApi(page);
    net.freshArch = true;
    net.scout = () => scoutState({ scouts: 0 });
    net.bounties = [bounty({ fullTaken: true })];
    net.logBounties = answers('share', 10);
    const row = (rank: number, userId: string, displayName: string, veks: number) => ({ rank, userId, displayName, grade: { consistent: null, hardest: null }, sends: 1, veks, result: null });
    const floors = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Spectre', 'Jade', 'Terranova', 'Alphane'];
    await page.route('**/api/gyms/sst/league*', (r) =>
      json(r, { gym: 'sst', week: 'this', floor: 7, floors, up: 1, down: 1, endsAt: Date.now() + 86_400_000, rows: [row(1, 'a', 'Ana', 140), row(2, 'u1', 'Moss Back', 70)], me: { floor: 7, maxFloor: 7, rank: 2 }, lastResult: null }),
    );
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-fa]')).toBeVisible({ timeout: 6000 });
    await expect(moment(page).locator('[data-tick-bounty="share"]')).toBeVisible();
    await expect(moment(page).locator('[data-tick-division]')).toBeVisible();
    await page.waitForTimeout(1500); // the slide-in and count-ups settle
    const labels = await moment(page).locator('[data-tick-label]').evaluateAll((els) => els.map((e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        return { text: e.textContent, scroll: e.scrollWidth, client: e.clientWidth, ink: Math.ceil(range.getBoundingClientRect().width), lines: range.getClientRects().length };
      }),
    );
    expect(labels.map((l) => l.text)).toEqual(expect.arrayContaining(['First ascent', 'Bounty share', 'Terranova']));
    for (const l of labels) {
      expect(l.scroll, `${l.text} is clipped`).toBeLessThanOrEqual(l.client);
      expect(l.ink, `${l.text} is wider than its column`).toBeLessThanOrEqual(l.client);
      expect(l.lines, `${l.text} wraps`).toBe(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
    await page.screenshot({ path: 'docs/screenshots/check-in-2026-12-03/rows-long-labels-light-mobile.png' });
  });

  test('no bounty: no bounty line at all', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-tiles]')).toBeVisible({ timeout: 6000 });
    await expect(moment(page).locator('[data-tick-bounty]')).toHaveCount(0);
  });

  test('a first-ascent-open climb says "FA open", then a First ascent row once the server counts it', async ({ page }) => {
    const { net } = await mockApi(page);
    net.freshArch = true;
    net.scout = () => scoutState({ scouts: 0 });
    await page.goto('/');
    const sheet = await tapTwo(page);
    await expect(sheet.locator(`[data-climb="${target.id}"] [data-climb-fa]`)).toHaveText('FA open');
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-fa]')).toHaveText('First ascentOpen until now', { timeout: 6000 });
  });

  test('a first ascent is not claimed when the send did not count', async ({ page }) => {
    const { net } = await mockApi(page);
    net.freshArch = true;
    net.closed = true;
    net.scout = () => scoutState({ scouts: 0 });
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(moment(page).locator('[data-tick-note]')).toBeVisible({ timeout: 6000 });
    await expect(moment(page).locator('[data-tick-fa]')).toHaveCount(0);
  });
});

// A send that takes a wall from a real climber opens the full-screen capture moment before the tick sheet.
test.describe('the capture moment', () => {
  test.use({ geolocation: SST, permissions: ['geolocation'] });
  const arch = gym.walls.find((w) => w.name === 'Arch')!;
  const take: LogTake = { wallId: arch.id, from: { userId: 'lena', name: 'Lena' }, mine: 330, theirs: 300, heldSince: null };

  test('a take shows "You took … from Lena" and the send count; Continue leaves the tick moment', async ({ page }) => {
    const { net } = await mockApi(page);
    net.takes = [take];
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    const capture = page.locator('[data-capture-moment]');
    await expect(capture).toBeVisible({ timeout: 6000 });
    await expect(capture.getByRole('heading')).toHaveText('You took the Arch from Lena');
    await expect(capture.locator('[data-capture-takeback]')).toHaveText('Lena needs 1 send to take it back.');
    await capture.getByRole('button', { name: 'Continue' }).click();
    await expect(capture).toHaveCount(0);
    await expect(page.locator('[data-tick-moment]')).toBeVisible();
  });

  test('a log with no takes shows no capture moment', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    const sheet = await tapTwo(page);
    await sheet.getByRole('button', { name: 'LOG 2' }).click();
    await expect(page.locator('[data-tick-moment]')).toBeVisible({ timeout: 6000 });
    await expect(page.locator('[data-capture-moment]')).toHaveCount(0);
  });
});
