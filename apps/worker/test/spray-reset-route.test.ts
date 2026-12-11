// S6: GET /api/spray/walls/:id/photos, the wall page's pastCount and reset, the problem page's photo.replacedAt, the deleted
// GET /walls/:id/problems, and the done-when at API level (old problems still open, log, like and comment after a reset).
import { beforeEach, describe, expect, it } from 'vitest';
import { SPRAY_PHOTO_HISTORY_MAX, SprayPhotoHistorySchema, SprayProblemSchema, SprayWallPageSchema } from '@vekt/shared';
import { app } from '../src/index';
import { REPLACED_AT_SQL } from '../src/spray/photoSql';
import { ORIGIN } from './setter-fixture';
import { block, photoUp, publishPhoto, publishedAtOf, resetWorld, type RWorld } from './spray-reset-helpers';
import { call, counted, db, h, logSpray, mkWall, nowDay, publishedWall, seedLogs, seedProblem, setup, type P } from './spray-social-helpers';

let x: RWorld;
beforeEach(async () => {
  setup();
  x = await resetWorld();
});

const photos = (p: P | null, wall: string) => call('GET', `/api/spray/walls/${wall}/photos`, p);
const history = async (p: P, wall: string) => {
  const r = await photos(p, wall);
  expect(r.status).toBe(200);
  return SprayPhotoHistorySchema.parse(await r.json()).photos;
};
const wallPage = async (p: P, wall = x.w) => {
  const r = await call('GET', `/api/spray/walls/${wall}`, p);
  expect(r.status).toBe(200);
  return SprayWallPageSchema.parse(await r.json());
};
const problem = (p: P | null, id: string) => call('GET', `/api/spray/problems/${id}`, p);
const publishD = () => publishPhoto(x.S, x.w, x.d);

