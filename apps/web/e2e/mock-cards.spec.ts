import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { editJob, SetClimbSchema, swapDocs, SwapSchema, type JobEdit, type NewJob, type ResetPlan, type ResetWall, type SetterJob } from '@vekt/shared';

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
async function serve(page: Page, opts: { race?: boolean; crew?: ((jobs: SetterJob[]) => void) | undefined; old?: ResetWall[]; sent?: ResetPlan[]; colors?: typeof COLORS; climbs?: Climb[] } = {}) {
  const colors = opts.colors ?? COLORS;
  let old = opts.old ?? [];
  const jobs: SetterJob[] = [];
  /** The climbs that are up, as this server has them: the test's own copy, to look at. */
  const up = opts.climbs ?? gym.climbs.map((c) => ({ ...c }));
  let rev = 0;
  const read = () => ({ rev: `r${rev}`, me: 'me', admin: false, timezone: 'America/Chicago', names: { me: 'Mathew Test', kai: 'Kai Reyes' }, jobs });
  const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/**', (r) => r.fulfill(json({ error: 'not_mocked' }, 404)));
  await page.route('**/api/gyms/sst', (r) => r.fulfill(json({ ...gym, climbs: up.filter((c) => !jobs.some((j) => j.down.includes(c.id)) && !old.some((w) => w.restore && w.wallId === c.wallId)) })));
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
      const climbs = up.filter((c) => b.down.includes(c.id)).map((c) => ({ id: c.id, wallId: c.wallId, grade: c.grade, hex: c.holdColor, pin: [0, 0] as [number, number], index: c.spatialIndex }));
      jobs.push({ ...b, who: Array.from({ length: Math.ceil(b.spots.length / 4) }, () => null), state: 'open', version: 1, at: Date.now(), upAt: null, busy: false, climbs, live: {} });
    } else if (path === '/gyms/sst/swap') {
      const e = SwapSchema.parse(body);
      const docs = swapDocs(jobs, e);
      jobs.forEach((j, i) => (Object.assign(j, docs[i]), j.version++));
      for (const [me, to] of [[e.a, e.b], [e.b, e.a]] as const) if (!me.job) Object.assign(up.find((c) => c.id === me.id)!, { wallId: to.wallId, spatialIndex: to.order });
    } else if (/^\/gyms\/sst\/climbs\/.+\/set$/.test(path)) {
      const e = SetClimbSchema.parse(body);
      const c = up.find((x) => x.id === path.split('/')[4])!;
      if (e.grade != null) Object.assign(c, { grade: `V${e.grade}`, gradeNumeric: e.grade });
      if (e.colorId) Object.assign(c, { holdColor: colors.find((k) => k.id === e.colorId)!.hex, holdColor2: colors.find((k) => k.id === e.colorId)!.hex });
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
  await expect(line(page)).toHaveText('Tap a climb to change or strip');
  await page.waitForTimeout(1600); // the camera's glide to the wall
  await tags(page).nth(1).click();
  await tags(page).nth(6).click();
  await page.getByRole('button', { name: /^Strip 6 climbs/ }).click();
  await expect(line(page)).toHaveText('Stripped 6, 0 of 6 set');
  await page.waitForTimeout(1600);
}

const mine = (climbs: Climb[]) => climbs.map((c) => ({ ...c }));
const middle = async (page: Page, id: string): Promise<[number, number]> => {
  const b = (await page.locator(`[data-tap="${id}"]`).boundingBox())!;
  return [b.x + b.width / 2, b.y + b.height / 2];
};

const OUT = process.env.MOCK_OUT!;
for (const mode of ['a', 'b'])
  test(`mock ${mode}`, async ({ page }, info) => {
    test.setTimeout(90_000);
    const bad: string[] = [];
    page.on('pageerror', (e) => bad.push(String(e)));
    await serve(page, { climbs: mine(gym.climbs) });
    await page.addInitScript((m) => localStorage.setItem('vekt.mock.cards', m), mode);
    const H = floor.walls.find((w) => w.name === 'Zone 8')!.id;
    const snap = (n: string) => page.screenshot({ path: `${OUT}/${mode}-${n}-${info.project.name}.png` });
    await page.goto('/setter/sst');
    await page.waitForTimeout(2500);
    await snap('0-gym');
    await page.locator(`[data-setter-label="${H}"]`).click();
    await page.waitForTimeout(2600);
    await snap('1-open');
    const pos = async () => page.locator(`[data-tap][data-chip-wall="${H}"]`).evaluateAll((els) => els.map((e) => ({ id: (e as HTMLElement).dataset.tap!, x: Math.round(e.getBoundingClientRect().x), y: Math.round(e.getBoundingClientRect().y) })).sort((a, b) => a.x - b.x));
    const p = await pos();
    const mid = p[Math.floor(p.length / 2)]!.id;
    if (mode === 'a') console.log(info.project.name, 'pins', p.map((x) => x.id).join(' '), '| cards', (await page.locator('[data-swipe-card]').evaluateAll((e) => e.map((x) => (x as HTMLElement).dataset.swipeCard))).join(' '));
    await page.mouse.click(...(await middle(page, mid)));
    await page.waitForTimeout(1300);
    await snap('2-climb');
    await page.locator(`[data-swipe-card="${mid}"] button`).click();
    await page.waitForTimeout(1300);
    await snap('3-edit');
    console.log(info.project.name, mode, 'errors', bad);
  });
