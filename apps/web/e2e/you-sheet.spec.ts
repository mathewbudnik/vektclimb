import { expect, test, type Page } from '@playwright/test';
import { ME, MONDAYS, NO_DNA, ZERO_PROFILE, PROGRESS, mockGameOn, mockProfile, weeksFixture } from './profile.fixture';

// Build step 10 of docs/plan/map-first-build-order.md: the new You view, behind the map-first switch. All data is mocked.

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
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

async function setup(page: Page, opts: { me?: typeof ME | null; empty?: boolean; unread?: number; game?: boolean; setter?: boolean } = {}) {
  const { me = ME, empty = false, unread = 2, game = true } = opts;
  await page.addInitScript(() => localStorage.setItem('vekt.mapfirst', '1'));
  if (game) await mockGameOn(page);
  await mockProfile(page, me, empty ? ZERO_PROFILE : PROGRESS, empty ? NO_DNA : undefined);
  await page.route('**/api/me/sessions', (r) => r.fulfill(json(empty ? NO_SESSIONS : SESSIONS)));
  await page.route('**/api/me/progress', (r) => r.fulfill(json({ pyramid: { d30: empty ? EMPTY : ALL, d90: empty ? EMPTY : ALL, all: empty ? EMPTY : ALL }, bests: { hardestSend: null, hardestFlash: null, sessionSends: null, weekRun: null }, currentRun: 0, wallsSent: empty ? [] : WALLS_SENT })));
  await page.route('**/api/me/weeks', (r) => r.fulfill(json(empty ? weeksFixture(null, () => 0) : { ...weeksFixture(3), streak: 4 })));
  await page.route('**/api/me/inbox*', (r) => r.fulfill(json({ items: [], unread })));
  await page.route('**/api/setter/me', (r) => r.fulfill(json({ email: 'mat@example.com', gyms: opts.setter ? [{ slug: 'sst', name: 'Silver Street', role: 'setter' }] : [] })));
}

test('switch off: today\'s You, none of the new view', async ({ page }) => {
  await mockGameOn(page);
  await mockProfile(page, ME);
  await page.goto('/profile');
  await expect(page.locator('[data-level]')).toBeVisible();
  await expect(page.locator('[data-you-view]')).toHaveCount(0);
  // Sign out and the setter entry stay on /profile; Settings has no Account section.
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await page.goto('/settings');
  await expect(page.getByText('Appearance')).toBeVisible();
  await expect(page.locator('[data-settings-account]')).toHaveCount(0);
});

test('switch off: the setter entry and Sign out stay on /profile', async ({ page }) => {
  await mockGameOn(page);
  await mockProfile(page, ME);
  await page.route('**/api/setter/me', (r) => r.fulfill(json({ email: 'mat@example.com', gyms: [{ slug: 'sst', name: 'Silver Street', role: 'setter' }] })));
  await page.goto('/profile');
  await expect(page.locator('[data-setter-entry]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
});

test('switch on: three numbers, an 8-bar chart with one accent bar, the helix and the rows', async ({ page }) => {
  await setup(page);
  await page.goto('/profile');
  await expect(page.locator('[data-you-view]')).toBeVisible();
  await expect(page.locator('[data-level]')).toHaveCount(0);
  await expect(page.locator('[data-you-stats]')).toBeVisible();
  await expect(page.locator('[data-you-stat="sends"]')).toContainText('41');
  await expect(page.locator('[data-you-stat="week"]')).toContainText('14');
  await expect(page.locator('[data-you-stat="walls"]')).toContainText('2'); // Comp Wall and Hummingbird; the spray wall is not a named wall
  await expect(page.locator('[data-you-bar]')).toHaveCount(8);
  await expect(page.locator('[data-you-bar][data-current]')).toHaveCount(1);
  await expect(page.locator('[data-you-bar]').last()).toHaveAttribute('data-current', 'true');
  await expect(page.locator('[data-you-bar]').last()).toHaveCSS('background-color', 'rgb(121, 193, 180)'); // accentFor('turquoise','medium')
  await expect(page.locator('[data-climber-dna]')).toBeVisible();
  await expect(page.locator('[data-dna-style]')).toHaveText('Undertow');
  await expect(page.locator('[data-you-row]')).toHaveCount(6);
  await expect(page.locator('[data-you-row="inbox"] [data-unread-dot]')).toBeVisible();
  await expect(page.locator('[data-you-row="progress"]')).toContainText('4-week streak');
});

test('each row opens what it names', async ({ page }) => {
  await setup(page);
  await page.goto('/profile');
  for (const [name, path] of [['feed', /\/feed$/], ['crew', /\/feed\?view=crew$/], ['inbox', /\/inbox$/], ['settings', /\/settings$/], ['divisions', /\/stack$/]] as const) {
    await page.locator(`[data-you-row="${name}"]`).click();
    await expect(page).toHaveURL(path);
    if (name === 'crew') await expect(page.locator('[data-feed-view="crew"]')).toBeVisible();
    await page.goto('/profile');
  }
});

test('Progress opens one tap down with the goal ring, grade path and sessions, and Back returns', async ({ page }) => {
  await setup(page);
  await page.goto('/profile');
  await page.locator('[data-you-row="progress"]').click();
  await expect(page.locator('[data-you-progress]')).toBeVisible();
  await expect(page.locator('[data-week-chart]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Grade path' })).toBeVisible();
  await expect(page.locator('#you-sessions')).toBeVisible();
  await expect(page.locator('[data-you-stats]')).toHaveCount(0);
  await page.locator('[data-you-back]').click();
  await expect(page.locator('[data-you-stats]')).toBeVisible();
  await expect(page).toHaveURL(/\/profile$/);
});

test('Progress is a history step: browser Back returns to You, and a link straight to Progress works', async ({ page }) => {
  await setup(page);
  await page.goto('/profile');
  await page.locator('[data-you-row="progress"]').click();
  await expect(page).toHaveURL(/\/profile\?page=progress$/);
  await expect(page.locator('[data-you-progress]')).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-you-stats]')).toBeVisible();
  await expect(page.locator('[data-you-progress]')).toHaveCount(0);
  await page.goto('/profile?page=progress');
  await expect(page.locator('[data-you-progress]')).toBeVisible();
  await page.locator('[data-you-back]').click(); // no earlier You step to go back to: lands on You
  await expect(page.locator('[data-you-stats]')).toBeVisible();
});

