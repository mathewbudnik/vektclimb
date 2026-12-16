// S5 test helpers shared by the log, social, comments and history tests (a plain module, so importing it registers no tests).
// `h.f` is the fixture of the test that is running: call `setup()` in `beforeEach`.
import { expect } from 'vitest';
import { app } from '../src/index';
import { dayMinus, gymNoonMs, localDay } from '../src/visits';
import { addMemorial } from './sets-fixture';
import { ORIGIN, owner, setterFixture, type SetterFixture } from './setter-fixture';
import { jpeg } from './spray-images';

export const HOUR = 3_600_000;
export const DAY = 86_400_000;
export const TZ = 'America/Chicago';
export const uuid = () => crypto.randomUUID();

export type P = { cookie: string; id: string; email: string };
export const h = { f: null as unknown as SetterFixture, ip: 0 };
export const db = () => h.f.db;

export function setup(): SetterFixture {
  h.f = setterFixture();
  const room = { getState: async () => ({ layers: [], asOf: Date.now(), version: 1 }), crewChanged: async () => {}, forgetNames: async () => {} };
  (h.f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  addMemorial(h.f.db);
  return h.f;
}

export async function player(name: string): Promise<P> {
  const s = await h.f.signIn(name);
  expect((await h.f.call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, s.cookie)).status).toBe(200);
  return s;
}
export const staff = async (name: string, gym = 'sst') => {
  const p = await player(name);
  h.f.addStaff(p.email, 'setter', gym);
  return p;
};
export const ownerPlayer = async () => {
  const o = await owner(h.f);
  expect((await h.f.call('POST', '/api/me/profile', { displayName: 'Owner', birthYear: 1985 }, o.cookie)).status).toBe(200);
  return o;
};

const photoUp = async (p: P, wallId: string) => {
  const res = await app.request(
    `${ORIGIN}/api/spray/walls/${wallId}/photo`,
    { method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'image/jpeg', cookie: p.cookie, 'cf-connecting-ip': `10.9.5.${++h.ip % 250}` }, body: jpeg({ w: 2048, h: 1536 }) },
    h.f.env,
  );
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
};
export const mkWall = async (p: P, name: string, slug = 'sst') => {
  const r = await h.f.call('POST', `/api/gyms/${slug}/spray-walls`, { name, angleDeg: 40 }, p.cookie);
  expect(r.status).toBe(201);
  return (await r.json()).id as string;
};
const publishPhoto = async (p: P, wallId: string, photoId: string) =>
  expect((await h.f.call('POST', `/api/spray/walls/${wallId}/publish`, { photoId }, p.cookie)).status).toBe(200);
/** A published wall whose current photo is a fresh one. */
export async function publishedWall(s: P, name: string, slug = 'sst'): Promise<{ w: string; photo: string }> {
  const w = await mkWall(s, name, slug);
  const photo = await photoUp(s, w);
  await publishPhoto(s, w, photo);
  return { w, photo };
}

export const nowDay = (ms = Date.now()) => localDay(ms, TZ);
// Calendar days back, not n × 24 h: across a daylight-saving change, late-evening n × 24 h lands a day short.
export const dayAgo = (n: number) => dayMinus(nowDay(), n);
export const noonOf = (day: string) => gymNoonMs(day, TZ);

/** A problem row inserted directly (no holds needed to read, log, vote or comment on it). */
export function seedProblem(o: {
  id?: string; setter: string | null; photo: string; wall: string; name?: string; grade?: number | null; status?: 'draft' | 'published';
  hidden?: boolean; deletedAt?: number | null; publishedAt?: number | null; gym?: string;
}): string {
  const id = o.id ?? uuid();
  const now = Date.now();
  const status = o.status ?? 'published';
  db()
    .prepare(
      `insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, grade, foot_rule, tags, status, version, created_at, updated_at, published_at, deleted_at, hidden_at)
       values (?, ?, ?, ?, ?, ?, ?, 'marked', '[]', ?, 0, ?, ?, ?, ?, ?)`,
    )
    .run(id, o.wall, o.gym ?? 'sst', o.photo, o.setter, o.name ?? 'Seeded', o.grade === undefined ? 4 : o.grade, status, now, now, status === 'draft' ? null : (o.publishedAt ?? now), o.deletedAt ?? null, o.hidden ? now : null);
  if (status === 'published') db().prepare('insert or ignore into spray_grade_history (problem_id, grade, at) values (?, ?, ?)').run(id, o.grade === undefined ? 4 : o.grade, o.publishedAt ?? now);
  return id;
}
export const holdOn = (id: string) => db().prepare("insert into moderation_holds (target_type, target_id, held_at) values ('spray_problem', ?, 1)").run(id);

export type World = {
  S: P; P: P; Q: P; R: P; T: P; X: P; Z: P; M: P; O: P;
  w: string; p1: string; p2: string; mw: string; mp: string;
  a: string; vq: string; hp: string; dr: string; mh: string; b: string; old: string; mem: string;
};

