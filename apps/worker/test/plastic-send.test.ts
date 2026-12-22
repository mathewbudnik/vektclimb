// Send to Plastic: the guarded write path (plastic/write.ts) and the owner's endpoints, against a fake Plastic that
// answers like the real one and records every request. Nothing here reaches the network.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { WallPlan } from '../src/plastic/dayPlan';
import { placeOnLayer } from '../src/plastic/place';
import { NEW_SET_MAX, proveOnlyAdded, sendWall, SendRefused, type PlasticClimb, type SendRecord, type SendStore } from '../src/plastic/write';
import { plasticSendDeps } from '../src/setter/plasticSend';
import { plasticQuery } from '../src/plastic/client';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';

type Sent = { op?: string; query: string; variables?: Record<string, unknown> };
const PLACEMENT = { posX: 300, posY: 200, scaleX: 0.3, scaleY: 0.3, rotate: 0 };
const LIVE_SET = '71810';

/** A fake Plastic: wall 4494 "Zone 8" with one live climb; Green 422 and Red 417 allow v0 (2), v3 (5) and v5 (7). */
function fakePlastic(opts: { notes?: string; dropOne?: boolean; failUpdateAt?: number; refuse?: 'createWallSet' | 'createClimb' } = {}) {
  const sent: Sent[] = [];
  let nextId = 900;
  let updates = 0;
  const climbs: PlasticClimb[] = [];
  const climb = (id: string, set: string, circuit: string, grade: string, status = '1', location = ''): PlasticClimb =>
    ({
      id, wall_set_id: set, location, grade_id: grade, circuit_id: circuit, circuit_custom_id: null, climb_status_id: status,
      setter_ids: [], competition_category_ids: [], tag_ids: [], risk: 0, intensity: 0, complexity: 0, notes: null, gem: false,
      lead: false, stripped: false, date_set: '2026-11-18T12:00:00.000Z', photo_url: null, video_url: null, anchor: null,
      points: null, name: null, is_benchmark: false,
    }) as PlasticClimb;
  climbs.push(climb('5001', LIVE_SET, '417', '7', '6', '10,10'));
  const grades = [{ id: '2', name: 'v0' }, { id: '5', name: 'v3' }, { id: '7', name: 'v5' }];
  const sets = new Map<string, { id: string; notes: string | null }>([[LIVE_SET, { id: LIVE_SET, notes: opts.notes ?? null }]]);
  const f = async (url: string, init?: RequestInit): Promise<Response> => {
    const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });
    if (url.endsWith('/api/user/refresh-token')) return json({ token: 'bearer-x' });
    const body = JSON.parse(String(init!.body)) as { operationName?: string; query: string; variables?: Record<string, unknown> };
    sent.push({ op: body.operationName, query: body.query, variables: body.variables });
    const q = body.query;
    // Plastic refusing a write: GraphQL errors, nothing made.
    if (opts.refuse && body.operationName === opts.refuse) return json({ errors: [{ message: 'Validation failed' }] });
    if (q.includes('wallsForGym')) return json({ data: { wallsForGym: [{ id: '4494', name: 'Zone 8', climb_type_id: '1', wall_set_id: LIVE_SET, current_set_date: null, group_name: null, wall_map: null }] } });
    if (q.includes('gymMap')) return json({ data: { gymMap: { id: 'm', layers: [{ id: 'l', walls: [{ id: 'p', wall_id: '4494', ...PLACEMENT }] }] } } });
    if (q.includes('circuitsForGym')) return json({ data: { circuitsForGym: [{ id: '422', name: 'Green', color: '#22aa44', color_secondary: null, grades }, { id: '417', name: 'Red', color: '#fc0d1b', color_secondary: null, grades }] } });
    if (q.includes('allGrades')) return json({ data: { allGrades: [...grades, { id: '16', name: 'v?' }] } });
    if (q.includes('wallsetsForWall')) return json({ data: { wallsetsForWall: [...sets.values()] } });
    const ws = /wallset\(id: "(\d+)"\)/.exec(q);
    if (ws) return json({ data: { wallset: { id: ws[1], climbs: climbs.filter((c) => c.wall_set_id === ws[1]) } } });
    if (body.operationName === 'createWallSet') {
      const v = body.variables!;
      sets.set('80000', { id: '80000', notes: String(v.notes) });
      const dist = v.distribution as { id: string; grades: { id: string; count: number }[] }[];
      for (const c of dist) for (const g of c.grades) for (let n = 0; n < g.count; n++) climbs.push(climb(String(nextId++), '80000', c.id, g.id));
      if (opts.dropOne) climbs.pop();
      return json({ data: { createWallSet: { id: '80000', name: v.name, wall_id: v.wall_id, climbs: climbs.filter((c) => c.wall_set_id === '80000') } } });
    }
    if (body.operationName === 'createClimb') {
      const v = body.variables!;
      const c = climb(String(nextId++), String(v.wall_set_id), String(v.circuit_id), String(v.grade_id));
      climbs.push(c);
      return json({ data: { createClimb: c } });
    }
    if (body.operationName === 'updateClimb') {
      if (opts.failUpdateAt !== undefined && updates++ === opts.failUpdateAt) return new Response('down', { status: 503 });
      const v = body.variables!;
      const c = climbs.find((x) => x.id === v.id)!;
      Object.assign(c, { location: v.location });
      return json({ data: { updateClimb: c } });
    }
    return new Response('nope', { status: 400 });
  };
  const mutations = () => sent.filter((s) => s.query.trim().startsWith('mutation'));
  const names = () => new Set(sent.flatMap((s) => [...s.query.matchAll(/mutation\s+(\w+)/g)].map((m) => m[1])));
  return { f, sent, climbs, mutations, names };
}

