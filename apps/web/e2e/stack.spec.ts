import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { GymPayload, LayerStateDTO, LeagueBoard } from '@vekt/shared';
import { board, rows } from './fixtures/league';

// DIVISIONS: five league floors as 3D slabs of the gym, and the weekly league board. All data is mocked.
const fixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');

const ME = { id: 'me', displayName: 'Mat', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };

type Q = { floor: string | null; week: string | null };
/** Serve the gym, /api/me and the league; `league` answers each board request from its query. */
async function serve(page: Page, signedIn = true, league: (q: Q) => LeagueBoard = () => board(), layers: LayerStateDTO[] = []) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: fixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ layers, asOf: Date.now() }) }));
  await page.route('**/api/gyms/sst/league?*', (r) => {
    const u = new URL(r.request().url());
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(league({ floor: u.searchParams.get('floor'), week: u.searchParams.get('week') })) });
  });
  await page.route('**/api/gyms/sst/league', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(league({ floor: null, week: null })) }));
  await page.route('**/api/me?gym=*', (r) =>
    signedIn ? r.fulfill({ contentType: 'application/json', body: JSON.stringify(ME) }) : r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' }),
  );
}

const narrow = (page: Page) => page.viewportSize()!.width < 1024;
/** Phones keep the stack in the ladder sheet: open it. Desktop shows the stack beside the board. */
async function ladder(page: Page) {
  if (!narrow(page)) return;
  await page.locator('[data-see-ladder]').click();
  await expect(page.locator('[data-ladder] [data-plane]')).toHaveCount(9);
}
/** Picks a floor with the stack open: the chip row on desktop, the slab on phones (the sheet covers the chips). */
const pick = (page: Page, f: number) => page.locator(narrow(page) ? `[data-plane="${f}"] [data-hit]` : `[data-floor-pick="${f}"]`).click();

test('nine floors render and yours is current', async ({ page }) => {
  await serve(page);
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-plane]')).toHaveCount(9);
  await expect(page.locator('[data-plane="2"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('[data-plane="2"]')).toHaveAttribute('aria-label', 'Gold');
  // Floors above your highest print grey.
  await expect(page.locator('[data-slot="3"] [data-reached]')).toHaveCount(0);
  await expect(page.locator('[data-slot="1"] [data-reached]')).toHaveCount(1);
});

test('planes carry no blur or glow', async ({ page }) => {
  await serve(page);
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-plane]')).toHaveCount(9);
  const styles = await page.locator('[data-plane]').evaluateAll((els) =>
    els.flatMap((el) => [el, ...el.querySelectorAll('*')]).map((e) => { const s = getComputedStyle(e); return [s.filter, s.boxShadow]; }),
  );
  for (const [filter, shadow] of styles) {
    expect(filter).not.toMatch(/blur|drop-shadow/);
    expect(shadow === 'none' || !/\d+px \d+px \d+px/.test(shadow!)).toBe(true);
  }
});

test('the board shows the rule line, the zone lines and your pass line', async ({ page }) => {
  await serve(page);
  await page.goto('/stack');
  await expect(page.getByRole('heading', { name: 'Gold', exact: true })).toBeVisible();
  await expect(page.locator('[data-countdown]')).toHaveText('3 days left');
  await expect(page.locator('[data-rule]')).toHaveText('Top 4 go up to Platinum, bottom 3 drop to Silver. Ties go to whoever got there first.');
  await expect(page.locator('[data-row]')).toHaveCount(12);
  await expect(page.locator('[data-zone="up"]')).toHaveText('Top 4 go up to Platinum');
  await expect(page.locator('[data-zone="down"]')).toHaveText('Bottom 3 drop to Silver');
  // Zone lines sit after rank 4 and before rank 10.
  const order = await page.locator('[data-row], [data-zone]').evaluateAll((els) => els.map((e) => e.getAttribute('data-zone') ?? e.getAttribute('data-rank')));
  expect(order.slice(3, 6)).toEqual(['4', 'up', '5']);
  expect(order.slice(9, 12)).toEqual(['9', 'down', '10']);
  const mine = page.locator('[data-me-row]');
  await expect(mine).toContainText('Mat');
  await expect(mine).toContainText('175 XP');
  await expect(page.locator('[data-pass]')).toHaveText('26 XP to pass Bo');
  await expect(page.locator('[data-row="p1"]')).toContainText('V6');
  await expect(page.locator('[data-row="p1"]')).toContainText('Hardest V7');
  await expect(page.locator('[data-row="p4"]')).toContainText('New');
});

