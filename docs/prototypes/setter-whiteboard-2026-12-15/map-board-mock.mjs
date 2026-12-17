// The map board's click-through mock (2026-12-15): the setter mock (glass-2026-12-14/scripts/w2-setter2-mock.mjs) for
// every read, with today's setting day replaced by a stateful one: five zones lit (Zone 7 to 11), eleven setters with
// first and last names and their kept colour numbers, and the board's own writes answered in memory (claim a stretch,
// release it, take a slot into a place, pair, finished, move, swap). Every other write is aborted, so nothing leaves the page.
import { TODAY, answer, installSetterApi } from '../glass-2026-12-14/scripts/w2-setter2-mock.mjs';

export { TODAY };

// Silver Street's own hold colours (apps/web/e2e/fixtures/sst-gym.json): eight single colours, no white, no two-tone. The
// ids are the setter mock's, so its clashes and its other walls' climbs still point at real colours.
export const SST_COLORS = [
  { id: 'co-yel', name: 'Yellow', hex: '#fffd38', hex2: null, gradeStart: 0, gradeEnd: 1, sort: 0, family: 'warm' },
  { id: 'co-grn', name: 'Green', hex: '#389867', hex2: null, gradeStart: 1, gradeEnd: 2, sort: 1, family: 'cool' },
  { id: 'co-org', name: 'Orange', hex: '#fd9827', hex2: null, gradeStart: 2, gradeEnd: 3, sort: 2, family: 'warm' },
  { id: 'co-blu', name: 'Blue', hex: '#376bfb', hex2: null, gradeStart: 3, gradeEnd: 4, sort: 3, family: 'cool' },
  { id: 'co-red', name: 'Red', hex: '#fc0d1b', hex2: null, gradeStart: 4, gradeEnd: 5, sort: 4, family: 'warm' },
  { id: 'co-pur', name: 'Purple', hex: '#7f0f7e', hex2: null, gradeStart: 5, gradeEnd: 6, sort: 5, family: 'cool' },
  { id: 'co-pnk', name: 'Pink', hex: '#fc28fc', hex2: null, gradeStart: 6, gradeEnd: 7, sort: 6, family: 'warm' },
  { id: 'co-blk', name: 'Black', hex: '#000000', hex2: null, gradeStart: 7, gradeEnd: 10, sort: 7, family: 'neutral' },
];
const COLORS = SST_COLORS;

const people = [
  ['st-me', 'Max Tran'], ['st-jul', 'Juliana Reyes'], ['st-dan', 'Dana Kim'], ['st-kai', 'Kai Lopez'], ['st-lea', 'Leah Ortiz'],
  ['st-ben', 'Ben Adler'], ['st-rio', 'Rio Sato'], ['st-ana', 'Ana Price'], ['st-tom', 'Tom Hale'], ['st-ivy', 'Ivy Chen'], ['st-sol', 'Sol Mendes'],
];
export const STAFF = people.map(([id, name], mark) => ({ id, email: `${id.slice(3)}@vekt.test`, name, role: id === 'st-me' ? 'admin' : 'setter', joined: true, mark }));
const NAMES = Object.fromEntries(STAFF.map((s) => [s.id, s.name]));
const colour = (name) => COLORS.find((c) => c.name === name).id;