const memoryStore = (): SendStore & { rows: Map<string, SendRecord>; saves: { n: number } } => {
  const rows = new Map<string, SendRecord>();
  const saves = { n: 0 };
  const copy = (r: SendRecord) => JSON.parse(JSON.stringify(r)) as SendRecord;
  return {
    rows,
    get: async (id) => (rows.has(id) ? copy(rows.get(id)!) : null),
    claim: async (r) => (rows.has(r.vektSetId) ? false : (rows.set(r.vektSetId, copy(r)), true)),
    save: async (r) => void (saves.n++, rows.set(r.vektSetId, copy(r))),
    retake: async (id, was, now) => {
      const r = rows.get(id);
      if (!r || r.plasticWallSetId || r.startedAt !== was) return false;
      rows.set(id, { ...r, startedAt: now });
      return true;
    },
    release: async (id) => void rows.delete(id),
    saves,
  };
};

const PLAN: WallPlan = {
  vektWallId: 'sst-w4494',
  vektWallName: 'Hummingbird 8',
  vektSetId: 'vset-1',
  plasticWallId: '4494',
  plasticWallName: 'Zone 8',
  liveWallSetId: LIVE_SET,
  setName: 'Nov 18 Set',
  climbs: [
    { setterClimbId: 'a', colour: 'Green', circuitId: '422', grade: 'V0', gradeId: '2', location: '120,200' },
    { setterClimbId: 'b', colour: 'Red', circuitId: '417', grade: 'V3', gradeId: '5', location: '200,210' },
    { setterClimbId: 'c', colour: 'Green', circuitId: '422', grade: 'V5', gradeId: '7', location: null },
  ],
  skipped: [],
};
const CIRCUITS = [
  { id: '422', name: 'Green', color: '#22aa44', color_secondary: null, grades: [{ id: '2', name: 'v0' }, { id: '5', name: 'v3' }, { id: '7', name: 'v5' }] },
  { id: '417', name: 'Red', color: '#fc0d1b', color_secondary: null, grades: [{ id: '2', name: 'v0' }, { id: '5', name: 'v3' }, { id: '7', name: 'v5' }] },
];

const send = (fake: ReturnType<typeof fakePlastic>, store: SendStore, mode: 'new-set' | 'live' = 'new-set', plan = PLAN) => {
  const query = plasticQuery(fake.f, 'bearer-x', 0);
  // The same write path the route uses, pointed at the fake.
  return import('../src/plastic/write').then(({ plasticWrite }) =>
    sendWall({ plan, circuits: CIRCUITS, date: '2026-11-18', mode, query, write: plasticWrite(fake.f, 'bearer-x', 0), store, now: () => 1 }),
  );
};

