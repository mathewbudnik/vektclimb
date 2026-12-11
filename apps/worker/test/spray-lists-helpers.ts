// S7 test world: the Review Focus people, walls and problems for lists, benchmarks and saves (a plain module, so importing it registers no tests).
// Call `setup()` from spray-social-helpers in `beforeEach`, then `listsWorld()`.
import { block, photoUp, publishPhoto } from './spray-reset-helpers';
import { call, db, mkWall, player, seedLogs, seedProblem, staff, uuid, DAY, type P } from './spray-social-helpers';

export type LWorld = {
  S: P; M: P; P: P; Q: P; R: P; X: P;
  w: string; v: string; p1: string; p2: string; vp: string;
  o1: string; a: string; b: string; c: string; hp: string; dr: string; del: string; z: string;
};

/**
 * S is staff at SST, M staff at Memorial only, P, Q and R are players, X is suspended and Q blocks R. Wall `w` (SST, published) has old
 * photo p1 and current photo p2; `v` is a second SST wall. On p1: P's `o1`. On p2: P's `a`, R's `b`, P's `c`, hidden `hp`, P's draft
 * `dr` and `del` (a live problem the test deletes after listing it). `z` is on `v`. Q has a live send of `a` and a voided send of `c`.
 */
export async function listsWorld(): Promise<LWorld> {
  const S = await staff('Sam');
  const M = await staff('Mia', 'memorial');
  const P = await player('Pat');
  const Q = await player('Quin');
  const R = await player('Rae');
  const X = await player('Xena');
  const w = await mkWall(S, 'Steep');
  const p1 = await photoUp(S, w);
  await publishPhoto(S, w, p1);
  const p2 = await photoUp(S, w);
  await publishPhoto(S, w, p2);
  const v = await mkWall(S, 'Second');
  const vp = await photoUp(S, v);
  await publishPhoto(S, v, vp);
  const o1 = seedProblem({ setter: P.id, photo: p1, wall: w, name: 'Older', grade: 3 });
  const a = seedProblem({ setter: P.id, photo: p2, wall: w, name: 'Alpha', grade: 4 });
  const b = seedProblem({ setter: R.id, photo: p2, wall: w, name: 'Bravo', grade: 6 });
  const c = seedProblem({ setter: P.id, photo: p2, wall: w, name: 'Charlie', grade: 5 });
  const hp = seedProblem({ setter: P.id, photo: p2, wall: w, name: 'Hidden one', hidden: true });
  const dr = seedProblem({ setter: P.id, photo: p2, wall: w, name: 'Draft one', status: 'draft' });
  const del = seedProblem({ setter: P.id, photo: p2, wall: w, name: 'Doomed' });
  const z = seedProblem({ setter: P.id, photo: vp, wall: v, name: 'Zulu' });
  seedLogs(a, 1, { users: [Q.id] });
  seedLogs(c, 1, { users: [Q.id], voided: true });
  block(Q, R);
  db().prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 30 * DAY, X.id);
  return { S, M, P, Q, R, X, w, v, p1, p2, vp, o1, a, b, c, hp, dr, del, z };
}

type SeedList = { id?: string; wall: string; kind: 'personal' | 'official' | 'circuit' | 'benchmarks'; name?: string; owner?: P | null; color?: string | null; position?: number; isPublic?: boolean; gym?: string; at?: number; description?: string | null };
/** A list row inserted directly. Gym kinds get a null owner and a staff id of 's'. */
export function seedList(o: SeedList): string {
  const id = o.id ?? uuid();
  const at = o.at ?? Date.now();
  db()
    .prepare(
      `insert into spray_lists (id, gym_id, wall_id, kind, owner_id, created_by_staff, name, description, color, is_public, position, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, o.gym ?? 'sst', o.wall, o.kind, o.kind === 'personal' ? (o.owner?.id ?? null) : null, o.kind === 'personal' ? null : 's', o.name ?? (o.kind === 'benchmarks' ? 'Benchmarks' : 'List'), o.description ?? null, o.color ?? (o.kind === 'circuit' ? 'blue' : null), o.isPublic ? 1 : 0, o.position ?? 0, at, at);
  return id;
}
/** Items inserted directly, in the order given, from position `start`. */
export function seedItems(list: string, problems: string[], start = 1): void {
  problems.forEach((p, i) => db().prepare('insert into spray_list_items (list_id, problem_id, position, added_at) values (?, ?, ?, ?)').run(list, p, start + i, Date.now() + i));
}
export const itemIds = (list: string): string[] =>
  (db().prepare('select problem_id from spray_list_items where list_id = ? order by position, problem_id').all(list) as { problem_id: string }[]).map((r) => r.problem_id);
export const deleteProblem = (id: string) => db().prepare('update spray_problems set deleted_at = ? where id = ?').run(Date.now(), id);

type Res = Awaited<ReturnType<typeof call>>;
export const wallLists = (p: P | null, wall: string): Promise<Res> => call('GET', `/api/spray/walls/${wall}/lists`, p);
export const getList = (p: P | null, id: string): Promise<Res> => call('GET', `/api/spray/lists/${id}`, p);
export const mkList = (p: P | null, wall: string, body: Record<string, unknown>): Promise<Res> =>
  call('POST', `/api/spray/walls/${wall}/lists`, p, { id: uuid(), kind: 'personal', name: 'Warm-ups', ...body });
export const addItem = (p: P | null, list: string, problem: string): Promise<Res> => call('PUT', `/api/spray/lists/${list}/problems/${problem}`, p);
export const removeItem = (p: P | null, list: string, problem: string): Promise<Res> => call('DELETE', `/api/spray/lists/${list}/problems/${problem}`, p);
export const benchmark = (p: P | null, problem: string, on = true): Promise<Res> => call(on ? 'PUT' : 'DELETE', `/api/spray/problems/${problem}/benchmark`, p);
export const save = (p: P | null, problem: string, on = true): Promise<Res> => call(on ? 'PUT' : 'DELETE', `/api/spray/problems/${problem}/save`, p);
export const reorder = (p: P | null, list: string, problems: string[]): Promise<Res> => call('PUT', `/api/spray/lists/${list}/order`, p, { problems });
/** The body text, for byte-equality checks. */
export const raw = async (r: Res) => ({ status: r.status, text: await r.text(), cache: r.headers.get('cache-control'), vary: r.headers.get('vary') });