test("tapping a floor loads that floor's board", async ({ page }) => {
  await serve(page, true, (q) => (q.floor === '3' ? board({ floor: 3, rows: rows(8, null), up: 2, down: 2 }) : board()));
  await page.goto('/stack');
  await expect(page.getByRole('heading', { name: 'Gold', exact: true })).toBeVisible();
  await ladder(page);
  await page.locator('[data-plane="3"] [data-hit]').click();
  await expect(page.locator('[data-plane="3"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('heading', { name: 'Platinum', exact: true })).toBeVisible();
  await expect(page.locator('[data-rule]')).toHaveText('Top 2 go up to Diamond, bottom 2 drop to Gold. Ties go to whoever got there first.');
  await expect(page.locator('[data-me-row]')).toHaveCount(0);
});

test('Last week shows frozen outcomes', async ({ page }) => {
  const last = rows(12, 6, 'stay').map((r) => ({ ...r, result: r.rank <= 4 ? ('up' as const) : r.rank >= 10 ? ('down' as const) : ('stay' as const) }));
  await serve(page, true, (q) => (q.week === 'last' ? board({ week: 'last', rows: last }) : board()));
  await page.goto('/stack');
  await page.getByRole('button', { name: 'Last week' }).click();
  await expect(page.getByRole('button', { name: 'Last week' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-row="p1"] [data-outcome]')).toHaveText('Up');
  await expect(page.locator('[data-me-row] [data-outcome]')).toHaveText('Stayed');
  await expect(page.locator('[data-row="p12"] [data-outcome]')).toHaveText('Down');
  await expect(page.locator('[data-countdown]')).toHaveCount(0);
});

test('signed out shows Bronze with the join line and no you-row', async ({ page }) => {
  await serve(page, false, () => board({ floor: 0, up: 8, down: 0, rows: rows(12, null), me: null }));
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-plane="0"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('heading', { name: 'Bronze', exact: true })).toBeVisible();
  await expect(page.locator('[data-me-row]')).toHaveCount(0);
  await expect(page.locator('[data-zone="down"]')).toHaveCount(0);
  await expect(page.getByText('Log a climb to join the league')).toBeVisible();
  // Bronze has no floor below: the phone card's rule keeps only the up part.
  if (narrow(page)) await expect(page.locator('[data-rule-short]')).toHaveText('Top 8 up to Silver');
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/onboarding');
});

test('alone on a floor, and joined with no veks', async ({ page }) => {
  await serve(page, true, (q) =>
    q.floor === '1'
      ? board({ floor: 1, rows: [{ ...rows(1, 1)[0]!, veks: 0, sends: 0 }], up: 0, down: 0, me: { floor: 1, maxFloor: 2, rank: 1 } })
      : board({ floor: 2, rows: rows(1, 1), up: 0, down: 0, me: { floor: 2, maxFloor: 2, rank: 1 } }),
  );
  await page.goto('/stack');
  await expect(page.getByText('Just you on Gold this week')).toBeVisible();
  await expect(page.locator('[data-zone]')).toHaveCount(0);
  await ladder(page);
  await page.locator('[data-plane="1"] [data-hit]').click();
  await expect(page.getByText('Log a climb to get on the board')).toBeVisible();
});

test('your row pins when scrolled out of view', async ({ page }) => {
  await serve(page, true, () => board({ rows: rows(30, 26), up: 10, down: 7, me: { floor: 2, maxFloor: 2, rank: 26 } }));
  await page.goto('/stack');
  await expect(page.locator('[data-row]')).toHaveCount(30);
  await expect(page.locator('[data-me-row]')).toBeInViewport();
  await expect(page.locator('[data-row="p30"]')).not.toBeInViewport();
});

test('the countdown reads Ends tonight in the last 6 hours', async ({ page }) => {
  await serve(page, true, () => board({ endsAt: Date.now() + 3 * 3_600_000 }));
  await page.goto('/stack');
  await expect(page.locator('[data-countdown]')).toHaveText('Ends tonight');
});

test('your floor is underlined in cobalt; no slashes or mono labels', async ({ page }) => {
  await serve(page);
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-plane]')).toHaveCount(9);
  const text = await page.locator('main, #root').first().innerText();
  expect(text).not.toContain('//');
  await expect(page.locator('.vekt-mono')).toHaveCount(0);
  await expect(page.locator('[data-plane="2"] rect[fill="#6F00FF"]')).toHaveCount(1);
  await expect(page.locator('[data-plane]:not([data-plane="2"]) rect[fill="#6F00FF"]')).toHaveCount(0);
});

const transforms = (page: Page) =>
  page.locator('[data-slot]').evaluateAll((els) => els.map((e) => (e as SVGSVGElement).style.transform));

test('intro: planes fan open from a collapsed stack on first paint', async ({ page }) => {
  await serve(page, true);
  await page.goto('/stack');
  await ladder(page);
  await page.locator('[data-plane]').first().waitFor();
  await page.waitForTimeout(50);
  const early = await transforms(page);
  await page.waitForTimeout(700);
  const end = await transforms(page);
  expect(early).not.toEqual(end);
});

test('reduced motion: a floor change jumps to the end state and only crossfades', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await serve(page, true);
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-plane="2"]')).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(300);
  const before = await transforms(page);
  await page.locator('[data-plane="0"] [data-hit]').click();
  await expect(page.locator('[data-plane="0"]')).toHaveAttribute('aria-current', 'true');
  const now = await transforms(page);
  await page.waitForTimeout(60);
  expect(now).not.toEqual(before); // the fan moved...
  expect(await transforms(page)).toEqual(now); // ...but instantly: nothing tweens afterwards
  await expect.poll(() => page.locator('[data-slot="0"]').evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
});

test('the week result shows once, Continue posts seen and reveals the board', async ({ page }) => {
  let seen = false;
  await serve(page, true, () =>
    board({ floor: 3, me: { floor: 3, maxFloor: 3, rank: 6 }, lastResult: seen ? null : { fromFloor: 2, toFloor: 3, rank: 2, veks: 340, result: 'up', podiums: [{ place: 1, area: 'Arch', xp: 30 }, { place: 2, area: 'Portside', xp: 20 }] } }),
  );
  await page.route('**/api/gyms/sst/league/seen', (r) => {
    seen = true;
    return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
  });
  await page.goto('/stack');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText("You're up to Platinum");
  await expect(dialog).toContainText('Rank 2');
  await expect(dialog).toContainText('340 XP');
  await expect(dialog.locator('[data-podium]')).toHaveText(['1st at Arch +30', '2nd at Portside +20']);
  const y = async (t: string) => (await dialog.getByText(t).boundingBox())!.y;
  expect(await y('1st at Arch +30')).toBeGreaterThan(await y('340 XP'));
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(seen).toBe(true);
  await expect(page.getByRole('heading', { name: 'Platinum', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Platinum', exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the week result says what holding paid, in rows under the rank and XP slabs', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serve(page, true, () =>
    board({ floor: 3, me: { floor: 3, maxFloor: 3, rank: 6 }, lastResult: { fromFloor: 2, toFloor: 3, rank: 2, veks: 340, result: 'up', podiums: [{ place: 1, area: 'Arch', xp: 30 }], held: { pieces: 3, xp: 30 }, bountyXp: 40 } }),
  );
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/stack');
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('[data-week-move]')).toHaveText(/Gold\s*Platinum/);
    await expect(dialog.locator('[data-week-rays]')).toBeVisible();
    await expect(dialog.locator('[data-week-slabs]')).toContainText('340');
    await expect(dialog.locator('[data-week-held]')).toHaveText('Held 3 wall pieces +30');
    await expect(dialog.locator('[data-week-paid] li')).toHaveCount(3);
    const y = async (t: string) => (await dialog.getByText(t).boundingBox())!.y;
    expect(await y('Held 3 wall pieces +30')).toBeGreaterThan(await y('340 XP'));
    await expect(dialog.getByRole('button', { name: 'Continue' })).toBeInViewport();
    await page.waitForTimeout(1500); // the crest lands and the XP finishes counting
    await page.screenshot({ path: `docs/screenshots/step5-2026-12-04/week-result-up-${scheme}-${info.project.name}.png` });
  }
  // Mid-burst, for the record: the shards are out and the count is running.
  await page.goto('/stack');
  await expect(page.getByRole('dialog').locator('[data-week-rays]')).toBeVisible();
  await page.waitForTimeout(420);
  await page.screenshot({ path: `docs/screenshots/step5-2026-12-04/week-result-up-burst-${info.project.name}.png` });
  expect(errors).toEqual([]);
});

test('the week result stays quiet for a drop and fits a small phone', async ({ page }, info) => {
  await serve(page, true, () => board({ lastResult: { fromFloor: 3, toFloor: 2, rank: 28, veks: 40, result: 'down', podiums: [], held: { pieces: 1, xp: 10 } } }));
  await page.goto('/stack');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText('You dropped to Gold');
  await expect(dialog.locator('[data-week-rays]')).toHaveCount(0);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `docs/screenshots/step5-2026-12-04/week-result-down-${info.project.name}.png` });
  if (info.project.name !== 'mobile') return;
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/stack');
  await expect(dialog.getByRole('button', { name: 'Continue' })).toBeInViewport();
  await expect(dialog.locator('[data-week-held]')).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'docs/screenshots/step5-2026-12-04/week-result-down-320.png' });
});

