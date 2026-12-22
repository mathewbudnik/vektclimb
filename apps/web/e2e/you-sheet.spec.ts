import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ME, MONDAYS, NO_DNA, ZERO_PROFILE, PROGRESS, mockGameOn, mockProfile, weeksFixture } from './profile.fixture';

// The glass You sheet (owner 2026-12-15): with the map-first switch on, the You button (/you) and /profile open one sheet
// with the mock-up's You content (lab/halftone-map/R7.tsx): the header, level and XP, three numbers, the last 8 weeks,
// the Climber DNA, then Projects, Sessions, Feed, Inbox and Settings. Sessions, a session, a climber and the Feed sheet
// (/feed?view=crew|gym open it too) are checked from here. With the switch off, You is the old page. All data is mocked.

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const row = (grade: number, sends: number, flashes: number) => ({ grade, sends, flashes });
const ALL = { sends: 41, flashes: 6, hardest: 6, rows: [row(6, 1, 0), row(5, 3, 1), row(4, 10, 2), row(3, 12, 2), row(2, 8, 1), row(1, 5, 0), row(0, 2, 0)] };
const EMPTY = { sends: 0, flashes: 0, hardest: null, rows: [] };

const climb = (wall: string, n: number) => ({ ascentId: `a-${wall}-${n}`, at: Date.now(), grade: 'V3', hold: 'Yellow', wall, flash: false, scored: false, reason: null });
const SESSIONS = {
  sessions: [
    { gym: 'sst', day: '2026-12-10', start: 1, end: 2, sends: 3, flashes: 0, scored: 0, xp: 0, walls: ['Comp Wall 13', 'Hummingbird 6'], climbs: [climb('Comp Wall 13', 1), climb('Comp Wall 14', 2), climb('Hummingbird 6', 3)], tries: 0 },
    { gym: 'sst', day: '2026-12-08', start: 1, end: 2, sends: 1, flashes: 0, scored: 0, xp: 0, walls: ['Spray wall'], climbs: [climb('Spray wall', 4)], tries: 0 },
  ],
  weeks: MONDAYS.slice(4).map((weekStart, i) => ({ weekStart, sends: [2, 5, 0, 8, 3, 6, 4, 14][i]! })),
};
const WALLS_SENT = [
  { gym: 'sst', wall: 'Comp Wall 13' },
  { gym: 'sst', wall: 'Comp Wall 14' },
  { gym: 'sst', wall: 'Hummingbird 6' },
  { gym: 'sst', wall: 'Spray wall · A' },
];
const NO_SESSIONS = { sessions: [], weeks: MONDAYS.slice(4).map((weekStart) => ({ weekStart, sends: 0 })) };
const project = (climbId: string) => ({ climbId, gym: 'sst', wallId: 'w1', wall: 'Comp Wall 13', grade: 'V4', hold: 'Blue', holdColor: '#376BFB', setStartedAt: 0, tries: 2, sentOnTry: null, sentAt: null, createdAt: 0 });

