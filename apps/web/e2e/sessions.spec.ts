import { expect, test } from '@playwright/test';
import { ME, mockGameOn, mockProfile } from './profile.fixture';

// PROFILE > Sessions: weekly line, one card per gym-day, each a link to its session page. All data is mocked.

const weeks = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'].map((weekStart, i) => ({
  weekStart,
  sends: i === 7 ? 4 : 0,
}));
const climb = (n: number, o: Record<string, unknown> = {}) => ({
  ascentId: `a${n}`, climbId: `c${n}`, clipId: null, at: 1_795_000_000_000 + n, grade: 'V4', hold: 'Purple', wall: 'The Arch', flash: false, scored: true, reason: null, ...o,
});
const SESSIONS = {
  sessions: [
    {
      gym: 'sst', day: '2026-11-26', start: 1, end: 2, sends: 4, flashes: 1, scored: 2, xp: 40, walls: ['The Arch', 'Cave'],
      climbs: [climb(1, { flash: true }), climb(2), climb(3, { scored: false, reason: 'outside_hours' }), climb(4, { scored: false, reason: 'held' })],
    },
    { gym: 'sst', day: '2026-11-20', start: 1, end: 2, sends: 1, flashes: 0, scored: 1, xp: 10, walls: ['Cave'], climbs: [climb(5, { wall: 'Cave' })] },
  ],
  weeks,
};
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

