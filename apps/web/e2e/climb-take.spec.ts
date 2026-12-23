import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { ClimbRating, GymPayload } from '@vekt/shared';
import { ME, mockProfile } from './profile.fixture';

// Your take (K7) inside the climb sheet, with the map-first switch on: the quiet "Rate this climb" row once you have a
// send, stars and the grade feel shown the moment they are tapped (before the server answers), /climb/<id>#rate (the
// map's "Add details") opening on the page, and the Rating stat as the way in for a climber with no send yet. The API is
// mocked; the PUT bodies are what the worker's rating route reads. Switch off, the old climb page's rating panel is
// petal-log.spec.ts's "Add details" test.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const climb = gym.climbs.find((c) => c.id === 'sst-c2234288') ?? gym.climbs[0]!;
const wall = gym.walls.find((w) => w.id === climb.wallId)!;
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const SHEET = '[data-sheet="climb"]';

type Mine = { stars: number | null; gradeVote: number | null } | null;

/** A signed-in climber with the switch on. `sent`: the worker's canRate. `crowd`: the climb page's crowdStars. */
async function serve(page: Page, { sent, crowd = null }: { sent: boolean; crowd?: { average: number; count: number } | null }) {
  const puts: Record<string, unknown>[] = [];
  let mine: Mine = null;
  // A held PUT: the test looks at the page while the server has not answered yet.
  let gate = Promise.resolve();
  let open = () => {};
  const rating = (): ClimbRating =>
    sent
      ? {
          canRate: true,
          canVoteGrade: true,
          mine,
          stars: mine?.stars ? { average: null, othersNeeded: 3 } : null,
          grade: mine?.gradeVote !== null && mine?.gradeVote !== undefined ? { softer: null, asSet: null, harder: null, othersNeeded: 3 } : null,
        }
      : { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null };

  await page.addInitScript(() => {
    localStorage.setItem('vekt.mapfirst', '1');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
  });
  await page.route('**/api/**', (r) => json(r, { error: 'not mocked' }, 404));
  await mockProfile(page, ME);
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: sent ? [climb.id] : [], flashedIds: [] }));
  await page.route('**/api/me/inbox*', (r) => json(r, { items: [], unread: 0 }));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  await page.route('**/api/climbs/*', (r) =>
    json(r, {
      id: climb.id, gymSlug: 'sst', wallId: climb.wallId, wallName: wall.name, grade: climb.grade, gradeNumeric: climb.gradeNumeric, kind: 'boulder',
      holdColor: climb.holdColor, holdColor2: climb.holdColor2, setDate: wall.setStartedAt, setters: [], setterTags: [], climberTags: [], crowdGrade: null,
      sends: 12, recentSenders: [], youSent: sent, youProject: false, live: true, rating: rating(), crowdStars: crowd,
    }),
  );
  await page.route('**/api/climbs/*/comments', (r) => json(r, { items: [], total: 0, nextCursor: null }));
  // A send logged here: from then on the worker has it, so the climber may rate.
  let logs = 0;
  await page.route('**/api/log', (r) => {
    const req = r.request().postDataJSON() as { sends: { clientId: string }[] };
    logs += 1;
    sent = true;
    return json(r, { accepted: req.sends.map((x) => ({ clientId: x.clientId, ascentId: `a-${x.clientId}`, points: 100, kind: 'at', countsForTerritory: true, xp: 10 })), rejected: [], tier: { tier: 'BASE', provisional: true } });
  });
  await page.route('**/api/climbs/*/rating', async (r) => {
    const body = r.request().postDataJSON() as { stars?: number | null; gradeVote?: number | null };
    puts.push(body);
    await gate;
    if (!sent) return json(r, { error: 'no_send' }, 403);
    const next = { stars: mine?.stars ?? null, gradeVote: mine?.gradeVote ?? null, ...body };
    mine = next.stars === null && next.gradeVote === null ? null : next;
    return json(r, rating());
  });
  return {
    puts,
    logs: () => logs,
    hold: () => {
      gate = new Promise<void>((done) => (open = done));
    },
    release: () => open(),
  };
}

test('after a send: the Rate this climb row opens Your take; a star and Harder show at once and save', async ({ page }) => {
  const api = await serve(page, { sent: true });
  await page.goto(`/climb/${climb.id}`);
  const sheet = page.locator(SHEET);
  const row = sheet.locator('[data-row="take"]');
  await expect(row).toContainText('Rate this climb');
  await row.click();
  await expect(sheet.locator('[data-sheet-title]')).toHaveText('Your take');
  await expect(sheet).toHaveAttribute('data-detent', 'full');
  await expect(sheet.locator('[data-take-average]')).toHaveText('The average shows once 3 climbers have rated it.');

  api.hold();
  await sheet.locator('[data-star="4"]').click();
  await expect.poll(() => api.puts.length).toBe(1);
  // Filled while the server has not answered.
  await expect(sheet.locator('[data-take-stars]')).toHaveAttribute('data-take-stars', '4');
  await expect(sheet.locator('[data-star="4"]')).toHaveAttribute('aria-pressed', 'true');
  api.release();
  expect(api.puts[0]).toEqual({ stars: 4 });

  const harder = sheet.locator('[data-grade-vote="1"]');
  await harder.click();
  await expect(harder).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => api.puts.length).toBe(2);
  expect(api.puts[1]).toEqual({ gradeVote: 1 });
  await expect(sheet.locator('[data-take="open"]')).toContainText('The votes show once 3 other climbers have voted.');
  await expect(sheet.locator('[data-rating-error]')).toHaveCount(0);

  await sheet.locator('[data-control="back"]').click();
  await expect(row).toContainText('Your take');
  await expect(row).toContainText('4 stars · Harder');
});