const LENA = { userId: 'lena', name: 'Lena K.', ink: null, grade: 'V6', followable: true, following: true };
const MAT = { userId: 'me', name: 'Mat', ink: null, grade: 'V6', followable: false, following: false };
// Thu 10 Dec 2026, 6:12 PM in Houston.
const START = Date.UTC(2026, 11, 11, 0, 12);
const send = (ascentId: string, grade: string, hold: string, wall: string, over: Record<string, unknown> = {}) => ({ ascentId, climbId: `c-${ascentId}`, clipId: null, at: START, grade, hold, holdHex: null, wall, flash: false, scored: true, reason: null, ...over });
const detail = (id: string, person: typeof LENA, own: boolean) => ({
  id,
  person,
  own,
  private: false,
  gym: 'sst',
  day: '2026-12-10',
  startAt: START,
  minutes: 102,
  sends: 3,
  flashes: 1,
  hardest: 'V5',
  piecesTaken: [],
  pieceNames: [],
  climbs: [
    send('a1', 'V5', 'Blue', 'Comp Wall 13', { flash: true, note: own ? 'Drop knee at the top.' : null, canMoveDay: own }),
    send('a2', 'V4', 'Red', 'Hummingbird 6', { scored: false, reason: 'stale' }),
    send('a3', 'V3', 'Yellow', 'Comp Wall 14', { sentOnTry: 3 }),
  ],
  reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 2 }, mine: [] },
  comments: [],
});
const CLIMBER = {
  userId: 'lena',
  name: 'Lena K.',
  own: false,
  privateAccount: false,
  followable: true,
  following: true,
  climbing: { hardest: 6, hardestFlash: 4, pyramid: { d30: EMPTY, d90: EMPTY, all: ALL }, sessions: [{ id: 'lena:sst:2026-12-10', gym: 'sst', day: '2026-12-10', sends: 3, flashes: 1, hardest: 'V5' }] },
};
const card = () => ({
  id: 'lena:sst:2026-12-10',
  type: 'session',
  at: Date.now() - 2 * 3_600_000,
  person: LENA,
  gym: 'sst',
  day: '2026-12-10',
  start: Date.now() - 4 * 3_600_000,
  end: Date.now() - 2 * 3_600_000,
  private: false,
  own: false,
  piecesTaken: [],
  pieceNames: [],
  sends: 3,
  hardest: 'V5',
  flashes: 1,
  grades: [{ grade: 'V5', hold: 'Blue' }],
  moreGrades: 0,
  faNames: [],
  reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 2 }, mine: [] },
  comments: 0,
});

const readGym = () => readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gameOff = (page: Page) => page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...JSON.parse(readGym()), gym: { ...JSON.parse(readGym()).gym, game: false } }) }));

async function setup(page: Page, opts: { me?: typeof ME | null; empty?: boolean; unread?: number; game?: boolean; setter?: boolean } = {}) {
  const { me = ME, empty = false, unread = 2, game = true } = opts;
  await page.addInitScript(() => localStorage.setItem('vekt.mapfirst', '1'));
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  if (game) await mockGameOn(page);
  await mockProfile(page, me, empty ? ZERO_PROFILE : PROGRESS, empty ? NO_DNA : undefined);
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill(json({ layers: [], asOf: Date.now() })));
  await page.route('**/api/me/sent?*', (r) => r.fulfill(json({ climbIds: [], flashedIds: [] })));
  await page.route('**/api/me/sessions', (r) => r.fulfill(json(empty ? NO_SESSIONS : SESSIONS)));
  await page.route('**/api/me/progress', (r) => r.fulfill(json({ pyramid: { d30: empty ? EMPTY : ALL, d90: empty ? EMPTY : ALL, all: empty ? EMPTY : ALL }, bests: { hardestSend: null, hardestFlash: null, sessionSends: null, weekRun: null }, currentRun: 0, wallsSent: empty ? [] : WALLS_SENT })));
  await page.route('**/api/me/weeks', (r) => r.fulfill(json(empty ? weeksFixture(null, () => 0) : { ...weeksFixture(3), streak: 4 })));
  await page.route('**/api/me/projects', (r) => r.fulfill(json({ open: empty ? [] : [project('p1'), project('p2')], sent: [], tries: 0 })));
  await page.route('**/api/me/inbox*', (r) => r.fulfill(json({ items: [], unread })));
  await page.route('**/api/setter/me', (r) => r.fulfill(json({ email: 'mat@example.com', gyms: opts.setter ? [{ slug: 'sst', name: 'Silver Street', role: 'setter' }] : [] })));
  await page.route('**/api/sessions/me/sst/2026-12-10', (r) => r.fulfill(json(detail('me:sst:2026-12-10', MAT, true))));
  await page.route('**/api/sessions/lena/sst/2026-12-10', (r) => r.fulfill(json(detail('lena:sst:2026-12-10', LENA, false))));
  await page.route('**/api/climbers/lena', (r) => r.fulfill(json(CLIMBER)));
  await page.route('**/api/feed?*', (r) => r.fulfill(json({ cards: [card()], nextBefore: null, caughtUp: true, suggestions: null })));
}