test('cards render and link to their session pages', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) => r.fulfill(json(SESSIONS)));
  await page.goto('/profile');
  const card = page.locator('[data-session="2026-11-26"]');
  await expect(card).toContainText('Thu 26 Nov');
  await expect(card).toContainText('The Arch, Cave');
  await expect(card).toContainText('4 sends · 1 flash');
  await expect(card).toContainText('+40 XP');
  await expect(card).toContainText('2 not scored');
  await expect(page.locator('[data-session]')).toHaveCount(2);
  const link = card.locator('a[data-session-link]');
  await expect(link).toHaveAttribute('href', `/session/${encodeURIComponent(`${ME.id}:sst:2026-11-26`)}`);
  expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/session/${encodeURIComponent(`${ME.id}:sst:2026-11-26`)}$`));
});

test('two sessions on the same day at two gyms are two cards, each naming its gym', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text())); // unmocked requests 502 under preview
  const sameDay = {
    sessions: [
      { ...SESSIONS.sessions[0]!, gym: 'sst' },
      { ...SESSIONS.sessions[0]!, gym: 'memorial', walls: ['Entryway'], sends: 2, flashes: 0, scored: 2, xp: 20, climbs: [climb(9, { wall: 'Entryway' })] },
    ],
    weeks,
  };
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) => r.fulfill(json(sameDay)));
  await page.goto('/profile');
  const cards = page.locator('[data-session]');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText('Silver Street');
  await expect(cards.nth(1)).toContainText('Memorial City');
  await expect(cards.nth(1)).toContainText('Entryway');
  const hrefs = await cards.locator('a[data-session-link]').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  expect(hrefs).toEqual([`/session/${encodeURIComponent(`${ME.id}:sst:2026-11-26`)}`, `/session/${encodeURIComponent(`${ME.id}:memorial:2026-11-26`)}`]);
  expect(errors).toEqual([]);
});

test('tries show on the card, and a day with only tries is a session that opens', async ({ page }) => {
  const withTries = {
    sessions: [
      { ...SESSIONS.sessions[0]!, tries: 7, climbs: [climb(1, { grade: 'V6', sentOnTry: 5 }), climb(2, { flash: true, sentOnTry: 1 })] },
      { gym: 'sst', day: '2026-11-23', start: 1, end: 2, sends: 0, flashes: 0, scored: 0, xp: 0, walls: ['Cave'], tries: 6, climbs: [] },
    ],
    weeks,
  };
  const triesOnly = {
    id: `${ME.id}:sst:2026-11-23`, person: { userId: ME.id, name: 'Mat', ink: null, grade: null, followable: false, following: false }, own: true, private: false,
    gym: 'sst', day: '2026-11-23', startAt: 1_795_000_000_000, minutes: null, sends: 0, flashes: 0, hardest: null, piecesTaken: [], pieceNames: [], climbs: [], tries: 6,
    reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] }, comments: [],
  };
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) => r.fulfill(json(withTries)));
  await page.route('**/api/me/session-privacy', (r) => r.fulfill(json({ private: [] })));
  await page.route('**/api/sessions/me/sst/2026-11-23', (r) => r.fulfill(json(triesOnly)));
  await page.goto('/profile');
  const card = page.locator('[data-session="2026-11-26"]');
  await expect(card).toContainText('4 sends · 1 flash · 7 tries');
  await expect(card.locator('[data-session-tries]')).toHaveText('V6 on the 5th try');
  const tried = page.locator('[data-session="2026-11-23"]');
  await expect(tried).toContainText('Cave · 6 tries');
  await expect(tried).not.toContainText('XP');
  await expect(tried).not.toContainText('0 sends');
  await tried.locator('a[data-session-link]').click();
  await expect(page.locator('[data-session-page]')).toContainText('Tries6');
  await expect(page.locator('[data-session-climbs]')).toHaveCount(0);
});

test('empty state', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) => r.fulfill(json({ sessions: [], weeks })));
  await page.goto('/profile');
  await expect(page.getByText('No sessions yet. Log a climb and it shows up here.')).toBeVisible();
});

test('error state retries and recovers', async ({ page }) => {
  let fail = true;
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) => r.fulfill(fail ? json({ error: 'boom' }, 500) : json(SESSIONS)));
  await page.goto('/profile');
  await expect(page.locator('[data-sessions-error]')).toBeVisible();
  fail = false;
  await page.locator('[data-sessions-error]').getByRole('button', { name: 'Retry' }).click(); // the Grade pyramid has its own Retry
  await expect(page.locator('[data-session]')).toHaveCount(2);
});

// Feed (spec 2026-12-04-feed, call 6): each session has a private switch. Default is public; it applies at once.
test('each session has a private switch that reads and saves its state', async ({ page }) => {
  await mockProfile(page, ME);
  await mockGameOn(page); // the note's territory line shows with the game on
  await page.route('**/api/me/sessions', (r) => r.fulfill(json(SESSIONS)));
  let privateIds = [`${ME.id}:sst:2026-11-20`];
  const puts: { url: string; body: unknown }[] = [];
  await page.route('**/api/me/session-privacy', (r) => r.fulfill(json({ private: privateIds })));
  await page.route('**/api/sessions/*/*/privacy', (r) => {
    const body = r.request().postDataJSON() as { private: boolean };
    puts.push({ url: new URL(r.request().url()).pathname, body });
    const id = `${ME.id}:sst:2026-11-26`;
    privateIds = body.private ? [...privateIds, id] : privateIds.filter((p) => p !== id);
    return r.fulfill(json({ ok: true }));
  });
  await page.goto('/profile');
  const newer = page.locator('[data-session="2026-11-26"]');
  const older = page.locator('[data-session="2026-11-20"]');
  const sw = newer.getByRole('switch', { name: 'Keep this session private' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(older.getByRole('switch', { name: 'Keep this session private' })).toHaveAttribute('aria-checked', 'true');
  await expect(newer).toContainText('Hidden from the feed. Walls you take still show your name.');
  const box = (await sw.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(28); // the switch's own hit area overhangs it to 44 px (after:-inset-y-2)
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => puts).toEqual([{ url: '/api/sessions/sst/2026-11-26/privacy', body: { private: true } }]);
  // The switch saves in place; it doesn't follow the row's link.
  await expect(page).toHaveURL(/\/profile$/);
});

test('a failed save puts the switch back and says so', async ({ page }) => {
  await mockProfile(page, ME);
  await page.route('**/api/me/sessions', (r) => r.fulfill(json(SESSIONS)));
  await page.route('**/api/me/session-privacy', (r) => r.fulfill(json({ private: [] })));
  await page.route('**/api/sessions/*/*/privacy', (r) => r.fulfill(json({ error: 'boom' }, 500)));
  await page.goto('/profile');
  const card = page.locator('[data-session="2026-11-26"]');
  const sw = card.getByRole('switch', { name: 'Keep this session private' });
  await sw.click();
  await expect(card.getByRole('alert')).toContainText('Couldn’t save. Try again.');
  await expect(sw).toHaveAttribute('aria-checked', 'false');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`private switch screenshot (${scheme})`, async ({ page }, info) => {
    await page.addInitScript((m) => localStorage.setItem('vekt.theme', m), scheme);
    await mockProfile(page, ME);
    await page.route('**/api/me/sessions', (r) => r.fulfill(json(SESSIONS)));
    await page.route('**/api/me/session-privacy', (r) => r.fulfill(json({ private: [`${ME.id}:sst:2026-11-20`] })));
    await page.goto('/profile');
    const list = page.locator('[data-sessions]');
    await list.scrollIntoViewIfNeeded();
    await expect(list.getByRole('switch')).toHaveCount(2);
    await page.screenshot({ path: `test-results/feed-task12/you-sessions-${info.project.name}-${scheme}.png` });
  });
}
