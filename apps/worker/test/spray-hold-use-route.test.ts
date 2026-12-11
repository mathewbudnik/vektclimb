// S6: GET /api/spray/photos/:id/hold-use (the staff heatmap data) and POST /api/spray/photos/:id/hold-check (what a removed hold breaks).
import { beforeEach, describe, expect, it } from 'vitest';
import { SPRAY_HOLD_CHECK_MAX_BYTES, SPRAY_HOLD_CHECK_SHOWN, SprayHoldCheckSchema, SprayHoldUseSchema } from '@vekt/shared';
import { app } from '../src/index';
import { ORIGIN } from './setter-fixture';
import { SPRAY_HOLD_CHECKS_PER_HOUR } from '../src/spray/reset';
import { block, putHolds, resetWorld, ring, useHolds, type RWorld } from './spray-reset-helpers';
import { call, count, counted, db, h, seedActs, seedLogs, seedProblem, setup, uuid, type P } from './spray-social-helpers';

let x: RWorld;
beforeEach(async () => {
  setup();
  x = await resetWorld();
});

const use = (p: P | null, photo: string) => call('GET', `/api/spray/photos/${photo}/hold-use`, p);
const useOf = async (p: P, photo: string) => {
  const r = await use(p, photo);
  expect(r.status).toBe(200);
  return SprayHoldUseSchema.parse(await r.json());
};
const check = (p: P | null, photo: string, holds: unknown) => call('POST', `/api/spray/photos/${photo}/hold-check`, p, holds === undefined ? undefined : { holds });
const checkOf = async (p: P, photo: string, holds: string[]) => {
  const r = await check(p, photo, holds);
  expect(r.status).toBe(200);
  return SprayHoldCheckSchema.parse(await r.json());
};
const raw = (p: P | null, photo: string, body: string | Uint8Array, length?: number) =>
  app.request(
    `${ORIGIN}/api/spray/photos/${photo}/hold-check`,
    { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.8.${++h.ip % 250}`, ...(p ? { cookie: p.cookie } : {}), ...(length ? { 'content-length': String(length) } : {}) }, body },
    h.f.env,
  );

describe('GET /photos/:id/hold-use', () => {
  it('counts published problems per hold by role, leaving out hidden, draft and unused', async () => {
    const u = await useOf(x.S, x.p3);
    expect(u.photoId).toBe(x.p3);
    expect(u.problems).toBe(2);
    const by = Object.fromEntries(u.holds.map((t) => [t[0], t.slice(1)]));
    expect(by[x.h1]).toEqual([2, 0, 0, 0]);
    expect(by[x.h2]).toEqual([0, 1, 0, 0]);
    expect(by[x.h3]).toEqual([0, 0, 0, 1]);
    expect(by[x.h4]).toEqual([0, 0, 0, 1]);
    expect(x.h9 in by).toBe(false);
  });
  it('leaves out a removed hold', async () => {
    await putHolds(x.S, x.p3, 1, [x.h1, x.h3, x.h4, x.h9].map((id, i) => ring(i, id)));
    const u = await useOf(x.S, x.p3);
    expect(u.holds.map((t) => t[0]).sort()).toEqual([x.h1, x.h3, x.h4].sort());
  });
  it('works on an old photo and gives an unused photo zero', async () => {
    expect((await use(x.S, x.p1)).status).toBe(200);
    const u = await useOf(x.S, x.p2);
    expect(u).toEqual({ photoId: x.p2, problems: 0, holds: [] });
  });
  it('is staff at the photo gym only, and 404 alike for everything else', async () => {
    const miss = await use(x.S, 'nope');
    const missBody = await miss.text();
    for (const p of [x.Q, x.M, x.P]) {
      const r = await use(p, x.p3);
      expect(r.status).toBe(404);
      expect(await r.text()).toBe(missBody);
    }
    expect((await use(x.S, uuid())).status).toBe(404);
    expect((await use(x.S, x.d)).status).toBe(404);
    expect((await use(null, x.p3)).status).toBe(401);
    expect((await call('POST', `/api/spray/walls/${x.w}/retire`, x.S)).status).toBe(204);
    expect((await use(x.S, x.p3)).status).toBe(404);
  });
  it('is never cached and carries no player id or email', async () => {
    const r = await use(x.S, x.p3);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(r.headers.get('vary')).toMatch(/cookie/i);
    const text = await r.text();
    const staffIds = (db().prepare('select id from setter_staff').all() as { id: string }[]).map((s) => s.id);
    for (const s of [x.S.email, x.P.email, x.S.id, x.P.id, x.Q.id, x.R.id, ...staffIds]) expect(text).not.toContain(s);
  });
  it('reads 600 holds by 400 problems in one statement, under 40 KB, without scanning the problem-hold table', async () => {
    const ids = Array.from({ length: 600 }, uuid);
    // p3 is current: a full set of 600 holds replaces the 5.
    const grid = (i: number, id: string) => ({ ...ring(0, id), points: ring(0, id).points.map(([px, py]) => [px + ((i % 30) * 60) / 2048, py + (Math.floor(i / 30) * 65) / 1536] as [number, number]) });
    await putHolds(x.S, x.p3, 1, ids.map((id, i) => grid(i, id)));
    const ins = db().prepare('insert into spray_problem_holds (problem_id, hold_id, role) values (?, ?, ?)');
    for (let i = 0; i < 400; i++) {
      const k = seedProblem({ setter: x.P.id, photo: x.p3, wall: x.w, name: `Many ${i}` });
      for (let j = 0; j < 10; j++) ins.run(k, ids[(i * 7 + j * 61) % 600]!, j === 0 ? 'start' : j === 9 ? 'finish' : 'hand');
    }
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
    let body = '';
    try {
      const r = await use(x.S, x.p3);
      expect(r.status).toBe(200);
      body = await r.text();
    } finally {
      h.f.env.DB = real;
    }
    expect(body.length).toBeLessThan(40_000);
    const u = SprayHoldUseSchema.parse(JSON.parse(body));
    expect(u.problems).toBe(402);
    const stmts = log.filter((l) => l.sql.includes('spray_problem_holds'));
    expect(stmts).toHaveLength(1);
    const text = (db().prepare(`EXPLAIN QUERY PLAN ${stmts[0]!.sql}`).all(...(stmts[0]!.binds as [])) as { detail: string }[]).map((r) => r.detail).join('\n');
    console.info('hold-use plan\n' + text);
    expect(text).not.toMatch(/SCAN (ph|spray_problem_holds)\b/);
    expect(text).toContain('spray_problems_photo_idx');
  });
});

describe('POST /photos/:id/hold-check', () => {
  it('counts the published problems, the drafts and the hidden-by-block, and lists them by sends', async () => {
    seedLogs(x.b, 3);
    seedLogs(x.a, 1);
    const c = await checkOf(x.S, x.p3, [x.h1]);
    expect(c).toMatchObject({ total: 2, drafts: 1, others: 0 });
    expect(c.problems.map((p) => [p.id, p.name, p.grade, p.sends, p.holds])).toEqual([[x.b, 'Bravo', 6, 3, 1], [x.a, 'Alpha', 4, 1, 1]]);
    const wide = await checkOf(x.S, x.p3, [x.h1, x.h2, x.h3]);
    expect(wide.problems.find((p) => p.id === x.a)!.holds).toBe(3);
    expect(wide.problems.find((p) => p.id === x.b)!.holds).toBe(1);
  });
  it('counts a hold nobody uses, or from another photo, as nothing', async () => {
    expect(await checkOf(x.S, x.p3, [x.h9])).toEqual({ total: 0, drafts: 0, others: 0, problems: [] });
    expect(await checkOf(x.S, x.p3, [x.vh])).toEqual({ total: 0, drafts: 0, others: 0, problems: [] });
  });
  it('keeps a problem its staff member blocked the setter of out of the names and into others', async () => {
    block(x.S, x.R);
    expect(await checkOf(x.S, x.p3, [x.h1])).toMatchObject({ total: 1, drafts: 1, others: 1 });
    const c = await checkOf(x.S, x.p3, [x.h4]);
    expect(c).toMatchObject({ total: 0, others: 1, drafts: 0, problems: [] });
    expect(JSON.stringify(c)).not.toContain('Bravo');
  });
  it('lists at most 50 and keeps the true total', async () => {
    for (let i = 0; i < 60; i++) {
      const k = seedProblem({ setter: x.P.id, photo: x.p3, wall: x.w, name: `Extra ${String(i).padStart(2, '0')}` });
      useHolds(k, [[x.h9, 'hand']]);
    }
    const c = await checkOf(x.S, x.p3, [x.h9]);
    expect(c.total).toBe(60);
    expect(c.problems).toHaveLength(SPRAY_HOLD_CHECK_SHOWN);
    expect(c.problems.map((p) => p.name)).toEqual(Array.from({ length: 50 }, (_, i) => `Extra ${String(i).padStart(2, '0')}`));
  });
  it('orders the named rows by sends, then name ignoring case, then id, whatever the branch order', async () => {
    const mk = (name: string, id: string) => {
      const k = seedProblem({ id, setter: x.P.id, photo: x.p3, wall: x.w, name });
      useHolds(k, [[x.h9, 'hand']]);
      return k;
    };
    const z = mk('zeta', '00000000-0000-4000-8000-000000000003');
    const t1 = mk('Alpha', '00000000-0000-4000-8000-000000000002');
    const t2 = mk('alpha', '00000000-0000-4000-8000-000000000001');
    const b = mk('Beta', '00000000-0000-4000-8000-000000000004');
    seedLogs(z, 2);
    const c = await checkOf(x.S, x.p3, [x.h9]);
    expect(c.problems.map((p) => p.id)).toEqual([z, t2, t1, b]);
    expect(c.total).toBe(4);
  });
  it('is staff only, 404 alike', async () => {
    const miss = await check(x.S, 'nope', [x.h1]);
    for (const p of [x.Q, x.M]) {
      const r = await check(p, x.p3, [x.h1]);
      expect(r.status).toBe(404);
      expect(await r.text()).toBe(await miss.clone().text());
    }
    expect((await check(null, x.p3, [x.h1])).status).toBe(401);
    expect((await check(x.S, x.d, [x.h1])).status).toBe(404);
  });
  it('refuses a body over 32 KiB, a malformed body and a wrong list', async () => {
    const big = await raw(x.S, x.p3, new Uint8Array(SPRAY_HOLD_CHECK_MAX_BYTES + 1).fill(32));
    expect(big.status).toBe(413);
    const declared = await raw(x.S, x.p3, '{}', SPRAY_HOLD_CHECK_MAX_BYTES + 1);
    expect(declared.status).toBe(413);
    for (const body of ['not json', '{', '[]', '{"holds":[]}', '{"holds":["x"]}', `{"holds":["${x.h1}","${x.h1}"]}`, `{"holds":["${x.h1}"],"z":1}`]) {
      const r = await raw(x.S, x.p3, body);
      expect(r.status, body).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'invalid' });
    }
    expect((await raw(x.S, x.p3, '')).status).toBe(400);
  });
  it('binds 600 ids as one list and writes no row', async () => {
    const tables = ['spray_problems', 'spray_problem_holds', 'spray_holds', 'spray_logs', 'spray_wall_photos', 'spray_walls', 'spray_problem_saves'];
    const before = tables.map((t) => count(t));
    const ids = Array.from({ length: 600 }, uuid);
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
      const r = await check(x.S, x.p3, [x.h1, ...ids.slice(1)]);
      expect(r.status).toBe(200);
    } finally {
      h.f.env.DB = real;
    }
    const stmt = log.filter((l) => l.sql.includes('json_each(?'));
    expect(stmt).toHaveLength(1);
    expect(stmt[0]!.binds.length).toBeLessThanOrEqual(6);
    expect(stmt[0]!.sql).not.toMatch(/IN \(\?/);
    const text = (db().prepare(`EXPLAIN QUERY PLAN ${stmt[0]!.sql}`).all(...(stmt[0]!.binds as [])) as { detail: string }[]).map((r) => r.detail).join('\n');
    console.info('hold-check plan\n' + text);
    expect(text).not.toMatch(/SCAN (ph|spray_problem_holds)\b/);
    expect(tables.map((t) => count(t))).toEqual(before);
    // Only the hourly counter moves.
    expect(count('spray_acts', "where kind = 'hold_check'")).toBe(1);
  });
  it('refuses a suspended staff member, and the 121st check in an hour', async () => {
    db().prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 86_400_000, x.S.id);
    const s = await check(x.S, x.p3, [x.h1]);
    expect(s.status).toBe(403);
    expect(await s.json()).toMatchObject({ error: 'suspended' });
    db().prepare('update players set suspended_until = null where id = ?').run(x.S.id);
    seedActs(x.S.id, 'hold_check', SPRAY_HOLD_CHECKS_PER_HOUR - 1);
    expect((await check(x.S, x.p3, [x.h1])).status).toBe(200);
    const over = await check(x.S, x.p3, [x.h1]);
    expect(over.status).toBe(429);
    expect(await over.json()).toMatchObject({ error: 'rate_limited' });
    expect(over.headers.get('cache-control')).toBe('private, no-store');
    // An hour later it is allowed again, and another staff member is not held back.
    db().prepare("update spray_acts set created_at = created_at - 3700000 where kind = 'hold_check'").run();
    expect((await check(x.S, x.p3, [x.h1])).status).toBe(200);
  });
  it('treats a capitalised hold id as the stored one, and a capitalised repeat as a duplicate', async () => {
    const c = await checkOf(x.S, x.p3, [x.h2.toUpperCase()]);
    expect(c.problems.map((p) => p.id)).toEqual([x.a]);
    expect((await check(x.S, x.p3, [x.h2, x.h2.toUpperCase()])).status).toBe(400);
  });
  it('is never cached and carries no player id or email', async () => {
    const r = await check(x.S, x.p3, [x.h1]);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    const text = await r.text();
    const staffIds = (db().prepare('select id from setter_staff').all() as { id: string }[]).map((s) => s.id);
    for (const s of [x.S.email, x.P.email, x.R.email, x.S.id, x.P.id, x.Q.id, x.R.id, ...staffIds]) expect(text).not.toContain(s);
  });
});

describe('statements per request', () => {
  it('hold-use and hold-check stay within the budget', async () => {
    const a = await counted(() => use(x.S, x.p3));
    const b = await counted(() => check(x.S, x.p3, [x.h1]));
    console.info('hold-use statements', a.n, 'hold-check statements', b.n);
    expect(a.n).toBe(HOLD_USE_STATEMENTS);
    expect(b.n).toBe(HOLD_CHECK_STATEMENTS);
  });
});
// Measured: sign-in 3, photo 1, staff lookup 3, then one statement (the check adds the suspension read and the cap insert).
const HOLD_USE_STATEMENTS = 8;
const HOLD_CHECK_STATEMENTS = 10; // plus the suspension read and the hourly-cap insert
