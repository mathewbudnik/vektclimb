// S3: /api/spray/walls/:id/problems and /api/spray/problems/:id. Helpers follow spray-holds-route.test.ts (S2); they are copied
// rather than imported because importing a test file would register its tests here too (and its helpers close over its own `f`).
import { beforeEach, describe, expect, it } from 'vitest';
import { SETTER_TAGS, SprayProblemSchema, randomProblemName, ringAt, type SprayProblem, type SprayRole } from '@vekt/shared';
import { app } from '../src/index';
import { isClean } from '../src/moderation';
import {
  SPRAY_DRAFTS_PER_WALL,
  SPRAY_PROBLEMS_PER_DAY,
  SPRAY_PROBLEMS_PER_PHOTO,
  SPRAY_PROBLEM_SAVES_PER_HOUR,
} from '../src/spray/problems';
import { addMemorial, trustReporter } from './sets-fixture';
import { ORIGIN, owner, setterFixture, type SetterFixture } from './setter-fixture';
import { jpeg } from './spray-images';

let f: SetterFixture;
let ip = 0;
type P = { cookie: string; id: string; email: string };

beforeEach(() => {
  f = setterFixture();
  addMemorial(f.db);
});

const SLUR = 'you are a f a g g o t';
const HOUR = 3_600_000;
const DAY = 86_400_000;

async function player(name: string): Promise<P> {
  const s = await f.signIn(name);
  expect((await f.call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, s.cookie)).status).toBe(200);
  return s;
}
const staff = async (name: string, gym = 'sst') => {
  const p = await player(name);
  f.addStaff(p.email, 'setter', gym);
  return p;
};
const ownerPlayer = async () => {
  const o = await owner(f);
  expect((await f.call('POST', '/api/me/profile', { displayName: 'Owner', birthYear: 1985 }, o.cookie)).status).toBe(200);
  return o;
};
const photoUp = async (p: P, wallId: string, w = 2048, h = 1536) => {
  const res = await app.request(
    `${ORIGIN}/api/spray/walls/${wallId}/photo`,
    { method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'image/jpeg', cookie: p.cookie, 'cf-connecting-ip': `10.9.5.${++ip % 250}` }, body: jpeg({ w, h }) },
    f.env,
  );
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
};
const mkWall = async (p: P, name: string, slug = 'sst') => {
  const r = await f.call('POST', `/api/gyms/${slug}/spray-walls`, { name, angleDeg: 40 }, p.cookie);
  expect(r.status).toBe(201);
  return (await r.json()).id as string;
};
const publish = async (p: P, wallId: string, photoId: string) => expect((await f.call('POST', `/api/spray/walls/${wallId}/publish`, { photoId }, p.cookie)).status).toBe(200);
const retire = async (p: P, wallId: string) => expect((await f.call('POST', `/api/spray/walls/${wallId}/retire`, undefined, p.cookie)).status).toBe(204);

const PHOTO = { width: 2048, height: 1536 };
type Hold = { id: string; points: [number, number][] };
const ring = (i: number, id: string): Hold => ({ id, points: ringAt([(40 + (i % 25) * 75) / PHOTO.width, (40 + Math.floor(i / 25) * 75) / PHOTO.height], 20, PHOTO) as [number, number][] });
const uuid = () => crypto.randomUUID();
const putHolds = async (p: P, photoId: string, baseVersion: number, holds: Hold[]) => {
  const r = await f.call('PUT', `/api/spray/photos/${photoId}/holds`, { baseVersion, holds }, p.cookie);
  expect(r.status).toBe(200);
};

const count = (table: string, where = '') => (f.db.prepare(`select count(*) n from ${table} ${where}`).get() as { n: number }).n;
const rowsOf = (sql: string, ...a: (string | number)[]) => f.db.prepare(sql).all(...a) as Record<string, unknown>[];