test('/climb/<id>#rate opens on Your take at full height; Back shows the climb and the page does not come back', async ({ page }) => {
  await serve(page, { sent: true });
  await page.goto(`/climb/${climb.id}#rate`);
  const sheet = page.locator(SHEET);
  await expect(sheet.locator('[data-take="open"]')).toBeVisible();
  await expect(sheet.locator('[data-sheet-title]')).toHaveText('Your take');
  await expect(sheet).toHaveAttribute('data-detent', 'full');
  await sheet.locator('[data-control="back"]').click();
  await expect(sheet.locator('[data-row="take"]')).toBeVisible();
  await expect(sheet).toHaveAttribute('data-detent', 'half');
  expect(new URL(page.url()).hash).toBe('#rate');
  await page.waitForTimeout(600);
  await expect(sheet.locator('[data-take]')).toHaveCount(0);
});

test('no send yet: no Rate this climb row; the Rating stat opens Your take with the average and a plain line', async ({ page }) => {
  const api = await serve(page, { sent: false, crowd: { average: 4.2, count: 18 } });
  await page.goto(`/climb/${climb.id}`);
  const sheet = page.locator(SHEET);
  const stat = sheet.locator('[data-climb-stat="rating"]');
  await expect(stat).toBeVisible();
  await expect(sheet.locator('[data-row="take"]')).toHaveCount(0);
  await stat.click();
  await expect(sheet.locator('[data-sheet-title]')).toHaveText('Your take');
  await expect(sheet.locator('[data-take="notSent"]')).toBeVisible();
  await expect(sheet.locator('[data-take-line]')).toHaveText('Log a send to rate this climb.');
  await expect(sheet.locator('[data-take-average]')).toHaveText('Average 4.2 from 18 ratings');
  await expect(sheet.locator('[data-star]')).toHaveCount(0);
  expect(api.puts).toHaveLength(0);
});

test('a send still held for Undo: the Rating stat posts it at once and opens the stars, not after the Undo window', async ({ page }) => {
  const api = await serve(page, { sent: false, crowd: { average: 4.2, count: 18 } });
  await page.goto(`/climb/${climb.id}`);
  const sheet = page.locator(SHEET);
  await sheet.locator('[data-control="log"]').click();
  await expect(sheet.locator('[data-row="take"]')).toContainText('Rate this climb');
  expect(api.logs()).toBe(0); // held for Undo
  await sheet.locator('[data-climb-stat="rating"]').click();
  // The Undo window is 6 s; the stars come well before it ends because the stat posts the held send.
  await expect(sheet.locator('[data-take="open"]')).toBeVisible({ timeout: 3000 });
  expect(api.logs()).toBe(1);
});

// 2026-12-19: pages overlap as they change (they used to take turns). The one leaving stays where the eye had it, however
// far the sheet was scrolled, and the one arriving starts at its top.
test('a page opened from a scrolled climb sheet: the old page does not jump, the new one starts at its top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 400 });
  await serve(page, { sent: true });
  await page.goto(`/climb/${climb.id}`);
  const row = page.locator(`${SHEET} [data-row="other-climbs"]`);
  await expect(row).toBeVisible();
  await page.waitForTimeout(800); // at rest
  const seen = await page.evaluate(async (sel) => {
    const body = document.querySelector<HTMLElement>(`${sel} [data-sheet-body]`)!;
    body.scrollTop = 9999;
    const scrolled = body.scrollTop;
    const el = body.querySelector<HTMLElement>('[data-row="other-climbs"]')!;
    const leaving = el.closest('[data-sheet-page]') ?? body.firstElementChild!;
    const place = () => el.getBoundingClientRect().top - body.closest('[data-sheet]')!.getBoundingClientRect().top; // the sheet itself rises for this page
    const before = place();
    const sheets = document.styleSheets.length;
    el.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const arriving = [...leaving.parentElement!.children].find((c) => c !== leaving)!;
    return { scrolled, restyled: document.styleSheets.length - sheets, moved: place() - before, stillThere: el.isConnected, top: arriving.getBoundingClientRect().top - body.getBoundingClientRect().top };
  }, SHEET);
  expect(seen.scrolled).toBeGreaterThan(40);
  expect(seen.stillThere).toBe(true);
  expect(seen.restyled).toBe(0); // a stylesheet added here makes the browser style the whole map behind again: 60 ms a frame
  expect(Math.abs(seen.moved)).toBeLessThan(2);
  expect(seen.top).toBeGreaterThanOrEqual(0); // its own margin, nothing scrolled off
  expect(seen.top).toBeLessThan(30);
});

test('/climb/<id>#rate from the map: one Back leaves for the map; Your take opened inside the sheet goes Back to the climb', async ({ page }) => {
  await serve(page, { sent: true });
  await page.goto('/');
  await page.goto(`/climb/${climb.id}#rate`);
  const sheet = page.locator(SHEET);
  await expect(sheet.locator('[data-take="open"]')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/(\?.*)?$/);
  await expect(page.locator(SHEET)).toHaveCount(0);

  await page.goto(`/climb/${climb.id}`);
  await sheet.locator('[data-row="take"]').click();
  await expect(sheet.locator('[data-sheet-title]')).toHaveText('Your take');
  await page.goBack();
  await expect(sheet.locator('[data-row="take"]')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/climb/${climb.id}$`));
});