describe('sendWall: a new pending set', () => {
  it('makes one pending set with the full count grid, then dots only the climbs it made', async () => {
    const fake = fakePlastic();
    const store = memoryStore();
    const r = await send(fake, store);
    expect([...fake.names()].sort()).toEqual(['createWallSet', 'updateClimb']);
    const [create, ...dots] = fake.mutations();
    expect(create!.variables).toMatchObject({ name: 'Nov 18 Set', wall_id: '4494', set_immediately: false, date: '2026-11-18T12:00:00.000Z', notes: 'Added by VEKT from the 2026-11-18 setting day' });
    expect(create!.variables!.distribution).toEqual([
      { id: '422', grades: [{ id: '2', count: 1 }, { id: '5', count: 0 }, { id: '7', count: 1 }] },
      { id: '417', grades: [{ id: '2', count: 0 }, { id: '5', count: 1 }, { id: '7', count: 0 }] },
    ]);
    // Two dots (the third climb has no spot); each echoes the climb as Plastic made it, status included.
    expect(dots.map((d) => d.variables!.location)).toEqual(['120,200', '200,210']);
    expect(dots.every((d) => d.variables!.climb_status_id === '1')).toBe(true);
    expect(r.record).toMatchObject({ plasticWallSetId: '80000', finishedAt: 1 });
    expect(r.record.climbs.map((c) => c.dot)).toEqual([true, true, false]);
    // The live set's climb is untouched.
    expect(fake.climbs.find((c) => c.id === '5001')).toMatchObject({ location: '10,10', climb_status_id: '6' });
  });

  it('refuses a second press once sent, and a set Plastic already has from this day', async () => {
    const store = memoryStore();
    await send(fakePlastic(), store);
    const again = fakePlastic();
    await expect(send(again, store)).rejects.toMatchObject({ code: 'already_sent' });
    expect(again.mutations()).toHaveLength(0);
    const other = fakePlastic({ notes: 'Added by VEKT from the 2026-11-18 setting day' });
    await expect(send(other, memoryStore())).rejects.toMatchObject({ code: 'already_in_plastic' });
    expect(other.mutations()).toHaveLength(0);
  });

  it('a send cut short is finished on the next press: only the missing dot, no second set', async () => {
    const fake = fakePlastic({ failUpdateAt: 1 });
    const store = memoryStore();
    await expect(send(fake, store)).rejects.toThrow(/updateClimb failed/);
    expect(store.rows.get('vset-1')).toMatchObject({ plasticWallSetId: '80000', finishedAt: null });
    const before = fake.mutations().length;
    const r = await send(fake, store);
    const after = fake.mutations().slice(before);
    expect(after.map((m) => [m.op, m.variables!.location])).toEqual([['updateClimb', '200,210']]);
    expect(r.record.finishedAt).toBe(1);
  });

  it("stops for good without a single dot when Plastic's new set doesn't match the plan", async () => {
    const fake = fakePlastic({ dropOne: true });
    const store = memoryStore();
    const r = await send(fake, store);
    expect(r.stopped).toBe('mismatch');
    expect(fake.mutations().map((m) => m.op)).toEqual(['createWallSet']);
    expect(store.rows.get('vset-1')!.stopped).toBe('mismatch');
    await expect(send(fake, store)).rejects.toMatchObject({ code: 'stopped' });
    expect(fake.mutations()).toHaveLength(1);
  });

  it('a set Plastic refused leaves no record, so the next press starts clean', async () => {
    const store = memoryStore();
    await expect(send(fakePlastic({ refuse: 'createWallSet' }), store)).rejects.toThrow(/Validation failed/);
    expect(store.rows.size).toBe(0);
    expect((await send(fakePlastic(), store)).record.finishedAt).toBe(1);
  });

  it('saves progress a fixed number of times, however many dots', async () => {
    const many: WallPlan = { ...PLAN, climbs: Array.from({ length: 30 }, (_, i) => ({ ...PLAN.climbs[0]!, setterClimbId: `m${i}`, location: `${i},10` })) };
    const store = memoryStore();
    await send(fakePlastic(), store, 'new-set', many);
    expect(store.saves.n).toBeLessThanOrEqual(3);
  });

  it('refuses a wall with no Plastic twin or nothing taken, before any call', async () => {
    const fake = fakePlastic();
    await expect(send(fake, memoryStore(), 'new-set', { ...PLAN, refused: 'made in VEKT, no Plastic wall', plasticWallId: null })).rejects.toBeInstanceOf(SendRefused);
    await expect(send(fake, memoryStore(), 'new-set', { ...PLAN, climbs: [] })).rejects.toMatchObject({ code: 'nothing_taken' });
    expect(fake.sent).toHaveLength(0);
  });
});