const you = (page: Page) => page.locator('[data-sheet="profile"], [data-sheet="you"]');
const dna = (page: Page) => page.locator('[data-climber-dna]');
const path = (page: Page) => new URL(page.url()).pathname;

// Tests of the old shell pin the switches the old e2e build had (map-first off, crews, divisions and the feed on):
// the default e2e build is the live one, with map-first on and those paused.
const oldShell = (page: Page) => page.addInitScript(() => (localStorage.setItem('vekt.mapfirst', '0'), localStorage.setItem('vekt.extras', '1')));
// Tests that open the feed or count its row turn crews, divisions and the feed back on: the live build has them paused.
const extrasOn = (page: Page) => page.addInitScript(() => localStorage.setItem('vekt.extras', '1'));

test("switch off: today's You, none of the new view", async ({ page }) => {
  await oldShell(page);
  await mockGameOn(page);
  await mockProfile(page, ME);
  await page.goto('/profile');
  await expect(page.locator('[data-level]')).toBeVisible();
  await expect(page.locator('[data-you-view]')).toHaveCount(0);
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  // Sign out and the setter entry stay on /profile; Settings has no Account section.
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await page.goto('/settings');
  await expect(page.getByText('Appearance')).toBeVisible();
  await expect(page.locator('[data-settings-account]')).toHaveCount(0);
});

test('switch off: the setter entry and Sign out stay on /profile', async ({ page }) => {
  await oldShell(page);
  await mockGameOn(page);
  await mockProfile(page, ME);
  await page.route('**/api/setter/me', (r) => r.fulfill(json({ email: 'mat@example.com', gyms: [{ slug: 'sst', name: 'Silver Street', role: 'setter' }] })));
  await page.goto('/profile');
  await expect(page.locator('[data-setter-entry]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
});

test('switch on: the You sheet has the header, the level once, three numbers, 8 weeks, the helix, then the rows and Settings', async ({ page }) => {
  await extrasOn(page);
  await setup(page);
  await page.goto('/you');
  const sheet = page.locator('[data-sheet="you"]');
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAttribute('data-detent', 'full');
  await expect(page.locator('[data-you-header]')).toContainText('Mat');
  await expect(page.locator('[data-you-header]')).toContainText('Silver Street');
  await expect(page.locator('[data-you-level]')).toContainText('Level 7');
  await expect(page.locator('[data-you-level]')).toContainText('480 XP to level 8');
  await expect(sheet.getByText(/Level \d/)).toHaveCount(1);
  await expect(page.locator('[data-you-stat]')).toHaveCount(3);
  await expect(page.locator('[data-you-stat="hardest"]')).toContainText('V6');
  await expect(page.locator('[data-you-stat="walls"]')).toContainText('2'); // Comp Wall and Hummingbird; the spray wall is not a named wall
  await expect(page.locator('[data-you-stat="month"]')).not.toContainText('–');
  await expect(page.locator('[data-you-bar]')).toHaveCount(8);
  await expect(page.locator('[data-you-bar][data-current]')).toHaveCount(1);
  await expect(page.locator('[data-you-bar]').last()).toHaveAttribute('data-current', 'true');
  await expect(page.locator('[data-you-bar]').last()).toHaveCSS('background-color', 'rgb(121, 193, 180)'); // accentFor('turquoise','medium')
  await expect(dna(page)).toBeVisible();
  await expect(page.locator('[data-dna-style]')).toHaveText('Undertow');
  const rows = await page.locator('[data-you-view] [data-row^="you-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-row')));
  expect(rows).toEqual(['you-projects', 'you-sessions', 'you-feed', 'you-inbox', 'you-settings']);
  // The old view's row names are kept (DESIGN_HANDOFF.md section 7).
  const old = await page.locator('[data-you-view] [data-you-row]').evaluateAll((els) => els.map((e) => e.getAttribute('data-you-row')));
  expect(old).toEqual(['projects', 'sessions', 'feed', 'inbox', 'settings']);
  await expect(page.locator('[data-row="you-projects"]')).toContainText('2');
  await expect(page.locator('[data-row="you-sessions"]')).toContainText('2');
  await expect(page.locator('[data-row="you-inbox"]')).toContainText('2');
  await expect(page.locator('[data-row="you-profile"]')).toHaveCount(0);
});

