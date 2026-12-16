// S4: GET /api/spray/photos/:id/problems. Helpers follow spray-problems-route.test.ts (S3); they are copied rather than imported
// because importing a test file would register its tests here too (and its helpers close over its own `f`).
import { beforeEach, describe, expect, it } from 'vitest';
import {
  SPRAY_BROWSE_PAGE,
  SprayProblemPageSchema,
  browseKey,
  decodeCardHolds,
  decodeCursor,
  encodeCursor,
  ringAt,
  type SprayProblemPage,
} from '@vekt/shared';
import { app } from '../src/index';
import { buildPage } from '../src/spray/browse';
import { addMemorial } from './sets-fixture';
import { ORIGIN, setterFixture, type SetterFixture } from './setter-fixture';
import { jpeg } from './spray-images';

let f: SetterFixture;
let ip = 0;
type P = { cookie: string; id: string; email: string };

beforeEach(() => {
  f = setterFixture();
  addMemorial(f.db);
});

const DAY = 86_400_000;
const T0 = 1_700_000_000_000;
const SLUG_ID = 'sst';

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
const photoUp = async (p: P, wallId: string) => {
  const res = await app.request(
    `${ORIGIN}/api/spray/walls/${wallId}/photo`,
    { method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'image/jpeg', cookie: p.cookie, 'cf-connecting-ip': `10.9.5.${++ip % 250}` }, body: jpeg({ w: 2048, h: 1536 }) },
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
const PHOTO = { width: 2048, height: 1536 };
type Hold = { id: string; points: [number, number][] };
const ring = (i: number, id: string): Hold => ({ id, points: ringAt([(40 + (i % 25) * 75) / PHOTO.width, (40 + Math.floor(i / 25) * 75) / PHOTO.height], 20, PHOTO) as [number, number][] });
const uuid = () => crypto.randomUUID();
const putHolds = async (p: P, photoId: string, baseVersion: number, holds: Hold[]) => {
  const r = await f.call('PUT', `/api/spray/photos/${photoId}/holds`, { baseVersion, holds }, p.cookie);
  expect(r.status).toBe(200);
};

type World = { w: string; v: string; p1: string; p2: string; S: P; P: P; Q: P; M: P; X: P; H: string[]; G: string[]; mw: string; mp: string };
/** w: a published SST wall, p1 (older) then p2 (current); v: a second published SST wall; mw: a Memorial wall. X is suspended. */
async function world(): Promise<World> {
  const S = await staff('Sam');
  const P = await player('Pat');
  const Q = await player('Quin');
  const X = await player('Xena');
  const M = await staff('Mia', 'memorial');
  const w = await mkWall(S, 'Spray A');
  const p1 = await photoUp(S, w);
  await publish(S, w, p1);
  const G = Array.from({ length: 5 }, uuid);
  await putHolds(S, p1, 0, G.map((id, i) => ring(i, id)));
  const p2 = await photoUp(S, w);
  await publish(S, w, p2);
  const H = Array.from({ length: 20 }, uuid);
  await putHolds(S, p2, 0, H.map((id, i) => ring(i, id)));
  const v = await mkWall(S, 'Spray B');
  await publish(S, v, await photoUp(S, v));
  const mw = await mkWall(M, 'Mem wall', 'memorial');
  const mp = await photoUp(M, mw);
  await publish(M, mw, mp);
  f.db.prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 30 * DAY, X.id);
  return { w, v, p1, p2, S, P, Q, M, X, H, G, mw, mp };
}