test('the week result says stayed and dropped', async ({ page }) => {
  await serve(page, true, () => board({ lastResult: { fromFloor: 3, toFloor: 2, rank: 28, veks: 40, result: 'down', podiums: [] } }));
  await page.goto('/stack');
  await expect(page.getByRole('dialog').getByRole('heading')).toHaveText('You dropped to Gold');
});

test('the floor row: big buttons, yours marked, and a picked floor is in full ink even unreached', async ({ page }) => {
  await serve(page, false, (q) => (q.floor === '3' ? board({ floor: 3, rows: rows(8, null), up: 2, down: 2, me: null }) : board({ floor: 0, rows: rows(6, null), me: null })));
  await page.goto('/stack');
  const chip = page.locator('[data-floor-pick="3"]');
  const box = await chip.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Platinum', exact: true })).toBeVisible();
  await ladder(page);
  await expect(page.locator('[data-plane="3"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('[data-slot="3"] [data-ink="full"]')).toHaveCount(1);
  await expect(page.locator('[data-slot="4"] [data-ink="locked"]')).toHaveCount(1);
});

test('the floor row is the shared chip row', async ({ page }) => {
  await serve(page, true, (q) => board({ floor: Number(q.floor ?? 5), me: { floor: 5, maxFloor: 5, rank: 6 } }));
  await page.goto('/stack');
  const row = page.locator('[role="group"][aria-label="League floors"]');
  await expect(row).toHaveAttribute('data-chip-row', '');
  const vw = page.viewportSize()!.width;
  if (vw < 640) {
    await page.locator('[data-floor-pick="8"]').click();
    await page.waitForTimeout(600);
    const r = (await row.boundingBox())!;
    const c = (await page.locator('[data-floor-pick="8"]').boundingBox())!;
    expect(c.x).toBeGreaterThanOrEqual(r.x - 0.5);
    expect(c.x + c.width).toBeLessThanOrEqual(r.x + r.width + 0.5);
  }
  if (vw >= 1024) expect(await row.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
});

test('nine slabs: labels clear of the slabs, chips scroll without wrapping, stack and header in view', async ({ page }) => {
  await serve(page, true, (q) => board({ floor: Number(q.floor ?? 5), me: { floor: 5, maxFloor: 5, rank: 6 } }));
  await page.goto('/stack');
  await expect(page.getByRole('heading', { name: 'Spectre', exact: true })).toBeVisible();
  // Chips: one line each, and the row scrolls when it overflows.
  const chips = page.locator('[data-floor-pick]');
  await expect(chips).toHaveCount(9);
  const tops = await chips.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  const heights = await chips.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  expect(Math.max(...heights)).toBeLessThan(60);
  const vw = page.viewportSize()!.width;
  const row = page.locator('[role="group"][aria-label="League floors"]');
  if (vw < 640) expect(await row.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  if (vw >= 1024) {
    // Desktop has no swipe cue: every chip sits fully inside the row, and the row does not overflow.
    expect(await row.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    const r = (await row.boundingBox())!;
    for (const b of await chips.evaluateAll((els) => els.map((e) => { const x = e.getBoundingClientRect(); return [x.left, x.right]; }))) {
      expect(b[0]).toBeGreaterThanOrEqual(r.x - 0.5);
      expect(b[1]).toBeLessThanOrEqual(r.x + r.width + 0.5);
    }
  }
  await expect(page.locator('[data-floor-pick="5"]')).toBeInViewport();
  if (narrow(page)) {
    // Phones: the header and the standings come first; the stack waits in the ladder.
    await expect(page.getByRole('heading', { name: 'Spectre', exact: true })).toBeInViewport();
    for (const p of ['p1', 'p2', 'p3']) await expect(page.locator(`[data-row="${p}"]`)).toBeInViewport();
    await ladder(page);
  }
  await page.waitForTimeout(800);
  // The longest label sits inside the label column, left of every slab.
  const label = await page.locator('[data-plane="7"] text').first().boundingBox();
  const art = (await page.locator('[data-slot="7"] [data-ink]').boundingBox())!.x;
  expect(label!.x + label!.width).toBeLessThanOrEqual(art + 1);
  // The whole stack sits in view, and on desktop the board header beside it.
  await expect(page.locator('[data-plane="0"]')).toBeInViewport();
  await expect(page.locator('[data-plane="8"]')).toBeInViewport();
  if (!narrow(page)) await expect(page.getByRole('heading', { name: 'Spectre', exact: true })).toBeInViewport();
});

test('labels clear of every slab, leaders start at their label, no overlaps', async ({ page }) => {
  await serve(page, true, (q) => board({ floor: Number(q.floor ?? 5), me: { floor: 5, maxFloor: 5, rank: 6 } }));
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-plane]')).toHaveCount(9);
  for (const f of [0, 5, 8]) {
    await pick(page, f);
    await page.waitForTimeout(900);
    const fig = (await page.locator('figure').boundingBox())!;
    type Box = { x: number; y: number; width: number; height: number };
    const boxes = (sel: string) => page.locator(sel).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
    const texts: Box[] = await boxes('[data-plane] > text');
    const leaders: Box[] = await boxes('[data-plane] [data-leader]');
    const slabs: Box[] = await boxes('[data-slot] [data-ink]');
    expect(texts).toHaveLength(9);
    expect(leaders).toHaveLength(9);
    expect(slabs).toHaveLength(9);
    const slabLeft = Math.min(...slabs.map((b) => b.x));
    texts.forEach((t, i) => {
      expect(t.x + t.width, `focus ${f}: label ${i} clear of the slabs`).toBeLessThanOrEqual(slabLeft + 1);
      expect(leaders[i]!.x, `focus ${f}: leader ${i} starts at its label`).toBeGreaterThanOrEqual(t.x + t.width - 1);
    });
    for (let i = 0; i < texts.length; i++)
      for (let j = i + 1; j < texts.length; j++) {
        const [a, b] = [texts[i]!, texts[j]!];
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart, `focus ${f}: labels ${i} and ${j} overlap`).toBe(true);
      }
    for (const b of [...texts, ...slabs]) {
      expect(b.x).toBeGreaterThanOrEqual(fig.x - 1);
      expect(b.y).toBeGreaterThanOrEqual(fig.y - 1);
      expect(b.x + b.width).toBeLessThanOrEqual(fig.x + fig.width + 1);
      expect(b.y + b.height).toBeLessThanOrEqual(fig.y + fig.height + 1);
    }
  }
});

test('no stack element uses a CSS filter', async ({ page }) => {
  await serve(page);
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-plane]')).toHaveCount(9);
  const check = async () => {
    const styles = await page.locator('figure').evaluate((fig) => [fig, ...fig.querySelectorAll('*')].map((e) => { const s = getComputedStyle(e); return [s.filter, s.willChange]; }));
    for (const [filter, willChange] of styles) {
      expect(filter).toBe('none');
      expect(willChange).not.toContain('filter');
    }
  };
  await page.waitForTimeout(800);
  await check();
  await pick(page, 0);
  await page.waitForTimeout(100);
  await check();
});

test('opening Divisions asks for at most three floor boards', async ({ page }) => {
  const asked = new Set<string>();
  await serve(page, true, (q) => {
    asked.add(q.floor ?? 'viewer');
    return board({ floor: Number(q.floor ?? 5), me: { floor: 5, maxFloor: 5, rank: 6 } });
  });
  await page.goto('/stack');
  await expect(page.getByRole('heading', { name: 'Spectre', exact: true })).toBeVisible();
  await page.waitForTimeout(800);
  const floors = [...asked].filter((f) => f !== 'viewer');
  expect(floors.sort()).toEqual(['4', '6']); // floor 5 is the viewer's own board, asked with no floor
  expect(asked.size).toBeLessThanOrEqual(3);
});

test('the week result says Bounties +n only when bounties paid', async ({ page }) => {
  const result = { fromFloor: 2, toFloor: 3, rank: 2, veks: 340, result: 'up' as const, podiums: [] };
  await serve(page, true, () => board({ floor: 3, me: { floor: 3, maxFloor: 3, rank: 6 }, lastResult: { ...result, bountyXp: 90 } }));
  await page.goto('/stack');
  await expect(page.locator('[data-week-bounties]')).toHaveText('Bounties +90');
});

test('the week result has no bounty line when none paid', async ({ page }) => {
  const result = { fromFloor: 2, toFloor: 3, rank: 2, veks: 340, result: 'up' as const, podiums: [] };
  await serve(page, true, () => board({ floor: 3, me: { floor: 3, maxFloor: 3, rank: 6 }, lastResult: result }));
  await page.goto('/stack');
  await expect(page.locator('[data-week-result]')).toBeVisible();
  await expect(page.locator('[data-week-bounties]')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('week-result.png') });
});

const WALLS = (JSON.parse(fixture) as { walls: unknown[] }).walls.length;

test('the gym map draws once, on the focused floor', async ({ page }) => {
  await serve(page);
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-map]')).toHaveCount(1);
  await expect(page.locator('[data-map]')).toHaveAttribute('data-map', '2');
  await expect(page.locator('[data-slot] [data-wall]')).toHaveCount(0);
  await expect(page.locator('[data-map-layer] [data-wall]')).toHaveCount(WALLS);
  await pick(page, 8);
  await expect.poll(() => page.locator('[data-map]').getAttribute('data-map')).toBe('8');
});