test('switch on: /profile is the same sheet as the You button', async ({ page }) => {
  await setup(page);
  await page.goto('/profile');
  await expect(page.locator('[data-sheet="profile"]')).toBeVisible();
  await expect(page.locator('[data-sheet="profile"] [data-you-view]')).toBeVisible();
  await expect(page.locator('[data-you-header]')).toContainText('Mat');
  await expect(page.locator('[data-sheet]')).toHaveCount(1);
});

test('each row opens what it names, in place of the You sheet', async ({ page }) => {
  await extrasOn(page);
  await setup(page);
  for (const [name, url, sheet] of [
    ['projects', '/projects', 'projects'],
    ['feed', '/feed', 'feed'],
    ['inbox', '/inbox', 'inbox'],
    ['settings', '/settings', 'settings'],
  ] as const) {
    await page.goto('/you');
    await page.locator(`[data-row="you-${name}"]`).click();
    await expect.poll(() => path(page)).toBe(url);
    await expect(page.locator(`[data-sheet="${sheet}"]`)).toBeVisible();
    await expect(page.locator('[data-sheet="you"]')).toHaveCount(0);
  }
});

test('Sessions pushes your sessions, grades and stats inside the sheet, and Back returns', async ({ page }) => {
  await setup(page);
  await page.goto('/you');
  await page.locator('[data-row="you-sessions"]').click();
  const pushed = page.locator('[data-you-sessions]');
  await expect(pushed).toBeVisible();
  await expect(page.locator('[data-sheet="you"] [data-sheet-header]')).toContainText('Sessions');
  await expect(pushed.locator('[data-row^="session-"]')).toHaveCount(2);
  await expect(pushed.getByRole('heading', { name: 'Grades' })).toBeVisible();
  await expect(pushed.getByRole('heading', { name: 'Stats' })).toBeVisible();
  await expect(page.locator('[data-you-stats]')).toBeHidden();
  await expect(page.locator('[data-sheet="you"]')).toBeVisible();
  await page.getByRole('button', { name: 'Back to your profile' }).click();
  await expect(page.locator('[data-you-stats]')).toBeVisible();
  await expect(page.locator('[data-you-sessions]')).toHaveCount(0);
  expect(path(page)).toBe('/you');
});