type Sent = { res: Response; pulled: () => number; cancelled: () => boolean };
/** A request whose body is a stream that counts how often it is pulled (highWaterMark 0: nothing is read before the route asks). */
function stream(method: string, path: string, p: P | null, body: Uint8Array | string | number | object, o: { length?: number | null } = {}): Sent {
  let pulled = 0;
  let cancelled = false;
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body instanceof Uint8Array || typeof body === 'number' ? body : new TextEncoder().encode(JSON.stringify(body));
  const total = typeof bytes === 'number' ? bytes : bytes.length;
  let sent = 0;
  const rs = new ReadableStream<Uint8Array>(
    {
      pull(ctl) {
        pulled += 1;
        if (sent >= total) return ctl.close();
        const n = Math.min(64 * 1024, total - sent);
        ctl.enqueue(typeof bytes === 'number' ? new Uint8Array(n).fill(32) : bytes.subarray(sent, sent + n));
        sent += n;
      },
      cancel() {
        cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  const headers: Record<string, string> = { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.9.${++ip % 250}` };
  if (o.length != null) headers['content-length'] = String(o.length);
  if (p) headers.cookie = p.cookie;
  const res = app.request(`${ORIGIN}${path}`, { method, headers, body: rs, duplex: 'half' } as RequestInit, f.env);
  return { res: res as unknown as Response, pulled: () => pulled, cancelled: () => cancelled };
}
const send = async (method: string, path: string, p: P | null, body: Uint8Array | string | number | object, o: { length?: number | null } = {}) => {
  const s = stream(method, path, p, body, o);
  const res = await s.res;
  return { res, status: res.status, pulled: s.pulled(), cancelled: s.cancelled(), json: async () => (await res.clone().json()) as Record<string, any>, text: async () => await res.clone().text() };
};
const post = (p: P | null, wallId: string, body: Uint8Array | string | number | object, o: { length?: number | null } = {}) => send('POST', `/api/spray/walls/${wallId}/problems`, p, body, o);
const patch = (p: P | null, id: string, body: Uint8Array | string | number | object) => send('PATCH', `/api/spray/problems/${id}`, p, body);
const hide = (p: P | null, id: string, body: Uint8Array | string | number | object = { hidden: true }) => send('POST', `/api/spray/problems/${id}/hide`, p, body);
const get = (p: P | null, id: string) =>
  app.request(`${ORIGIN}/api/spray/problems/${id}`, { headers: { 'cf-connecting-ip': `10.9.7.${++ip % 250}`, ...(p ? { cookie: p.cookie } : {}) } }, f.env);
const wallProblems = (p: P | null, wallId: string) =>
  app.request(`${ORIGIN}/api/spray/walls/${wallId}/problems`, { headers: { 'cf-connecting-ip': `10.9.6.${++ip % 250}`, ...(p ? { cookie: p.cookie } : {}) } }, f.env);
const del = (p: P | null, id: string) =>
  app.request(`${ORIGIN}/api/spray/problems/${id}`, { method: 'DELETE', headers: { origin: ORIGIN, 'cf-connecting-ip': `10.9.4.${++ip % 250}`, ...(p ? { cookie: p.cookie } : {}) } }, f.env);
const read = async (p: P | null, id: string) => {
  const r = await get(p, id);
  expect(r.status).toBe(200);
  return SprayProblemSchema.parse(await r.json()) as SprayProblem;
};

type World = {
  w: string; p1: string; p2: string; S: P; P: P; Q: P; M: P; O: P; X: P;
  H: string[]; hr: string; G: string[]; mw: string; mh: string;
};
/** w: a published SST wall, p1 (holds g1..g5) then p2 (current; holds h1..h20, and hr removed by a later save). M's wall is at Memorial. */
async function world(): Promise<World> {
  const S = await staff('Sam');
  const P = await player('Pat');
  const Q = await player('Quin');
  const X = await player('Xena');
  const M = await staff('Mia', 'memorial');
  const O = await ownerPlayer();
  const w = await mkWall(S, 'Spray A');
  const p1 = await photoUp(S, w);
  await publish(S, w, p1);
  const G = Array.from({ length: 5 }, uuid);
  await putHolds(S, p1, 0, G.map((id, i) => ring(i, id)));
  const p2 = await photoUp(S, w);
  await publish(S, w, p2);
  const H = Array.from({ length: 20 }, uuid);
  const hr = uuid();
  await putHolds(S, p2, 0, [...H, hr].map((id, i) => ring(i, id)));
  await putHolds(S, p2, 1, H.map((id, i) => ring(i, id)));
  const mw = await mkWall(M, 'Mem wall', 'memorial');
  const mp = await photoUp(M, mw);
  await publish(M, mw, mp);
  const mh = uuid();
  await putHolds(M, mp, 0, [ring(0, mh)]);
  f.db.prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 30 * DAY, X.id);
  return { w, p1, p2, S, P, Q, M, O, X, H, hr, G, mw, mh };
}

type H = { h: string; r: SprayRole };
/** 2 starts, 4 hands, 2 feet, 1 finish: 9 holds. */
const roles = (x: World): H[] => [
  { h: x.H[0]!, r: 'start' }, { h: x.H[1]!, r: 'start' },
  ...x.H.slice(2, 6).map((h) => ({ h, r: 'hand' as const })),
  ...x.H.slice(6, 8).map((h) => ({ h, r: 'foot' as const })),
  { h: x.H[8]!, r: 'finish' },
];
const body = (x: World, over: Record<string, unknown> = {}) => ({
  id: uuid(), name: 'Test crimp line', grade: 3, footRule: { key: 'marked' }, tags: [SETTER_TAGS[0]], status: 'published', holds: roles(x), ...over,
});
const create = async (p: P, x: World, over: Record<string, unknown> = {}) => {
  const b = body(x, over);
  const r = await post(p, x.w, b);
  expect([200, 201]).toContain(r.status);
  return { id: b.id as string, json: await r.json() };
};
const nothingWritten = () => {
  expect(count('spray_problems')).toBe(0);
  expect(count('spray_problem_holds')).toBe(0);
  expect(count('spray_problem_saves')).toBe(0);
};
/** A problem row inserted directly: the setter, a state and a photo; with two holds so it is whole. */
function seedProblem(o: { id?: string; setter: string | null; photo: string; wall: string; status?: string; deletedAt?: number | null; holds?: [string, string][]; gym?: string }) {
  const id = o.id ?? uuid();
  f.db
    .prepare(
      `insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, grade, foot_rule, tags, status, version, created_at, updated_at, published_at, deleted_at)
       values (?, ?, ?, ?, ?, 'Seeded', 3, 'marked', '[]', ?, 0, ?, ?, ?, ?)`,
    )
    .run(id, o.wall, o.gym ?? 'sst', o.photo, o.setter, o.status ?? 'published', Date.now(), Date.now(), o.status === 'draft' ? null : Date.now(), o.deletedAt ?? null);
  for (const [hold, role] of o.holds ?? []) f.db.prepare('insert into spray_problem_holds (problem_id, hold_id, role) values (?, ?, ?)').run(id, hold, role);
  return id;
}
const seedSaves = (user: string, kind: string, n: number, at = Date.now()) => {
  for (let i = 0; i < n; i++) f.db.prepare('insert into spray_problem_saves (id, problem_id, user_id, kind, created_at) values (?, ?, ?, ?, ?)').run(uuid(), 'x', user, kind, at);
};
/** Counts every statement the worker prepares while `run` goes. */
async function counted<T>(run: () => Promise<T>): Promise<{ out: T; n: number }> {
  const real = f.env.DB;
  let n = 0;
  f.env.DB = { ...real, prepare: (sql: string) => (n++, real.prepare(sql)), batch: real.batch.bind(real) } as unknown as D1Database;
  try {
    const out = await run();
    return { out, n };
  } finally {
    f.env.DB = real;
  }
}
/** Runs `before` just before the first batch, then the batch: for races between a route's reads and its write. */
function beforeBatch(before: () => void) {
  const real = f.env.DB;
  let done = false;
  f.env.DB = {
    ...real,
    batch: (stmts: unknown) => {
      if (!done) {
        done = true;
        before();
      }
      return real.batch(stmts as D1PreparedStatement[]);
    },
  } as unknown as D1Database;
}

describe('a plain flow', () => {
  it('P creates, Q reads the same roles and outlines', async () => {
    const x = await world();
    const b = body(x);
    const r = await post(x.P, x.w, b);
    expect(r.status).toBe(201);
    expect(r.res.headers.get('cache-control')).toBe('private, no-store');
    expect(r.res.headers.get('vary')).toContain('Cookie');
    const made = SprayProblemSchema.parse(await r.json());
    expect(made).toMatchObject({
      id: b.id, version: 0, name: 'Test crimp line', grade: 3, footRule: { key: 'marked', text: null }, description: null, tags: [SETTER_TAGS[0]], status: 'published',
      wall: { id: x.w, name: 'Spray A', angleDeg: 40 }, gym: { slug: 'sst', name: 'SST' }, photo: { id: x.p2, width: 2048, height: 1536, version: 2, current: true },
      setter: { userId: x.P.id, name: 'Pat' }, own: true, canEdit: true, canEditHolds: true, canHide: false, hidden: false,
    });
    expect(made.publishedAt).not.toBeNull();
    expect(made.holds.map((h) => h.role)).toEqual(['start', 'start', 'hand', 'hand', 'hand', 'hand', 'foot', 'foot', 'finish']);

    const row = f.db.prepare('select * from spray_problems').get() as Record<string, unknown>;
    expect(row).toMatchObject({ photo_id: x.p2, setter_id: x.P.id, version: 0, wall_id: x.w, gym_id: 'sst', status: 'published' });
    expect(row.published_at).not.toBeNull();
    expect(count('spray_problem_holds')).toBe(9);
    expect(count('spray_problem_saves')).toBe(1);

    const q = await read(x.Q, b.id);
    expect(q.holds.map((h) => [h.id, h.role])).toEqual(made.holds.map((h) => [h.id, h.role]));
    expect(q.holds.find((h) => h.id === x.H[0])!.points).toEqual(ring(0, x.H[0]!).points);
    expect(q).toMatchObject({ own: false, canEdit: false, canEditHolds: false, canHide: false, setter: { userId: x.P.id, name: 'Pat' } });
    expect(Object.keys(q).sort()).toEqual(
      ['benchmark', 'canDelete', 'canEdit', 'canEditHolds', 'canHide', 'createdAt', 'description', 'footRule', 'grade', 'gym', 'hidden', 'holds', 'id', 'name', 'own', 'photo', 'publishedAt', 'setter', 'status', 'tags', 'updatedAt', 'version', 'wall'],
    );
  });
});

describe('create', () => {
  let x: World;
  beforeEach(async () => {
    x = await world();
  });

  it('answers the same body again 200 with one problem, one set of holds, one save', async () => {
    const b = body(x);
    expect((await post(x.P, x.w, b)).status).toBe(201);
    const again = await post(x.P, x.w, b);
    expect(again.status).toBe(200);
    expect((await again.json()).id).toBe(b.id);
    expect([count('spray_problems'), count('spray_problem_holds'), count('spray_problem_saves')]).toEqual([1, 9, 1]);
  });
  it('answers an id that is someone else’s 409 id_taken and writes nothing more', async () => {
    const b = body(x);
    expect((await post(x.P, x.w, b)).status).toBe(201);
    const r = await post(x.Q, x.w, b);
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe('id_taken');
    expect([count('spray_problems'), count('spray_problem_holds'), count('spray_problem_saves')]).toEqual([1, 9, 1]);
  });
  it('refuses holds that are not live on the current photo, writing nothing', async () => {
    for (const hold of [x.hr, x.G[0]!, x.mh, uuid()]) {
      const r = await post(x.P, x.w, body(x, { holds: [{ h: x.H[0], r: 'start' }, { h: hold, r: 'finish' }] }));
      expect(r.status).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'invalid', reason: 'hold_gone' });
    }
    nothingWritten();
  });
  it('answers a draft, a retired and a photo-less wall 404', async () => {
    const noPhoto = await mkWall(x.M, 'Mem draft', 'memorial');
    const rw = await mkWall(x.S, 'Spray R');
    const rp = await photoUp(x.S, rw);
    await publish(x.S, rw, rp);
    await retire(x.S, rw);
    for (const id of [noPhoto, rw, uuid(), 'a/b', 'x'.repeat(65)]) {
      const r = await post(x.P, id, body(x));
      expect(r.status).toBe(404);
      expect(r.pulled).toBe(0);
    }
    nothingWritten();
  });
  it('race: an S2 save removes a hold after the create’s reads', async () => {
    beforeBatch(() => void f.db.prepare('update spray_holds set removed_at = 1 where id = ?').run(x.H[2]!));
    const r = await post(x.P, x.w, body(x));
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ reason: 'hold_gone' });
    nothingWritten();
  });
  it('race: a new photo is published on the wall after the create’s reads', async () => {
    beforeBatch(() => {
      const np = uuid();
      f.db.prepare("insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values (?, ?, 'sst', 3, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)").run(np, x.w);
      f.db.prepare('update spray_walls set current_photo_id = ? where id = ?').run(np, x.w);
    });
    const r = await post(x.P, x.w, body(x));
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe('not_current');
    nothingWritten();
  });
  it('stops at 20 creates a day, deleted ones counted', async () => {
    seedSaves(x.P.id, 'create', SPRAY_PROBLEMS_PER_DAY, Date.now() - DAY + 60_000);
    const r = await post(x.P, x.w, body(x));
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: 'rate_limited', limit: 'day' });
    expect(count('spray_problems')).toBe(0);
    f.db.prepare('delete from spray_problem_saves where rowid = (select min(rowid) from spray_problem_saves)').run();
    expect((await post(x.P, x.w, body(x))).status).toBe(201);
  });
  it('stops an 11th open draft on a wall, and leaves a published one and another wall alone', async () => {
    const mk = () => post(x.P, x.w, body(x, { status: 'draft' }));
    for (let i = 0; i < SPRAY_DRAFTS_PER_WALL; i++) seedProblem({ setter: x.P.id, photo: x.p2, wall: x.w, status: 'draft' });
    const r = await mk();
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ limit: 'drafts' });
    expect(count('spray_problems')).toBe(SPRAY_DRAFTS_PER_WALL);
    expect((await post(x.P, x.w, body(x))).status).toBe(201);
    const w2 = await mkWall(x.S, 'Spray B');
    const p3 = await photoUp(x.S, w2);
    await publish(x.S, w2, p3);
    const h = [uuid(), uuid()];
    await putHolds(x.S, p3, 0, h.map((id, i) => ring(i, id)));
    expect((await post(x.P, w2, body(x, { status: 'draft', holds: [{ h: h[0], r: 'start' }, { h: h[1], r: 'finish' }] }))).status).toBe(201);
  });
  it('stops the 31st write in an hour', async () => {
    seedSaves(x.P.id, 'edit', SPRAY_PROBLEM_SAVES_PER_HOUR, Date.now() - 60_000);
    const r = await post(x.P, x.w, body(x));
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ limit: 'hour' });
    expect(count('spray_problems')).toBe(0);
  });
  it('stops a photo at 2,000 live problems', async () => {
    f.db
      .prepare(
        `with recursive n(i) as (select 1 union all select i + 1 from n where i < ?)
         insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, foot_rule, status, created_at, updated_at) select 'bulk' || i, ?, 'sst', ?, null, 'B', 'marked', 'published', 1, 1 from n`,
      )
      .run(SPRAY_PROBLEMS_PER_PHOTO, x.w, x.p2);
    const r = await post(x.P, x.w, body(x));
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ limit: 'photo' });
    expect(count('spray_problems')).toBe(SPRAY_PROBLEMS_PER_PHOTO);
    expect(count('spray_problem_saves')).toBe(0);
  });
  it('lets exactly one of two parallel creates through at 19 today', async () => {
    seedSaves(x.P.id, 'create', SPRAY_PROBLEMS_PER_DAY - 1, Date.now() - 60_000);
    const [a, b] = await Promise.all([post(x.P, x.w, body(x)), post(x.P, x.w, body(x))]);
    expect([a.status, b.status].sort()).toEqual([201, 429]);
    expect(count('spray_problems')).toBe(1);
  });
  it('stops a 40 KiB body without a length at the cap, and a declared one before reading', async () => {
    const big = await post(x.P, x.w, 40 * 1024);
    expect(big.status).toBe(413);
    expect(big.cancelled).toBe(true);
    const declared = await post(x.P, x.w, 10, { length: 40 * 1024 });
    expect(declared.status).toBe(413);
    expect(declared.pulled).toBe(0);
    nothingWritten();
  });
  it('refuses invalid UTF-8, not JSON and an empty body', async () => {
    const u = await post(x.P, x.w, Uint8Array.from([0x7b, 0xff, 0xfe, 0x7d]));
    expect(u.status).toBe(400);
    expect(await u.json()).toMatchObject({ error: 'invalid', reason: 'shape' });
    expect((await (await post(x.P, x.w, 'nope')).json()).error).toBe('invalid');
    const e = await post(x.P, x.w, new Uint8Array(0));
    expect(e.status).toBe(400);
    expect((await e.json()).error).toBe('empty');
    nothingWritten();
  });
  it('checks who is sending before the body: suspended, signed out, profile unfinished', async () => {
    const s = await post(x.X, x.w, body(x));
    expect(s.status).toBe(403);
    expect((await s.json()).error).toBe('suspended');
    expect(s.pulled).toBe(0);
    const out = await post(null, x.w, body(x));
    expect(out.status).toBe(401);
    const raw = await f.signIn('Raw');
    const inc = await post(raw, x.w, body(x));
    expect(inc.status).toBe(403);
    expect((await inc.json()).error).toBe('profile_incomplete');
    nothingWritten();
  });
  it('lets staff of another gym and an owner create too', async () => {
    const m = await post(x.M, x.w, body(x));
    const o = await post(x.O, x.w, body(x));
    const s = await post(x.S, x.w, body(x));
    expect([m.status, o.status, s.status]).toEqual([201, 201, 201]);
    // Staff of this gym (and an owner) see Hide on their own problem; staff of another gym do not.
    expect([(await m.json()).canHide, (await o.json()).canHide, (await s.json()).canHide]).toEqual([false, true, true]);
  });
  it('refuses the role rules and shapes with a reason, writing nothing', async () => {
    const hs = x.H;
    const cases: [string, unknown, string][] = [
      ['no start', [{ h: hs[0], r: 'hand' }, { h: hs[1], r: 'finish' }], 'no_start'],
      ['3 starts', [{ h: hs[0], r: 'start' }, { h: hs[1], r: 'start' }, { h: hs[2], r: 'start' }, { h: hs[3], r: 'finish' }], 'too_many_starts'],
      ['no finish', [{ h: hs[0], r: 'start' }, { h: hs[1], r: 'hand' }], 'no_finish'],
      ['3 finishes', [{ h: hs[0], r: 'start' }, { h: hs[1], r: 'finish' }, { h: hs[2], r: 'finish' }, { h: hs[3], r: 'finish' }], 'too_many_finishes'],
      ['1 hold', [{ h: hs[0], r: 'start' }], 'too_few'],
      ['twice', [{ h: hs[0], r: 'start' }, { h: hs[0], r: 'finish' }], 'duplicate'],
      ['bad role', [{ h: hs[0], r: 'top' }, { h: hs[1], r: 'finish' }], 'shape'],
      ['extra key', [{ h: hs[0], r: 'start', x: 1 }, { h: hs[1], r: 'finish' }], 'shape'],
      ['not a uuid', [{ h: 'nope', r: 'start' }, { h: hs[1], r: 'finish' }], 'shape'],
    ];
    for (const [, holds, reason] of cases) {
      const r = await post(x.P, x.w, body(x, { holds }));
      expect(r.status).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'invalid', reason });
    }
    const many = [{ h: hs[0], r: 'start' }, { h: hs[1], r: 'finish' }, ...Array.from({ length: 59 }, (_, i) => ({ h: uuid(), r: 'hand' }))];
    expect(await (await post(x.P, x.w, body(x, { holds: many }))).json()).toMatchObject({ reason: 'too_many' });
    for (const grade of [-1, 18, 3.5, 'V3']) expect((await (await post(x.P, x.w, body(x, { grade }))).json()).reason).toBe('shape');
    for (const bodyOver of [{ tags: [1, 2, 3, 4].map((i) => SETTER_TAGS[i]) }, { tags: ['crimpy'] }, { tags: [SETTER_TAGS[0], SETTER_TAGS[0]] }, { footRule: { key: 'custom' } }, { footRule: { key: 'any', text: 'x' } }, { extra: 1 }])
      expect((await (await post(x.P, x.w, body(x, bodyOver))).json()).reason).toBe('shape');
    nothingWritten();
    expect((await post(x.P, x.w, body(x, { grade: null }))).status).toBe(201);
  });
  it('checks text: shape, links, words, and stores a description trimmed or null', async () => {
    for (const name of ['', '   ', '​', 'x'.repeat(41), 'a‮b']) expect((await (await post(x.P, x.w, body(x, { name }))).json()).reason).toBe('shape');
    expect((await (await post(x.P, x.w, body(x, { description: 'x'.repeat(501) }))).json()).reason).toBe('shape');
    const link = [{ name: 'see https://x.io' }, { description: 'WWW.spam' }, { footRule: { key: 'custom', text: 'ftp://a' } }];
    for (const [i, over] of link.entries()) {
      const r = await post(x.P, x.w, body(x, over));
      expect(r.status).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'invalid', reason: 'link', field: ['name', 'description', 'footRule'][i] });
    }
    for (const [i, over] of [{ name: SLUR }, { description: SLUR }, { footRule: { key: 'custom', text: SLUR } }].entries()) {
      const r = await post(x.P, x.w, body(x, over));
      const text = await r.text();
      expect(r.status).toBe(400);
      expect(JSON.parse(text)).toMatchObject({ error: 'text_not_allowed', field: ['name', 'description', 'footRule'][i] });
      expect(text).not.toMatch(/f a g|fag/i);
    }
    nothingWritten();
    const a = await create(x.P, x, { description: '  line one\nline two  ' });
    expect(a.json.description).toBe('line one\nline two');
    const b = await create(x.P, x, { description: '   ' });
    expect(b.json.description).toBeNull();
    expect(rowsOf('select description d from spray_problems where id = ?', b.id)[0]).toEqual({ d: null });
  });
});

describe('read and visibility', () => {
  let x: World;
  let pr: string;
  let dr: string;
  beforeEach(async () => {
    x = await world();
    pr = (await create(x.P, x)).id;
    dr = (await create(x.P, x, { status: 'draft' })).id;
  });

  it('serves a published problem to P, Q, S and M, and a draft to P only, 404 byte-equal to an unknown id', async () => {
    for (const who of [x.P, x.Q, x.S, x.M]) expect((await get(who, pr)).status).toBe(200);
    const s = await read(x.S, pr);
    expect(s.canHide).toBe(true);
    expect((await read(x.Q, pr)).canHide).toBe(false);
    expect((await get(x.P, dr)).status).toBe(200);
    const unknown = await (await get(x.Q, uuid())).text();
    for (const who of [x.Q, x.S, x.M, x.O]) {
      const r = await get(who, dr);
      expect(r.status).toBe(404);
      expect(await r.text()).toBe(unknown);
    }
    expect((await get(null, pr)).status).toBe(401);
  });
  it('hides a hidden problem from all but its setter and the gym’s staff', async () => {
    expect((await hide(x.S, pr)).status).toBe(200);
    expect((await get(x.Q, pr)).status).toBe(404);
    expect((await get(x.M, pr)).status).toBe(404);
    expect((await read(x.P, pr)).hidden).toBe(true);
    expect((await read(x.S, pr)).hidden).toBe(true);
    expect((await hide(x.S, pr, { hidden: false })).status).toBe(200);
    expect((await read(x.Q, pr)).hidden).toBe(false);
  });
  it('hides both ways between blocked players', async () => {
    expect((await f.call('POST', '/api/blocks', { userId: x.P.id }, x.Q.cookie)).status).toBeLessThan(300);
    expect((await get(x.Q, pr)).status).toBe(404);
    const q = (await create(x.Q, x)).id;
    expect((await get(x.P, q)).status).toBe(404);
    expect((await get(x.P, pr)).status).toBe(200);
  });
  it('holds under three reports (setter still sees it), and a reporter no longer sees it', async () => {
    const r1 = await player('R1');
    const r2 = await player('R2');
    for (const who of [r1, r2, x.Q]) trustReporter(f.db, who.id);
    for (const who of [r1, r2, x.Q]) {
      const r = await f.call('POST', '/api/reports', { targetType: 'spray_problem', targetId: pr, reason: 'spam' }, who.cookie);
      expect(r.status).toBe(200);
    }
    expect(count('moderation_holds', "where target_type = 'spray_problem'")).toBe(1);
    expect((await get(x.Q, pr)).status).toBe(404);
    expect((await get(x.S, pr)).status).toBe(404);
    expect((await get(x.P, pr)).status).toBe(200);
  });
  it('hides a problem from the one who reported it, and from no one else', async () => {
    expect((await f.call('POST', '/api/reports', { targetType: 'spray_problem', targetId: pr, reason: 'spam' }, x.Q.cookie)).status).toBe(200);
    expect((await get(x.Q, pr)).status).toBe(404);
    expect((await get(x.S, pr)).status).toBe(200);
  });
  it('shows no setter for a deleted account and A climber with no id for a hidden name', async () => {
    f.db.prepare('update players set show_name = 0 where id = ?').run(x.P.id);
    expect((await read(x.Q, pr)).setter).toEqual({ userId: null, name: 'A climber' });
    expect((await read(x.P, pr)).setter).toEqual({ userId: x.P.id, name: 'Pat' });
    f.db.prepare('update players set show_name = 1 where id = ?').run(x.P.id);
    expect((await read(x.Q, pr)).setter).toEqual({ userId: x.P.id, name: 'Pat' });
    f.db.prepare("insert into moderation_holds (target_type, target_id, held_at) values ('player', ?, 1)").run(x.P.id);
    expect((await read(x.Q, pr)).setter).toEqual({ userId: null, name: 'A climber' });
    expect((await read(x.P, pr)).setter).toEqual({ userId: x.P.id, name: 'Pat' });
    f.db.prepare("delete from moderation_holds where target_type = 'player'").run();
    f.db.prepare('update players set deleted_at = 5 where id = ?').run(x.P.id);
    expect((await read(x.Q, pr)).setter).toBeNull();
  });
  it('reads a problem on the old photo, with the photo not current and its holds not editable', async () => {
    const old = seedProblem({ setter: x.P.id, photo: x.p1, wall: x.w, holds: [[x.G[0]!, 'start'], [x.G[1]!, 'finish'], [x.G[2]!, 'hand']] });
    const q = await read(x.Q, old);
    expect(q.photo).toMatchObject({ id: x.p1, current: false, version: 1 });
    const p = await read(x.P, old);
    expect(p).toMatchObject({ canEdit: true, canEditHolds: false });
    expect(p.holds).toHaveLength(3);
  });
  it('marks a hold an S2 save removed, and unmarks it when the save is undone; a reshape moves the outline', async () => {
    const before = await read(x.Q, pr);
    const keep = (i: number) => ring(i, x.H[i]!);
    const without5 = x.H.filter((_, i) => i !== 5).map((id) => ring(x.H.indexOf(id), id));
    await putHolds(x.S, x.p2, 2, without5);
    const gone = await read(x.Q, pr);
    expect(gone.holds.find((h) => h.id === x.H[5])).toMatchObject({ removed: true, points: before.holds.find((h) => h.id === x.H[5])!.points });
    expect(gone.holds.filter((h) => h.removed)).toHaveLength(1);
    await putHolds(x.S, x.p2, 3, x.H.map((_, i) => keep(i)));
    expect((await read(x.Q, pr)).holds.find((h) => h.id === x.H[5])!.removed).toBe(false);
    const moved = { id: x.H[6]!, points: ringAt([0.5, 0.5], 25, PHOTO) as [number, number][] };
    await putHolds(x.S, x.p2, 4, x.H.map((id, i) => (i === 6 ? moved : keep(i))));
    expect((await read(x.Q, pr)).holds.find((h) => h.id === x.H[6])!.points).toEqual(moved.points);
  });
  it('answers 404 once the wall is retired, and for ids that are too long or have a slash', async () => {
    expect((await get(x.Q, 'a/b')).status).toBe(404);
    const long = await counted(async () => await get(x.Q, 'x'.repeat(65)));
    expect(long.out.status).toBe(404);
    expect(long.n).toBe(3); // the sign-in checks only: session, user, player
    await retire(x.S, x.w);
    expect((await get(x.Q, pr)).status).toBe(404);
    expect((await get(x.P, pr)).status).toBe(404);
  });
  it('sends no email, no staff id and no player id but the setter’s, and no game words', async () => {
    const texts = [await (await get(x.S, pr)).text(), await (await get(x.Q, pr)).text(), await (await get(x.P, pr)).text()];
    const staffIds = rowsOf('select id from setter_staff').map((r) => r.id as string);
    for (const t of texts) {
      for (const email of [x.S.email, x.P.email, x.Q.email, x.M.email]) expect(t.toLowerCase()).not.toContain(email.toLowerCase());
      for (const sid of [...staffIds, x.S.id, x.Q.id, x.M.id]) expect(t).not.toContain(sid);
      expect(t).not.toMatch(/"(xp|ink|level|crown|territory|league|division|bounty|scout)"/i);
    }
    expect(texts[1]).toContain(x.P.id);
  });
  it('gives equal bodies whatever GAME_OFF_GYMS says', async () => {
    const a = await (await get(x.Q, pr)).text();
    f.env.GAME_OFF_GYMS = '*';
    const b = await (await get(x.Q, pr)).text();
    f.env.GAME_OFF_GYMS = '';
    const c = await (await get(x.Q, pr)).text();
    expect(b).toBe(a);
    expect(c).toBe(a);
  });
  it('has no list of the caller’s own problems on a wall any more (S6 removed GET /walls/:id/problems)', async () => {
    await create(x.P, x);
    for (const who of [x.P, x.S, null]) expect((await wallProblems(who, x.w)).status).toBe(404);
  });
  it('reads photo.replacedAt: null on the current photo, the next version’s publish time on an old one', async () => {
    const old = seedProblem({ setter: x.P.id, photo: x.p1, wall: x.w, holds: [[x.G[0]!, 'start'], [x.G[1]!, 'finish'], [x.G[2]!, 'hand']] });
    const at = (id: string) => (f.db.prepare('select published_at a from spray_wall_photos where id = ?').get(id) as { a: number }).a;
    expect((await read(x.Q, pr)).photo).toMatchObject({ id: x.p2, current: true, replacedAt: null });
    expect((await read(x.Q, old)).photo).toMatchObject({ id: x.p1, current: false, replacedAt: at(x.p2) });
    // A reset makes the current photo old, and the answer to a write carries the field too.
    const np = await photoUp(x.S, x.w);
    await publish(x.S, x.w, np);
    const after = await read(x.Q, pr);
    expect(after.photo).toMatchObject({ current: false, replacedAt: at(np) });
    expect(after.canEditHolds).toBe(false);
    const edited = await patch(x.P, pr, { baseVersion: after.version, name: 'Renamed after reset' });
    expect(edited.status).toBe(200);
    expect(SprayProblemSchema.parse(await edited.json()).photo).toMatchObject({ current: false, replacedAt: at(np) });
  });
});

describe('edit, publish, delete, hide', () => {
  let x: World;
  let pr: string;
  let dr: string;
  beforeEach(async () => {
    x = await world();
    pr = (await create(x.P, x)).id;
    dr = (await create(x.P, x, { status: 'draft' })).id;
  });
  const row = (id: string) => f.db.prepare('select * from spray_problems where id = ?').get(id) as Record<string, any>;

  it('publishes a draft once: published_at set, version 1, and a second publish leaves it', async () => {
    expect(row(dr).published_at).toBeNull();
    const r = await patch(x.P, dr, { baseVersion: 0, status: 'published' });
    expect(r.status).toBe(200);
    const j = SprayProblemSchema.parse(await r.json());
    expect(j).toMatchObject({ status: 'published', version: 1 });
    const at = row(dr).published_at as number;
    expect(at).toBeGreaterThan(0);
    expect(j.publishedAt).toBe(at);
    f.db.prepare('update spray_problems set published_at = 5 where id = ?').run(dr);
    expect((await patch(x.P, dr, { baseVersion: 1, status: 'published', name: 'Again' })).status).toBe(200);
    expect(row(dr)).toMatchObject({ published_at: 5, version: 2, name: 'Again' });
  });
  it('refuses a publish whose hold went, a new photo, and lets a full photo through', async () => {
    f.db.prepare('update spray_holds set removed_at = 1 where id = ?').run(x.H[0]!);
    const gone = await patch(x.P, dr, { baseVersion: 0, status: 'published' });
    expect(gone.status).toBe(400);
    expect(await gone.json()).toMatchObject({ reason: 'hold_gone' });
    expect(row(dr)).toMatchObject({ status: 'draft', version: 0 });
    f.db.prepare('update spray_holds set removed_at = null where id = ?').run(x.H[0]!);
    f.db
      .prepare(
        `with recursive n(i) as (select 1 union all select i + 1 from n where i < ?)
         insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, foot_rule, status, created_at, updated_at) select 'bulk' || i, ?, 'sst', ?, null, 'B', 'marked', 'published', 1, 1 from n`,
      )
      .run(SPRAY_PROBLEMS_PER_PHOTO, x.w, x.p2);
    expect((await patch(x.P, dr, { baseVersion: 0, status: 'published' })).status).toBe(200);
    const full = await post(x.Q, x.w, body(x));
    expect(full.status).toBe(429);
    expect(await full.json()).toMatchObject({ limit: 'photo' });
  });
  it('refuses a publish after the wall got a new photo', async () => {
    const np = uuid();
    f.db.prepare("insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values (?, ?, 'sst', 3, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)").run(np, x.w);
    f.db.prepare('update spray_walls set current_photo_id = ? where id = ?').run(np, x.w);
    const r = await patch(x.P, dr, { baseVersion: 0, status: 'published' });
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe('not_current');
    expect(row(dr).status).toBe('draft');
    // A holds edit is refused the same way; a name edit still works.
    expect((await patch(x.P, pr, { baseVersion: 0, holds: roles(x).slice(0, 3).concat([{ h: x.H[8]!, r: 'finish' }]) })).status).toBe(409);
    expect((await patch(x.P, pr, { baseVersion: 0, name: 'Renamed' })).status).toBe(200);
  });
  it('refuses going back to draft with reason status', async () => {
    const r = await patch(x.P, pr, { baseVersion: 0, status: 'draft' });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: 'invalid', reason: 'status' });
    expect(row(pr)).toMatchObject({ status: 'published', version: 0 });
  });
  it('answers a stale base 409 problem_changed with the stored version, and writes nothing', async () => {
    expect((await patch(x.P, pr, { baseVersion: 0, name: 'One' })).status).toBe(200);
    const r = await patch(x.P, pr, { baseVersion: 0, name: 'Two' });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'problem_changed', version: 1 });
    expect(row(pr)).toMatchObject({ name: 'One', version: 1 });
  });
  it('lets exactly one of two parallel edits on one base through', async () => {
    const [a, b] = await Promise.all([patch(x.P, pr, { baseVersion: 0, name: 'A' }), patch(x.P, pr, { baseVersion: 0, name: 'B' })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(row(pr).version).toBe(1);
  });
  it('edits every field, clears the description and grade, and keeps unsent fields', async () => {
    const r = await patch(x.P, pr, { baseVersion: 0, name: ' New name ', grade: null, footRule: { key: 'custom', text: 'Smears only' }, description: 'Slopey start', tags: [SETTER_TAGS[1], SETTER_TAGS[2]] });
    expect(r.status).toBe(200);
    const j = SprayProblemSchema.parse(await r.json());
    expect(j).toMatchObject({ name: 'New name', grade: null, footRule: { key: 'custom', text: 'Smears only' }, description: 'Slopey start', tags: [SETTER_TAGS[1], SETTER_TAGS[2]], version: 1 });
    expect(j.holds).toHaveLength(9);
    expect(await (await get(x.Q, pr)).json()).toMatchObject({ name: 'New name', footRule: { key: 'custom', text: 'Smears only' } });
    const c = await patch(x.P, pr, { baseVersion: 1, description: null, footRule: { key: 'any' } });
    expect(await c.json()).toMatchObject({ description: null, footRule: { key: 'any', text: null }, grade: null, name: 'New name' });
    expect(row(pr)).toMatchObject({ foot_rule_text: null, description: null });
  });
  it('checks text on edit like create', async () => {
    expect((await (await patch(x.P, pr, { baseVersion: 0, name: 'a https://b' })).json()).reason).toBe('link');
    expect(await (await patch(x.P, pr, { baseVersion: 0, description: SLUR })).json()).toMatchObject({ error: 'text_not_allowed', field: 'description' });
    expect((await (await patch(x.P, pr, { baseVersion: 0, name: '' })).json()).reason).toBe('shape');
    expect((await (await patch(x.P, pr, { baseVersion: 0 })).json()).reason).toBe('shape');
    expect(row(pr).version).toBe(0);
  });
  it('writes only the changed hold rows on a holds edit', async () => {
    const holds = roles(x)
      .filter((h) => h.h !== x.H[5])
      .map((h) => (h.h === x.H[2] ? { ...h, r: 'foot' as const } : h));
    const real = f.env.DB;
    let changes: number[] = [];
    f.env.DB = {
      ...real,
      batch: async (s: D1PreparedStatement[]) => {
        const out = await real.batch(s);
        changes = out.map((o) => o.meta.changes);
        return out;
      },
    } as unknown as D1Database;
    const r = await patch(x.P, pr, { baseVersion: 0, holds });
    f.env.DB = real;
    expect(r.status).toBe(200);
    expect(changes).toHaveLength(4);
    expect(changes[2]! + changes[3]!).toBe(2);
    expect(count('spray_problem_holds', `where problem_id = '${pr}'`)).toBe(8);
    expect(row(pr).id).toBe(pr);
    const j = SprayProblemSchema.parse(await r.json());
    expect(j.holds.find((h) => h.id === x.H[2])!.role).toBe('foot');
    expect(j.holds.find((h) => h.id === x.H[5])).toBeUndefined();
  });
  it('refuses a holds edit that breaks the roles or names a gone hold, writing nothing', async () => {
    expect(await (await patch(x.P, pr, { baseVersion: 0, holds: [{ h: x.H[0], r: 'start' }] })).json()).toMatchObject({ reason: 'too_few' });
    f.db.prepare('update spray_holds set removed_at = 1 where id = ?').run(x.H[9]!);
    const r = await patch(x.P, pr, { baseVersion: 0, holds: [...roles(x), { h: x.H[9]!, r: 'hand' }] });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ reason: 'hold_gone' });
    expect(count('spray_problem_holds', `where problem_id = '${pr}'`)).toBe(9);
    expect(row(pr).version).toBe(0);
  });
  it('edits a problem on the old photo’s name but not its holds', async () => {
    const old = seedProblem({ setter: x.P.id, photo: x.p1, wall: x.w, holds: [[x.G[0]!, 'start'], [x.G[1]!, 'finish']] });
    const h = await patch(x.P, old, { baseVersion: 0, holds: [{ h: x.G[0], r: 'start' }, { h: x.G[1], r: 'finish' }, { h: x.G[2], r: 'hand' }] });
    expect(h.status).toBe(409);
    expect((await h.json()).error).toBe('not_current');
    expect((await patch(x.P, old, { baseVersion: 0, name: 'Still mine' })).status).toBe(200);
  });
  it('answers another player’s edit 404 (not 403), and a suspended setter’s edit 403 without reading the body', async () => {
    const q = await patch(x.Q, pr, { baseVersion: 0, name: 'Mine' });
    expect(q.status).toBe(404);
    expect((await patch(x.Q, dr, { baseVersion: 0, name: 'Mine' })).status).toBe(404);
    expect(await (await patch(x.Q, uuid(), { baseVersion: 0, name: 'Mine' })).text()).toBe(await q.res.text());
    const own = seedProblem({ setter: x.X.id, photo: x.p2, wall: x.w, holds: [[x.H[0]!, 'start'], [x.H[1]!, 'finish']] });
    const s = await patch(x.X, own, { baseVersion: 0, name: 'Mine' });
    expect(s.status).toBe(403);
    expect((await s.json()).error).toBe('suspended');
    expect(s.pulled).toBe(0);
    expect(row(pr).name).toBe('Test crimp line');
  });
  it('soft-deletes: 204, the rows stay, 404 for everyone after, again 404, and a suspended setter can still delete', async () => {
    const before = [count('spray_problems'), count('spray_problem_holds')];
    const r = await del(x.P, pr);
    expect(r.status).toBe(204);
    expect(row(pr).deleted_at).not.toBeNull();
    expect([count('spray_problems'), count('spray_problem_holds')]).toEqual(before);
    for (const who of [x.P, x.Q, x.S]) expect((await get(who, pr)).status).toBe(404);
    expect((await del(x.P, pr)).status).toBe(404);
    expect((await del(x.Q, dr)).status).toBe(404);
    expect(await count('spray_problems', 'where deleted_at is null')).toBe(1);
    const own = seedProblem({ setter: x.X.id, photo: x.p2, wall: x.w, holds: [[x.H[0]!, 'start'], [x.H[1]!, 'finish']] });
    expect((await del(x.X, own)).status).toBe(204);
  });
  it('hides: staff of the gym only, a draft is 404, others 403 with the body never read', async () => {
    const m = await hide(x.M, pr);
    expect(m.status).toBe(403);
    expect((await m.json()).error).toBe('not_staff');
    expect(m.pulled).toBe(0);
    const p = await hide(x.P, pr);
    expect(p.status).toBe(403);
    expect(p.pulled).toBe(0);
    expect((await hide(x.S, dr)).status).toBe(404);
    const ok = await hide(x.S, pr);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ hidden: true });
    expect(row(pr)).toMatchObject({ version: 0 });
    expect(row(pr).hidden_at).not.toBeNull();
    expect(row(pr).hidden_by_staff).toBe((f.db.prepare('select id from setter_staff where email = ?').get(x.S.email.toLowerCase()) as { id: string }).id);
    // While hidden the setter still sees it, but cannot edit or publish it.
    const blocked = await patch(x.P, pr, { baseVersion: 0, name: 'Nope' });
    expect(blocked.status).toBe(403);
    expect((await blocked.json()).error).toBe('hidden');
    expect(row(pr).name).toBe('Test crimp line');
    expect(await read(x.P, pr)).toMatchObject({ hidden: true, canEdit: false, canEditHolds: false });
    expect(await (await hide(x.S, pr, { hidden: false })).json()).toEqual({ hidden: false });
    expect((await patch(x.P, pr, { baseVersion: 0, name: 'Editable again' })).status).toBe(200);
    expect(await (await hide(x.S, pr, { hidden: false })).json()).toEqual({ hidden: false });
    expect(row(pr).hidden_at).toBeNull();
    expect((await hide(x.O, pr)).status).toBe(200);
    expect(row(pr).hidden_by_staff).toBeNull();
    expect((await hide(x.S, pr, { hidden: 'yes' })).status).toBe(400);
  });
  it('lets the setter delete a problem staff hid', async () => {
    expect((await hide(x.S, pr)).status).toBe(200);
    expect((await del(x.P, pr)).status).toBe(204);
    expect(row(pr).deleted_at).not.toBeNull();
  });
  it('refuses a suspended staff member’s hide before reading the body', async () => {
    f.db.prepare('update players set suspended_until = ? where id = ?').run(Date.now() + DAY, x.S.id);
    const r = await hide(x.S, pr);
    expect(r.status).toBe(403);
    expect(r.pulled).toBe(0);
  });
  it('counts delete and hide against the hour limit', async () => {
    seedSaves(x.P.id, 'edit', SPRAY_PROBLEM_SAVES_PER_HOUR, Date.now() - 1000);
    const r = await del(x.P, pr);
    expect(r.status).toBe(429);
    expect(row(pr).deleted_at).toBeNull();
    seedSaves(x.S.id, 'hide', SPRAY_PROBLEM_SAVES_PER_HOUR, Date.now() - 1000);
    expect((await hide(x.S, pr)).status).toBe(429);
    expect((await patch(x.P, pr, { baseVersion: 0, name: 'X' })).status).toBe(429);
  });
});

describe('fix wave 1', () => {
  let x: World;
  let pr: string;
  beforeEach(async () => {
    x = await world();
    pr = (await create(x.P, x)).id;
  });

  it('hide answers every non-staff caller the same, whatever the problem is', async () => {
    const dr = (await create(x.P, x, { status: 'draft' })).id;
    const gone = (await create(x.P, x)).id;
    await del(x.P, gone);
    const blocked = (await create(x.Q, x)).id;
    await f.call('POST', '/api/blocks', { userId: x.Q.id }, x.P.cookie);
    const texts = [];
    for (const id of [uuid(), dr, gone, pr, blocked]) {
      const r = await hide(x.P, id);
      expect(r.status).toBe(403);
      expect(r.pulled).toBe(0);
      texts.push(await r.text());
    }
    expect(new Set(texts).size).toBe(1);
    // Staff of another gym too.
    expect((await hide(x.M, pr)).status).toBe(403);
  });
  it('staff cannot hide on a retired wall, a draft or a deleted problem', async () => {
    const dr = (await create(x.P, x, { status: 'draft' })).id;
    expect((await hide(x.S, dr)).status).toBe(404);
    expect((await hide(x.S, uuid())).status).toBe(403); // unknown reads like not being staff
    await retire(x.S, x.w);
    expect((await hide(x.S, pr)).status).toBe(404);
  });
  it('a retry of the id of one’s own deleted problem is 409 id_taken, and every refusal carries Vary: Cookie', async () => {
    const b = body(x);
    expect((await post(x.P, x.w, b)).status).toBe(201);
    expect((await del(x.P, b.id as string)).status).toBe(204);
    const r = await post(x.P, x.w, b);
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe('id_taken');
    expect(r.res.headers.get('vary')).toContain('Cookie');
    expect((await get(x.Q, uuid())).headers.get('vary')).toContain('Cookie');
  });
  it('indexes the save log by user and time for the caps', () => {
    const idx = rowsOf("select sql from sqlite_master where type = 'index' and tbl_name = 'spray_problem_saves'").map((r) => String(r.sql));
    expect(idx.some((q) => /\(`user_id`, `created_at`\)/.test(q))).toBe(true);
  });
});

describe('fix wave 2', () => {
  let x: World;
  let pr: string;
  beforeEach(async () => {
    x = await world();
    pr = (await create(x.P, x)).id;
  });
  const holdRows = (id: string) => count('spray_problem_holds', `where problem_id = '${id}'`);

  it('a retry with the same body answers the stored problem; a changed body is 409 id_taken', async () => {
    const b = body(x, { name: 'Same' });
    expect((await post(x.P, x.w, b)).status).toBe(201);
    expect((await post(x.P, x.w, b)).status).toBe(200);
    for (const over of [{ name: 'Other' }, { grade: 4 }, { description: 'More' }, { tags: [SETTER_TAGS[3]] }, { footRule: { key: 'any' } }, { status: 'draft' }, { holds: roles(x).slice(0, 8).concat([{ h: x.H[9]!, r: 'finish' }]) }]) {
      const r = await post(x.P, x.w, { ...b, ...over });
      expect(r.status, JSON.stringify(over)).toBe(409);
      expect((await r.json()).error).toBe('id_taken');
    }
    expect(count('spray_problems', `where name = 'Same'`)).toBe(1);
  });
  it('a draft patched to draft is a no-op: 200, same version, nothing written', async () => {
    const dr = (await create(x.P, x, { status: 'draft' })).id;
    const saves = count('spray_problem_saves');
    const r = await patch(x.P, dr, { baseVersion: 0, status: 'draft' });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ id: dr, version: 0, status: 'draft' });
    expect(count('spray_problem_saves')).toBe(saves);
    expect(rowsOf('select version v from spray_problems where id = ?', dr)[0]).toEqual({ v: 0 });
  });
  it('a text-only edit leaves hold rows alone, also for a removed hold that comes back; a holds edit replaces', async () => {
    expect(holdRows(pr)).toBe(9);
    f.db.prepare('update spray_holds set removed_at = 1 where id = ?').run(x.H[3]!);
    const r = await patch(x.P, pr, { baseVersion: 0, name: 'Renamed' });
    expect(r.status).toBe(200);
    expect(holdRows(pr)).toBe(9);
    const gone = (await r.json()).holds.find((h: { id: string }) => h.id === x.H[3]);
    expect(gone.removed).toBe(true);
    f.db.prepare('update spray_holds set removed_at = null where id = ?').run(x.H[3]!);
    expect((await read(x.Q, pr)).holds.find((h) => h.id === x.H[3])!.removed).toBe(false);
    const swap = roles(x).filter((h) => h.h !== x.H[3]);
    expect((await patch(x.P, pr, { baseVersion: 1, holds: swap })).status).toBe(200);
    expect(holdRows(pr)).toBe(8);
  });
  it('a photoId that is not the wall’s current photo is 409 not_current on create and edit, before hold checks', async () => {
    const stale = await post(x.P, x.w, body(x, { photoId: x.p1 }));
    expect(stale.status).toBe(409);
    expect((await stale.json()).error).toBe('not_current');
    // Holds of the old photo's set too: not_current, not hold_gone.
    const old = await post(x.P, x.w, body(x, { photoId: x.p1, holds: [{ h: x.G[0], r: 'start' }, { h: x.G[1], r: 'finish' }] }));
    expect((await old.json()).error).toBe('not_current');
    nothingWrittenExcept(pr);
    expect((await post(x.P, x.w, body(x, { photoId: x.p2 }))).status).toBe(201);
    const e = await patch(x.P, pr, { baseVersion: 0, photoId: x.p1, name: 'N' });
    expect(e.status).toBe(409);
    expect((await e.json()).error).toBe('not_current');
    expect((await patch(x.P, pr, { baseVersion: 0, photoId: x.p2, name: 'N' })).status).toBe(200);
  });
});

function nothingWrittenExcept(id: string) {
  expect(count('spray_problems')).toBe(1);
  expect(count('spray_problems', `where id = '${id}'`)).toBe(1);
}

describe('statements per request', () => {
  it('stays within the budget for create, a 60-hold edit and a read with 60 holds', async () => {
    const x = await world();
    const ids = Array.from({ length: 70 }, uuid);
    await putHolds(x.S, x.p2, 2, [...x.H, ...ids].map((id, i) => ring(i, id)));
    const hs = [...x.H, ...ids];
    const sixty = (n: number): H[] => [{ h: hs[0]!, r: 'start' }, { h: hs[1]!, r: 'finish' }, ...hs.slice(2, n).map((h) => ({ h, r: 'hand' as const }))];
    const b = body(x, { holds: sixty(60) });
    const c = await counted(() => post(x.P, x.w, b));
    expect(c.out.status).toBe(201);
    const e = await counted(() => patch(x.P, b.id as string, { baseVersion: 0, holds: sixty(60).map((h, i) => (i === 7 ? { ...h, r: 'foot' } : h)), name: 'Edited' }));
    expect(e.out.status).toBe(200);
    const g = await counted(async () => await get(x.Q, b.id as string));
    expect(g.out.status).toBe(200);
    console.log(`statements: create ${c.n}, edit ${e.n}, read ${g.n}`);
    expect(c.n).toBeLessThanOrEqual(10);
    expect(e.n).toBeLessThanOrEqual(10);
    expect(g.n).toBeLessThanOrEqual(15);
  });
});

describe('random names', () => {
  it('every adjective and noun pair passes the name filter', () => {
    for (let a = 0; a < 40; a++) {
      for (let n = 0; n < 40; n++) {
        const seq = [(a + 0.5) / 40, (n + 0.5) / 40];
        let i = 0;
        const name = randomProblemName(() => seq[i++ % 2]!);
        expect(isClean(name, 'name'), name).toBe(true);
        expect(isClean(name, 'comment'), name).toBe(true);
      }
    }
  });
});

describe('S5: sends, deleting and the grade history', () => {
  const logOf = (p: P, problem: string, over: Record<string, unknown> = {}) => f.call('POST', `/api/spray/problems/${problem}/logs`, { clientId: uuid(), result: 'send', ...over }, p.cookie);
  const history = (problem: string) => rowsOf('select grade, at from spray_grade_history where problem_id = ? order by at', problem) as { grade: number | null; at: number }[];
  const sendBy = async (p: P, id: string, over: Record<string, unknown> = {}) => {
    const r = await logOf(p, id, over);
    expect(r.status).toBe(201);
    return ((await r.json()) as { log: { id: string } }).log.id;
  };

  it('canDelete is true with only the setter’s own send and another’s attempt, false with another’s send, true again after an undo', async () => {
    const x = await world();
    const { id } = await create(x.P, x);
    await sendBy(x.P, id);
    await sendBy(x.Q, id, { result: 'attempt', tries: 3 });
    expect((await read(x.P, id)).canDelete).toBe(true);
    const sent = await sendBy(x.Q, id);
    expect((await read(x.P, id)).canDelete).toBe(false);
    expect((await read(x.Q, id)).canDelete).toBe(false);
    expect((await f.call('DELETE', `/api/spray/logs/${sent}`, undefined, x.Q.cookie)).status).toBe(204);
    expect((await read(x.P, id)).canDelete).toBe(true);
  });
  it('DELETE with another climber’s send is 409 has_sends and the row stays live; without one it is 204', async () => {
    const x = await world();
    const { id } = await create(x.P, x);
    await sendBy(x.Q, id);
    const r = await del(x.P, id);
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'has_sends' });
    expect(rowsOf('select deleted_at from spray_problems where id = ?', id)).toEqual([{ deleted_at: null }]);
    expect(count('spray_problem_saves', "where kind = 'delete'")).toBe(0);
    const { id: two } = await create(x.P, x);
    await sendBy(x.P, two);
    expect((await del(x.P, two)).status).toBe(204);
  });
  it('staff can still hide a problem that others have sent', async () => {
    const x = await world();
    const { id } = await create(x.P, x);
    await sendBy(x.Q, id);
    expect((await hide(x.S, id)).status).toBe(200);
    expect(rowsOf('select hidden_at is not null as h from spray_problems where id = ?', id)).toEqual([{ h: 1 }]);
  });
  it('a race: a send lands after the reads, so the delete writes nothing', async () => {
    const x = await world();
    const { id } = await create(x.P, x);
    beforeBatch(() => void f.db.prepare("insert into spray_logs (id, client_id, user_id, problem_id, wall_id, gym_id, result, tries, day, at, logged_at, updated_at) values (?, ?, ?, ?, ?, 'sst', 'send', null, '2026-12-01', 1, 1, 1)").run(uuid(), uuid(), x.Q.id, id, x.w));
    expect((await del(x.P, id)).status).toBe(409);
    expect(rowsOf('select deleted_at from spray_problems where id = ?', id)).toEqual([{ deleted_at: null }]);
  });
  it('a holds PATCH with another climber’s send is 409 has_sends; a name and grade PATCH is 200', async () => {
    const x = await world();
    const { id } = await create(x.P, x);
    expect(await read(x.P, id)).toMatchObject({ canEdit: true, canEditHolds: true });
    await sendBy(x.Q, id);
    expect(await read(x.P, id)).toMatchObject({ canEdit: true, canEditHolds: false });
    const swapped = roles(x).map((h, i) => (i === 7 ? { ...h, r: 'hand' as const } : h));
    const r = await patch(x.P, id, { baseVersion: 0, holds: swapped });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'has_sends' });
    expect(count('spray_problem_saves', "where kind = 'edit'")).toBe(0);
    const ok = await patch(x.P, id, { baseVersion: 0, name: 'Renamed', grade: 5 });
    expect(ok.status).toBe(200);
    expect(history(id).map((h) => h.grade)).toEqual([3, 5]);
  });
  it('the grade history: a row at publish, one per real change, none for the same grade or a name edit', async () => {
    const x = await world();
    const { id } = await create(x.P, x, { grade: 4 });
    expect(history(id)).toMatchObject([{ grade: 4 }]);
    expect((await patch(x.P, id, { baseVersion: 0, grade: 4 })).status).toBe(200);
    expect((await patch(x.P, id, { baseVersion: 1, name: 'New name' })).status).toBe(200);
    expect(history(id)).toHaveLength(1);
    expect((await patch(x.P, id, { baseVersion: 2, grade: 6 })).status).toBe(200);
    expect((await patch(x.P, id, { baseVersion: 3, grade: null })).status).toBe(200);
    const rows = history(id);
    expect(rows.map((h) => h.grade)).toEqual([4, 6, null]);
    expect(new Set(rows.map((h) => h.at)).size).toBe(3);
    // A draft writes no row until it is published, then one.
    const { id: d } = await create(x.P, x, { status: 'draft', grade: 2 });
    expect(history(d)).toEqual([]);
    expect((await patch(x.P, d, { baseVersion: 0, grade: 7 })).status).toBe(200);
    expect(history(d)).toEqual([]);
    expect((await patch(x.P, d, { baseVersion: 1, status: 'published' })).status).toBe(200);
    expect(history(d).map((h) => h.grade)).toEqual([7]);
  });
  it('a publish and a regrade in the same millisecond keep both rows', async () => {
    const x = await world();
    const real = Date.now;
    const fixed = real();
    Date.now = () => fixed;
    try {
      const { id } = await create(x.P, x, { grade: 4 });
      expect((await patch(x.P, id, { baseVersion: 0, grade: 5 })).status).toBe(200);
      expect(history(id).map((h) => h.grade)).toEqual([4, 5]);
    } finally {
      Date.now = real;
    }
  });
  it('stays inside the statement budget with the history row', async () => {
    const x = await world();
    const b = body(x);
    const c = await counted(() => post(x.P, x.w, b));
    expect(c.out.status).toBe(201);
    const e = await counted(() => patch(x.P, b.id as string, { baseVersion: 0, grade: 6 }));
    expect(e.out.status).toBe(200);
    expect(c.n).toBeLessThanOrEqual(10);
    expect(e.n).toBeLessThanOrEqual(10);
  });
});