test('Progress: turquoise ring and bars, and rows for Projects, Lists and Trophies', async ({ page }) => {
  await setup(page);
  await page.goto('/profile?page=progress');
  await expect(page.locator('[data-you-progress]')).toBeVisible();
  const accent = await page.locator('[data-you-progress]').evaluate((el) => getComputedStyle(el).getPropertyValue('--bar').trim().toLowerCase());
  expect(accent).toBe('#79c1b4');
  await expect(page.locator('[data-you-progress] [data-progress]')).toHaveCSS('--pyr-send', '#579388');
  await page.locator('[data-you-row="trophies"]').click();
  await expect(page.locator('[data-you-trophies]')).toBeVisible();
  await page.locator('[data-you-row="projects"]').click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.goto('/profile?page=progress');
  await page.locator('[data-you-row="lists"]').click();
  await expect(page).toHaveURL(/\/lists$/);
});

test('Progress with the game off: no Trophies row', async ({ page }) => {
  await setup(page, { game: false });
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...JSON.parse(readGym()), gym: { ...JSON.parse(readGym()).gym, game: false } }) }));
  await page.goto('/profile?page=progress');
  await expect(page.locator('[data-you-row="projects"]')).toBeVisible();
  await expect(page.locator('[data-you-row="trophies"]')).toHaveCount(0);
});

test('the chart reads as one image with its eight values', async ({ page }) => {
  await setup(page);
  await page.goto('/profile');
  await expect(page.locator('[data-you-chart]')).toHaveAttribute('role', 'img');
  await expect(page.locator('[data-you-chart]')).toHaveAttribute('aria-label', 'Sends per week, oldest first: 2, 5, 0, 8, 3, 6, 4, 14. This week: 14.');
});

test('the helix block holds its height so the rows do not jump', async ({ page }) => {
  await setup(page);
  await page.goto('/profile');
  expect((await page.locator('[data-you-helix]').boundingBox())!.height).toBeGreaterThanOrEqual(440);
});

test('the game off: no Divisions row', async ({ page }) => {
  await setup(page, { game: false });
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...JSON.parse(readGym()), gym: { ...JSON.parse(readGym()).gym, game: false } }) }));
  await page.goto('/profile');
  await expect(page.locator('[data-you-row="progress"]')).toBeVisible();
  await expect(page.locator('[data-you-row="divisions"]')).toHaveCount(0);
  await expect(page.locator('[data-you-row]')).toHaveCount(5);
});

test('a new climber: zeros, eight empty weeks, and the helix\'s empty state', async ({ page }) => {
  await setup(page, { empty: true, unread: 0 });
  await page.goto('/profile');
  for (const key of ['sends', 'week', 'walls']) await expect(page.locator(`[data-you-stat="${key}"]`)).toContainText('0');
  await expect(page.locator('[data-you-bar]')).toHaveCount(8);
  await expect(page.locator('[data-you-bar]').first()).toHaveAttribute('data-sends', '0');
  await expect(page.locator('[data-dna-style]')).toHaveText('No DNA yet');
  await expect(page.locator('[data-you-row="inbox"] [data-unread-dot]')).toHaveCount(0);
});

test('signed out: one sign-in action and no stat rows', async ({ page }) => {
  await setup(page, { me: null });
  await page.goto('/profile');
  await expect(page.locator('[data-you-signed-out]')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(1);
  await expect(page.locator('[data-you-stats], [data-you-chart], [data-you-row]')).toHaveCount(0);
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
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...JSON.parse(readGym()), gym: { ...JSON.parse(readGym()).gym, game: false } }) }));
  await page.goto('/settings');
  await expect(page.locator('[data-settings-account]')).toBeVisible();
  await expect(page.locator('[data-settings-account]').getByText('Your ink')).toHaveCount(0);
});

test('an unfinished climber profile still shows staff their Setter tools, on You and in Settings', async ({ page }) => {
  const unfinished = { ...ME, profileComplete: false, birthYear: null as unknown as number };
  await setup(page, { me: unfinished, setter: true });
  await page.goto('/profile');
  await expect(page.getByRole('link', { name: 'Finish profile' })).toBeVisible();
  await expect(page.locator('[data-setter-entry]')).toBeVisible();
  await page.goto('/settings');
  await expect(page.locator('[data-settings-account] [data-setter-entry]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
});

import { readFileSync } from 'node:fs';
const readGym = () => readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
