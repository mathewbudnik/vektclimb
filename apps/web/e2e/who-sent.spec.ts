import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { ClimberProfile, ClimbSenders, GymPayload } from '@vekt/shared';
import { ME, mockProfile } from './profile.fixture';

// Who sent it, inside the climb sheet: "This week" opens the senders, a sender opens their page, their sends open the
// climbs, and every Back lands where the climber left off. The API is mocked; who may be named is the worker's rule
// (apps/worker/test/climb-route.test.ts).
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const [climb, other] = [gym.climbs[0]!, gym.climbs.find((c) => c.wallId !== gym.climbs[0]!.wallId)!];
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const at = Date.now() - 3_600_000;

const SENDERS: ClimbSenders = { people: Array.from({ length: 30 }, (_, i) => ({ userId: `u${i}`, name: `Climber ${i}`, own: false, at, flash: i === 0 })), unnamed: 2 };
const none = { sends: 0, flashes: 0, hardest: null, rows: [] };
const profile = (userId: string, over: Partial<ClimberProfile> = {}): ClimberProfile => ({
  userId, name: userId === 'shy' ? 'Shy' : `Climber ${userId.slice(1)}`, own: false, privateAccount: false, followable: false, following: true,
  climbing: { hardest: null, hardestFlash: null, pyramid: { d30: none, d90: none, all: none }, sessions: [] },
  up: Array.from({ length: 24 }, (_, i) => ({ climbId: i === 23 ? other.id : `x${i}`, gym: 'sst' as const, wall: `Wall ${i}`, grade: 'V4', holdColor: '#376bfb', at, flash: false, youSent: false })),
  follows: { followers: 1, following: 0 },
  ...over,
});

async function serve(page: Page, senders = SENDERS) {
  await page.addInitScript(() => {
    localStorage.setItem('vekt.mapfirst', '1');
    localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
  });
  await page.route('**/api/**', (r) => json(r, { error: 'not mocked' }, 404));
  await mockProfile(page, ME);
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [], flashedIds: [] }));
  await page.route('**/api/me/inbox*', (r) => json(r, { items: [], unread: 0 }));
  await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
  await page.route('**/api/climbs/*', (r) => {
    const c = r.request().url().endsWith(other.id) ? other : climb;
    return json(r, {
      id: c.id, gymSlug: 'sst', wallId: c.wallId, wallName: gym.walls.find((w) => w.id === c.wallId)!.name, grade: c.grade, gradeNumeric: c.gradeNumeric, kind: 'boulder',
      holdColor: c.holdColor, holdColor2: c.holdColor2, setDate: at, setters: [], setterTags: [], climberTags: [], crowdGrade: null, sends: 32, recentSenders: [],
      youSent: false, youProject: false, live: true, rating: { canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null }, crowdStars: null,
    });
  });
  await page.route('**/api/climbs/*/comments', (r) => json(r, { items: [], total: 0, nextCursor: null }));
  await page.route('**/api/climbs/*/senders', (r) => json(r, senders));
  await page.route('**/api/climbers/*', (r) => json(r, profile(r.request().url().split('/').at(-1)!)));
  await page.route('**/api/climbers/shy', (r) => json(r, profile('shy', { privateAccount: true, climbing: null, up: [], follows: null })));
  await page.route('**/api/climbers/*/followers', (r) => json(r, { people: [{ userId: 'shy', name: 'Shy', own: false, grade: null }] }));
  await page.goto(`/climb/${climb.id}`);
  const sheet = page.locator('[data-sheet="climb"]');
  await sheet.locator('[data-climb-stat="week"]').click();
  await expect(sheet.locator('[data-sheet-title]')).toHaveText('Who sent it');
  // Another climb is a new sheet, drawn after the one still leaving.
  return { sheet, back: () => sheet.last().locator('[data-control="back"]').click() };
}

/** The row's place on screen, once the page has come to rest. The newest sheet's: the one before may still be leaving. */
async function restingTop(page: Page, row: string) {
  await expect(page.locator(row).last()).toBeInViewport();
  let last = NaN;
  await expect.poll(async () => {
    const y = (await page.locator(row).last().boundingBox())!.y;
    const still = y === last;
    last = y;
    return still;
  }).toBe(true);
  return last;
}

test('senders, a sender, their climb, and Back to the same place each time', async ({ page }) => {
  const { sheet, back } = await serve(page);
  await expect(sheet.locator('[data-senders]')).toContainText('2 more sent it. Their names aren’t shown.');
  const sender = '[data-row="sender-u29"]';
  await page.locator(sender).scrollIntoViewIfNeeded();
  const senderTop = await restingTop(page, sender);
  await page.locator(sender).click();
  await expect(sheet).toContainText('Climber 29');
  await sheet.locator('[data-row="sends-all"]').click();

  const send = `[data-row="climb-${other.id}"]`;
  await page.locator(send).scrollIntoViewIfNeeded();
  const sendTop = await restingTop(page, send);
  await page.locator(send).click();
  await expect(page.locator(`[data-climb-sheet="${other.id}"]`)).toBeVisible();

  await back();
  expect(Math.abs((await restingTop(page, send)) - sendTop)).toBeLessThanOrEqual(2);
  await back();
  expect(Math.abs((await restingTop(page, sender)) - senderTop)).toBeLessThanOrEqual(2);
  await back();
  await expect(page.locator(`[data-climb-sheet="${climb.id}"]`)).toBeVisible();
});

test('Back tapped while the sheet before is still leaving returns to that person, not a page further', async ({ page }) => {
  const { sheet } = await serve(page);
  await page.locator('[data-row="sender-u29"]').click();
  await sheet.locator('[data-row="sends-all"]').click();
  const send = `[data-row="climb-${other.id}"]`;
  await page.locator(send).click();
  // At once, before the first climb's sheet has finished sliding away.
  await page.locator(`[data-sheet="climb"]:has([data-climb-sheet="${other.id}"]) [data-control="back"]`).dispatchEvent('click');
  await expect(page.locator('[data-sheet="climb"]')).toHaveCount(1);
  await expect(page.locator(send)).toBeVisible();
});

test('a climb closed and opened again at once is one sheet on its first page, and one Back is the map', async ({ page }) => {
  const { sheet } = await serve(page);
  await sheet.locator('[data-control="back"]').click();
  await expect(sheet.locator('[data-senders]')).toHaveCount(0);
  // Close, then the browser's Forward before the sheet has finished sliding away.
  await sheet.locator('[data-control="close"]').dispatchEvent('click');
  await page.evaluate(() => history.forward());
  await expect(page.locator(`[data-climb-sheet="${climb.id}"]`).last()).toBeVisible();
  await expect(page.locator('[data-sheet="climb"]')).toHaveCount(1);
  await expect(page.locator(`[data-climb-sheet="${climb.id}"]`)).toBeVisible();
  await expect(sheet.locator('[data-senders]')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('[data-sheet="climb"]')).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe('/');
});

test('a private follower opens on their name only', async ({ page }) => {
  const { sheet } = await serve(page);
  await sheet.locator('[data-row="sender-u0"]').click();
  await sheet.locator('[data-follow-count="followers"]').click();
  await sheet.locator('[data-row="person-shy"]').click();
  await expect(sheet).toContainText('This account is private.');
  await expect(sheet.locator('[data-follow-count], [data-row^="climb-"]')).toHaveCount(0);
});

test('nobody has sent it yet', async ({ page }) => {
  const { sheet } = await serve(page, { people: [], unnamed: 0 });
  await expect(sheet.locator('[data-senders]')).toHaveText('Nobody has sent it yet.');
});