// Each zone: 12 slots (three stretches of four). `held`: who holds each stretch, and what they have set so far, place by place.
const ZONES = [
  { id: 'sst-w4493', name: 'Zone 7', held: [['st-jul', [[3, 'Red'], [5, 'Blue'], [1, 'Yellow'], [7, 'Green']]], ['st-dan', [[2, 'Black'], [6, 'Pink']]], [null]] },
  { id: 'sst-w4494', name: 'Zone 8', held: [['st-kai', [[1, 'Purple'], [5, 'Red'], [3, 'Green'], [8, 'Yellow']]], ['st-ben', []], ['st-rio', [[4, 'Blue']]]] },
  { id: 'sst-w4495', name: 'Zone 9', held: [['st-ana', [[0, 'Green'], [2, 'Orange']]], ['st-tom', []], [null]] },
  { id: 'sst-w4496', name: 'Zone 10', held: [['st-ivy', [[6, 'Blue'], [4, 'Black'], [2, 'Pink']]], ['st-sol', []], [null]] },
  { id: 'sst-w4498', name: 'Zone 11', held: [['st-lea', [[2, 'Yellow'], [5, 'Black'], [3, 'Pink'], [7, 'Blue']]], [null], [null]] },
];
const PLAN = [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 7]; // the curve's grades for each zone's 12 slots
const PLAN_COLOURS = ['Yellow', 'Green', 'Orange', 'Blue', 'Red', 'Purple', 'Pink', 'Black'];

const base = (wallId, i) => ({
  id: `mb-${wallId}-${i}`, setId: `mb-set-${wallId}`, wallId, colorId: colour(PLAN_COLOURS[PLAN[i] % PLAN_COLOURS.length]), grade: PLAN[i], status: 1, setterIds: [], tags: [],
  risk: 0, intensity: 0, complexity: 0, notes: null, name: null, gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false,
  version: 1, claimedBy: null, stretch: null, pos: null,
});

/** A fresh board: call per test so each run starts from the same day. */
export function boardState() {
  const zones = ZONES.map((z) => {
    const climbs = Array.from({ length: 12 }, (_, i) => base(z.id, i));
    const stretches = z.held.map(([staffId], n) => ({ n, staffId: staffId ?? null }));
    let next = 0;
    z.held.forEach(([staffId, picks = []], n) => {
      picks.forEach(([grade, name], pos) => {
        const c = climbs[next++];
        Object.assign(c, { claimedBy: staffId, stretch: n, pos, grade, colorId: colour(name), setterIds: [staffId] });
      });
    });
    return { ...z, climbs, stretches };
  });
  return { zones, rev: 1, started: true, up: new Set() };
}

const dayOf = (state, plain, empty = false) => {
  // `?empty`: before Start the day, no wall has a set; the plan the page PUTs (state.started) brings today's five back.
  if (empty && !state.started) return { ...plain, colors: SST_COLORS, rev: `mb-${state.rev}`, me: 'st-me', staff: STAFF, names: NAMES, warnings: [], walls: plain.walls.map((w) => ({ ...w, set: null, stretches: [] })) };
  const lit = new Map(state.zones.map((z) => [z.id, z]));
  return {
    ...plain,
    colors: SST_COLORS,
    rev: `mb-${state.rev}`,
    me: 'st-me',
    staff: STAFF,
    names: NAMES,
    warnings: [],
    walls: plain.walls.map((w) => {
      const z = lit.get(w.id);
      return z ? { ...w, name: z.name, stretchSize: 4, stretches: z.stretches, set: { id: `mb-set-${z.id}`, status: state.up?.has(z.id) ? 'current' : 'pending', climbs: z.climbs } } : { ...w, set: null, stretches: [] };
    }),
  };
};

/**
 * The setter mock plus the stateful day. `log` collects every write the page sent (method and path), so a check can show
 * which routes the board used; `aborted` the writes nobody answers.
 */
