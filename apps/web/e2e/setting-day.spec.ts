import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { editJob, type JobEdit, type NewJob, type ResetPlan, type ResetWall, type SetterJob } from '@vekt/shared';

// The setting day (docs/plan/setting-day.md): tap the first and last climb coming down, strip, take a section, set a
// boulder, publish, take back. The server here is a small stand-in that runs the same edit rules (editJob).
type Wall = { id: string; name: string; polyline: number[][]; zone: number[][] | null; labelAt: number[] };
type Climb = { id: string; wallId: string; grade: string; gradeNumeric: number | null; holdColor: string; spatialIndex: number };
const gym = JSON.parse(readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8')) as { climbs: Climb[] };
const floor = JSON.parse(readFileSync(new URL('../src/setter/sstFloor.fixture.json', import.meta.url), 'utf8')) as { walls: Wall[] };
const DATE = '2026-12-18';
const W = 'sst-w4490';
const COLORS = [
  { id: 'co-red', name: 'Red', hex: '#f5001d', hex2: null, gradeStart: null, gradeEnd: null, sort: 0, family: 'warm' },
  { id: 'co-blu', name: 'Blue', hex: '#376bfb', hex2: null, gradeStart: null, gradeEnd: null, sort: 1, family: 'cool' },
];

/** `race`: Kai takes the section a moment before this phone's tap lands. `crew`: run once, on the next check for news, as another phone's change. */
async function serve(page: Page, opts: { race?: boolean; crew?: ((jobs: SetterJob[]) => void) | undefined; old?: ResetWall[]; sent?: ResetPlan[]; colors?: typeof COLORS } = {}) {
  const colors = opts.colors ?? COLORS;
  let old = opts.old ?? [];
  const jobs: SetterJob[] = [];
  let rev = 0;
  const read = () => ({ rev: `r${rev}`, me: 'me', admin: false, timezone: 'America/Chicago', names: { me: 'Mathew Test', kai: 'Kai Reyes' }, jobs });
  const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/**', (r) => r.fulfill(json({ error: 'not_mocked' }, 404)));
  await page.route('**/api/gyms/sst', (r) => r.fulfill(json({ ...gym, climbs: gym.climbs.filter((c) => !jobs.some((j) => j.down.includes(c.id)) && !old.some((w) => w.restore && w.wallId === c.wallId)) })));
  await page.route('**/api/setter/**', (r) => {
    const url = new URL(r.request().url());
    const path = url.pathname.replace('/api/setter', '');
    if (path === '/me') return r.fulfill(json({ email: 'me@vekt.test', gyms: [{ slug: 'sst', name: 'Silver Street', role: 'setter' }] }));
    if (path === '/gyms/sst') return r.fulfill(json({ slug: 'sst', name: 'Silver Street', role: 'setter', runByVekt: true, staleWeeks: 6, walls: [], colors, staff: [] }));
    if (path === '/gyms/sst/floor') return r.fulfill(json(floor));
    if (path === '/gyms/sst/ropes') return r.fulfill(json({ staleWeeksRope: null, limitWeeksRope: null, walls: [], blends: [], climbs: {} }));
    if (path === '/gyms/sst/due') return r.fulfill(json({ today: DATE, over: 0, day: null, walls: [] }));
    if (path === `/gyms/sst/day/${DATE}`) return r.fulfill(json({ date: DATE, rev: 'd', me: 'me', targets: null, maxGrade: 10, walls: [], clashes: [], staff: [], names: {}, warnings: [], colors }));
    if (path === '/gyms/sst/plans/reset') {
      if (r.request().method() === 'POST') {
        const b = r.request().postDataJSON() as ResetPlan;
        opts.sent?.push(b);
        old = old.filter((w) => !b.walls.some((x) => x.wallId === w.wallId));
      }
      return r.fulfill(json({ walls: old }));
    }
    if (path === '/gyms/sst/jobs' && r.request().method() === 'GET' && opts.crew) {
      opts.crew(jobs);
      opts.crew = undefined;
      rev++;
    }
    if (path === '/gyms/sst/jobs' && r.request().method() === 'GET') return url.searchParams.get('rev') === `r${rev}` ? r.fulfill({ status: 204 }) : r.fulfill(json(read()));
    const body = r.request().postDataJSON() as unknown;
    if (path === '/gyms/sst/jobs') {
      const b = body as NewJob;
      const climbs = gym.climbs.filter((c) => b.down.includes(c.id)).map((c) => ({ id: c.id, wallId: c.wallId, grade: c.grade, hex: c.holdColor, pin: [0, 0] as [number, number], index: c.spatialIndex }));
      jobs.push({ ...b, who: Array.from({ length: Math.ceil(b.spots.length / 4) }, () => null), state: 'open', version: 1, at: Date.now(), upAt: null, busy: false, climbs, live: {} });
    } else {
      const [, , id, act] = path.split('/');
      const j = jobs.find((x) => x.id === id)!;
      if (act === 'edit') {
        const e = body as JobEdit;
        if (opts.race && e.op === 'claim' && !j.who[e.section]) j.who[e.section] = 'kai';
        const done = editJob(j, e, 'me');
        rev++;
        if ('error' in done) return r.fulfill(json({ error: done.error, holder: 'Kai Reyes' }, 409));
        Object.assign(j, done.doc);
      } else if (act === 'publish') Object.assign(j, { state: 'up', upAt: Date.now() });
      else if (act === 'open') Object.assign(j, { state: 'open', upAt: null });
      else jobs.splice(jobs.indexOf(j), 1);
    }
    rev++;
    return r.fulfill(json(read()));
  });
  await page.routeWebSocket('**/api/**', (ws) => ws.close());
  return jobs;
}

const line = (page: Page) => page.locator('[data-day-line]');
const tags = (page: Page) => page.locator(`[data-tap][data-chip-wall="${W}"]`);

async function strip(page: Page) {
  await page.goto(`/setter/sst/day/${DATE}`);
  await expect(line(page)).toHaveText('Tap the wall you’re working on');
  await page.locator(`[data-setter-label="${W}"]`).click();
  await expect(line(page)).toHaveText('Tap the first climb coming down');
  await page.waitForTimeout(1600); // the camera's glide to the wall
  await tags(page).nth(1).click();
  await tags(page).nth(6).click();
  await page.getByRole('button', { name: /^Strip 6 climbs/ }).click();
  await expect(line(page)).toHaveText('Stripped 6, 0 of 6 set');
  await page.waitForTimeout(1600);
}

test('a setting day: strip, take a section, set a boulder, publish, take it back, put the climbs back', async ({ page }) => {
  const opts: Parameters<typeof serve>[1] = {};
  const jobs = await serve(page, opts);
  await strip(page);
  expect(jobs[0]!.down).toHaveLength(6);
  await page.locator('[data-tap^="n_"]').first().click();
  await expect.poll(() => jobs[0]!.who[0]).toBe('me');
  if (process.env.DAY_SHOTS && test.info().project.name === 'desktop') {
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${process.env.DAY_SHOTS}/5-desktop-grades.png` });
  }
  // One row at the foot: the grades, then the colors in their place.
  await expect(page.locator('[data-mode="grade"]')).toBeVisible();
  await expect(page.locator('[data-bar="boulder"] [data-strip]')).toHaveCount(1);
  await page.locator('[data-bar] [aria-label="V3"]').first().click();
  await expect(page.locator('[data-mode="color"]')).toBeVisible();
  await expect(page.locator('[data-strip="grades"]')).toHaveCount(0);
  await page.locator('[data-bar] [aria-label="Blue"]').first().click();
  await expect(line(page)).toHaveText('Stripped 6, 1 of 6 set');
  await expect.poll(() => jobs[0]!.spots[0]).toMatchObject({ grade: 3, colorId: 'co-blu' });
  // Undo takes the color back off, then the grade.
  await page.locator('[data-undo]').click();
  await expect.poll(() => jobs[0]!.spots[0]!.colorId).toBeNull();
  await page.locator('[data-bar] [aria-label="Red"]').first().click();
  await expect.poll(() => jobs[0]!.spots[0]!.colorId).toBe('co-red');
  await page.waitForTimeout(400);
  // It moved on to the next boulder. The slider is all there is at the foot: no row of boulders over it.
  await expect(page.locator('[data-bar="boulder"] button')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to the whole gym' }).click();
  await page.waitForTimeout(1500);
  await page.locator(`[data-setter-label="${W}"]`).click();
  // Not all set: Publish stays grey with the reason over it, before any tap, and a tap sends nothing up.
  await expect(page.locator('[data-why]')).toHaveText('You have 3 left to set, 2 boulders not claimed yet');
  await page.getByRole('button', { name: 'Publish 6 boulders' }).click();
  await expect(page.locator('[data-note]')).toHaveText('You have 3 left to set, 2 boulders not claimed yet');
  expect(jobs[0]!.state).toBe('open');
  opts.crew = ([j]) => {
    j!.spots = j!.spots.map((s) => ({ ...s, grade: s.grade ?? 2, colorId: s.colorId ?? 'co-blu' }));
    j!.version++;
  };
  await expect(line(page)).toHaveText('Stripped 6, 6 of 6 set', { timeout: 15_000 });
  await expect(page.locator('[data-why]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Publish 6 boulders' }).click();
  await expect(line(page)).toHaveText('6 boulders up');
  // Back is the way on: no second button for it.
  await expect(page.getByRole('button', { name: 'Next area' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Take it back' }).click();
  await expect(line(page)).toHaveText('Stripped 6, 6 of 6 set');
  await page.getByRole('button', { name: 'Put climbs back' }).click();
  await expect(page.getByText('6 boulders already set will come off')).toBeVisible();
  await page.getByRole('button', { name: 'Put 6 back' }).click();
  await expect.poll(() => jobs.length).toBe(0);
  await expect(tags(page).first()).toBeVisible();
});

test('on Hummingbird, two taps either side of its first zone mark the short way round, not the whole island', async ({ page }, info) => {
  const jobs = await serve(page);
  const zone = (n: number) => floor.walls.find((w) => w.name === `Zone ${n}`)!.id;
  /** Goes to the zone and taps a climb of it that can be seen; the map keeps what is marked on the way. */
  const tapOn = async (n: number) => {
    await page.locator(`[data-setter-label="${zone(n)}"]`).click();
    await page.waitForTimeout(1600);
    const at = await page.evaluate((w) => {
      for (const e of document.querySelectorAll(`[data-tap][data-chip-wall="${w}"]`)) {
        const b = e.getBoundingClientRect();
        const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
        if (y > 170 && document.elementFromPoint(x, y) === e) return { x, y };
      }
      return null;
    }, zone(n));
    await page.mouse.click(at!.x, at!.y);
  };
  await page.goto(`/setter/sst/day/${DATE}`);
  await tapOn(12);
  await expect(line(page)).toHaveText('Now tap the last one');
  await page.getByRole('button', { name: 'Whole gym' }).click();
  await page.waitForTimeout(1500);
  await tapOn(6);
  await expect(line(page)).toHaveText(/^\d+ climbs marked$/);
  await page.evaluate(() => document.querySelectorAll('*').forEach((e) => { if (e.scrollLeft || e.scrollTop) e.scrollTo(0, 0); }));
  if (process.env.DAY_SHOTS) await page.waitForTimeout(900);
  if (process.env.DAY_SHOTS) await page.screenshot({ path: `${process.env.DAY_SHOTS}/hummingbird-${info.project.name}.png` });
  await page.getByRole('button', { name: /^Strip \d+ climbs/ }).click();
  await expect.poll(() => jobs.length).toBe(1);
  const walls = new Set(jobs[0]!.down.map((id) => gym.climbs.find((c) => c.id === id)!.wallId));
  expect([...walls].sort()).toEqual([zone(12), zone(6)].sort());
  // The new boulders run on over the join: every zone 12 one, then every zone 6 one.
  expect([...new Set(jobs[0]!.spots.map((s) => s.wallId))]).toEqual([zone(12), zone(6)]);
});

test('two phones take the same section: the second is told who has it and offered another', async ({ page }) => {
  const jobs = await serve(page, { race: true });
  await strip(page);
  await page.locator('[data-tap^="n_"]').first().click();
  await expect(page.getByRole('alert')).toContainText('Kai has this section');
  await expect(page.getByRole('button', { name: 'Take an open one' })).toBeVisible();
  expect(jobs[0]!.who).toEqual(['kai', null]);
});

test('Publish waits for Kai: grey and says Kai has 2 left, then goes up once Kai finishes', async ({ page }) => {
  const opts: Parameters<typeof serve>[1] = {};
  const jobs = await serve(page, opts);
  await strip(page);
  // Both sections taken: this phone's four are set, Kai has two to go.
  opts.crew = ([j]) => {
    j!.who = ['me', 'kai'];
    j!.spots = j!.spots.map((s, i) => (i < 4 ? { ...s, grade: 3, colorId: 'co-red' } : s));
    j!.version++;
  };
  await expect(line(page)).toHaveText('Stripped 6, 4 of 6 set', { timeout: 15_000 });
  await expect(page.locator('[data-why]')).toHaveText('Kai has 2 left to set');
  await page.getByRole('button', { name: 'Publish 6 boulders' }).click();
  await expect(page.locator('[data-note]')).toHaveText('Kai has 2 left to set');
  expect(jobs[0]!.state).toBe('open');
  opts.crew = ([j]) => {
    j!.spots = j!.spots.map((s) => ({ ...s, grade: 3, colorId: 'co-red' }));
    j!.version++;
  };
  await expect(line(page)).toHaveText('Stripped 6, 6 of 6 set', { timeout: 15_000 });
  expect(jobs[0]!.state).toBe('open');
  await page.getByRole('button', { name: 'Publish 6 boulders' }).click();
  await expect(line(page)).toHaveText('6 boulders up');
});

test('Back on an open wall goes out to the whole gym: the tab bar comes back and no work changes', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'the tab bar hides only on a phone');
  const jobs = await serve(page);
  await strip(page);
  await page.locator('[data-tap^="n_"]').first().click();
  await expect.poll(() => jobs[0]!.who[0]).toBe('me');
  await page.locator('[data-bar] [aria-label="V3"]').first().click();
  await expect.poll(() => jobs[0]!.spots[0]!.grade).toBe(3);
  const tabs = page.locator('div:has(> nav[aria-label="Setter sections"])');
  const back = page.getByRole('button', { name: 'Back to the whole gym' });
  await expect(tabs).toHaveAttribute('inert', '');
  await expect(back).toBeVisible();
  // One way out on a phone: the corner's whole-gym button stays hidden while Back shows.
  await expect(page.locator('[data-control="whole-gym"]')).toBeHidden();
  await page.waitForTimeout(400);
  if (process.env.DAY_EXIT_SHOT) await page.screenshot({ path: process.env.DAY_EXIT_SHOT });
  const before = JSON.stringify(jobs);
  await back.click();
  await expect(line(page)).toHaveText(/^1 area open/);
  await expect(tabs).not.toHaveAttribute('inert');
  await expect(back).toBeHidden();
  expect(JSON.stringify(jobs)).toBe(before);
});

test('old plans are reset on the map, without leaving the setting day', async ({ page }, info) => {
  const plan = (wallId: string, name: string, over: Partial<ResetWall> = {}): ResetWall => ({ wallId, name, setId: `p-${wallId}`, date: '2026-12-10', boulders: 0, sections: 0, holders: [], up: 12, restore: null, inPlastic: false, allowed: true, ...over });
  const sent: ResetPlan[] = [];
  await serve(page, { sent, old: [plan(W, 'Wave Wall 4', { boulders: 2 }), plan('sst-w4493', 'Hummingbird 7', { up: 0, restore: { setId: 's7', climbs: 11 } }), plan('sst-w4504', 'Comp Wall 16', { allowed: false, holders: ['Kai'] })] });
  const dialogs: string[] = [];
  page.on('dialog', (d) => (dialogs.push(d.message()), d.dismiss()));
  await page.goto(`/setter/sst/day/${DATE}`);
  await page.getByRole('button', { name: '3 old plans to reset' }).click();
  await expect(line(page)).toHaveText('3 old plans');
  // One a head setter has to reset starts left out, and says so when tapped.
  await expect(page.getByRole('button', { name: 'Reset 2 walls' })).toBeVisible();
  await page.locator('[data-setter-label="sst-w4504"]').click();
  await expect(page.locator('[data-note]')).toHaveText('A head setter has to reset that one');
  await expect(page.locator('[data-bar="old"]')).toContainText('Wave Wall 4 and Hummingbird 7?');
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath('old-plans.png') });
  // Tapping a wall leaves it out, and back in.
  await page.locator(`[data-setter-label="${W}"]`).click();
  await expect(page.locator('[data-bar="old"]')).toContainText('11 go back up');
  await expect(page.locator('[data-bar="old"]')).not.toContainText('placed boulders');
  await page.locator(`[data-setter-label="${W}"]`).click();
  await page.getByRole('button', { name: 'Reset 2 walls' }).click();
  await expect(page.getByRole('button', { name: '1 old plan to reset' })).toBeVisible();
  await expect(page.locator('[data-note]')).toHaveText('2 walls reset');
  expect(sent).toEqual([{ walls: [{ wallId: W, setId: `p-${W}`, boulders: 2, sections: 0, restoreId: null }, { wallId: 'sst-w4493', setId: 'p-sst-w4493', boulders: 0, sections: 0, restoreId: 's7' }] }]);
  expect(dialogs).toEqual([]);
  await expect(page).toHaveURL(new RegExp(`/day/${DATE}$`));
  await page.waitForTimeout(800);
  await page.screenshot({ path: info.outputPath('after.png') });
  // Nothing is sent on Cancel.
  await page.getByRole('button', { name: '1 old plan to reset' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(line(page)).toHaveText('Tap the wall you’re working on');
  expect(sent).toHaveLength(1);
});

test.describe('on a touch phone', () => {
  test.use({ hasTouch: true });
  test('every tap target on a phone is at least 44 px, and overlapping names open the one tapped', async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'a phone at 390 px');
    // Silver Street's eight colors, so the color row is as wide as the gym's.
    const eight = ['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink', 'Black'].map((name, sort) => ({ ...COLORS[0]!, id: `co-${sort}`, name, hex: ['#f5001d', '#ff8a00', '#ffe500', '#16b24b', '#376bfb', '#8a3ffc', '#ff5fb0', '#1a1a1a'][sort]!, sort }));
    const jobs = await serve(page, { colors: eight });
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const shots = process.env.DAY_SHOTS;
    const sizes = (sel: string) =>
      page.locator(sel).evaluateAll((els) =>
        els
          .map((e) => e.getBoundingClientRect())
          .filter((r) => r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth)
          .map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height })),
      );
    const least = async (sel: string) => {
      const l = await sizes(sel);
      expect(l.length, sel).toBeGreaterThan(0);
      return { n: l.length, w: Math.min(...l.map((r) => r.w)), h: Math.min(...l.map((r) => r.h)) };
    };
    const seen: Record<string, { n: number; w: number; h: number }> = {};
    const pick = (label: string) => page.locator(`[data-bar] [aria-label="${label}"]`).tap();
    const lit = (kind: string) => page.locator(`[data-strip="${kind}"] [data-strip-item][data-on]`);
    // A test click scrolls the map's clipped box to reach a tag near the top; a finger never does. Put it back before looking.
    const unscroll = () => page.evaluate(() => document.querySelectorAll('*').forEach((e) => (e.scrollTop || e.scrollLeft) && e.scrollTo(0, 0)));
    await page.goto(`/setter/sst/day/${DATE}`);
    await expect(line(page)).toHaveText('Tap the wall you’re working on');
    await page.waitForTimeout(800);
    seen.wallNames = await least('[data-setter-label]');
    // Names a fingertip wide overlap where walls are close: a tap on a name's words opens that wall, not its neighbour's.
    const words = await page.locator('[data-setter-label]').evaluateAll((els) =>
      els.map((e) => {
        const [a, b] = [e.getBoundingClientRect(), e.firstElementChild!.getBoundingClientRect()];
        return { id: e.getAttribute('data-setter-label')!, box: { x: a.x, y: a.y, w: a.width, h: a.height }, at: [b.x + b.width / 2, b.y + b.height / 2] as const };
      }),
    );
    const cross = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const pair = words.flatMap((a, i) => words.slice(i + 1).filter((b) => cross(a.box, b.box)).map((b) => [a, b] as const))[0];
    const overlapping = words.filter((a) => words.some((b) => b !== a && cross(a.box, b.box))).length;
    for (const n of pair ?? []) {
      await page.mouse.click(n.at[0], n.at[1]);
      await expect(page.locator(`[data-setter-label="${n.id}"]`)).toBeHidden();
      await page.getByRole('button', { name: 'Back to the whole gym' }).click();
      await page.waitForTimeout(1500);
    }
    await page.locator(`[data-setter-label="${W}"]`).click();
    await page.waitForTimeout(1600);
    seen.climbChips = await least(`[data-tap][data-chip-wall="${W}"]`);
    await tags(page).nth(1).click();
    await tags(page).nth(6).click();
    await page.getByRole('button', { name: /^Strip 6 climbs/ }).click();
    await page.waitForTimeout(1600);
    await unscroll();
    if (shots) await page.screenshot({ path: `${shots}/open-wall-back-only.png` });
    seen.emptySlots = await least('[data-tap^="n_"]');
    await page.locator('[data-tap^="n_"]').first().click();
    await expect.poll(() => jobs[0]!.who[0]).toBe('me');
    await expect(page.locator('[data-mode="grade"]')).toBeVisible();
    await page.waitForTimeout(600);
    await unscroll();
    if (shots) await page.screenshot({ path: `${shots}/1-grades.png` });
    // Tapped again, the boulder is put down and nothing else: the section stays yours, and Publish is back with its reason.
    const slot = page.locator('[data-tap^="n_"]').first();
    const before = JSON.stringify(jobs);
    await slot.tap();
    await expect(page.locator('[data-bar="boulder"]')).toHaveCount(0);
    await expect(page.locator('[data-why]')).toHaveText('You have 4 left to set, 2 boulders not claimed yet');
    await page.waitForTimeout(600);
    expect(JSON.stringify(jobs)).toBe(before);
    await unscroll();
    if (shots) await page.screenshot({ path: `${shots}/4-nothing-selected.png` });
    seen.publish = await least('[data-main]');
    seen.back = await least('[data-zoom-out]');
    seen.undo = await least('[data-undo]');
    // Grades: big enough for a thumb, one of them cut by the edge of the screen.
    await slot.tap();
    const row = () => page.locator('[data-bar="boulder"] [data-strip]').evaluate((e) => { const b = e.getBoundingClientRect(); return { y: Math.round(b.y), h: Math.round(b.height) }; });
    await page.waitForTimeout(600);
    seen.gradeButtons = await least('[data-strip="grades"] [data-strip-item]');
    const gradesAt = await row();
    const cut = await page.locator('[data-strip="grades"] [data-lens-face]').evaluateAll((els) => els.filter((e) => { const b = e.getBoundingClientRect(); return b.left < innerWidth - 4 && b.right > innerWidth + 4; }).length);
    expect(cut).toBe(1);
    await pick('V3');
    await expect(page.locator('[data-mode="color"]')).toBeVisible();
    await page.waitForTimeout(600);
    // Colors: same row, same place, all eight on screen.
    expect(await row()).toEqual(gradesAt);
    const dots = await sizes('[data-strip="colors"] [data-strip-item]');
    expect(dots).toHaveLength(8);
    expect(dots.every((d) => d.x >= 0 && d.x + d.w <= 390)).toBe(true);
    seen.colorButtons = await least('[data-strip="colors"] [data-strip-item]');
    await unscroll();
    if (shots) await page.screenshot({ path: `${shots}/2-colors.png` });
    // With a grade on it, the same tap still only puts it down.
    await slot.tap();
    await expect(page.locator('[data-bar="boulder"]')).toHaveCount(0);
    expect(jobs[0]!.spots[0]).toMatchObject({ grade: 3, colorId: null });
    expect(jobs[0]!.who[0]).toBe('me');
    // Its own grade again goes on to the colors; the color finishes it, and the slider moves on to the next boulder.
    await slot.tap();
    await expect(lit('grades')).toHaveAttribute('data-strip-item', '3');
    await pick('V3');
    await pick('Blue');
    await expect.poll(() => jobs[0]!.spots[0]).toMatchObject({ grade: 3, colorId: 'co-4' });
    await expect(page.locator('[data-mode="grade"]')).toBeVisible();
    await expect(lit('grades')).toHaveCount(0);
    // Back to the finished one: the grades, with its own lit. A new grade saves and leaves the color.
    await slot.tap();
    await expect(lit('grades')).toHaveAttribute('data-strip-item', '3');
    await page.waitForTimeout(700);
    await unscroll();
    if (shots) await page.screenshot({ path: `${shots}/3-reopened-grade-lit.png` });
    // The selected boulder stands clear of the row.
    const [boulder, foot] = [(await slot.boundingBox())!, (await row()).y];
    expect(boulder.y + boulder.height).toBeLessThan(foot);
    await pick('V5');
    await expect.poll(() => jobs[0]!.spots[0]).toMatchObject({ grade: 5, colorId: 'co-4' });
    await expect(lit('colors')).toHaveAttribute('data-strip-item', 'co-4');
    await page.waitForTimeout(700);
    await unscroll();
    if (shots) await page.screenshot({ path: `${shots}/6-reopened-color-lit.png` });
    await slot.tap();
    // Only the color: its own grade again saves nothing, then the new color.
    await slot.tap();
    let edits = 0;
    page.on('request', (q) => q.url().endsWith('/edit') && edits++);
    await pick('V5');
    await expect(page.locator('[data-mode="color"]')).toBeVisible();
    await pick('Green');
    await expect.poll(() => jobs[0]!.spots[0]).toMatchObject({ grade: 5, colorId: 'co-3' });
    expect(edits).toBe(1);
    console.log(JSON.stringify({ ...seen, overlappingNames: overlapping, pairTried: pair?.map((n) => n.id) }));
    for (const [k, v] of Object.entries(seen)) expect([k, v.w >= 44 && v.h >= 44]).toEqual([k, true]);
    expect(errors).toEqual([]);
  });
});