/** The Review Focus world: published SST wall `w` (photo p2 current, p1 older); P's `a` V4, `vq`, `hp` hidden, `dr` draft, `mh` held; Q's `b`; `old` on p1. Q and R are in P's crew. */
export async function world(): Promise<World> {
  const S = await staff('Sam');
  const P = await player('Pat');
  const Q = await player('Quin');
  const R = await player('Rae');
  const T = await player('Tess');
  const X = await player('Xena');
  const Z = await player('Zed');
  const M = await staff('Mia', 'memorial');
  const O = await ownerPlayer();
  const w = await mkWall(S, 'Steep');
  const p1 = await photoUp(S, w);
  await publishPhoto(S, w, p1);
  const p2 = await photoUp(S, w);
  await publishPhoto(S, w, p2);
  const mw = await mkWall(M, 'Mem wall', 'memorial');
  const mp = await photoUp(M, mw);
  await publishPhoto(M, mw, mp);
  const a = seedProblem({ setter: P.id, photo: p2, wall: w, name: 'Alpha', grade: 4 });
  const vq = seedProblem({ setter: P.id, photo: p2, wall: w, name: 'Vee query', grade: null });
  const hp = seedProblem({ setter: P.id, photo: p2, wall: w, name: 'Hidden one', hidden: true });
  const dr = seedProblem({ setter: P.id, photo: p2, wall: w, name: 'Draft one', status: 'draft' });
  const mh = seedProblem({ setter: P.id, photo: p2, wall: w, name: 'Held one' });
  holdOn(mh);
  const b = seedProblem({ setter: Q.id, photo: p2, wall: w, name: 'Bravo', grade: 6 });
  const old = seedProblem({ setter: P.id, photo: p1, wall: w, name: 'Older photo', grade: 3 });
  const mem = seedProblem({ setter: M.id, photo: mp, wall: mw, name: 'Mem one', gym: 'memorial' });
  db().prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 30 * DAY, X.id);
  db().prepare('update players set show_name = 0 where id = ?').run(T.id);
  db().prepare('update players set deleted_at = ? where id = ?').run(Date.now(), Z.id);
  // Q and R are in P's crew.
  const crew = await h.f.call('POST', '/api/crews', { name: 'Crux Club' }, P.cookie);
  expect(crew.ok).toBe(true);
  const { inviteCode } = (await crew.json()) as { inviteCode: string };
  for (const p of [Q, R]) expect((await h.f.call('POST', '/api/crews/join', { inviteCode }, p.cookie)).status).toBe(200);
  return { S, P, Q, R, T, X, Z, M, O, w, p1, p2, mw, mp, a, vq, hp, dr, mh, b, old, mem };
}

type Res = Awaited<ReturnType<SetterFixture['call']>>;
export const call = (method: string, path: string, p: P | null, body?: unknown): Promise<Res> => h.f.call(method, path, body, p?.cookie);

/** POST /problems/:id/logs with a fresh client id. */
export const logSpray = (p: P | null, problemId: string, body: Record<string, unknown> = {}): Promise<Res> =>
  call('POST', `/api/spray/problems/${problemId}/logs`, p, { clientId: uuid(), result: 'send', ...body });
export const patchLog = (p: P | null, logId: string, body: unknown) => call('PATCH', `/api/spray/logs/${logId}`, p, body);
export const undoLog = (p: P | null, logId: string) => call('DELETE', `/api/spray/logs/${logId}`, p);

export const count = (table: string, where = '') => (db().prepare(`select count(*) n from ${table} ${where}`).get() as { n: number }).n;
export const rowsOf = (sql: string, ...a: (string | number | null)[]) => db().prepare(sql).all(...a) as Record<string, unknown>[];

/** Directly inserted logs by `n` throwaway players (or the given users), newest last. Returns the player ids. */
export function seedLogs(
  problemId: string,
  n: number,
  o: { result?: 'flash' | 'send' | 'attempt'; users?: string[]; start?: number; step?: number; voided?: boolean; wall?: string; gym?: string; day?: string } = {},
): string[] {
  const prob = db().prepare('select wall_id, gym_id from spray_problems where id = ?').get(problemId) as { wall_id: string; gym_id: string };
  const users: string[] = [];
  const start = o.start ?? Date.now() - n * 60_000;
  for (let i = 0; i < n; i++) {
    let user = o.users?.[i];
    if (!user) {
      user = `seed-${uuid()}`;
      db().prepare('insert into players (id, display_name, birth_year) values (?, ?, 1990)').run(user, `Seed ${i}`);
    }
    users.push(user);
    const at = start + i * (o.step ?? 60_000);
    db()
      .prepare(
        `insert into spray_logs (id, client_id, user_id, problem_id, wall_id, gym_id, result, tries, day, at, logged_at, note, updated_at, voided_at)
         values (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, null, ?, ?)`,
      )
      .run(uuid(), uuid(), user, problemId, o.wall ?? prob.wall_id, o.gym ?? prob.gym_id, o.result ?? 'send', o.day ?? nowDay(at), at, at, at, o.voided ? at : null);
  }
  return users;
}
export const seedActs = (user: string, kind: string, n: number, at = Date.now()) => {
  for (let i = 0; i < n; i++) db().prepare('insert into spray_acts (id, user_id, kind, created_at) values (?, ?, ?, ?)').run(uuid(), user, kind, at);
};

/** Counts every statement the worker prepares while `run` goes. */
export async function counted<T>(run: () => Promise<T>): Promise<{ out: T; n: number }> {
  const real = h.f.env.DB;
  let n = 0;
  h.f.env.DB = {
    ...real,
    prepare: (sql: string) => (n++, real.prepare(sql)),
    batch: ((stmts: unknown[]) => real.batch(stmts as D1PreparedStatement[])) as D1Database['batch'],
  } as unknown as D1Database;
  try {
    return { out: await run(), n };
  } finally {
    h.f.env.DB = real;
  }
}
/** Runs `before` just before the first batch, then the batch: for races between a route's reads and its write. */
export function beforeBatch(before: () => void) {
  const real = h.f.env.DB;
  let done = false;
  h.f.env.DB = {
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
