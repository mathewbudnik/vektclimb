import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { CREW, layer } from './crew.fixture';
import { board, rows } from './fixtures/league';
import { SIDES, territoryBase, territoryState } from './areas.fixture';
import { ZERO_PROFILE } from './profile.fixture';
import { waitForMapReady } from './ready';

// The "…" person menu (C1 safety): Report and Block from a league row, the report sheet, and Settings'
// Blocked climbers list. All data is mocked; the POST bodies are what the worker's routes read.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
const ME = {
  id: 'me',
  displayName: 'Mat',
  birthYear: 1990,
  profileComplete: true, termsAccepted: true,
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
  // Reported: the name reads "A climber" for you now, but the "…" stays, so you can still block them later.
  await expect(row).toContainText('A climber');
  await row.getByRole('button', { name: 'More for A climber' }).click();
  const again = page.getByRole('dialog', { name: 'A climber' });
  await expect(again.locator('[data-reported]')).toHaveText('Reported');
  await expect(again.getByRole('button', { name: 'Report' })).toHaveCount(0);
  await expect(again.getByRole('button', { name: 'Block' })).toBeVisible();
});

test('report, Done, then the "…" still offers Block', async ({ page }) => {
  const calls = await serve(page);
  await page.goto('/stack');
  const row = page.locator('[data-row="p1"]');
  await row.getByRole('button', { name: 'More for Ana' }).click();
  await page.getByRole('button', { name: 'Report' }).click();
  await page.getByRole('radio', { name: 'Spam' }).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(row).toContainText('A climber');
  await row.getByRole('button', { name: 'More for A climber' }).click();
  await page.getByRole('button', { name: 'Block' }).click();
  await page.getByRole('button', { name: 'Block', exact: true }).click();
  expect(calls.blocks).toEqual([{ userId: 'p1' }]);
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
  // The 44 px target sits in a fixed column, so a row with the menu is the same height as one without (p2 and p3 both have a divider; p1 has none).
  const [withMenu, without] = await Promise.all([page.locator('[data-row="p2"]').boundingBox(), page.locator('[data-row="p3"]').boundingBox()]);
  expect(Math.round(withMenu!.height)).toBe(Math.round(without!.height));
  const btn = await page.locator('[data-row="p1"]').getByRole('button', { name: 'More for Ana' }).boundingBox();
  expect(btn!.height).toBeGreaterThanOrEqual(44);
  expect(btn!.width).toBeGreaterThanOrEqual(44);
});

test('Settings, Crew roster: a crewmate has the menu with Block, you do not', async ({ page }) => {
  await serve(page, { ...ME, crewId: 'crew1' });
  await page.goto('/settings');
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
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [layer('Arch', 'Bo')], asOf: Date.now() }));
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
  // Reported: the FA name reads as no name for you, and its "…" is gone.
  await expect(wallSheet.locator('[data-feature]')).toContainText('First ascent open');
  await expect(wallSheet.locator('[data-feature]')).not.toContainText('Sunday Drive');
  await expect(page.getByRole('button', { name: 'More for Sunday Drive' })).toHaveCount(0);

  await wallSheet.getByRole('button', { name: 'More for Bo' }).click();
  await expect(page.getByRole('dialog', { name: 'Bo' }).getByRole('button', { name: 'Block' })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  // An FA you named has no menu.
  profile = { ...ZERO_PROFILE, faNames: [{ climbId: fa.id, name: 'Sunday Drive', wall: 'Arch' }] };
  await page.route('**/api/reports/mine', (r) => json(r, { items: [] })); // a fresh viewer: nothing reported
  await page.reload();
  await waitForMapReady(page);
  await page.mouse.click(face.x, face.y);
  await expect(page.getByRole('dialog', { name: 'Arch' }).locator('[data-feature]')).toContainText('First ascent Sunday Drive');
  await expect(page.getByRole('button', { name: 'More for Sunday Drive' })).toHaveCount(0);
});

test('the Zones sheet: Report a crew from its area row; not your own crew, not "A crew"', async ({ page }) => {
  const calls = await serve(page, { ...ME, crewId: 'crew1', tier: { tier: 'BASE', provisional: false } });
  const t = territoryBase();
  const holders: Record<string, string> = { 'sst-r4507': 'cX', 'sst-r4490': 'cY' };
  t.areas = t.areas.map((a) => (holders[a.regionId] ? { ...a, holder: holders[a.regionId]!, counts: { [holders[a.regionId]!]: 1 }, open: a.open + Object.values(a.counts).reduce((n, c) => n + c, 0) - 1 } : a));
  const state = { ...territoryState(t), sides: { ...SIDES, cX: { name: 'Night Shift', crew: true }, cY: { name: 'A crew', crew: true } } };
  await page.route('**/api/gyms/sst/state', (r) => json(r, { layers: [], asOf: Date.now(), ...state }));
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
  await page.goto('/');
  await waitForMapReady(page);
  await page.locator('[data-open-zones]').click();

  const row = (id: string) => page.locator('[data-gym-sheet] li').filter({ has: page.locator(`[data-area-row="${id}"]`) });
  const night = row('sst-r4507');
  await expect(night).toContainText('Night Shift');
  await expect(row('sst-r4500').getByRole('button', { name: /^More for/ })).toHaveCount(0); // your own crew
  await expect(row('sst-r4490').getByRole('button', { name: /^More for/ })).toHaveCount(0); // "A crew"
  await expect(row('sst-r4503').getByRole('button', { name: /^More for/ })).toHaveCount(0); // a player, not a crew
  // The 44 px target sits beside the row's button without making the row taller.
  const [li, btn] = await Promise.all([night.boundingBox(), night.locator('[data-area-row]').boundingBox()]);
  expect(Math.round(li!.height)).toBe(Math.round(btn!.height) + 1); // + the 1 px top rule

  await night.getByRole('button', { name: 'More for Night Shift' }).click();
  await expect(page.locator('[data-sheet-view]')).toHaveAttribute('data-sheet-view', 'gym'); // the row's own tap didn't fire
  const sheet = page.getByRole('dialog', { name: 'Night Shift' });
  await expect(sheet.getByRole('button', { name: 'Block' })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Report' }).click();
  await page.getByRole('radio', { name: 'Spam' }).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText("Thanks. We'll take a look.")).toBeVisible();
  expect(calls.reports).toEqual([{ targetType: 'crew', targetId: 'cX', reason: 'spam' }]);
  // Reported: the crew reads "A crew" for you, and its "…" is gone.
  await page.keyboard.press('Escape');
  await expect(night.locator('[data-holder]')).toHaveText('A crew');
  await expect(night.getByRole('button', { name: /^More for/ })).toHaveCount(0);
});

test('the reasons are one tab stop and the arrow keys move the choice', async ({ page }) => {
  await serve(page);
  await page.goto('/stack');
  await page.locator('[data-row="p1"]').getByRole('button', { name: 'More for Ana' }).click();
  await page.getByRole('button', { name: 'Report' }).click();
  const group = page.getByRole('radiogroup');
  await expect(group.locator('[tabindex="0"]')).toHaveCount(1);
  await page.getByRole('radio', { name: 'Spam' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Harassment or bullying' })).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Harassment or bullying' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('radio', { name: 'Something else' })).toBeFocused();
  await expect(group.locator('[tabindex="0"]')).toHaveCount(1);
  await expect(page.getByRole('textbox', { name: 'Note' })).toBeVisible();
});
