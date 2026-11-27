import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { CREW, layer } from './crew.fixture';
import { board, rows } from './fixtures/league';
import { ZERO_PROFILE } from './profile.fixture';
import { waitForMapReady } from './ready';

// The "…" person menu (C1 safety): Report and Block from a league row, the report sheet, and Settings'
// Blocked climbers list. All data is mocked; the POST bodies are what the worker's routes read.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const ME = {
  id: 'me',
  displayName: 'Mat',
  birthYear: 1990,
  profileComplete: true,
  tier: { tier: 'CORE', provisional: false },
  kaya: { linked: false },
  crewId: null as string | null,
  showName: true,
  grade: { consistent: null, hardest: null },
};
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

type Calls = { reports: unknown[]; blocks: unknown[]; unblocks: string[] };

async function serve(page: Page, me = ME, leagueRows = rows(12, 6)) {
  const calls: Calls = { reports: [], blocks: [], unblocks: [] };
  const reported: { targetType: string; targetId: string }[] = [];
  let blocked: { userId: string; displayName: string }[] = [];
  await page.route('**/api/auth/providers', (r) => json(r, { google: false, magicLink: false, preview: true }));
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: Date.now() }));
  await page.route('**/api/gyms/sst/league*', (r) => json(r, board({ rows: leagueRows })));
  await page.route('**/api/me?gym=*', (r) => json(r, me));
  await page.route('**/api/crews/mine*', (r) => (me.crewId ? json(r, CREW) : json(r, { error: 'not_in_crew' }, 404)));
  await page.route('**/api/reports/mine', (r) => json(r, { items: reported }));
  await page.route('**/api/reports', (r) => {
    const body = r.request().postDataJSON() as { targetType: string; targetId: string };
    calls.reports.push(body);
    reported.push({ targetType: body.targetType, targetId: body.targetId });
    return json(r, { ok: true });
  });
  await page.route('**/api/blocks', (r) => {
    if (r.request().method() === 'GET') return json(r, { blocked });
    const body = r.request().postDataJSON() as { userId: string };
    calls.blocks.push(body);
    blocked = [...blocked, { userId: body.userId, displayName: 'Ana' }];
    return json(r, { ok: true });
  });
  await page.route('**/api/blocks/*', (r) => {
    const id = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop()!);
    calls.unblocks.push(id);
    blocked = blocked.filter((b) => b.userId !== id);
    return json(r, { ok: true });
  });
  return calls;
}