test('a session opens the one session screen: your own sends have Edit and Delete, and Delete asks first', async ({ page }) => {
  await setup(page);
  const deletes: string[] = [];
  await page.route('**/api/me/ascents/*', (r) => {
    deletes.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`);
    return r.fulfill(json({ ok: true }));
  });
  await page.goto('/you');
  await page.locator('[data-row="you-sessions"]').click();
  await page.locator('[data-row="session-me:sst:2026-12-10"]').click();
  const session = page.locator('[data-glass-session="me:sst:2026-12-10"]');
  await expect(session).toBeVisible();
  await expect(page.locator('[data-sheet="you"] [data-sheet-handle] h2')).toHaveText('Thu, Dec 10');
  await expect(page.getByRole('button', { name: 'Back to your sessions' })).toBeVisible();
  await expect(session).toContainText('Drop knee at the top.');
  await expect(session.locator('[data-session-climb="a2"]')).toContainText('Not scored');
  await expect(session.locator('[data-row="person"]')).toHaveCount(0);
  await expect(session.locator('[data-ascent-menu]')).toHaveCount(3);
  await session.locator('[data-ascent-menu="a3"] button').click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const confirm = session.locator('[data-ascent-confirm]');
  await expect(confirm).toContainText("Delete this send? This can't be undone.");
  await expect(confirm.locator('[data-control="send-delete"]')).toHaveCSS('color', /rgb\((2[0-9]{2}|1[5-9][0-9]), /);
  expect(deletes).toEqual([]);
  await confirm.locator('[data-control="send-delete"]').click();
  await expect.poll(() => deletes).toEqual(['DELETE /api/me/ascents/a3']);
  await expect(confirm).toHaveCount(0);
  await expect(page.locator('[data-ascent-actions][data-closing]')).toHaveCount(0);
  await session.locator('[data-ascent-menu="a1"] button').click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await expect(session.locator('[data-ascent-edit] textarea')).toHaveValue('Drop knee at the top.');
  await expect(session.locator('[data-note-count]')).toContainText('/500');
});

test('the Climber DNA keeps its state across a pushed session and Back', async ({ page }) => {
  await setup(page);
  await page.goto('/you');
  await page.locator('[data-dna-helix]').click();
  await expect(dna(page)).toHaveAttribute('data-dna-view', 'bars');
  await page.locator('[data-dna-bar="holds-crimp"]').click();
  await expect(page.locator('[data-dna-card]')).toContainText('Crimp V4');
  await page.locator('[data-row="you-sessions"]').click();
  await page.locator('[data-row="session-me:sst:2026-12-10"]').click();
  await expect(page.locator('[data-glass-session]')).toBeVisible();
  await page.getByRole('button', { name: 'Back to your sessions' }).click();
  await page.getByRole('button', { name: 'Back to your profile' }).click();
  await expect(dna(page)).toBeVisible();
  await expect(dna(page)).toHaveAttribute('data-dna-view', 'bars');
  await expect(page.locator('[data-dna-card]')).toContainText('Crimp V4');
});

test('Escape steps back a page, leaves the DNA as it was, then winds the DNA up, then closes the sheet', async ({ page }) => {
  await setup(page);
  await page.goto('/you');
  await page.locator('[data-dna-helix]').click();
  await expect(dna(page)).toHaveAttribute('data-dna-view', 'bars');
  await page.locator('[data-row="you-sessions"]').click();
  await expect(page.locator('[data-you-sessions]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-you-sessions]')).toHaveCount(0);
  await expect(dna(page)).toHaveAttribute('data-dna-view', 'bars');
  await page.keyboard.press('Escape');
  await expect(dna(page)).toHaveAttribute('data-dna-view', 'helix');
  await expect(page.locator('[data-sheet="you"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
});

test('the DNA style name is at the title weight, and Wind it up is a quiet pill, not underlined', async ({ page }) => {
  await setup(page);
  await page.goto('/you');
  await expect(page.locator('[data-dna-style]')).toHaveCSS('font-weight', '800');
  await page.locator('[data-dna-helix]').click();
  const wind = page.locator('[data-dna-wind]');
  await expect(wind).toBeVisible();
  await expect(wind).toHaveCSS('text-decoration-line', 'none');
  const look = await wind.evaluate((el) => {
    const s = getComputedStyle(el);
    return { radius: parseFloat(s.borderTopLeftRadius), fill: s.backgroundColor };
  });
  expect(look.radius).toBeGreaterThanOrEqual(18);
  expect(look.fill).not.toBe('rgba(0, 0, 0, 0)');
  // Plain, since it sits in the sheet's content (owner 2026-12-20: glass is for the bars and map buttons).
});

test('the chart reads as one image with its eight values', async ({ page }) => {
  await setup(page);
  await page.goto('/you');
  await expect(page.locator('[data-you-chart]')).toHaveAttribute('role', 'img');
  await expect(page.locator('[data-you-chart]')).toHaveAttribute('aria-label', 'Sends per week, oldest first: 2, 5, 0, 8, 3, 6, 4, 14. This week: 14.');
});

test('the helix block holds its height so the rows do not jump', async ({ page }) => {
  await setup(page);
  await page.goto('/you');
  expect((await page.locator('[data-you-helix]').boundingBox())!.height).toBeGreaterThanOrEqual(440);
});

test("a new climber: zeros, eight empty weeks, the helix's empty state, no unread count", async ({ page }) => {
  await setup(page, { empty: true, unread: 0 });
  await page.goto('/you');
  for (const key of ['month', 'walls']) await expect(page.locator(`[data-you-stat="${key}"]`)).toContainText('0');
  await expect(page.locator('[data-you-stat="hardest"]')).toContainText('–');
  await expect(page.locator('[data-you-bar]')).toHaveCount(8);
  await expect(page.locator('[data-you-bar]').first()).toHaveAttribute('data-sends', '0');
  await expect(page.locator('[data-dna-style]')).toHaveText('No DNA yet');
  await expect(page.locator('[data-row="you-inbox"]')).toHaveText('Inbox');
});

test('the game off: no level, the rest as it is', async ({ page }) => {
  await extrasOn(page);
  await setup(page, { game: false });
  await gameOff(page);
  await page.goto('/you');
  await expect(page.locator('[data-you-stats]')).toBeVisible();
  await expect(page.locator('[data-you-level]')).toHaveCount(0);
  await expect(page.locator('[data-row^="you-"]')).toHaveCount(5);
});

test('signed out: the sheet opens at half height with one line and the Sign in pill, then Settings, nothing empty', async ({ page }) => {
  await setup(page, { me: null });
  await page.goto('/you');
  const sheet = page.locator('[data-sheet="you"]');
  await expect(page.locator('[data-you-signed-out]')).toBeVisible();
  await expect(sheet).toHaveAttribute('data-detent', 'half');
  await expect(sheet.getByText('Sign in to see your sends, your weeks and your Climber DNA.')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Sign in' })).toHaveCount(1);
  await expect(page.locator('[data-you-stats], [data-you-chart], [data-you-helix], [data-you-level]')).toHaveCount(0);
  await expect(page.locator('[data-row^="you-"]')).toHaveCount(1);
  await expect(page.locator('[data-row="you-settings"]')).toBeVisible();
  // Once the sheet is up, the pill and the Settings row under it are in view at half height.
  const bottom = async () => {
    const box = await page.locator('[data-row="you-settings"]').boundingBox();
    return box ? box.y + box.height : Infinity;
  };
  await expect.poll(bottom).toBeLessThan(844);
  // /profile is the same sheet; its Sign in goes to the sign-in step.
  await page.goto('/profile');
  await page.locator('[data-sheet="profile"]').getByRole('button', { name: 'Sign in' }).click();
  await expect.poll(() => path(page)).toBe('/onboarding');
});

test('signed out, from the You button: Sign in goes to the sign-in step', async ({ page }) => {
  await setup(page, { me: null });
  await page.goto('/you');
  await page.locator('[data-sheet="you"]').getByRole('button', { name: 'Sign in' }).click();
  await expect.poll(() => path(page)).toBe('/onboarding');
});

test('an unfinished profile is told what to do, at half height; staff find Setter tools in Settings', async ({ page }) => {
  const unfinished = { ...ME, profileComplete: false, birthYear: null as unknown as number };
  await setup(page, { me: unfinished, setter: true });
  await page.goto('/you');
  await expect(page.locator('[data-you-unfinished]')).toBeVisible();
  await expect(page.locator('[data-sheet="you"]')).toHaveAttribute('data-detent', 'half');
  await expect(page.getByText('Finish your profile to see your sends.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Finish profile' })).toBeVisible();
  await expect(page.getByText('Sign in to see')).toHaveCount(0);
  await page.locator('[data-row="you-settings"]').click();
  await expect(page.locator('[data-settings-account] [data-setter-entry]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
});

test('unfinished, from the You button: Finish profile goes to the sign-in step', async ({ page }) => {
  const unfinished = { ...ME, profileComplete: false, birthYear: null as unknown as number };
  await setup(page, { me: unfinished });
  await page.goto('/you');
  await page.locator('[data-sheet="you"]').getByRole('button', { name: 'Finish profile' }).click();
  await expect.poll(() => path(page)).toBe('/onboarding');
});

test('signed out, a climber or a session by link: half height, one line and the Sign in pill', async ({ page }) => {
  await setup(page, { me: null });
  // As the worker answers a request with no player.
  await page.route('**/api/climbers/lena', (r) => r.fulfill(json({ error: 'unauthorized' }, 401)));
  await page.goto('/climber/lena');
  const climber = page.locator('[data-sheet="profile"]');
  await expect(climber.getByText('Sign in to see this climber.')).toBeVisible();
  await expect(climber.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(climber).toHaveAttribute('data-detent', 'half');
  await page.goto('/session/lena:sst:2026-12-10');
  const session = page.locator('[data-sheet="session"]');
  await expect(session.getByText('Sign in to see this session.')).toBeVisible();
  await expect(session).toHaveAttribute('data-detent', 'half');
});

test("unfinished, a climber or a session by link: told to finish the profile, not that it couldn't load", async ({ page }) => {
  const unfinished = { ...ME, profileComplete: false, birthYear: null as unknown as number };
  await setup(page, { me: unfinished });
  // As the worker answers while the profile has no birth year.
  await page.route('**/api/climbers/lena', (r) => r.fulfill(json({ error: 'profile_incomplete' }, 403)));
  await page.goto('/climber/lena');
  const climber = page.locator('[data-sheet="profile"]');
  await expect(climber.getByText('Finish your profile to see this climber.')).toBeVisible();
  await expect(climber.getByRole('button', { name: 'Finish profile' })).toBeVisible();
  await expect(climber.getByText(/Couldn.t load/)).toHaveCount(0);
  await expect(climber).toHaveAttribute('data-detent', 'half');
  await page.goto('/session/lena:sst:2026-12-10');
  const session = page.locator('[data-sheet="session"]');
  await expect(session.getByText('Finish your profile to see this session.')).toBeVisible();
  await expect(session).toHaveAttribute('data-detent', 'half');
});

test('Settings, switch on: Setter tools, Your ink and Sign out live there for a setter', async ({ page }) => {
  await setup(page, { setter: true });
  await page.goto('/settings');
  await expect(page.locator('[data-setter-entry]')).toBeVisible();
  await expect(page.locator('[data-settings-account]').getByText('Your ink')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
});

test('Settings, switch on, the game off: no ink picker in Account', async ({ page }) => {
  await setup(page, { game: false });
  await gameOff(page);
  await page.goto('/settings');
  await expect(page.locator('[data-settings-account]')).toBeVisible();
  await expect(page.locator('[data-settings-account]').getByText('Your ink')).toHaveCount(0);
});

test('switch on: /feed?view=crew and /feed?view=gym open the Feed sheet (crews are parked)', async ({ page }) => {
  await extrasOn(page);
  await setup(page);
  for (const view of ['crew', 'gym']) {
    await page.goto(`/feed?view=${view}`);
    await expect(page.locator('[data-sheet="feed"]')).toBeVisible();
    await expect(page.locator('[data-feed-view]')).toHaveCount(0);
  }
});

test("from the feed, a climber's initial and a session's climber row go to /climber/$id, their profile sheet", async ({ page }) => {
  await extrasOn(page);
  await setup(page);
  await page.goto('/feed');
  await page.locator('[data-person="lena"]').click();
  await expect.poll(() => path(page)).toBe('/climber/lena');
  await expect(page.locator('[data-sheet="profile"] [data-profile-page="lena"]')).toBeVisible();
  await page.goto('/feed');
  await page.locator('[data-feed-post-id="lena:sst:2026-12-10"] button.vekt-glass-row').first().click();
  await expect(page.locator('[data-glass-session="lena:sst:2026-12-10"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to the feed' })).toBeVisible();
  await page.locator('[data-row="person"]').click();
  await expect.poll(() => path(page)).toBe('/climber/lena');
  await expect(page.locator('[data-sheet="profile"]')).toContainText('Lena K.');
});

test('/session/$id opens the same session screen as a sheet of its own, titled with the day', async ({ page }) => {
  await setup(page);
  await page.goto('/session/lena:sst:2026-12-10');
  const sheet = page.locator('[data-sheet="session"]');
  await expect(sheet.locator('[data-glass-session="lena:sst:2026-12-10"]')).toBeVisible();
  // Full height, as pushed in the feed and You sheets: the comment field at the end scrolls into view.
  await expect(sheet).toHaveAttribute('data-detent', 'full');
  await sheet.locator('[data-comment-composer]').scrollIntoViewIfNeeded();
  await expect
    .poll(async () => {
      const box = await sheet.locator('[data-comment-composer]').boundingBox();
      return box ? box.y + box.height : Infinity;
    })
    .toBeLessThanOrEqual(844);
  await expect(sheet.locator('[data-sheet-handle] h2')).toHaveText('Thursday, Dec 10');
  await expect(sheet).toContainText('Silver Street · 6:12 PM · 1h 42m');
  await expect(sheet.locator('[data-control="back"]')).toHaveCount(0);
  await expect(sheet.locator('[data-ascent-menu]')).toHaveCount(0);
  await sheet.locator('[data-control="more"]').click();
  await expect(page.getByRole('menuitem', { name: 'Report Lena K.' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Block Lena K.' })).toBeVisible();
});

test('your own session: More keeps it private, which saves and swaps the comment field for the private line', async ({ page }) => {
  await setup(page);
  let priv = false;
  const puts: boolean[] = [];
  await page.route('**/api/sessions/me/sst/2026-12-10', (r) => r.fulfill(json({ ...detail('me:sst:2026-12-10', MAT, true), private: priv })));
  await page.route('**/api/sessions/sst/2026-12-10/privacy', (r) => {
    priv = (r.request().postDataJSON() as { private: boolean }).private;
    puts.push(priv);
    return r.fulfill(json({ ok: true }));
  });
  await page.goto('/session/me:sst:2026-12-10');
  const sheet = page.locator('[data-sheet="session"]');
  await expect(sheet.locator('[data-glass-session="me:sst:2026-12-10"]')).toBeVisible();
  await expect(sheet.locator('[data-comment-composer]')).toBeVisible();
  await expect(sheet.locator('[data-session-private]')).toHaveCount(0);
  await sheet.locator('[data-control="more"]').click();
  await page.getByRole('menuitem', { name: 'Keep private' }).click();
  await expect.poll(() => puts).toEqual([true]);
  await expect(sheet.locator('[data-session-private]')).toContainText('Private.');
  await expect(sheet).toContainText('Private sessions take no comments.');
  await expect(sheet.locator('[data-comment-composer]')).toHaveCount(0);
  await sheet.locator('[data-control="more"]').click();
  await expect(page.getByRole('menuitem', { name: 'Show in the feed' })).toBeVisible();
});

// Divisions, crews and the feed are paused in a normal build (src/parked.ts), the default e2e build included. These two
// say so with the stored `vekt.extras` value that `?extras=0` writes, so they hold on a build that has them on.
test('paused: the You sheet has no Feed row', async ({ page }) => {
  await setup(page);
  await page.addInitScript(() => localStorage.setItem('vekt.extras', '0'));
  await page.goto('/you');
  await expect(page.locator('[data-sheet="you"]')).toBeVisible();
  const old = await page.locator('[data-you-view] [data-you-row]').evaluateAll((els) => els.map((e) => e.getAttribute('data-you-row')));
  expect(old).toEqual(['projects', 'sessions', 'inbox', 'settings']);
});

test('paused: /feed, /crew and /stack open the map, and Back skips them', async ({ page }) => {
  await setup(page);
  await page.addInitScript(() => localStorage.setItem('vekt.extras', '0'));
  for (const from of ['/feed', '/feed?view=crew', '/crew', '/stack']) {
    await page.goto(from);
    await expect.poll(() => path(page)).toBe('/');
    await expect(page.locator('[data-sheet]')).toHaveCount(0);
  }
});

test('switch on: a setter at this gym has a Setter switch top left that opens the setter side; a climber does not', async ({ page }) => {
  await setup(page, { setter: true });
  await page.goto('/');
  const sw = page.locator('[data-side-switch="setter"]');
  await expect(sw).toBeVisible();
  await sw.click();
  await expect.poll(() => path(page)).toBe('/setter/sst');
});

test('switch on: a signed-in climber who is not a setter has no Setter switch', async ({ page }) => {
  await setup(page, { setter: false });
  await page.goto('/');
  await expect(page.locator('[data-control="gym"]')).toBeVisible();
  await expect(page.locator('[data-side-switch]')).toHaveCount(0);
});