describe('sendWall: a second press and the call budget', () => {
  it('refuses a press while the first may still be making the set, and finishes it once that window has passed', async () => {
    const store = memoryStore();
    await store.claim({ vektSetId: 'vset-1', plasticWallId: '4494', mode: 'new-set', plasticWallSetId: null, climbs: [], startedAt: 1, finishedAt: null, stopped: null });
    const fake = fakePlastic();
    await expect(send(fake, store)).rejects.toMatchObject({ code: 'busy' });
    expect(fake.sent).toHaveLength(0);
    const query = plasticQuery(fake.f, 'bearer-x', 0);
    const { plasticWrite } = await import('../src/plastic/write');
    const r = await sendWall({ plan: PLAN, circuits: CIRCUITS, date: '2026-11-18', mode: 'new-set', query, write: plasticWrite(fake.f, 'bearer-x', 0), store, now: () => 1 + 120_000 });
    expect(r.record.finishedAt).not.toBeNull();
    expect(fake.mutations().filter((m) => m.op === 'createWallSet')).toHaveLength(1);
  });

  it('a full new set of 36 stays inside a Worker’s 50 outside calls', async () => {
    const many: WallPlan = { ...PLAN, climbs: Array.from({ length: NEW_SET_MAX }, (_, i) => ({ ...PLAN.climbs[0]!, setterClimbId: `m${i}`, location: `${i},10` })) };
    const fake = fakePlastic();
    await send(fake, memoryStore(), 'new-set', many);
    // + the 4 reads of Plastic's ids and the sign-in the route makes first
    expect(fake.sent.length + 4 + 1).toBeLessThanOrEqual(45);
    await expect(send(fakePlastic(), memoryStore(), 'new-set', { ...many, climbs: [...many.climbs, PLAN.climbs[0]!] })).rejects.toMatchObject({ code: 'too_many' });
  });
});

describe('sendWall: adding to what is up (live)', () => {
  it("adds each climb with Plastic's + and its dot, and proves the live climbs didn't move", async () => {
    const fake = fakePlastic();
    const r = await send(fake, memoryStore(), 'live');
    expect(fake.mutations().map((m) => m.op)).toEqual(['createClimb', 'updateClimb', 'createClimb', 'updateClimb', 'createClimb']);
    expect(fake.mutations().filter((m) => m.op === 'createClimb').every((m) => m.variables!.wall_set_id === LIVE_SET)).toBe(true);
    expect(r.log[0]).toMatch(/unchanged/);
    expect(r.record.climbs).toHaveLength(3);
  });

  it('an add that stopped after making a climb stays stopped; one Plastic refused outright can be sent again', async () => {
    const store = memoryStore();
    await expect(send(fakePlastic({ failUpdateAt: 0 }), store, 'live')).rejects.toThrow();
    expect(store.rows.get('vset-1')).toMatchObject({ stopped: 'live', climbs: [{ setterClimbId: 'a' }] });
    await expect(send(fakePlastic(), store, 'live')).rejects.toMatchObject({ code: 'stopped' });
    await expect(send(fakePlastic(), store, 'new-set')).rejects.toMatchObject({ code: 'stopped' });

    const clean = memoryStore();
    await expect(send(fakePlastic({ refuse: 'createClimb' }), clean, 'live')).rejects.toThrow(/Validation failed/);
    expect(clean.rows.size).toBe(0);
    expect((await send(fakePlastic(), clean, 'live')).record.climbs).toHaveLength(3);
  });

  it('refuses more than 10 climbs', async () => {
    const many = { ...PLAN, climbs: Array.from({ length: 11 }, (_, i) => ({ ...PLAN.climbs[0]!, setterClimbId: `m${i}` })) };
    await expect(send(fakePlastic(), memoryStore(), 'live', many)).rejects.toMatchObject({ code: 'too_many' });
  });

  it('proveOnlyAdded catches a moved, missing or extra climb', () => {
    const a = { id: '1', location: '1,1', climb_status_id: '6', grade_id: '5', circuit_id: '417', stripped: false } as unknown as PlasticClimb;
    const n = { ...a, id: '9', climb_status_id: '1' } as PlasticClimb;
    expect(proveOnlyAdded([a], [a, n], ['9'])).toMatch(/unchanged/);
    expect(() => proveOnlyAdded([a], [{ ...a, location: '2,2' } as PlasticClimb, n], ['9'])).toThrow(/changed or went/);
    expect(() => proveOnlyAdded([a], [n], ['9'])).toThrow(/changed or went/);
    expect(() => proveOnlyAdded([a], [a, n, { ...n, id: '10' } as PlasticClimb], ['9'])).toThrow(/not exactly ours/);
  });
});