describe('error paths carry the no-store headers', () => {
  const both = (r: Response) => {
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(r.headers.get('vary')).toMatch(/cookie/i);
  };
  it('401 on every new read, and 403 profile_incomplete on the wall page', async () => {
    for (const path of [`/api/spray/walls/${x.w}`, `/api/spray/walls/${x.w}/photos`, `/api/spray/photos/${x.p3}/hold-use`]) {
      const r = await call('GET', path, null);
      expect(r.status, path).toBe(401);
      both(r);
    }
    const fresh = await h.f.signIn('Newcomer');
    for (const path of [`/api/spray/walls/${x.w}`, `/api/spray/walls/${x.w}/photos`, `/api/spray/photos/${x.p3}/hold-use`]) {
      const r = await h.f.call('GET', path, undefined, fresh.cookie);
      expect(r.status, path).toBe(403);
      expect(await r.json()).toMatchObject({ error: 'profile_incomplete' });
      both(r);
    }
  });
  it('401 and a bad origin on POST hold-check', async () => {
    const unauth = await call('POST', `/api/spray/photos/${x.p3}/hold-check`, null, { holds: [x.h1] });
    expect(unauth.status).toBe(401);
    both(unauth);
    const res = await app.request(
      `${ORIGIN}/api/spray/photos/${x.p3}/hold-check`,
      { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json', cookie: x.S.cookie }, body: JSON.stringify({ holds: [x.h1] }) },
      h.f.env,
    );
    expect(res.status).toBe(403);
    both(res);
  });
});

describe('GET /walls/:id/photos', () => {
  it('lists the current photo and each old one that holds a problem the viewer can see, newest first', async () => {
    const q = await history(x.Q, x.w);
    expect(q.map((p) => p.id)).toEqual([x.p3, x.p1]);
    expect(q[0]).toMatchObject({ version: 3, current: true, replacedAt: null, problemCount: 1, width: 2048, height: 1536 });
    expect(q[1]).toMatchObject({ version: 1, current: false, replacedAt: publishedAtOf(x.p2), problemCount: 1, publishedAt: publishedAtOf(x.p1) });
    expect(q.some((p) => p.id === x.d)).toBe(false);
  });
  it('shows staff every published version, with the counts a climber sees (no hidden or draft problems)', async () => {
    const s = await history(x.S, x.w);
    expect(s.map((p) => p.id)).toEqual([x.p3, x.p2, x.p1]);
    expect(s.map((p) => p.problemCount)).toEqual([2, 0, 1]);
    expect(s[1]!.replacedAt).toBe(publishedAtOf(x.p3));
  });
  it('lists a version for the setter who has only a draft there, and still counts published problems only', async () => {
    const p2d = seedProblem({ setter: x.P.id, photo: x.p2, wall: x.w, name: 'Draft on p2', status: 'draft' });
    const mine = await history(x.P, x.w);
    expect(mine.map((p) => p.id)).toEqual([x.p3, x.p2, x.p1]);
    expect(mine.find((p) => p.id === x.p2)!.problemCount).toBe(0);
    expect((await history(x.Q, x.w)).map((p) => p.id)).toEqual([x.p3, x.p1]);
    const r = await call('GET', `/api/spray/photos/${x.p2}/problems?mine=1`, x.P);
    expect(((await r.json()) as { items: { id: string }[] }).items.map((i) => i.id)).toEqual([p2d]);
  });
  it('answers a retired wall with 404, and a draft wall to staff only', async () => {
    // SST already has its two walls, so the draft one is Memorial's.
    const dw = await mkWall(x.M, 'Draft wall', 'memorial');
    expect((await photos(x.Q, dw)).status).toBe(404);
    expect((await photos(x.S, dw)).status).toBe(404);
    expect((await photos(x.M, dw)).status).toBe(200);
    expect((await call('POST', `/api/spray/walls/${x.v}/retire`, x.S)).status).toBe(204);
    expect((await photos(x.Q, x.v)).status).toBe(404);
    expect((await photos(x.S, x.v)).status).toBe(404);
    expect((await photos(x.Q, 'nope')).status).toBe(404);
    expect((await photos(null, x.w)).status).toBe(401);
  });
  it('is never cached, and names no email, staff id or player id', async () => {
    const r = await photos(x.S, x.w);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(r.headers.get('vary')).toMatch(/cookie/i);
    const raw = await r.text();
    const staffIds = (db().prepare('select id from setter_staff').all() as { id: string }[]).map((s) => s.id);
    expect(staffIds.length).toBeGreaterThan(0);
    for (const secret of [x.S.email, x.P.email, x.Q.email, x.S.id, x.P.id, x.Q.id, x.R.id, ...staffIds]) expect(raw).not.toContain(secret);
    const miss = await photos(x.Q, 'nope');
    expect(miss.headers.get('cache-control')).toBe('private, no-store');
  });
  it('has pastCount agree with the list when there are more than 50 versions', async () => {
    const t = db().prepare('select published_at a from spray_wall_photos where id = ?').get(x.p3) as { a: number };
    for (let i = 0; i < 55; i++) {
      db()
        .prepare('insert into spray_wall_photos (id, wall_id, gym_id, blob_key, content_type, bytes, width, height, version, created_at, published_at) values (?, ?, ?, ?, ?, 1, 10, 10, ?, ?, ?)')
        .run(crypto.randomUUID(), x.w, 'sst', `c${i}`, 'image/jpeg', 100 + i, 100 + i, t.a + 1 + i);
    }
    db().prepare('update spray_walls set current_photo_id = (select id from spray_wall_photos where wall_id = ? and version = 154) where id = ?').run(x.w, x.w);
    const list = await history(x.S, x.w);
    expect((await wallPage(x.S)).pastCount).toBe(list.length - 1);
    expect((await wallPage(x.S)).pastCount).toBe(SPRAY_PHOTO_HISTORY_MAX - 1);
  });
  it('lists at most 50 photos', async () => {
    const t = db().prepare('select published_at a from spray_wall_photos where id = ?').get(x.p3) as { a: number };
    for (let i = 0; i < 55; i++) {
      db()
        .prepare('insert into spray_wall_photos (id, wall_id, gym_id, blob_key, content_type, bytes, width, height, version, created_at, published_at) values (?, ?, ?, ?, ?, 1, 10, 10, ?, ?, ?)')
        .run(crypto.randomUUID(), x.w, 'sst', `k${i}`, 'image/jpeg', 100 + i, 100 + i, t.a + 1 + i);
    }
    db().prepare('update spray_walls set current_photo_id = (select id from spray_wall_photos where wall_id = ? and version = 154) where id = ?').run(x.w, x.w);
    const s = await history(x.S, x.w);
    expect(s).toHaveLength(SPRAY_PHOTO_HISTORY_MAX);
    expect(s[0]!.version).toBe(154);
  });
});

describe('GET /walls/:id (S6 fields)', () => {
  it('gives a climber pastCount and no reset', async () => {
    expect(await wallPage(x.Q)).toMatchObject({ pastCount: 1, reset: null });
  });
  it('gives staff every old version and the reset counts: the published problems on the current photo, their live sends, and the drafts', async () => {
    expect(await wallPage(x.S)).toMatchObject({ pastCount: 2, reset: { problems: 2, sends: 0, drafts: 1 } });
    // Rows, not players: one climber's two sends count twice.
    seedLogs(x.a, 2, { users: [x.Q.id, x.Q.id] });
    seedLogs(x.a, 1, { result: 'flash' });
    seedLogs(x.a, 1, { result: 'attempt' });
    seedLogs(x.a, 1, { voided: true });
    seedLogs(x.hp, 3);
    seedLogs(x.o1, 4);
    expect((await wallPage(x.S)).reset).toEqual({ problems: 2, sends: 3, drafts: 1 });
  });
  it('has no reset without a draft photo, and counts nothing past on a wall of one photo', async () => {
    await publishD();
    const after = await wallPage(x.S);
    expect(after.reset).toBeNull();
    expect(after.pastCount).toBe(3);
    const only = await publishedWall(x.M, 'One photo', 'memorial');
    expect(await wallPage(x.M, only.w)).toMatchObject({ pastCount: 0, reset: null });
    expect(await wallPage(x.Q, only.w)).toMatchObject({ pastCount: 0, reset: null });
  });
  it('gives a reset of zeros when the current photo holds nothing', async () => {
    const only = await publishedWall(x.M, 'Empty', 'memorial');
    await photoUp(x.M, only.w);
    expect((await wallPage(x.M, only.w)).reset).toEqual({ problems: 0, sends: 0, drafts: 0 });
  });
  it('gives a non-staff climber no reset even with a draft photo waiting', async () => {
    expect((await wallPage(x.P)).reset).toBeNull();
  });
  it('counts a problem staff blocked the setter of in the reset (it is on the wall), because the count is of the wall, not of a viewer', async () => {
    block(x.S, x.R);
    expect((await wallPage(x.S)).reset).toMatchObject({ problems: 2 });
  });
});

describe('after a reset', () => {
  it('keeps the old problem on its photo: it opens with photo.current false and replacedAt', async () => {
    const before = SprayProblemSchema.parse(await (await problem(x.Q, x.a)).json());
    expect(before.photo).toMatchObject({ id: x.p3, current: true, replacedAt: null });
    await publishD();
    const after = SprayProblemSchema.parse(await (await problem(x.Q, x.a)).json());
    expect(after.photo).toMatchObject({ id: x.p3, version: 3, current: false, replacedAt: publishedAtOf(x.d) });
    expect(after.canEditHolds).toBe(false);
    expect(after.holds.map((hh) => hh.id).sort()).toEqual([x.h1, x.h2, x.h3].sort());
    const old = SprayProblemSchema.parse(await (await problem(x.Q, x.o1)).json());
    expect(old.photo).toMatchObject({ id: x.p1, current: false, replacedAt: publishedAtOf(x.p2) });
  });
  it('still lists the old problem on the old photo and serves its bytes', async () => {
    await publishD();
    const list = await call('GET', `/api/spray/photos/${x.p3}/problems`, x.Q);
    expect(((await list.json()) as { items: { id: string }[] }).items.map((i) => i.id)).toEqual([x.a]);
    const bytes = await call('GET', `/api/spray/photos/${x.p3}`, x.Q);
    expect(bytes.status).toBe(200);
    const past = await history(x.Q, x.w);
    expect(past.map((p) => [p.id, p.current])).toEqual([[x.d, true], [x.p3, false], [x.p1, false]]);
    expect(past[1]).toMatchObject({ replacedAt: publishedAtOf(x.d), problemCount: 1 });
  });
  it('still lets a climber log, like and comment on it (the done-when at API level)', async () => {
    await publishD();
    const sent = await logSpray(x.Q, x.a);
    expect(sent.status).toBe(201);
    expect((await call('PUT', `/api/spray/problems/${x.a}/like`, x.Q)).status).toBe(200);
    expect((await call('POST', `/api/spray/problems/${x.a}/comments`, x.Q, { id: crypto.randomUUID(), body: 'Still good' })).status).toBe(201);
  });
  it('still shows the session rows, linked, for a send before and a log after the reset', async () => {
    const day = nowDay();
    await publishD();
    expect((await logSpray(x.Q, x.a)).status).toBe(201);
    const s = (await (await call('GET', '/api/me/sessions', x.Q)).json()) as { sessions: { day: string; gym: string; climbs: { spray?: { problemId: string; problemAvailable: boolean } }[] }[] };
    const today = s.sessions.find((d) => d.day === day && d.gym === 'sst')!;
    const ids = today.climbs.map((c) => c.spray?.problemId).sort();
    expect(ids).toEqual([x.a, x.o1].sort());
    for (const climb of today.climbs) expect(climb.spray?.problemAvailable, climb.spray?.problemId).toBe(true);
  });
  it('strands a draft: it cannot be published, but its text can change and it can be deleted, and it lists under mine', async () => {
    await publishD();
    const own = await call('GET', `/api/spray/photos/${x.p3}/problems?mine=1`, x.P);
    expect(((await own.json()) as { items: { id: string }[] }).items.map((i) => i.id)).toContain(x.dr);
    const pub = await call('PATCH', `/api/spray/problems/${x.dr}`, x.P, { baseVersion: 0, status: 'published' });
    expect(pub.status).toBe(409);
    expect(await pub.json()).toMatchObject({ error: 'not_current' });
    const ren = await call('PATCH', `/api/spray/problems/${x.dr}`, x.P, { baseVersion: 0, name: 'Renamed draft' });
    expect(ren.status).toBe(200);
    expect((await call('DELETE', `/api/spray/problems/${x.dr}`, x.P)).status).toBe(204);
  });
  it('moves no row: a reset writes only to the photos and the wall', async () => {
    const snap = () => ['spray_problems', 'spray_problem_holds', 'spray_holds', 'spray_logs', 'spray_likes', 'spray_comments', 'spray_votes', 'ascents', 'xp_ledger'].map((t) => JSON.stringify(db().prepare(`select * from ${t}`).all()));
    const before = snap();
    await publishD();
    expect(snap()).toEqual(before);
  });
});

describe('the deleted GET /walls/:id/problems', () => {
  it('is gone', async () => {
    const r = await call('GET', `/api/spray/walls/${x.w}/problems`, x.P);
    expect(r.status).toBe(404);
  });
});

describe('statements per request', () => {
  it('GET /walls/:id/photos stays within the budget', async () => {
    const { n } = await counted(() => photos(x.Q, x.w));
    console.info('photos statements', n);
    expect(n).toBe(PHOTOS_STATEMENTS);
  });
  it('GET /walls/:id costs one statement more than a plain wall read', async () => {
    const { n } = await counted(() => call('GET', `/api/spray/walls/${x.w}`, x.Q));
    const staffN = (await counted(() => call('GET', `/api/spray/walls/${x.w}`, x.S))).n;
    console.info('wall page statements', n, staffN);
    expect(n).toBe(WALL_STATEMENTS_CLIMBER);
    expect(staffN).toBe(WALL_STATEMENTS_STAFF);
  });
  it('GET /problems/:id adds no statement for replacedAt', async () => {
    const { n } = await counted(() => problem(x.Q, x.a));
    console.info('problem statements', n);
    expect(n).toBe(PROBLEM_STATEMENTS);
  });
});

// Measured: sign-in 3, wall 1, staff lookup up to 3, then one statement of its own. The wall page is S1's count plus 1 (the past/reset read).
const PHOTOS_STATEMENTS = 8;
const WALL_STATEMENTS_CLIMBER = 8;
const WALL_STATEMENTS_STAFF = 9;
const PROBLEM_STATEMENTS = 12; // S5's count, measured before S6 touched the route

describe('query plans', () => {
  const plan = (sql: string, ...binds: unknown[]) =>
    (db().prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...(binds as [])) as { detail: string }[]).map((r) => r.detail).join('\n');
  it('reads the replaced time through the version index', () => {
    const text = plan(`SELECT ${REPLACED_AT_SQL('p')} AS r FROM spray_wall_photos p WHERE p.id = ?`, x.p1);
    console.info('REPLACED_AT_SQL plan\n' + text);
    expect(text).toContain('spray_wall_photos_version_uq');
    expect(text).not.toMatch(/SCAN n/);
  });
});