test('a wall held on the one map is inked on every floor, not only its holder\'s tier', async ({ page }) => {
  // The server sends one layer per wall, keyed by the wall id, with no tier.
  const arch = (JSON.parse(fixture) as GymPayload).walls.find((w) => w.name === 'Arch')!;
  const held: LayerStateDTO = { key: arch.id, unit: arch.id, unitKind: 'wall', holder: { userId: 'bo', displayName: 'Bo' }, heldPct: 0.7, contested: false, fading: false, standings: [] };
  await serve(page, true, () => board(), [held]);
  await page.goto('/stack');
  await ladder(page);
  const wall = page.locator(`[data-map-layer] [data-wall="${arch.id}"]`);
  await expect(page.locator('[data-map]')).toHaveAttribute('data-map', '2');
  await expect(wall).toHaveAttribute('data-ink', 'v');
  await pick(page, 8);
  await expect.poll(() => page.locator('[data-map]').getAttribute('data-map')).toBe('8');
  await expect(wall).toHaveAttribute('data-ink', 'v');
});

test('double tap ends with the map on the last floor', async ({ page }) => {
  await serve(page);
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-map]')).toHaveAttribute('data-map', '2');
  // The second tap lands 50 ms after the first, mid-spring.
  // Phones tap the slab in the sheet (its scrim covers the chips); desktop taps the chip.
  await page.evaluate(async (narrow) => {
    const pick = (f: number) => document.querySelector(narrow ? `[data-plane="${f}"] [data-hit]` : `[data-floor-pick="${f}"]`)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    pick(3);
    await new Promise((r) => setTimeout(r, 50));
    pick(6);
  }, narrow(page));
  await expect.poll(() => page.locator('[data-map]').getAttribute('data-map')).toBe('6');
  await expect.poll(() => page.locator('[data-map-layer]').evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
});

