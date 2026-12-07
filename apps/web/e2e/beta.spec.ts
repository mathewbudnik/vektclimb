import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { BetaClip, GymPayload, SessionDetail } from '@vekt/shared';
import { ME, mockProfile } from './profile.fixture';
import { waitForMapReady } from './ready';

// Beta on the wall sheet and the session page, against a mocked /api/beta. The clip media is a 2 s testsrc mp4.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const gym = JSON.parse(fixture) as GymPayload;
const video = readFileSync(new URL('./fixtures/beta-tiny.mp4', import.meta.url));
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const clip = (id: string, over: Partial<BetaClip> = {}): BetaClip => ({
  id,
  userId: `u-${id}`,
  name: id === 'b1' ? 'Lena K.' : 'Marco',
  own: false,
  kind: 'send',
  durationMs: 2000,
  createdAt: Date.UTC(2026, 11, 4, 18),
  videoUrl: `/api/beta/media/${id}/video?exp=1&sig=s`,
  posterUrl: null,
  ...over,
});

/** A stateful /api/beta: two clips on every climb, then yours once a PUT lands. */
async function mockBeta(page: Page, enabled = true) {
  const net = { puts: [] as { url: string; type: string | undefined }[], posted: false };
  await page.route('**/api/beta/**', async (r) => {
    const req = r.request();
    const { pathname, searchParams } = new URL(req.url());
    if (pathname === '/api/beta/status') return json(r, { enabled });
    if (pathname === '/api/beta/counts') {
      const ids = (searchParams.get('climbs') ?? '').split(',').filter(Boolean);
      return json(r, { enabled, counts: enabled ? Object.fromEntries(ids.map((id) => [id, 2])) : {} });
    }
    if (pathname.startsWith('/api/beta/media/')) return r.fulfill({ status: 200, contentType: 'video/mp4', body: video });
    if (pathname.startsWith('/api/beta/climbs/') && req.method() === 'PUT') {
      net.puts.push({ url: pathname, type: req.headers()['content-type'] });
      net.posted = true;
      return json(r, { id: 'mine' }, 201);
    }
    if (pathname.startsWith('/api/beta/clips/') && req.method() === 'PUT') return r.fulfill({ status: 204 });
    if (pathname.startsWith('/api/beta/climbs/')) {
      const clips = [clip('b1'), clip('b2', { kind: 'try' })];
      if (net.posted) clips.unshift(clip('mine', { own: true, userId: ME.id, name: ME.displayName }));
      return json(r, { enabled, clips: enabled ? clips : [] });
    }
    return json(r, { error: 'not_mocked' }, 404);
  });
  return net;
}

async function signedInMap(page: Page, me: typeof ME | null = ME) {
  await page.addInitScript(() => localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true })));
  await mockProfile(page, me);
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/me/sent?*', (r) => json(r, { climbIds: [] }));
}

async function openArch(page: Page) {
  await page.goto('/');
  await waitForMapReady(page);
  const wall = gym.walls.find((w) => w.name === 'Arch') ?? gym.walls[0]!;
  await page.locator(`[data-layer="base"] [data-wall-id="${wall.id}"]`).focus();
  await page.keyboard.press('Enter');
  const sheet = page.locator('[data-wall-sheet]');
  await expect(sheet).toBeVisible();
  return sheet;
}

