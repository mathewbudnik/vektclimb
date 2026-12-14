import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { CREW, ME_IN_CREW, mockCrew } from './crew.fixture';
import { board, rows } from './fixtures/league';
import { ME, PROGRESS, mockProfile } from './profile.fixture';

const gymFixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');

test.describe('Division ranks', () => {
  // The app bar's bell and You's Sessions section fetch these; empty is enough here.
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/me/inbox?gym=*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [], unread: 0 }) }));
    await page.route('**/api/me/sessions', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ sessions: [], weeks: [] }) }));
    // The shell prefetches the profile at idle.
    await page.route('**/api/me/profile', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(PROGRESS) }));
    // Safety (C1): what you reported, and who you blocked.
    await page.route('**/api/reports/mine', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [] }) }));
    await page.route('**/api/blocks', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ blocked: [] }) }));
    // You asks whether the account is setter staff (not here), and Settings lists past imports (none).
    await page.route('**/api/setter/me', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ email: 'mat@example.com', gyms: [] }) }));
    await page.route('**/api/me/imports', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ imports: [] }) }));
    // You's division card reads the league board for its XP-to-next line; a test that needs its own board routes it later.
    await page.route('**/api/gyms/sst/league?*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(board({ floor: 6, up: 4, rows: rows(12, 3) })) }));
  });

  test('Divisions stack upgrades slabs Bronze->Alphane, shows crests and Alphane promotion reveal', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    let seen = false;
    await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymFixture }));
    await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers: [], asOf: Date.now() }) }));
    await page.route('**/api/gyms/sst/league/seen', (r) => {
      seen = true;
      return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
    });
    await page.route('**/api/gyms/sst/league?*', (r) => {
      const u = new URL(r.request().url());
      const floor = Number(u.searchParams.get('floor') ?? 8);
      return r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(
          board({
            floor,
            up: floor < 8 ? 5 : 0,
            down: floor > 0 ? 5 : 0,
            rows: rows(12, floor === 8 ? 2 : null).map((row, idx) => ({
              ...row,
              maxFloor: Math.max(floor, 8 - (idx % 3)),
            })),
            tierCounts: [64, 52, 41, 33, 24, 16, 11, 6, 3],
            me: { floor: 8, maxFloor: 8, rank: 2 },
            lastResult: seen
              ? null
              : {
                  fromFloor: 7,
                  toFloor: 8,
                  rank: 1,
                  veks: 940,
                  result: 'up',
                  podiums: [{ place: 1, area: 'Portside', xp: 30 }],
                },
          }),
        ),
      });
    });
    await page.route('**/api/me?gym=*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(ME) }));
    await page.route('**/api/checkin*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ state: 'not_at_gym', day: '2026-12-04' }) }));

    const tag = testInfo.project.name;
    await page.goto('/stack');
    await expect(page.locator('[data-week-result="up"]')).toBeVisible();
    await expect(page.locator('[data-week-result="up"]').getByText('Chironico, Swiss Alps')).toHaveCount(0);
    await page.waitForTimeout(450);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-week-result-alphane.png`) });

    await page.getByRole('button', { name: 'Continue' }).click();
    // Phones have no stack; desktop shows it beside the board.
    const narrow = page.viewportSize()!.width < 1024;
    if (narrow) await expect(page.locator('figure')).toHaveCount(0);
    else await expect(page.locator('[data-plane]')).toHaveCount(9);
    await expect(page.getByRole('heading', { name: 'Alphane League', exact: true })).toBeVisible();
    // Alphane has no floor above: only the drop line stays.
    await expect(page.locator('[data-zone="up"]')).toHaveCount(0);
    await expect(page.locator('[data-zone="down"]')).toHaveText('Bottom 5 drop to Terranova');
    await page.waitForTimeout(850);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-stack-alphane.png`) });

    // Switch down to Jade (floor 6) from the all-divisions sheet to inspect its crest.
    await page.locator('[data-divisions-open]').click();
    await expect(page.locator('[data-division-row]')).toHaveCount(9);
    await page.locator('[data-division-row="6"]').click();
    await expect(page.getByRole('heading', { name: 'Jade League', exact: true })).toBeVisible();
    await page.waitForTimeout(750);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-stack-jade.png`) });

    expect(errors).toEqual([]);
  });

  test('Profile shows Career Level separate from Division Peak, and Crew shows member crests', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    const tag = testInfo.project.name;
    await mockProfile(page, ME, {
      ...PROGRESS,
      division: {
        floor: 6,
        maxFloor: 8,
        rank: 3,
        veksThisWeek: 510,
        promotions: 8,
        podiums: 5,
        floorPlayers: 11,
        totalPlayers: 247,
      },
    });
    // The game rows show only when the gym says the game is on (K1b: off while unknown).
    await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymFixture }));
    await page.goto('/profile');
    await expect(page.locator('[data-level]')).toHaveText('Level 7 in Core · 480 XP to level 8');
    await expect(page.locator('[data-you-division]')).toContainText('Jade League');
    await expect(page.locator('[data-you-division]')).toContainText('3rd of 12');
    await expect(page.locator('[data-you-division]')).toContainText('Peak Alphane');
    await expect(page.locator('[data-you-division]')).not.toContainText('restige');
    await expect(page.locator('[data-you-division]')).toHaveAttribute('href', '/stack');
    await expect(page.locator('[data-climber-dna]')).toBeVisible();
    await page.waitForTimeout(850);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-profile-alphane.png`) });

    await mockCrew(page, ME_IN_CREW, {
      ...CREW,
      members: [
        { userId: 'me', displayName: 'Mat', held: 3, you: true, floor: 8, maxFloor: 8 },
        { userId: 'u2', displayName: 'Ada', held: 2, you: false, floor: 6, maxFloor: 7 },
        { userId: 'u3', displayName: 'Bo', held: 2, you: false, floor: 4, maxFloor: 5 },
        { userId: 'u4', displayName: 'Cy', held: 0, you: false, floor: 2, maxFloor: 2 },
      ],
    });
    await page.goto('/settings');
    await expect(page.locator('[data-roster] li')).toHaveCount(4);
    await page.screenshot({ path: testInfo.outputPath(`${tag}-crew-crests.png`) });

    expect(errors).toEqual([]);
  });
});