type Seed = {
  id?: string; setter: string | null; photo: string; wall: string; name: string; grade?: number | null; foot?: string; footText?: string | null; tags?: string[];
  status?: string; at?: number; updated?: number; hidden?: boolean; deleted?: boolean; holds?: [string, string][]; gym?: string;
};
function seed(o: Seed) {
  const id = o.id ?? uuid();
  const at = o.at ?? T0;
  f.db
    .prepare(
      `insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, grade, foot_rule, foot_rule_text, tags, status, version, created_at, updated_at, published_at, deleted_at, hidden_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    )
    .run(id, o.wall, o.gym ?? SLUG_ID, o.photo, o.setter, o.name, o.grade === undefined ? 3 : o.grade, o.foot ?? 'marked', o.footText ?? null, JSON.stringify(o.tags ?? []),
      o.status ?? 'published', at, o.updated ?? at, o.status === 'draft' ? null : at, o.deleted ? at : null, o.hidden ? at : null);
  for (const [hold, role] of o.holds ?? []) f.db.prepare('insert into spray_problem_holds (problem_id, hold_id, role) values (?, ?, ?)').run(id, hold, role);
  return id;
}
const tenHolds = (x: World): [string, string][] => [
  [x.H[0]!, 'start'], [x.H[1]!, 'start'], ...x.H.slice(2, 6).map((h): [string, string] => [h, 'hand']), ...x.H.slice(6, 8).map((h): [string, string] => [h, 'foot']), [x.H[8]!, 'finish'], [x.H[9]!, 'finish'],
];

type Named = Record<'a' | 'b' | 'c' | 'd' | 'dr' | 'q1' | 'hp' | 'mh' | 'del' | 'old', string>;
function named(x: World): Named {
  const base = { photo: x.p2, wall: x.w, holds: [[x.H[0]!, 'start'], [x.H[1]!, 'finish']] as [string, string][] };
  return {
    a: seed({ ...base, setter: x.P.id, name: 'Crimp line', grade: 2, foot: 'marked', tags: ['holds-crimp'], at: T0 + 1000, holds: tenHolds(x) }),
    b: seed({ ...base, setter: x.P.id, name: '50% slab', grade: 5, foot: 'custom', footText: 'Red feet', at: T0 + 2000 }),
    c: seed({ ...base, setter: x.P.id, name: 'a_b project', grade: null, foot: 'none', at: T0 + 3000 }),
    d: seed({ ...base, setter: x.P.id, name: 'Crimpy again', grade: 5, foot: 'any', at: T0 + 4000 }),
    dr: seed({ ...base, setter: x.P.id, name: 'Draft one', status: 'draft', at: T0 + 4500, updated: T0 + 9000 }),
    q1: seed({ ...base, setter: x.Q.id, name: 'Quin special', grade: 3, at: T0 + 5000 }),
    hp: seed({ ...base, setter: x.P.id, name: 'Hidden one', grade: 4, hidden: true, at: T0 + 6000 }),
    mh: seed({ ...base, setter: x.P.id, name: 'Held one', grade: 6, at: T0 + 7000 }),
    del: seed({ ...base, setter: x.P.id, name: 'Deleted one', deleted: true, at: T0 + 8000 }),
    old: seed({ photo: x.p1, wall: x.w, setter: x.P.id, name: 'Old photo one', at: T0 + 100, holds: [[x.G[0]!, 'start'], [x.G[1]!, 'finish']] }),
  };
}
const holdOn = (id: string) => f.db.prepare("insert into moderation_holds (target_type, target_id, held_at) values ('spray_problem', ?, 1)").run(id);
const resolveHolds = () => f.db.prepare("update moderation_holds set resolved_at = 2 where target_type = 'spray_problem'").run();

/** `n` more published problems on p2 with spread grades (some ungraded), and some equal grades and times. */
function seedMany(x: World, n: number) {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    ids.push(seed({ photo: x.p2, wall: x.w, setter: i % 2 ? x.Q.id : x.P.id, name: `Seeded ${i}`, grade: i % 11 === 10 ? null : i % 9, foot: i % 3 === 0 ? 'marked' : 'any', at: T0 + 20_000 + Math.floor(i / 2) * 1000, holds: [[x.H[0]!, 'start'], [x.H[1]!, 'finish']] }));
  }
  return ids;
}

const req = async (p: P | null, path: string) => app.request(`${ORIGIN}${path}`, { headers: { 'cf-connecting-ip': `10.9.8.${++ip % 250}`, ...(p ? { cookie: p.cookie } : {}) } }, f.env);
const browse = (p: P | null, photo: string, qs = '') => req(p, `/api/spray/photos/${photo}/problems${qs ? `?${qs}` : ''}`);
const pageOf = async (p: P | null, photo: string, qs = '') => {
  const r = await browse(p, photo, qs);
  expect(r.status, qs).toBe(200);
  return SprayProblemPageSchema.parse(await r.json()) as SprayProblemPage;
};
/** Every page of a list, in order. */
const walk = async (p: P | null, photo: string, qs = '') => {
  const pages: SprayProblemPage[] = [];
  let cursor: string | null = null;
  do {
    const pg = await pageOf(p, photo, `${qs}${cursor ? `${qs ? '&' : ''}cursor=${encodeURIComponent(cursor)}` : ''}`);
    pages.push(pg);
    cursor = pg.nextCursor;
  } while (cursor);
  return pages;
};
const names = (pg: SprayProblemPage) => pg.items.map((i) => i.name);
const idsIn = async (p: P | null, photo: string, qs = '') => (await walk(p, photo, qs)).flatMap((pg) => pg.items.map((i) => i.id));
const problemStatus = async (p: P, id: string) => (await req(p, `/api/spray/problems/${id}`)).status;

describe('visibility parity with the problem page', () => {
  it('lists a problem exactly when its page answers 200 and it is published', async () => {
    const x = await world();
    const n = named(x);
    seedMany(x, 3);
    const published = new Set([n.a, n.b, n.c, n.d, n.q1, n.hp, n.mh]);
    holdOn(n.mh);
    const check = async (label: string) => {
      for (const [who, p] of [['P', x.P], ['Q', x.Q], ['S', x.S], ['M', x.M]] as const) {
        const inList = new Set(await idsIn(p, x.p2));
        for (const [key, id] of Object.entries(n)) {
          if (key === 'old') continue;
          const expected = (await problemStatus(p, id)) === 200 && published.has(id);
          expect(inList.has(id), `${label} ${who} ${key}`).toBe(expected);
        }
      }
    };
    await check('start');
    // The gym staff and the setter see the hidden one; others do not.
    const hidden = async (p: P) => (await pageOf(p, x.p2, 'q=hidden one')).items;
    expect((await hidden(x.S))[0]).toMatchObject({ id: n.hp, hidden: true });
    expect((await hidden(x.P))[0]).toMatchObject({ id: n.hp, hidden: true });
    expect(await hidden(x.Q)).toEqual([]);
    expect(await hidden(x.M)).toEqual([]);
    // After Q reports a, only Q loses it.
    expect((await f.call('POST', '/api/reports', { targetType: 'spray_problem', targetId: n.a, reason: 'spam' }, x.Q.cookie)).status).toBe(200);
    expect(await idsIn(x.Q, x.p2)).not.toContain(n.a);
    expect(await idsIn(x.P, x.p2)).toContain(n.a);
    expect(await idsIn(x.S, x.p2)).toContain(n.a);
    await check('after report');
    resolveHolds();
    expect(await idsIn(x.Q, x.p2)).toContain(n.mh);
    await check('after resolve');
    // After Q blocks P, P's problems leave Q's list and Q's leave P's.
    expect((await f.call('POST', '/api/blocks', { userId: x.P.id }, x.Q.cookie)).status).toBeLessThan(300);
    const q = new Set(await idsIn(x.Q, x.p2));
    expect([n.b, n.c, n.d, n.mh].some((id) => q.has(id))).toBe(false);
    expect(new Set(await idsIn(x.P, x.p2)).has(n.q1)).toBe(false);
    await check('after block');
  });
  it('never lists a draft or a deleted problem in All; a draft is in its setter\'s Yours only', async () => {
    const x = await world();
    const n = named(x);
    for (const p of [x.P, x.Q, x.S, x.M]) {
      const all = await idsIn(p, x.p2);
      expect(all).not.toContain(n.dr);
      expect(all).not.toContain(n.del);
    }
    const mineP = (await pageOf(x.P, x.p2, 'mine=1')).items;
    expect(mineP.find((i) => i.id === n.dr)).toMatchObject({ status: 'draft', own: true });
    for (const p of [x.Q, x.S, x.M]) expect((await pageOf(p, x.p2, 'mine=1')).items.map((i) => i.id)).not.toContain(n.dr);
  });
});

describe('photo and wall gate', () => {
  it('answers by photo', async () => {
    const x = await world();
    const n = named(x);
    expect((await pageOf(x.P, x.p2)).items.map((i) => i.id)).toContain(n.a);
    expect((await pageOf(x.P, x.p1)).items.map((i) => i.id)).toEqual([n.old]);
  });
  it('is one 404 for a draft photo, a discarded photo, a retired wall, an unknown id and a long id', async () => {
    const x = await world();
    const draft = await photoUp(x.S, x.w);
    const discarded = await photoUp(x.S, x.w);
    f.db.prepare('update spray_wall_photos set discarded_at = 5 where id = ?').run(discarded);
    const rw = x.v;
    const rp = (f.db.prepare('select current_photo_id c from spray_walls where id = ?').get(rw) as { c: string }).c;
    expect((await f.call('POST', `/api/spray/walls/${rw}/retire`, undefined, x.S.cookie)).status).toBe(204);
    const bodies: string[] = [];
    for (const [p, id] of [[x.P, draft], [x.S, draft], [x.P, discarded], [x.P, rp], [x.P, uuid()]] as const) {
      const r = await browse(p, id, 'sort=new');
      expect(r.status).toBe(404);
      bodies.push(await r.text());
    }
    const long = await browse(x.P, 'p'.repeat(65));
    expect(long.status).toBe(404);
    bodies.push(await long.text());
    expect(new Set(bodies).size).toBe(1);
  });
  it('shows a draft wall to its gym staff only', async () => {
    const x = await world();
    f.db.prepare("update spray_walls set status = 'draft' where id = ?").run(x.v);
    const vp = (f.db.prepare('select current_photo_id c from spray_walls where id = ?').get(x.v) as { c: string }).c;
    expect((await browse(x.P, vp)).status).toBe(404);
    expect((await browse(x.M, vp)).status).toBe(404);
    expect((await browse(x.S, vp)).status).toBe(200);
  });
  it('needs a signed-in, finished profile; a suspended player may read', async () => {
    const x = await world();
    expect((await browse(null, x.p2)).status).toBe(401);
    const half = await f.signIn('Halfway');
    const r = await browse(half, x.p2);
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ error: 'profile_incomplete' });
    expect((await browse(x.X, x.p2)).status).toBe(200);
  });
  it('sends no-store and Vary, errors included', async () => {
    const x = await world();
    for (const r of [await browse(x.P, x.p2), await browse(x.P, uuid()), await browse(x.P, x.p2, 'sort=fresh')]) {
      expect(r.headers.get('cache-control')).toBe('private, no-store');
      expect(r.headers.get('vary')).toContain('Cookie');
    }
  });
});

describe('sort, keyset and cap', () => {
  const key = (r: SprayProblemPage['items'][number], sort: string) => [sort === 'easy' ? (r.grade ?? 18) : sort === 'hard' ? -(r.grade ?? -1) : 0, -(r.publishedAt ?? 0), r.id] as const;
  for (const sort of ['new', 'easy', 'hard'] as const) {
    it(`walks ${sort} page by page into one ordered list`, async () => {
      const x = await world();
      named(x);
      seedMany(x, 60);
      const pages = await walk(x.Q, x.p2, `sort=${sort}`);
      const all = pages.flatMap((p) => p.items);
      expect(pages.slice(0, -1).every((p) => p.items.length === SPRAY_BROWSE_PAGE)).toBe(true);
      expect(pages.at(-1)!.nextCursor).toBeNull();
      expect(pages.slice(0, -1).every((p) => p.nextCursor !== null)).toBe(true);
      expect(new Set(all.map((i) => i.id)).size).toBe(all.length);
      expect(pages[0]!.total).toBe(all.length);
      expect(pages.slice(1).every((p) => p.total === null)).toBe(true);
      // The one ORDER BY of every row the viewer may see.
      const expected = f.db
        .prepare(
          `select id from spray_problems k where photo_id = ? and status = 'published' and deleted_at is null and hidden_at is null
             and not exists (select 1 from moderation_holds h where h.target_type = 'spray_problem' and h.target_id = k.id and h.resolved_at is null)
           order by ${sort === 'new' ? 'published_at desc' : sort === 'easy' ? 'ifnull(grade, 18) asc, published_at desc' : 'ifnull(grade, -1) desc, published_at desc'}, id desc`,
        )
        .all(x.p2) as { id: string }[];
      expect(all.map((i) => i.id)).toEqual(expected.map((r) => r.id));
      const sorted = [...all].sort((a, b) => {
        const ka = key(a, sort);
        const kb = key(b, sort);
        return ka[0] - kb[0] || ka[1] - kb[1] || (ka[2] < kb[2] ? 1 : -1);
      });
      expect(sorted.map((i) => i.id)).toEqual(all.map((i) => i.id));
    });
  }
  it('puts V? last in both grade orders and orders equal keys by id', async () => {
    const x = await world();
    named(x);
    seedMany(x, 60);
    for (const sort of ['easy', 'hard']) {
      const all = (await walk(x.Q, x.p2, `sort=${sort}`)).flatMap((p) => p.items);
      const firstNull = all.findIndex((i) => i.grade === null);
      expect(firstNull).toBeGreaterThan(0);
      expect(all.slice(firstNull).every((i) => i.grade === null)).toBe(true);
    }
    const ties = seed({ photo: x.p2, wall: x.w, setter: x.P.id, name: 'tie 1', grade: 4, at: T0 + 500_000 });
    const ties2 = seed({ photo: x.p2, wall: x.w, setter: x.P.id, name: 'tie 2', grade: 4, at: T0 + 500_000 });
    const all = await idsIn(x.Q, x.p2, 'sort=easy');
    expect(all.indexOf([ties, ties2].sort().reverse()[0]!)).toBeLessThan(all.indexOf([ties, ties2].sort().reverse()[1]!));
  });
  it('does not shift page 2 when a problem is published after page 1 under new', async () => {
    const x = await world();
    named(x);
    seedMany(x, 60);
    const p1 = await pageOf(x.Q, x.p2);
    const before = await pageOf(x.Q, x.p2, `cursor=${encodeURIComponent(p1.nextCursor!)}`);
    seed({ photo: x.p2, wall: x.w, setter: x.P.id, name: 'Fresh', at: T0 + 900_000 });
    const after = await pageOf(x.Q, x.p2, `cursor=${encodeURIComponent(p1.nextCursor!)}`);
    expect(names(after)).toEqual(names(before));
  });
  it('ignores limit', async () => {
    const x = await world();
    seedMany(x, 60);
    expect((await pageOf(x.Q, x.p2, 'limit=100')).items).toHaveLength(24);
  });
  it('refuses a cursor from another list, and a garbled one', async () => {
    const x = await world();
    seedMany(x, 60);
    const cur = (await pageOf(x.Q, x.p2)).nextCursor!;
    const c = encodeURIComponent(cur);
    for (const qs of [`sort=easy&cursor=${c}`, `q=seeded&cursor=${c}`, `tag=holds-crimp&cursor=${c}`, `mine=1&cursor=${c}`, 'cursor=zzzz', 'cursor=' + encodeURIComponent(encodeCursor({ v: 1, s: 'new', f: 'deadbeef', k: [1], id: 'x' }))]) {
      const r = await browse(x.Q, x.p2, qs);
      expect(r.status, qs).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'invalid', reason: 'cursor' });
    }
    expect((await browse(x.Q, x.p1, `cursor=${c}`)).status).toBe(400);
    expect(decodeCursor(cur)).toMatchObject({ v: 1, s: 'new' });
  });
  it('plans each sort and cursor page on its own index with no sort step', async () => {
    const x = await world();
    named(x);
    seedMany(x, 60);
    const log: { sql: string; binds: unknown[] }[] = [];
    const real = f.env.DB;
    f.env.DB = {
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
      for (const sort of ['new', 'easy', 'hard']) {
        const first = await pageOf(x.Q, x.p2, `sort=${sort}`);
        await pageOf(x.Q, x.p2, `sort=${sort}&cursor=${encodeURIComponent(first.nextCursor!)}`);
      }
    } finally {
      f.env.DB = real;
    }
    const lists = log.filter((l) => l.sql.includes('FROM spray_problems') && l.sql.includes('ORDER BY') && l.sql.includes('LIMIT'));
    expect(lists).toHaveLength(6);
    const expected = ['new', 'new', 'easy', 'easy', 'hard', 'hard'];
    lists.forEach((l, i) => {
      const rows = f.db.prepare(`EXPLAIN QUERY PLAN ${l.sql}`).all(...(l.binds as [])) as { parent: number; detail: string }[];
      const plan = rows.map((r) => `${r.parent}: ${r.detail}`).join('\n');
      expect(plan, `${expected[i]} ${i}\n${plan}`).toContain(`spray_problems_browse_${expected[i]}`);
      // Only the statement's own sort counts: the blocks UNION sorts inside its subquery.
      expect(rows.filter((r) => r.parent === 0).map((r) => r.detail), plan).not.toContain('USE TEMP B-TREE FOR ORDER BY');
    });
  });
});

describe('filters', () => {
  it('filters by grade range and V?', async () => {
    const x = await world();
    const n = named(x);
    const ids = async (qs: string) => new Set(await idsIn(x.Q, x.p2, qs));
    expect(await ids('gmin=5&gmax=5')).toEqual(new Set([n.b, n.d]));
    expect(await ids('gmin=5&gmax=5&vq=1')).toEqual(new Set([n.b, n.d, n.c]));
    expect(await ids('gmin=5')).toEqual(new Set([n.b, n.d, n.mh]));
    expect((await ids('vq=0')).has(n.c)).toBe(false);
    expect((await ids('')).has(n.c)).toBe(true);
    const bad = await browse(x.Q, x.p2, 'gmin=6&gmax=2');
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: 'invalid', reason: 'grade' });
  });
  it('filters by foot rule and gym preset', async () => {
    const x = await world();
    const n = named(x);
    const ids = async (qs: string) => new Set(await idsIn(x.Q, x.p2, qs));
    expect(await ids('foot=none')).toEqual(new Set([n.c]));
    const marked = await ids('foot=marked');
    expect(marked.has(n.a)).toBe(true);
    expect(marked.has(n.b)).toBe(false);
    const add = await f.call('POST', `/api/spray/walls/${x.w}/foot-rules`, { label: 'Red feet' }, x.S.cookie);
    expect(add.status).toBe(201);
    const pid = ((await add.json()) as { id: string }).id;
    const other = seed({ photo: x.p2, wall: x.w, setter: x.P.id, name: 'Lower case', foot: 'custom', footText: 'red feet', at: T0 + 10_000 });
    expect(await ids(`foot=p:${pid}`)).toEqual(new Set([n.b, other]));
    expect((await f.call('DELETE', `/api/spray/foot-rules/${pid}`, undefined, x.S.cookie)).status).toBe(204);
    const gone = await pageOf(x.Q, x.p2, `foot=p:${pid}`);
    expect(gone).toMatchObject({ items: [], total: 0, nextCursor: null });
    expect(((await (await req(x.Q, `/api/spray/problems/${n.b}`)).json()) as { footRule: { text: string } }).footRule.text).toBe('Red feet');
    const mAdd = await f.call('POST', `/api/spray/walls/${x.mw}/foot-rules`, { label: 'Red feet' }, x.M.cookie);
    const mid = ((await mAdd.json()) as { id: string }).id;
    expect((await pageOf(x.Q, x.p2, `foot=p:${mid}`)).items).toEqual([]);
  });
  it('filters by tag, any-of', async () => {
    const x = await world();
    const n = named(x);
    const other = seed({ photo: x.p2, wall: x.w, setter: x.P.id, name: 'Jugs', tags: ['holds-jug'], at: T0 + 10_000 });
    expect(await idsIn(x.Q, x.p2, 'tag=holds-crimp')).toEqual([n.a]);
    expect(new Set(await idsIn(x.Q, x.p2, 'tag=holds-crimp&tag=holds-jug'))).toEqual(new Set([n.a, other]));
  });
  it('searches by name without wildcards', async () => {
    const x = await world();
    const n = named(x);
    const ids = async (q: string) => new Set(await idsIn(x.Q, x.p2, `q=${encodeURIComponent(q)}`));
    expect(await ids('crim')).toEqual(new Set([n.a, n.d]));
    expect(await ids('CRIM')).toEqual(new Set([n.a, n.d]));
    expect(await ids('50%')).toEqual(new Set([n.b]));
    expect(await ids('_')).toEqual(new Set([n.c]));
    expect((await browse(x.Q, x.p2, `q=${encodeURIComponent('あ'.repeat(40))}`)).status).toBe(200);
    const bad = await browse(x.Q, x.p2, `q=${'x'.repeat(41)}`);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ reason: 'search' });
  });
  it('folds ASCII only, on both sides', async () => {
    const x = await world();
    named(x);
    const a = seed({ photo: x.p2, wall: x.w, setter: x.P.id, name: 'Élan', at: T0 + 10_000 });
    const b = seed({ photo: x.p2, wall: x.w, setter: x.P.id, name: 'Ñandú', at: T0 + 11_000 });
    const ids = async (q: string) => new Set(await idsIn(x.Q, x.p2, `q=${encodeURIComponent(q)}`));
    expect(await ids('Élan')).toEqual(new Set([a]));
    expect(await ids('Ñandú')).toEqual(new Set([b]));
    expect(await ids('élan')).toEqual(new Set());
    expect(await ids('ÉLAN')).toEqual(new Set([a]));
    expect((await ids('elan')).has(a)).toBe(false);
    seed({ photo: x.p2, wall: x.w, setter: x.P.id, name: 'Elan', at: T0 + 12_000 });
    expect((await ids('elan')).size).toBe(1);
  });
  it('filters by setter and gives a hidden or missing setter the empty page', async () => {
    const x = await world();
    const n = named(x);
    expect(new Set(await idsIn(x.Q, x.p2, `setter=${x.P.id}`))).toEqual(new Set([n.a, n.b, n.c, n.d, n.mh]));
    const nobody = await (await browse(x.Q, x.p2, `setter=${uuid()}`)).text();
    expect(JSON.parse(nobody)).toEqual({ items: [], nextCursor: null, total: 0 });
    f.db.prepare('update players set show_name = 0 where id = ?').run(x.P.id);
    expect(await (await browse(x.Q, x.p2, `setter=${x.P.id}`)).text()).toBe(nobody);
    f.db.prepare('update players set show_name = 1, deleted_at = 5 where id = ?').run(x.P.id);
    expect(await (await browse(x.Q, x.p2, `setter=${x.P.id}`)).text()).toBe(nobody);
    f.db.prepare('update players set deleted_at = null where id = ?').run(x.P.id);
    expect((await f.call('POST', '/api/blocks', { userId: x.Q.id }, x.P.cookie)).status).toBeLessThan(300);
    expect(await (await browse(x.P, x.p2, `setter=${x.Q.id}`)).text()).toBe(nobody);
  });
  it('Yours lists the caller\'s own, drafts and hidden included, newest change first', async () => {
    const x = await world();
    const n = named(x);
    const mine = (await pageOf(x.P, x.p2, 'mine=1')).items;
    expect(mine.map((i) => i.id)).toEqual([n.dr, n.mh, n.hp, n.d, n.c, n.b, n.a]);
    expect(mine.every((i) => i.own)).toBe(true);
    expect(new Set(await idsIn(x.P, x.p2, 'mine=1&gmin=5&gmax=5'))).toEqual(new Set([n.b, n.d]));
    const walked = await walk(x.P, x.p2, 'mine=1');
    expect(walked).toHaveLength(1);
  });
  it('pages Yours with a cursor', async () => {
    const x = await world();
    for (let i = 0; i < 30; i++) seed({ photo: x.p2, wall: x.w, setter: x.P.id, name: `Mine ${i}`, at: T0 + i * 1000, updated: T0 + (i % 5) * 1000 });
    const pages = await walk(x.P, x.p2, 'mine=1');
    expect(pages).toHaveLength(2);
    const all = pages.flatMap((p) => p.items);
    expect(new Set(all.map((i) => i.id)).size).toBe(30);
    expect(all.map((i) => i.updatedAt)).toEqual([...all.map((i) => i.updatedAt)].sort((a, b) => b - a));
  });
});

describe('cards', () => {
  it('carries the live holds and counts the ones taken off', async () => {
    const x = await world();
    const n = named(x);
    const card = async () => (await pageOf(x.Q, x.p2, 'q=crimp line')).items[0]!;
    const c0 = await card();
    expect(c0.gone).toBe(0);
    expect(decodeCardHolds(c0.holds)).toHaveLength(10);
    expect(decodeCardHolds(c0.holds).filter((h) => h.r === 'start')).toHaveLength(2);
    expect(decodeCardHolds(c0.holds).find((h) => h.h === x.H[8])?.r).toBe('finish');
    const remaining = x.H.slice(0, 20).filter((h) => h !== x.H[9]);
    await putHolds(x.S, x.p2, 1, remaining.map((id, i) => ring(i, id)));
    const c1 = await card();
    expect(decodeCardHolds(c1.holds)).toHaveLength(9);
    expect(c1.gone).toBe(1);
    await putHolds(x.S, x.p2, 2, x.H.map((id, i) => ring(i, id)));
    // Undo: a new save puts the hold back.
    const row = f.db.prepare('select removed_at from spray_holds where id = ?').get(x.H[9]!) as { removed_at: number | null };
    expect(row.removed_at).toBeNull();
    expect(decodeCardHolds((await card()).holds)).toHaveLength(10);
    expect((await card()).gone).toBe(0);
    expect(n.a).toBeTruthy();
  });
  it('names the setter as the problem page does', async () => {
    const x = await world();
    const n = named(x);
    const setter = async (p: P, id = n.a) => (await pageOf(p, x.p2, 'q=crimp line')).items.find((i) => i.id === id)!.setter;
    expect(await setter(x.Q)).toEqual({ userId: x.P.id, name: 'Pat' });
    expect(await setter(x.P)).toEqual({ userId: x.P.id, name: 'Pat' });
    f.db.prepare('update players set show_name = 0 where id = ?').run(x.P.id);
    expect(await setter(x.Q)).toEqual({ userId: null, name: 'A climber' });
    expect(await setter(x.P)).toEqual({ userId: x.P.id, name: 'Pat' });
    f.db.prepare('update players set show_name = 1, deleted_at = 5 where id = ?').run(x.P.id);
    expect(await setter(x.Q)).toBeNull();
  });
  it('marks own cards only and sends no description or outlines', async () => {
    const x = await world();
    named(x);
    const q = await (await browse(x.Q, x.p2)).text();
    const items = JSON.parse(q).items as Record<string, unknown>[];
    expect(items.filter((i) => i.own === true).map((i) => i.name)).toEqual(['Quin special']);
    for (const i of items) expect(Object.keys(i)).not.toEqual(expect.arrayContaining(['description']));
    expect(q).not.toContain('points');
    expect(q).not.toContain('description');
  });
  it('leaks no email or staff id, and the same bodies with the game off', async () => {
    const x = await world();
    named(x);
    const bodies: string[] = [];
    const keys = (v: unknown): string[] => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]) : []);
    for (const p of [x.P, x.Q, x.S, x.M]) bodies.push(await (await browse(p, x.p2)).text(), await (await browse(p, x.p2, 'mine=1')).text());
    const staffIds = (f.db.prepare('select id from setter_staff').all() as { id: string }[]).map((r) => r.id);
    for (const b of bodies) {
      expect(b).not.toMatch(/@/);
      for (const id of staffIds) expect(b).not.toContain(id);
      // Field names only: the body's random ids can spell "xp" by chance.
      for (const k of keys(JSON.parse(b))) expect(k).not.toMatch(/^(xp|level|division|territory|crown|scout|bounty)/i);
    }
    f.env.GAME_OFF_GYMS = '*';
    const off = await (await browse(x.Q, x.p2)).text();
    f.env.GAME_OFF_GYMS = '';
    expect(await (await browse(x.Q, x.p2)).text()).toBe(off);
  });
  it('builds and parses 24 cards of 60 holds under 2 ms', () => {
    const holds = Array.from({ length: 60 }, (_, i) => `${'shft'[i % 4]}${uuid()}`).join(',');
    const rows = Array.from({ length: 24 }, (_, i) => ({
      id: uuid(), name: `Problem ${i}`, grade: i % 12, foot_rule: 'marked', foot_rule_text: null, tags: '["holds-crimp"]', status: 'published' as const, hidden: 0,
      setter_id: `s${i}`, published_at: T0 + i, updated_at: T0 + i, setter_gone: 0, holds, gone: 0, sends: 0, likes: 0, sent: 0, liked: 0, benchmark: 0, activity_key: T0 + i,
    }));
    const names = new Map(rows.map((r) => [r.setter_id, 'Name']));
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const t = performance.now();
      const pg = buildPage(rows, { id: 'me', name: 'Me' }, names, { s: 'new', f: 'abcd1234' }, null);
      times.push(performance.now() - t);
      expect(pg.items).toHaveLength(24);
    }
    times.sort((a, b) => a - b);
    console.info('browse build+parse median ms', times[10]!.toFixed(3));
    expect(times[10]!).toBeLessThan(2);
  });
});

describe('statements and reads', () => {
  const counted = async <T>(run: () => Promise<T>) => {
    const real = f.env.DB;
    let n = 0;
    f.env.DB = { ...real, prepare: (sql: string) => (n++, real.prepare(sql)), batch: real.batch.bind(real) } as unknown as D1Database;
    try {
      return { out: await run(), n };
    } finally {
      f.env.DB = real;
    }
  };
  it('stays inside the statement budget', async () => {
    const x = await world();
    named(x);
    // 24 problems by 24 setters, all visible to Q.
    for (let i = 0; i < 24; i++) {
      const id = uuid();
      f.db.prepare('insert into players (id, display_name) values (?, ?)').run(id, `Setter ${i}`);
      seed({ photo: x.p2, wall: x.w, setter: id, name: `By ${i}`, at: T0 + 100_000 + i });
    }
    const first = await counted(() => browse(x.Q, x.p2, `setter=${x.P.id}`));
    expect(first.n).toBeLessThanOrEqual(15);
    const many = await counted(async () => pageOf(x.Q, x.p2));
    const cursor = many.out.nextCursor!;
    const next = await counted(() => browse(x.Q, x.p2, `cursor=${encodeURIComponent(cursor)}`));
    expect(next.n).toBeLessThanOrEqual(12);
    // One names lookup for all 24 setters: the count does not grow with the setters on the page.
    const few = await counted(() => browse(x.Q, x.p2, `setter=${x.P.id}`));
    expect(many.n).toBeLessThanOrEqual(few.n + 3);
    console.info('browse statements', JSON.stringify({ firstWithSetter: first.n, firstPage24Setters: many.n, cursorPage: next.n, rowsRead: 'not exposed' }));
  });
  it('browse key is the one the cursor binds', async () => {
    const x = await world();
    seedMany(x, 40);
    const pg = await pageOf(x.Q, x.p2, 'sort=easy');
    const c = decodeCursor(pg.nextCursor!)!;
    expect(c.s).toBe('easy');
    expect(c.f).toMatch(/^[0-9a-f]{8}$/);
    expect(browseKey(x.p2, { view: 'all', sort: 'easy', gmin: null, gmax: null, vq: true, foot: null, tags: [], setter: null, q: null, sent: null, liked: false, hold: null, bench: false, saved: false, inList: null })).toContain(x.p2);
  });
});

describe('S5 additions: counts, ticks, sent and liked filters, recent activity', () => {
  const logAs = (user: string, problem: string, over: { result?: string; voided?: boolean; at?: number } = {}) =>
    f.db
      .prepare(
        `insert into spray_logs (id, client_id, user_id, problem_id, wall_id, gym_id, result, tries, day, at, logged_at, updated_at, voided_at)
         values (?, ?, ?, ?, (select wall_id from spray_problems where id = ?), 'sst', ?, null, '2026-12-01', ?, ?, ?, ?)`,
      )
      .run(uuid(), uuid(), user, problem, problem, over.result ?? 'send', over.at ?? T0, over.at ?? T0, over.at ?? T0, over.voided ? T0 : null);
  const likeBy = (user: string, problem: string) => f.db.prepare('insert into spray_likes (user_id, problem_id, created_at) values (?, ?, 1)').run(user, problem);
  const card = async (p: P, photo: string, q: string, id: string) => (await pageOf(p, photo, q)).items.find((i) => i.id === id)!;

  it('cards carry distinct senders, likes, the viewer’s tick and like', async () => {
    const x = await world();
    const n = named(x);
    logAs(x.Q.id, n.a, { result: 'flash' });
    logAs(x.Q.id, n.a);
    logAs(x.P.id, n.a);
    logAs(x.M.id, n.a, { result: 'attempt' });
    logAs(x.S.id, n.a, { voided: true });
    likeBy(x.Q.id, n.a);
    likeBy(x.P.id, n.a);
    const q = await card(x.Q, x.p2, 'q=crimp line', n.a);
    expect(q).toMatchObject({ sends: 2, likes: 2, sent: true, liked: true });
    const s = await card(x.S, x.p2, 'q=crimp line', n.a);
    expect(s).toMatchObject({ sends: 2, likes: 2, sent: false, liked: false });
    const m = await card(x.M, x.p2, 'q=crimp line', n.a);
    expect(m.sent).toBe(false);
    expect(await card(x.Q, x.p2, 'q=slab', n.b)).toMatchObject({ sends: 0, likes: 0, sent: false, liked: false });
  });
  it('sent=1 and sent=0 split the list for the viewer; liked=1 keeps liked ones', async () => {
    const x = await world();
    const n = named(x);
    logAs(x.Q.id, n.a);
    logAs(x.Q.id, n.b, { result: 'attempt' });
    logAs(x.P.id, n.c);
    likeBy(x.Q.id, n.d);
    likeBy(x.Q.id, n.a);
    expect(names(await pageOf(x.Q, x.p2, 'sent=1'))).toEqual(['Crimp line']);
    const unsent = await pageOf(x.Q, x.p2, 'sent=0');
    expect(names(unsent)).not.toContain('Crimp line');
    expect(unsent.total).toBe((await pageOf(x.Q, x.p2)).total! - 1);
    expect(names(await pageOf(x.Q, x.p2, 'liked=1')).sort()).toEqual(['Crimp line', 'Crimpy again']);
    expect(names(await pageOf(x.Q, x.p2, 'liked=1&sent=1'))).toEqual(['Crimp line']);
    expect(names(await pageOf(x.Q, x.p2, 'liked=1&sent=0'))).toEqual(['Crimpy again']);
    expect(await (await browse(x.Q, x.p2, 'sent=maybe')).json()).toMatchObject({ error: 'invalid' });
  });
  it('a send that is undone no longer ticks or filters', async () => {
    const x = await world();
    const n = named(x);
    logAs(x.Q.id, n.a, { voided: true });
    expect((await card(x.Q, x.p2, 'q=crimp line', n.a)).sent).toBe(false);
    expect(names(await pageOf(x.Q, x.p2, 'sent=1'))).toEqual([]);
  });
  it('a cursor made under one sent or liked filter is refused under another', async () => {
    const x = await world();
    seedMany(x, 40);
    const all = (await pageOf(x.Q, x.p2, 'sent=0')).nextCursor!;
    for (const qs of ['sent=1', 'liked=1', '']) expect((await browse(x.Q, x.p2, `${qs}&cursor=${encodeURIComponent(all)}`)).status, qs).toBe(400);
    expect((await browse(x.Q, x.p2, `sent=0&cursor=${encodeURIComponent(all)}`)).status).toBe(200);
  });
  it('sort=activity: newest log or comment first, a never-touched problem at its publish time, no repeats across pages', async () => {
    const x = await world();
    const ids = seedMany(x, 60);
    // Untouched ones sort by published_at; touched ones by activity_at, with ties broken by id.
    ids.forEach((id, i) => i % 7 === 0 && f.db.prepare('update spray_problems set activity_at = ? where id = ?').run(T0 + 90_000 + (i % 3) * 1000, id));
    const pages = await walk(x.Q, x.p2, 'sort=activity');
    const seen = pages.flatMap((pg) => pg.items.map((i) => i.id));
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toHaveLength(60);
    const key = (id: string) => (f.db.prepare('select ifnull(activity_at, published_at) as k, id from spray_problems where id = ?').get(id) as { k: number; id: string });
    const keys = seen.map(key);
    const sorted = [...keys].sort((a, b) => b.k - a.k || (a.id < b.id ? 1 : -1));
    expect(keys).toEqual(sorted);
    expect(decodeCursor(pages[0]!.nextCursor!)).toMatchObject({ s: 'activity', k: [expect.any(Number)] });
    expect((decodeCursor(pages[0]!.nextCursor!)!.k).length).toBe(1);
    // Same photo, same filter, another sort: the cursor is refused.
    expect((await browse(x.Q, x.p2, `sort=new&cursor=${encodeURIComponent(pages[0]!.nextCursor!)}`)).status).toBe(400);
  });
  it('plans the activity sort, first page and cursor page, on its own index with no sort step', async () => {
    const x = await world();
    named(x);
    seedMany(x, 60);
    const log: { sql: string; binds: unknown[] }[] = [];
    const real = f.env.DB;
    f.env.DB = {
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
      const first = await pageOf(x.Q, x.p2, 'sort=activity');
      await pageOf(x.Q, x.p2, `sort=activity&cursor=${encodeURIComponent(first.nextCursor!)}`);
    } finally {
      f.env.DB = real;
    }
    const lists = log.filter((l) => l.sql.includes('FROM spray_problems') && l.sql.includes('ORDER BY') && l.sql.includes('LIMIT'));
    expect(lists).toHaveLength(2);
    for (const l of lists) {
      const rows = f.db.prepare(`EXPLAIN QUERY PLAN ${l.sql}`).all(...(l.binds as [])) as { parent: number; detail: string }[];
      const plan = rows.map((r) => `${r.parent}: ${r.detail}`).join('\n');
      expect(plan, plan).toContain('spray_problems_browse_activity');
      expect(rows.filter((r) => r.parent === 0).map((r) => r.detail), plan).not.toContain('USE TEMP B-TREE FOR ORDER BY');
    }
  });
  it('the statement budget holds with the new columns', async () => {
    const x = await world();
    named(x);
    seedMany(x, 30);
    const counted = async <T>(run: () => Promise<T>) => {
      const real = f.env.DB;
      let n = 0;
      f.env.DB = { ...real, prepare: (sql: string) => (n++, real.prepare(sql)), batch: real.batch.bind(real) } as unknown as D1Database;
      try {
        return { out: await run(), n };
      } finally {
        f.env.DB = real;
      }
    };
    const a = await counted(() => browse(x.Q, x.p2, 'sort=activity&sent=0&liked=1'));
    const b = await counted(() => browse(x.Q, x.p2));
    expect(a.n).toBeLessThanOrEqual(15);
    expect(b.n).toBeLessThanOrEqual(15);
  });
});

describe('the hold filter (S6)', () => {
  const use = (x: World) => {
    const [h0, h1, h2, h3] = [x.H[10]!, x.H[11]!, x.H[12]!, x.H[13]!];
    const base = { photo: x.p2, wall: x.w };
    const u1 = seed({ ...base, setter: x.P.id, name: 'Uses ten', at: T0 + 1000, holds: [[h0, 'start'], [h1, 'finish']] });
    const u2 = seed({ ...base, setter: x.Q.id, name: 'Also ten', at: T0 + 2000, holds: [[h0, 'start'], [h2, 'finish']] });
    const u3 = seed({ ...base, setter: x.P.id, name: 'Not ten', at: T0 + 3000, holds: [[h2, 'start'], [h3, 'finish']] });
    const hp = seed({ ...base, setter: x.P.id, name: 'Hidden ten', at: T0 + 4000, hidden: true, holds: [[h0, 'start'], [h3, 'finish']] });
    const dr = seed({ ...base, setter: x.P.id, name: 'Draft ten', status: 'draft', at: T0 + 5000, holds: [[h0, 'start'], [h3, 'finish']] });
    return { u1, u2, u3, hp, dr, h0, h1, h2, h3 };
  };
  it('lists the published problems that use the hold, with the same visibility as the page', async () => {
    const x = await world();
    const u = use(x);
    expect(new Set(await idsIn(x.Q, x.p2, `hold=${u.h0}`))).toEqual(new Set([u.u1, u.u2]));
    expect(new Set(await idsIn(x.S, x.p2, `hold=${u.h0}`))).toEqual(new Set([u.u1, u.u2, u.hp]));
    expect((await pageOf(x.Q, x.p2, `hold=${u.h0}`)).total).toBe(2);
    expect((await pageOf(x.S, x.p2, `hold=${u.h0}`)).total).toBe(3);
    expect(new Set(await idsIn(x.P, x.p2, `hold=${u.h0}&mine=1`))).toEqual(new Set([u.u1, u.hp, u.dr]));
    expect(new Set(await idsIn(x.Q, x.p2, `hold=${u.h2}`))).toEqual(new Set([u.u2, u.u3]));
    // P blocks Q: P's problems go from Q's list, Q's own stay.
    f.db.prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(x.P.id, x.Q.id);
    expect(new Set(await idsIn(x.Q, x.p2, `hold=${u.h0}`))).toEqual(new Set([u.u2]));
    expect((await pageOf(x.Q, x.p2, `hold=${u.h0}`)).total).toBe(1);
  });
  it('gives an empty 200 for an unused hold or one from another photo, and refuses a malformed id', async () => {
    const x = await world();
    use(x);
    expect((await pageOf(x.Q, x.p2, `hold=${x.H[19]}`))).toMatchObject({ items: [], total: 0 });
    expect(await pageOf(x.Q, x.p2, `hold=${x.G[0]}`)).toMatchObject({ items: [], total: 0 });
    for (const hold of ['x', 'a%20b']) {
      const bad = await browse(x.Q, x.p2, `hold=${hold}`);
      expect(bad.status, hold).toBe(400);
      expect(await bad.json()).toMatchObject({ error: 'invalid' });
    }
  });
  it('takes a capitalised hold id as the stored one, and refuses two hold values', async () => {
    const x = await world();
    const u = use(x);
    expect(new Set(await idsIn(x.Q, x.p2, `hold=${u.h0.toUpperCase()}`))).toEqual(new Set([u.u1, u.u2]));
    const two = await browse(x.Q, x.p2, `hold=${u.h0}&hold=${u.h2}`);
    expect(two.status).toBe(400);
    expect(await two.json()).toMatchObject({ error: 'invalid' });
  });
  it('binds the cursor to the hold', async () => {
    const x = await world();
    const u = use(x);
    const ten = x.H[10]!;
    for (let i = 0; i < 30; i++) seed({ photo: x.p2, wall: x.w, setter: x.P.id, name: `More ten ${i}`, at: T0 + 50_000 + i, holds: [[ten, 'start'], [u.h3, 'finish']] });
    const first = await pageOf(x.Q, x.p2, `hold=${ten}`);
    expect(first.nextCursor).not.toBeNull();
    const r = await browse(x.Q, x.p2, `cursor=${encodeURIComponent(first.nextCursor!)}`);
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: 'invalid', reason: 'cursor' });
    const other = await browse(x.Q, x.p2, `hold=${x.H[11]}&cursor=${encodeURIComponent(first.nextCursor!)}`);
    expect(other.status).toBe(400);
    const ok = await pageOf(x.Q, x.p2, `hold=${ten}&cursor=${encodeURIComponent(first.nextCursor!)}`);
    expect(ok.items.length).toBeGreaterThan(0);
    expect(new Set((await walk(x.Q, x.p2, `hold=${ten}`)).flatMap((pg) => pg.items.map((i) => i.id))).size).toBe(32);
  });
  it('still lists a problem whose hold was taken off, which shows it as gone', async () => {
    const x = await world();
    const u = use(x);
    await putHolds(x.S, x.p2, 1, x.H.filter((h) => h !== u.h0).map((id) => ring(x.H.indexOf(id), id)));
    const page = await pageOf(x.Q, x.p2, `hold=${u.h0}`);
    expect(new Set(page.items.map((i) => i.id))).toEqual(new Set([u.u1, u.u2]));
    expect(page.items.find((i) => i.id === u.u1)).toMatchObject({ gone: 1 });
  });
  it('plans the hold filter on the problem-hold key, not a scan of the table', async () => {
    const x = await world();
    const u = use(x);
    const log: { sql: string; binds: unknown[] }[] = [];
    const real = f.env.DB;
    f.env.DB = {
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
      await pageOf(x.Q, x.p2, `hold=${u.h0}`);
    } finally {
      f.env.DB = real;
    }
    const lists = log.filter((l) => l.sql.includes('FROM spray_problems') && l.sql.includes('LIMIT') && l.sql.includes('spray_problem_holds ph WHERE ph.problem_id = k.id AND ph.hold_id'));
    expect(lists).toHaveLength(1);
    const rows = f.db.prepare(`EXPLAIN QUERY PLAN ${lists[0]!.sql}`).all(...(lists[0]!.binds as [])) as { detail: string }[];
    const plan = rows.map((r) => r.detail).join('\n');
    console.info('hold filter plan\n' + plan);
    expect(plan).not.toMatch(/SCAN (ph|spray_problem_holds)\b/);
  });
});