test('a picked climb shows its beta; add a clip, then watch one', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signedInMap(page);
  const net = await mockBeta(page);
  const sheet = await openArch(page);

  const row = sheet.locator('[data-climb-row]').first();
  // The row's grey line counts the clips on it.
  await expect(sheet.locator('[data-climb-beta]').first()).toHaveAttribute('data-climb-beta', '2');
  await expect(sheet.locator('[data-climb-beta]').first()).toHaveText('2 beta');
  await row.click();
  await expect(row).toHaveAttribute('aria-pressed', 'true');

  const strip = sheet.locator('[data-beta-strip]');
  await expect(strip).toBeVisible();
  await expect(strip.locator('[data-beta-clip]')).toHaveCount(2);
  await expect(strip).toContainText('2 clips');

  // Add beta: pick the file, post it as a try (not sent yet), and the PUT carries the video type.
  await strip.locator('[data-beta-add]').click();
  const add = page.locator('[data-beta-add-sheet]');
  await expect(add).toBeVisible();
  await add.locator('input[type="file"]').setInputFiles(new URL('./fixtures/beta-tiny.mp4', import.meta.url).pathname);
  await add.getByRole('button', { name: 'Post beta' }).click();
  await expect(add).toHaveCount(0);
  expect(net.puts).toHaveLength(1);
  expect(net.puts[0]!.type).toBe('video/mp4');
  await expect(strip.locator('[data-beta-clip]')).toHaveCount(3);
  await expect(strip.locator('[data-beta-clip]').first()).toContainText('Your beta');

  // A tile opens the player; the picked row stays picked under it.
  await strip.locator('[data-beta-clip="b1"]').click();
  const player = page.locator('[data-beta-player]');
  await expect(player).toBeVisible();
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: info.outputPath('player.png') });
  await player.getByRole('button', { name: 'Close' }).click();
  await expect(player).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await expect(strip).toBeVisible();
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: info.outputPath('strip.png') });
  expect(errors).toEqual([]);
});

test('beta off, signed in: no strip, no count', async ({ page }) => {
  await signedInMap(page);
  await mockBeta(page, false);
  const sheet = await openArch(page);
  await sheet.locator('[data-climb-row]').first().click();
  await expect(sheet.locator('[data-climb-row]').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.locator('[data-beta-strip]')).toHaveCount(0);
  await expect(sheet.locator('[data-climb-beta]')).toHaveCount(0);
  await expect(sheet).not.toContainText('Sign in to watch beta');
});

test('beta off, signed out: no "Sign in to watch beta" line', async ({ page }) => {
  await signedInMap(page, null);
  await mockBeta(page, false);
  const sheet = await openArch(page);
  await sheet.locator('[data-climb-row]').first().click();
  await expect(sheet.locator('[data-climb-row]').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.locator('[data-beta-strip]')).toHaveCount(0);
});

test('beta on, signed out: the picked climb says to sign in', async ({ page }) => {
  await signedInMap(page, null);
  await mockBeta(page);
  const sheet = await openArch(page);
  await sheet.locator('[data-climb-row]').first().click();
  await expect(sheet.locator('[data-beta-strip]')).toHaveText('Sign in to watch beta');
});

const SESSION_ID = `${ME.id}:sst:2026-11-26`;
const detail: SessionDetail = {
  id: SESSION_ID,
  person: { userId: ME.id, name: ME.displayName, ink: 'teal', grade: 'V4', followable: false, following: false },
  own: true,
  private: false,
  gym: 'sst',
  day: '2026-11-26',
  startAt: Date.UTC(2026, 10, 27, 0),
  minutes: null,
  sends: 2,
  flashes: 0,
  hardest: 'V5',
  piecesTaken: [],
  pieceNames: [],
  climbs: [
    { ascentId: 'a1', climbId: 'c1', clipId: 'b1', at: 1, grade: 'V5', hold: 'Purple', holdHex: '#7F0F7E', wall: 'Arch', flash: false, scored: true, reason: null },
    { ascentId: 'a2', climbId: 'c2', clipId: null, at: 2, grade: 'V4', hold: 'Red', holdHex: null, wall: 'Cave', flash: false, scored: true, reason: null },
  ],
  reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] },
  comments: [],
};

test('session page: a climb with a clip has a play mark that opens the player at that clip', async ({ page }) => {
  await mockProfile(page, ME);
  await mockBeta(page);
  await page.route(`**/api/sessions/${ME.id}/sst/2026-11-26`, (r) => json(r, detail));
  await page.goto(`/session/${encodeURIComponent(SESSION_ID)}`);
  const play = page.getByRole('button', { name: 'Watch beta, V5 Arch' });
  await expect(play).toBeVisible();
  await expect(page.locator('[data-session-climb="a2"] [data-session-beta]')).toHaveCount(0);
  const box = await play.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await play.click();
  const player = page.locator('[data-beta-player]');
  await expect(player).toBeVisible();
  await expect(player).toContainText('Lena K.');
  await player.getByRole('button', { name: 'Close' }).click();
  await expect(player).toHaveCount(0);
});