describe('query plans of the reads', () => {
  const planOf = async (run: () => Promise<unknown>, has: string) => {
    const log: { sql: string; binds: unknown[] }[] = [];
    const real = h.f.env.DB;
    h.f.env.DB = {
      ...real,
      prepare: (sql: string) => {
        const st = real.prepare(sql);
        const bind = st.bind.bind(st);
        st.bind = ((...a: unknown[]) => (log.push({ sql, binds: a }), bind(...a))) as typeof st.bind;
        return st;
      },
      batch: real.batch.bind(real),
    } as unknown as D1Database;
    try {
      await run();
    } finally {
      h.f.env.DB = real;
    }
    const one = log.filter((l) => l.sql.includes(has));
    expect(one).toHaveLength(1);
    return (db().prepare(`EXPLAIN QUERY PLAN ${one[0]!.sql}`).all(...(one[0]!.binds as [])) as { detail: string }[]).map((r) => r.detail).join('\n');
  };
  it('lists the photos by one wall index, reading each count through the problem photo index', async () => {
    const text = await planOf(() => photos(x.Q, x.w), 'FROM spray_wall_photos pp');
    console.info('photo list plan\n' + text);
    expect(text).not.toMatch(/SCAN (pp|spray_wall_photos|k|spray_problems)\b/);
    expect(text).toMatch(/SEARCH pp USING INDEX spray_wall_photos_(wall|version_uq)/);
    // Every problem seek reaches past the photo into the status column (the OR in the visibility rule must not stop at the photo).
    expect(text).not.toContain('spray_problems_photo_idx (photo_id=?)');
    expect(text).toContain('spray_problems_photo_idx (photo_id=? AND status=? AND deleted_at=?)');
  });
  it('counts the past and reset numbers with seeks only', async () => {
    const text = await planOf(() => call('GET', `/api/spray/walls/${x.w}`, x.S), 'AS past');
    console.info('wall page plan\n' + text);
    expect(text).not.toMatch(/SCAN (pp|spray_wall_photos|k|spray_problems|s|spray_logs)\b/);
    expect(text).not.toContain('spray_problems_photo_idx (photo_id=?)');
  });
});