export async function installMapBoardApi(page, state = boardState(), { missed = [], log = [], aborted = [] } = {}) {
  let plain;
  await installSetterApi(page, missed);
  const json = (r, status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  const zoneOfSet = (id) => state.zones.find((z) => `mb-set-${z.id}` === id);
  const climbOf = (id) => state.zones.flatMap((z) => z.climbs.map((c) => ({ z, c }))).find((x) => x.c.id === id);
  const wantsEmpty = (req) => /[?&]empty\b/.test(req.headers().referer ?? '');
  const day = (req) => dayOf(state, plain, wantsEmpty(req));
  await page.route('**/api/setter/**', async (r) => {
    const req = r.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api\/setter/, '');
    const m = req.method();
    if (m === 'GET') {
      if (path === `/gyms/sst/day/${TODAY}`) {
        plain ??= answer(path, url.searchParams); // the setter mock's own day, for every other wall
        return json(r, 200, day(req));
      }
      // The gym itself, with the same eight colours.
      if (path === '/gyms/sst') return json(r, 200, { ...answer(path, url.searchParams), colors: SST_COLORS });
      return r.fallback();
    }
    log.push(`${m} ${path}`);
    const b = req.postData() ? JSON.parse(req.postData()) : {};
    const bump = () => (state.rev += 1);
    let x;
    if (path === `/gyms/sst/day/${TODAY}` && m === 'PUT') {
      // Start the day, step one: the plan is saved, which sets today's walls. Step two is the strip, logged after it.
      if (b.rev !== `mb-${state.rev}`) return json(r, 409, { error: 'stale' });
      // `state.failStrip`: the plan is saved but the day still reads empty, and the strip fails (the tile must stay shut).
      if (!state.failStrip) state.started = true;
      bump();
      return json(r, 200, day(req));
    }
    if ((x = path.match(/^\/sets\/([^/]+)\/publish$/)) && m === 'POST') {
      // as the worker: grade and colour are always checked; `allFinished` also refuses any boulder below status 5 (409, nothing written)
      const z = zoneOfSet(x[1]);
      if (!z) return json(r, 404, { error: 'set_not_found' });
      state.onPublish?.(z);
      if (b.allFinished && b.finishedOnly) return json(r, 400, { error: 'invalid' });
      if (b.allFinished && z.climbs.some((c) => c.status < 5)) return json(r, 409, { error: 'not_ready', climbs: [] });
      const bad = z.climbs.filter((c) => c.stretch != null && (c.colorId == null || c.grade == null));
      if (bad.length) return json(r, 409, { error: 'not_ready', climbs: bad.map((c) => ({ climbId: c.id, text: `V${c.grade}`, problems: ['no_grade'] })) });
      state.up.add(z.id);
      bump();
      return json(r, 200, { published: z.climbs.filter((c) => c.stretch != null).length });
    }
    if (path === '/climbs/strip' && m === 'POST') return state.failStrip ? json(r, 500, { error: 'strip_failed' }) : json(r, 200, { stripped: (b.ids ?? []).length });
    if ((x = path.match(/^\/sets\/([^/]+)\/stretches\/(\d+)\/claim$/)) && m === 'POST') {
      const z = zoneOfSet(x[1]);
      const s = z?.stretches.find((s) => s.n === Number(x[2]));
      if (!s) return json(r, 400, { error: 'no_such_stretch' });
      if (s.staffId && s.staffId !== 'st-me') return json(r, 409, { error: 'taken', holder: NAMES[s.staffId] });
      s.staffId = 'st-me';
      bump();
      return json(r, 200, day(req));
    }
    if ((x = path.match(/^\/sets\/([^/]+)\/stretches\/(\d+)\/release$/)) && m === 'POST') {
      // as the worker: the stretch's climbs go back in the pool, keeping their grade and colour; with `unlessFinished` a
      // finished boulder in the stretch refuses it (409 has_finished, nothing written)
      const z = zoneOfSet(x[1]);
      const s = z?.stretches.find((s) => s.n === Number(x[2]));
      if (!s) return json(r, 400, { error: 'no_such_stretch' });
      if (s.staffId && s.staffId !== 'st-me') return json(r, 403, { error: 'not_yours' });
      if (b.unlessFinished && z.climbs.some((c) => c.stretch === s.n && c.status >= 5)) return json(r, 409, { error: 'has_finished' });
      for (const c of z.climbs) if (c.stretch === s.n && c.claimedBy === s.staffId) Object.assign(c, { claimedBy: null, stretch: null, pos: null, setterIds: [], status: 1, version: c.version + 1 });
      s.staffId = null;
      bump();
      return json(r, 200, day(req));
    }
    if ((x = path.match(/^\/climbs\/([^/]+)\/finished$/)) && m === 'PUT') {
      const hit = climbOf(x[1]);
      if (!hit) return json(r, 404, { error: 'climb_not_found' });
      if (hit.c.version !== b.version) return json(r, 409, { error: 'stale' });
      if (b.finished && (hit.c.colorId == null || hit.c.grade == null || hit.c.stretch == null)) return json(r, 409, { error: 'not_ready' });
      Object.assign(hit.c, { status: b.finished ? 5 : 1, version: hit.c.version + 1 });
      bump();
      return json(r, 200, hit.c);
    }
    if ((x = path.match(/^\/climbs\/([^/]+)\/take$/)) && m === 'POST') {
      const hit = climbOf(x[1]);
      if (!hit) return json(r, 404, { error: 'climb_not_found' });
      if (hit.z.stretches.find((s) => s.n === b.stretch)?.staffId !== 'st-me') return json(r, 403, { error: 'not_your_stretch' });
      if (hit.c.claimedBy) return json(r, 409, { error: 'taken', holder: NAMES[hit.c.claimedBy] });
      if (hit.z.climbs.some((c) => c.stretch === b.stretch && c.pos === b.pos)) return json(r, 409, { error: 'place_full' });
      Object.assign(hit.c, { claimedBy: 'st-me', stretch: b.stretch, pos: b.pos, setterIds: ['st-me'], version: hit.c.version + 1 });
      bump();
      return json(r, 200, day(req));
    }
    if ((x = path.match(/^\/climbs\/([^/]+)\/pair$/)) && m === 'PUT') {
      const hit = climbOf(x[1]);
      if (!hit) return json(r, 404, { error: 'climb_not_found' });
      if (hit.c.version !== b.version) return json(r, 409, { error: 'stale' });
      Object.assign(hit.c, { colorId: b.colorId, grade: b.grade, version: hit.c.version + 1 });
      bump();
      return json(r, 200, hit.c);
    }
    if ((x = path.match(/^\/climbs\/([^/]+)\/move$/)) && m === 'POST') {
      const hit = climbOf(x[1]);
      if (!hit || hit.c.claimedBy !== 'st-me') return json(r, 403, { error: 'not_yours' });
      const other = hit.z.climbs.find((c) => c.stretch === hit.c.stretch && c.pos === b.pos);
      if (other) Object.assign(other, { pos: hit.c.pos, version: other.version + 1 });
      Object.assign(hit.c, { pos: b.pos, version: hit.c.version + 1 });
      bump();
      return json(r, 200, day(req));
    }
    if (path === '/climbs/swap' && m === 'POST') {
      const [a, z] = [climbOf(b.a.id)?.c, climbOf(b.b.id)?.c];
      if (!a || !z) return json(r, 404, { error: 'climb_not_found' });
      if (a.version !== b.a.version || z.version !== b.b.version) return json(r, 409, { error: 'stale' });
      // 'all' trades the grade, the colour and the finished status together.
      for (const k of b.what === 'all' ? ['grade', 'colorId', 'status'] : [b.what === 'grade' ? 'grade' : 'colorId']) [a[k], z[k]] = [z[k], a[k]];
      a.version += 1;
      z.version += 1;
      bump();
      return json(r, 200, { a, b: z });
    }
    aborted.push(`${m} ${path}`);
    return r.abort();
  });
  // Any other write anywhere under /api: never answered.
  await page.route('**/api/**', (r) => {
    if (r.request().method() === 'GET' || new URL(r.request().url()).pathname.startsWith('/api/setter/')) return r.fallback();
    aborted.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`);
    return r.abort();
  });
}