const DATE = '2026-11-18';
const API = '/api/setter';

describe('the owner endpoints', () => {
  let f: SetterFixture;
  let boss: { cookie: string };
  let fake: ReturnType<typeof fakePlastic>;
  const realDeps = { ...plasticSendDeps };

  beforeEach(async () => {
    f = setterFixture();
    fake = fakePlastic();
    plasticSendDeps.fetch = fake.f;
    plasticSendDeps.gapMs = 0;
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('sst-w4494', 'sst', 'Hummingbird 8', '[[300,250],[420,250]]', '{}', 2)`);
    boss = await owner(f);
    f.env.PLASTIC_REFRESH_TOKEN = 'the-secret';
    await f.call('POST', `${API}/gyms/sst/adopt`, {}, boss.cookie);
    const green = (await (await f.call('POST', `${API}/gyms/sst/colors`, { name: 'Green', hex: '#22aa44' }, boss.cookie)).json()).find((c: { name: string }) => c.name === 'Green').id;
    await f.call('PUT', `${API}/gyms/sst/day/${DATE}`, { rev: await dayRev(f, 'sst', DATE, boss.cookie), walls: [{ wallId: 'sst-w4494', distribution: [{ colorId: green, counts: { '0': 1, '3': 1, '5': 1 } }] }] }, boss.cookie);
    // Two of the three are taken: a spot on the wall and a holder. The V5 stays in the bank.
    const [x1, y1] = placeOnLayer([120, 200], PLACEMENT);
    const [x2, y2] = placeOnLayer([200, 210], PLACEMENT);
    const staff = (f.db.prepare("select id from setter_staff where gym_id = 'sst' limit 1").get() as { id: string }).id;
    f.db.prepare('update setter_climbs set pin_x = ?, pin_y = ?, claimed_by = ? where grade = 0').run(x1, y1, staff);
    f.db.prepare('update setter_climbs set pin_x = ?, pin_y = ?, claimed_by = ? where grade = 3').run(x2, y2, staff);
  });
  afterEach(() => Object.assign(plasticSendDeps, realDeps));

  const preview = async (cookie = boss.cookie) => f.call('GET', `${API}/gyms/sst/day/${DATE}/plastic`, undefined, cookie);
  const press = async (b: Record<string, unknown>, cookie = boss.cookie) => f.call('POST', `${API}/gyms/sst/day/${DATE}/plastic/sst-w4494`, b, cookie);

  it('is invisible to anyone but an owner, head setters included', async () => {
    const head = await f.signIn('Head');
    f.addStaff(head.email, 'admin');
    expect((await f.call('GET', `${API}/gyms/sst/plastic`, undefined, head.cookie)).status).toBe(404);
    expect((await preview(head.cookie)).status).toBe(404);
    expect((await press({ mode: 'new-set', planKey: 'x' }, head.cookie)).status).toBe(404);
    expect(await (await f.call('GET', `${API}/gyms/sst/plastic`, undefined, boss.cookie)).json()).toEqual({ enabled: true, runByVekt: true });
    expect(fake.sent).toHaveLength(0);
  });

  it('previews the taken climbs with their dots, and the bank as not sent, with reads only', async () => {
    const p = await (await preview()).json();
    expect(p).toMatchObject({ date: DATE, enabled: true, runByVekt: true });
    expect(p.walls).toHaveLength(1);
    expect(p.walls[0]).toMatchObject({ vektWallId: 'sst-w4494', plasticWallName: 'Zone 8', liveWallSetId: LIVE_SET, setName: 'Nov 18 Set', refused: null, sent: null });
    // Pins set straight in the table carry no stretch or place, so the two come in id order here.
    expect([...p.walls[0].climbs].sort((a: { grade: string }, b: { grade: string }) => a.grade.localeCompare(b.grade))).toEqual([
      { colour: 'Green', hex: '#22aa44', hex2: null, grade: 'V0', dot: true },
      { colour: 'Green', hex: '#22aa44', hex2: null, grade: 'V3', dot: true },
    ]);
    expect(p.walls[0].skipped).toEqual([{ text: 'Green V5', reason: 'not taken yet (no spot, no setter)' }]);
    expect(fake.mutations()).toHaveLength(0);
  });

  it('sends the wall once, records it, and refuses an old look at the wall', async () => {
    const p = await (await preview()).json();
    const key = p.walls[0].planKey;
    expect(await (await press({ mode: 'new-set', planKey: 'old' })).json()).toEqual({ error: 'stale' });
    // A dot moved on this wall since the page loaded: look again first.
    f.db.prepare('update setter_climbs set pin_x = pin_x + 5 where grade = 0').run();
    expect(await (await press({ mode: 'new-set', planKey: key })).json()).toEqual({ error: 'stale' });
    f.db.prepare('update setter_climbs set pin_x = pin_x - 5 where grade = 0').run();
    // Something changed elsewhere on the day (another wall's climb): this wall's send still goes.
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('sst-w4493', 'sst', 'Hummingbird 7', '[]', '{}', 3)`);
    expect(fake.mutations()).toHaveLength(0);

    const res = await press({ mode: 'new-set', planKey: key });
    expect(res.status).toBe(200);
    const r = await res.json();
    expect(r.wall.sent).toEqual({ mode: 'new-set', plasticWallSetId: '80000', climbs: 2, dots: 2, finished: true, stopped: null });
    expect(fake.mutations().map((m) => m.op)).toEqual(['createWallSet', 'updateClimb', 'updateClimb']);
    const dots = fake.mutations().slice(1).map((m) => (m.variables!.location as string).split(',').map(Number));
    expect(dots.map(([x, y]) => [Math.round(x!), Math.round(y!)]).sort((a, b) => a[0]! - b[0]!)).toEqual([[120, 200], [200, 210]]);
    expect(f.db.prepare('select plastic_wall_set_id, finished_at is not null as done from plastic_sends').get()).toEqual({ plastic_wall_set_id: '80000', done: 1 });

    const again = await press({ mode: 'new-set', planKey: key });
    expect(await again.json()).toMatchObject({ error: 'already_sent' });
    expect((await (await preview()).json()).walls[0].sent.finished).toBe(true);
  });

  it('a press stays well inside D1 Free’s 50 queries, and a late press takes over a send that never made its set', async () => {
    const key = (await (await preview()).json()).walls[0].planKey;
    const setId = (f.db.prepare("select id from setter_sets where wall_id = 'sst-w4494'").get() as { id: string }).id;
    f.db.prepare(`insert into plastic_sends (vekt_set_id, gym_id, plastic_wall_id, mode, climbs_json, started_at) values (?, 'sst', '4494', 'new-set', '[]', 1)`).run(setId);
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    let queries = 0;
    f.env.DB.prepare = ((sql: string) => (queries++, prepare(sql))) as typeof f.env.DB.prepare;
    const res = await press({ mode: 'new-set', planKey: key });
    f.env.DB.prepare = prepare;
    expect((await res.json()).wall.sent).toMatchObject({ finished: true, stopped: null });
    expect(fake.mutations().filter((m) => m.op === 'createWallSet')).toHaveLength(1);
    expect(queries).toBeLessThanOrEqual(35);
  });

  it('still shows and sends the wall after Publish day in VEKT', async () => {
    f.db.prepare('update setter_climbs set status = 5 where grade in (0, 3)').run();
    const pub = await f.call('POST', `${API}/gyms/sst/day/${DATE}/publish`, {}, boss.cookie);
    expect(pub.status).toBe(200);
    expect(f.db.prepare("select status from setter_sets where wall_id = 'sst-w4494'").get()).toEqual({ status: 'current' });
    const p = await (await preview()).json();
    expect(p.walls.map((w: { vektWallId: string; climbs: unknown[] }) => [w.vektWallId, w.climbs.length])).toEqual([['sst-w4494', 2]]);
    const res = await press({ mode: 'new-set', planKey: p.walls[0].planKey });
    expect((await res.json()).wall.sent).toMatchObject({ climbs: 2, finished: true });
  });

  it('refuses while VEKT does not run the gym, or with no Plastic sign-in', async () => {
    const key = (await (await preview()).json()).walls[0].planKey;
    f.db.exec('update setter_gyms set run_by_vekt = 0');
    expect(await (await press({ mode: 'new-set', planKey: key })).json()).toEqual({ error: 'not_run_by_vekt' });
    f.db.exec('update setter_gyms set run_by_vekt = 1');
    delete f.env.PLASTIC_REFRESH_TOKEN;
    expect(await (await press({ mode: 'new-set', planKey: key })).json()).toEqual({ error: 'plastic_off' });
    expect((await (await preview()).json()).enabled).toBe(false);
    expect(fake.mutations()).toHaveLength(0);
  });
});