test('resize keeps the map on the focused slab', async ({ page }) => {
  await serve(page);
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-map]')).toHaveAttribute('data-map', '2');
  // Let the intro land first (the map shows only then), so a resize the browser coalesces away can't leave it mid-spring.
  // So this covers a resize after landing, not one during the intro (the map is invisible until it lands).
  await expect.poll(() => page.locator('[data-map-layer]').evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
  const start = page.viewportSize()!;
  // Stay on the same side of the 1024 px breakpoint: crossing it swaps the layout.
  await page.setViewportSize(narrow(page) ? { width: 700, height: 900 } : { width: 1100, height: 900 });
  await page.setViewportSize(start);
  await page.waitForTimeout(300);
  const map = (await page.locator('[data-map-layer]').boundingBox())!;
  const slab = (await page.locator('[data-slot="2"]').boundingBox())!;
  expect(Math.abs(map.x - slab.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(map.y - slab.y)).toBeLessThanOrEqual(2);
});

for (const motion of ['full', 'reduced'] as const) {
  test(`the map never shows one floor's gym on another floor's slab (${motion} motion)`, async ({ page }) => {
    if (motion === 'reduced') await page.emulateMedia({ reducedMotion: 'reduce' });
    await serve(page);
    await page.goto('/stack');
    await ladder(page);
    await expect(page.locator('[data-map]')).toHaveAttribute('data-map', '2');
    await page.waitForTimeout(600);
    // Gold (BASE) to Alphane (APEX): sample every frame for 1.2 s from the tap.
    const samples = await page.evaluate(
      (narrow) =>
        new Promise<[number, string | null][]>((resolve) => {
          const layer = document.querySelector('[data-map-layer]')!;
          const out: [number, string | null][] = [];
          const t0 = performance.now();
          const tick = (t: number) => {
            out.push([Number(getComputedStyle(layer).opacity), layer.querySelector('[data-map]')?.getAttribute('data-map') ?? null]);
            if (t - t0 < 1200) requestAnimationFrame(tick);
            else resolve(out);
          };
          document.querySelector(narrow ? '[data-plane="8"] [data-hit]' : '[data-floor-pick="8"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          requestAnimationFrame(tick);
        }),
      narrow(page),
    );
    const stale = samples.filter(([opacity, floor]) => opacity > 0.01 && floor !== '8');
    expect(stale, `stale frames: ${JSON.stringify(stale.slice(0, 5))}`).toEqual([]);
    expect(samples.at(-1)).toEqual([1, '8']);
  });
}

test('phone first screen: chips, compact card, week switch and three rows', async ({ page }) => {
  test.skip(page.viewportSize()!.width >= 1024, 'phones only');
  await page.setViewportSize({ width: 375, height: 667 });
  await serve(page, true, (q) => (q.floor ? board({ floor: Number(q.floor) }) : board()));
  await page.goto('/stack');
  await expect(page.locator('[data-floor-pick="0"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gold', exact: true })).toBeVisible();
  await expect(page.locator('[data-rule-short]')).toHaveText('Top 4 up to Platinum · bottom 3 down to Silver');
  await expect(page.getByRole('button', { name: 'This week' })).toBeVisible();
  // The league card stays compact: crest, name, days left, the rule and the ladder button.
  const card = (await page.locator('[data-league-card]').boundingBox())!;
  expect(card.height).toBeLessThanOrEqual(96);
  const tabs = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
  for (const p of ['p1', 'p2', 'p3']) {
    const row = page.locator(`[data-row="${p}"]`);
    await expect(row).toBeInViewport({ ratio: 1 });
    const b = (await row.boundingBox())!;
    expect(b.y + b.height, `${p} above the tab bar`).toBeLessThanOrEqual(tabs.y + 0.5);
  }
  await expect(page.locator('figure')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth)).toBe(true);
  // The longest rule (Jade) and name (Terranova) still fit: one rule line, and row 3 clear of your pinned row.
  for (const [f, name, rule] of [[6, 'Jade', 'Top 4 up to Terranova · bottom 3 down to Spectre'], [7, 'Terranova', 'Top 4 up to Alphane · bottom 3 down to Jade']] as const) {
    await page.locator(`[data-floor-pick="${f}"]`).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.locator('[data-rule-short]')).toHaveText(rule);
    expect((await page.locator('[data-league-card]').boundingBox())!.height, `${name} card`).toBeLessThanOrEqual(96);
    const p3 = (await page.locator('[data-row="p3"]').boundingBox())!;
    const me = (await page.locator('[data-me-row]').boundingBox())!;
    expect(p3.y + p3.height, `${name}: row 3 above your row`).toBeLessThanOrEqual(me.y + 0.5);
  }
});

