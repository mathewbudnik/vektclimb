// S6 test world: the Review Focus people and wall, shared by the past-photos, hold-use and hold-check tests (a plain module).
// Call `setup()` from spray-social-helpers in `beforeEach`, then `resetWorld()`.
import { expect } from 'vitest';
import { ringAt } from '@vekt/shared';
import { app } from '../src/index';
import { ORIGIN } from './setter-fixture';
import { jpeg } from './spray-images';
import { db, h, mkWall, player, seedLogs, seedProblem, staff, uuid, type P } from './spray-social-helpers';

const PHOTO = { width: 2048, height: 1536 };
export type Hold = { id: string; points: [number, number][] };
export const ring = (i: number, id: string): Hold => ({ id, points: ringAt([(40 + (i % 25) * 75) / PHOTO.width, (40 + Math.floor(i / 25) * 75) / PHOTO.height], 20, PHOTO) as [number, number][] });

export const photoUp = async (p: P, wallId: string, w = 2048, ht = 1536): Promise<string> => {
  const res = await app.request(
    `${ORIGIN}/api/spray/walls/${wallId}/photo`,
    { method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'image/jpeg', cookie: p.cookie, 'cf-connecting-ip': `10.9.5.${++h.ip % 250}` }, body: jpeg({ w, h: ht }) },
    h.f.env,
  );
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
};
export const publishPhoto = async (p: P, wallId: string, photoId: string) =>
  expect((await h.f.call('POST', `/api/spray/walls/${wallId}/publish`, { photoId }, p.cookie)).status).toBe(200);
/** PUT a hold set on the current photo. */
export const putHolds = async (p: P, photoId: string, baseVersion: number, holds: Hold[]) =>
  expect((await h.f.call('PUT', `/api/spray/photos/${photoId}/holds`, { baseVersion, holds }, p.cookie)).status).toBe(200);
export const useHolds = (problem: string, holds: [string, 'start' | 'hand' | 'foot' | 'finish'][]) => {
  for (const [hold, role] of holds) db().prepare('insert into spray_problem_holds (problem_id, hold_id, role) values (?, ?, ?)').run(problem, hold, role);
};
export const publishedAtOf = (photo: string) => (db().prepare('select published_at a from spray_wall_photos where id = ?').get(photo) as { a: number }).a;
export const block = (by: P, who: P) => db().prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(by.id, who.id);

export type RWorld = {
  S: P; P: P; Q: P; R: P; M: P;
  w: string; v: string; p1: string; p2: string; p3: string; d: string; vp: string;
  g1: string; h1: string; h2: string; h3: string; h4: string; h9: string; vh: string;
  o1: string; od: string; a: string; b: string; hp: string; dr: string;
};

/**
 * Wall `w` (SST, published) has p1, p2 and current p3, plus a draft photo d. P's o1 (Q sent it, R flashed it) and draft od are on p1;
 * p2 has no problems. On p3: P's `a` (h1 start, h2 hand, h3 finish), R's `b` (h1 start, h4 finish; Q blocks R), hidden `hp` (h1) and P's draft `dr` (h1).
 * h9 is used by nothing. `v` is a second SST wall with hold `vh`. M is staff at Memorial only.
 */
export async function resetWorld(): Promise<RWorld> {
  const S = await staff('Sam');
  const P = await player('Pat');
  const Q = await player('Quin');
  const R = await player('Rae');
  const M = await staff('Mia', 'memorial');
  const w = await mkWall(S, 'Steep');
  const p1 = await photoUp(S, w);
  await publishPhoto(S, w, p1);
  const g1 = uuid();
  await putHolds(S, p1, 0, [ring(0, g1)]);
  const p2 = await photoUp(S, w);
  await publishPhoto(S, w, p2);
  const p3 = await photoUp(S, w);
  await publishPhoto(S, w, p3);
  const [h1, h2, h3, h4, h9] = [uuid(), uuid(), uuid(), uuid(), uuid()] as [string, string, string, string, string];
  await putHolds(S, p3, 0, [h1, h2, h3, h4, h9].map((id, i) => ring(i, id)));
  const d = await photoUp(S, w);
  const v = await mkWall(S, 'Second');
  const vp = await photoUp(S, v);
  await publishPhoto(S, v, vp);
  const vh = uuid();
  await putHolds(S, vp, 0, [ring(0, vh)]);

  const o1 = seedProblem({ setter: P.id, photo: p1, wall: w, name: 'Older', grade: 3 });
  seedLogs(o1, 1, { users: [Q.id] });
  seedLogs(o1, 1, { users: [R.id], result: 'flash' });
  const od = seedProblem({ setter: P.id, photo: p1, wall: w, name: 'Older draft', status: 'draft' });
  const a = seedProblem({ setter: P.id, photo: p3, wall: w, name: 'Alpha', grade: 4 });
  useHolds(a, [[h1, 'start'], [h2, 'hand'], [h3, 'finish']]);
  const b = seedProblem({ setter: R.id, photo: p3, wall: w, name: 'Bravo', grade: 6 });
  useHolds(b, [[h1, 'start'], [h4, 'finish']]);
  const hp = seedProblem({ setter: P.id, photo: p3, wall: w, name: 'Hidden one', hidden: true });
  useHolds(hp, [[h1, 'hand']]);
  const dr = seedProblem({ setter: P.id, photo: p3, wall: w, name: 'Draft one', status: 'draft' });
  useHolds(dr, [[h1, 'hand']]);
  block(Q, R);
  return { S, P, Q, R, M, w, v, p1, p2, p3, d, vp, g1, h1, h2, h3, h4, h9, vh, o1, od, a, b, hp, dr };
}