test('a league row: Report for harassment, the thanks line, then Block with its confirm', async ({ page }) => {
  const calls = await serve(page);
  await page.goto('/stack');
  const row = page.locator('[data-row="p1"]');
  await expect(row).toContainText('Ana');

  await row.getByRole('button', { name: 'More for Ana' }).click();
  const sheet = page.getByRole('dialog', { name: 'Ana' });
  await expect(sheet.getByRole('button', { name: 'Report' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Block' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Report' }).click();

  const reasons = page.getByRole('radio');
  await expect(reasons).toHaveText(['Spam', 'Harassment or bullying', 'Hate', 'Sexual content', 'Violence or threats', 'Impersonation', 'Something else']);
  await expect(page.getByRole('textbox', { name: 'Note' })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Harassment or bullying' }).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText("Thanks. We'll take a look.")).toBeVisible();
  expect(calls.reports).toEqual([{ targetType: 'player', targetId: 'p1', reason: 'harassment' }]);

  await page.getByRole('button', { name: 'Block' }).click();
  await expect(page.getByText("They won't be able to see your posts or reach you. They won't be told.")).toBeVisible();
  await page.getByRole('button', { name: 'Block', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(calls.blocks).toEqual([{ userId: 'p1' }]);
  // Reported: the name reads "A climber" for you now, and there's nobody nameable left to act on.
  await expect(row).toContainText('A climber');
  await expect(row.getByRole('button', { name: /^More for/ })).toHaveCount(0);
});

test('Something else opens a 200-character note that is sent with the report', async ({ page }) => {
  const calls = await serve(page);
  await page.goto('/stack');
  await page.locator('[data-row="p2"]').getByRole('button', { name: 'More for Sam' }).click();
  await page.getByRole('button', { name: 'Report' }).click();
  await page.getByRole('radio', { name: 'Something else' }).click();
  const note = page.getByRole('textbox', { name: 'Note' });
  await expect(note).toHaveAttribute('maxlength', '200');
  await note.fill('Keeps naming FAs after me');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText("Thanks. We'll take a look.")).toBeVisible();
  expect(calls.reports).toEqual([{ targetType: 'player', targetId: 'p2', reason: 'other', note: 'Keeps naming FAs after me' }]);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('no menu on your own row or on an "A climber" who is not your crewmate; the menu leaves the row as it was', async ({ page }) => {
  const r = rows(12, 6);
  r[2] = { ...r[2]!, displayName: 'A climber' };
  await serve(page, ME, r);
  await page.goto('/stack');
  await expect(page.locator('[data-row="p1"]').getByRole('button', { name: 'More for Ana' })).toBeVisible();
  await expect(page.locator('[data-me-row]').getByRole('button', { name: /^More for/ })).toHaveCount(0);
  await expect(page.locator('[data-row="p3"]').getByRole('button', { name: /^More for/ })).toHaveCount(0);
  // The 44 px target overhangs the name line rather than growing the row.
  const [withMenu, without] = await Promise.all([page.locator('[data-row="p1"]').boundingBox(), page.locator('[data-row="p3"]').boundingBox()]);
  expect(Math.round(withMenu!.height)).toBe(Math.round(without!.height));
  const btn = await page.locator('[data-row="p1"]').getByRole('button', { name: 'More for Ana' }).boundingBox();
  expect(btn!.height).toBeGreaterThanOrEqual(44);
  expect(btn!.width).toBeGreaterThanOrEqual(44);
});

test('Crew roster: a crewmate has the menu with Block, you do not', async ({ page }) => {
  await serve(page, { ...ME, crewId: 'crew1' });
  await page.goto('/crew');
  const roster = page.locator('[data-roster]');
  await expect(roster).toContainText('Ada');
  await expect(roster.getByRole('button', { name: 'More for Mat' })).toHaveCount(0);
  const [mine, ada] = await Promise.all([roster.locator('li').nth(0).boundingBox(), roster.locator('li').nth(1).boundingBox()]);
  expect(Math.round(ada!.height)).toBe(Math.round(mine!.height));
  await roster.getByRole('button', { name: 'More for Ada' }).click();
  await expect(page.getByRole('dialog', { name: 'Ada' }).getByRole('button', { name: 'Block' })).toBeVisible();
});

test('Settings lists blocked climbers under Privacy and Unblock removes them', async ({ page }) => {
  const calls = await serve(page);
  await page.goto('/stack');
  await page.locator('[data-row="p1"]').getByRole('button', { name: 'More for Ana' }).click();
  await page.getByRole('button', { name: 'Block' }).click();
  await page.getByRole('button', { name: 'Block', exact: true }).click();
  expect(calls.blocks).toEqual([{ userId: 'p1' }]);

  await page.goto('/settings');
  const list = page.getByRole('list', { name: 'Blocked climbers' });
  await expect(list).toContainText('Ana');
  await list.getByRole('button', { name: 'Unblock Ana' }).click();
  await expect(page.getByText('Nobody blocked.')).toBeVisible();
  expect(calls.unblocks).toEqual(['p1']);
});

test('the wall sheet: "…" on the holder line, and Report only on an FA name you did not give', async ({ page }) => {
  const gym = JSON.parse(fixture) as GymPayload;
  const arch = gym.walls.find((w) => w.name === 'Arch')!;
  const fa = gym.climbs.find((c) => c.wallId === arch.id)!;
  Object.assign(fa, { isFeature: true, faName: 'Sunday Drive' });
  const calls = await serve(page);
  let profile = ZERO_PROFILE;
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(gym) }));
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [layer('Arch', 'CORE', 'Bo')], asOf: Date.now() }));
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
  await page.route('**/api/me/profile', (r) => json(r, profile));
  await page.goto('/');
  await waitForMapReady(page);
  const face = await page.locator(`[data-layer="base"] [data-wall-id="${arch.id}"] [data-face]`).evaluateAll((els) =>
    els.map((el) => el.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height).map((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }))[0]!,
  );
  await page.mouse.click(face.x, face.y);
  const wallSheet = page.getByRole('dialog', { name: 'Arch' });
  await expect(wallSheet.locator('[data-race]')).toContainText('Bo');

  await wallSheet.getByRole('button', { name: 'More for Sunday Drive' }).click();
  const faSheet = page.getByRole('dialog', { name: 'Sunday Drive' });
  await expect(faSheet.getByRole('button', { name: 'Report' })).toBeVisible();
  await expect(faSheet.getByRole('button', { name: 'Block' })).toHaveCount(0);
  await faSheet.getByRole('button', { name: 'Report' }).click();
  await page.getByRole('radio', { name: 'Spam' }).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText("Thanks. We'll take a look.")).toBeVisible();
  await expect(page.getByRole('button', { name: 'Block' })).toHaveCount(0);
  expect(calls.reports).toEqual([{ targetType: 'fa', targetId: fa.id, reason: 'spam' }]);
  // Escape closes the report sheet, not the wall sheet under it.
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-person-sheet]')).toHaveCount(0);
  await expect(wallSheet).toBeVisible();

  await wallSheet.getByRole('button', { name: 'More for Bo' }).click();
  await expect(page.getByRole('dialog', { name: 'Bo' }).getByRole('button', { name: 'Block' })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  // An FA you named has no menu.
  profile = { ...ZERO_PROFILE, faNames: [{ climbId: fa.id, name: 'Sunday Drive', wall: 'Arch' }] };
  await page.reload();
  await waitForMapReady(page);
  await page.mouse.click(face.x, face.y);
  await expect(page.getByRole('dialog', { name: 'Arch' }).locator('[data-feature]')).toContainText('First ascent Sunday Drive');
  await expect(page.getByRole('button', { name: 'More for Sunday Drive' })).toHaveCount(0);
});