test('the ladder sheet opens, picks a floor and closes', async ({ page }) => {
  test.skip(page.viewportSize()!.width >= 1024, 'phones only');
  await serve(page, true, (q) => (q.floor === '3' ? board({ floor: 3, rows: rows(8, null), up: 2, down: 2 }) : board()));
  await page.goto('/stack');
  const see = page.locator('[data-see-ladder]');
  expect((await see.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await see.click();
  const dialog = page.getByRole('dialog', { name: 'The ladder' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.locator('[data-plane="3"] [data-hit]').click();
  await expect(page.getByRole('heading', { name: 'Platinum', exact: true })).toBeVisible();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-plane]')).toHaveCount(0);
});

test('the ladder sheet keeps focus inside and hands it back on close', async ({ page }) => {
  test.skip(page.viewportSize()!.width >= 1024, 'phones only');
  await serve(page);
  await page.goto('/stack');
  await page.locator('[data-see-ladder]').click();
  await expect(page.locator('[data-ladder] [data-plane]')).toHaveCount(9);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-ladder]')), `Tab ${i + 1} stays in the sheet`).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-see-ladder]')).toBeFocused();
});

test('desktop keeps the stack beside the board at 1280', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 1024, 'desktop only');
  await page.setViewportSize({ width: 1280, height: 800 });
  await serve(page);
  await page.goto('/stack');
  await expect(page.getByRole('heading', { name: 'Gold', exact: true })).toBeVisible();
  await expect(page.locator('[data-see-ladder]')).toHaveCount(0);
  await expect(page.locator('figure [data-plane]')).toHaveCount(9);
  // The board/stack divider is a hairline, not currentColor.
  const [divider, hair] = await page.locator('[data-board]').evaluate((board) => {
    const col = board.closest('.lg\\:border-r')!;
    const t = document.createElement('div');
    t.style.color = 'var(--hair)';
    document.body.append(t);
    const out = [getComputedStyle(col).borderRightColor, getComputedStyle(t).color];
    t.remove();
    return out;
  });
  expect(divider).toBe(hair);
  await page.waitForTimeout(800);
  const fig = (await page.locator('figure').boundingBox())!;
  const texts = await page.locator('[data-plane] > text').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
  expect(texts).toHaveLength(9);
  for (const t of texts) {
    expect(t.x).toBeGreaterThanOrEqual(fig.x - 1);
    expect(t.y).toBeGreaterThanOrEqual(fig.y - 1);
    expect(t.x + t.width).toBeLessThanOrEqual(fig.x + fig.width + 1);
    expect(t.y + t.height).toBeLessThanOrEqual(fig.y + fig.height + 1);
  }
});

test('the ladder marks where your floor goes up and drops to, whichever floor is picked', async ({ page }) => {
  await serve(page, true, ({ floor }) => board({ floor: floor == null ? 2 : Number(floor), up: floor == null || floor === '2' ? 4 : 9, tierCounts: [5, 4, 12, 3, 0, 0, 0, 0, 0] }));
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-plane="3"] [data-move="up"]')).toHaveText('Top 4');
  await expect(page.locator('[data-plane="1"] [data-move="down"]')).toHaveText('Last 3');
  await expect(page.locator('[data-floor-count="0"]')).toHaveCount(0);
  await pick(page, 5);
  await expect(page.locator('[data-plane="5"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('[data-move]')).toHaveCount(2);
  await expect(page.locator('[data-plane="3"] [data-move="up"]')).toHaveText('Top 4');
});

test('rows wear their zone and an XP bar against first place', async ({ page }) => {
  await serve(page);
  await page.goto('/stack');
  await expect(page.locator('[data-going="up"]')).toHaveCount(4);
  await expect(page.locator('[data-going="down"]')).toHaveCount(3);
  await expect(page.locator('[data-xp-bar]')).toHaveCount(12);
  const share = (i: number) => page.locator('[data-xp-bar]').nth(i).evaluate((el) => el.firstElementChild!.clientWidth / el.clientWidth);
  expect(await share(0)).toBeCloseTo(1, 2);
  expect(await share(1)).toBeCloseTo(260 / 280, 2);
});

test('a lone climber gets no zones, marks or bars', async ({ page }) => {
  await serve(page, true, () => board({ floor: 0, up: 0, down: 0, rows: rows(1, 1), me: { floor: 0, maxFloor: 0, rank: 1 }, tierCounts: [1, 0, 0, 0, 0, 0, 0, 0, 0] }));
  await page.goto('/stack');
  await expect(page.locator('[data-me-row]')).toHaveCount(1);
  await expect(page.locator('[data-xp-bar]')).toHaveCount(0);
  await ladder(page);
  await expect(page.locator('[data-plane]')).toHaveCount(9);
  await expect(page.locator('[data-move]')).toHaveCount(0);
});

test('move marks stay inside the stack and off the names, at the narrowest phone too', async ({ page }) => {
  if (narrow(page)) await page.setViewportSize({ width: 320, height: 640 });
  await serve(page, true, ({ floor }) => board({ floor: floor == null ? 6 : Number(floor), up: 10, down: 10, rows: rows(30, 12), me: { floor: 6, maxFloor: 6, rank: 12 }, tierCounts: [120, 90, 60, 40, 30, 20, 30, 10, 4] }));
  await page.goto('/stack');
  await ladder(page);
  await expect(page.locator('[data-move]')).toHaveCount(2);
  await page.waitForTimeout(900);
  const box = (sel: string) => page.locator(sel).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
  const [fig] = await box('figure');
  const marks = await box('[data-move]');
  const others = await box('[data-plane] > text, [data-count-key]');
  for (const m of marks) {
    expect(m.l).toBeGreaterThanOrEqual(fig!.l);
    for (const o of others) expect(m.r <= o.l || o.r <= m.l || m.b <= o.t + 1 || o.b <= m.t + 1).toBe(true);
  }
});
