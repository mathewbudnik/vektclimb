// S7: lists, benchmarks, circuits and saves (worker). The Review Focus world is in spray-lists-helpers.ts.
import { beforeEach, describe, expect, it } from 'vitest';
import { migratedDb } from './d1';
import { addItem, benchmark, deleteProblem, getList, itemIds, listsWorld, mkList, raw, removeItem, reorder, save, seedItems, seedList, wallLists, type LWorld } from './spray-lists-helpers';
import { photoUp, publishPhoto, block } from './spray-reset-helpers';
import { SPRAY_LIMITS } from '@vekt/shared';
import { purgeDeleted } from '../src/purge';
import { trustReporter } from './sets-fixture';
import { BENCHMARK_SQL } from '../src/spray/photoSql';
import { call, count, db, h, ownerPlayer, rowsOf, seedActs, seedLogs, seedProblem, setup, uuid, DAY } from './spray-social-helpers';


describe('migration 0078', () => {
  const list = (db: ReturnType<typeof migratedDb>, id: string, kind: string, wall: string, deletedAt: number | null = null) =>
    db
      .prepare(
        `insert into spray_lists (id, gym_id, wall_id, kind, owner_id, created_by_staff, name, created_at, updated_at, deleted_at)
         values (?, 'g', ?, ?, null, null, 'n', 1, 1, ?)`,
      )
      .run(id, wall, kind, deletedAt);
  it('allows one live benchmarks list per wall, and another after a soft delete', () => {
    const db = migratedDb();
    list(db, 'b1', 'benchmarks', 'w1');
    expect(() => list(db, 'b2', 'benchmarks', 'w1')).toThrow(/UNIQUE/i);
    list(db, 'b3', 'benchmarks', 'w2');
    list(db, 'o1', 'official', 'w1');
    list(db, 'o2', 'official', 'w1');
    db.prepare('update spray_lists set deleted_at = 5 where id = ?').run('b1');
    list(db, 'b4', 'benchmarks', 'w1');
    expect(() => list(db, 'b5', 'benchmarks', 'w1')).toThrow(/UNIQUE/i);
    list(db, 'b6', 'benchmarks', 'w1', 7);
  });
  it('refuses a public flag other than 0 or 1 and keeps one row per list and problem', () => {
    const db = migratedDb();
    expect(() => db.prepare(`insert into spray_lists (id, gym_id, wall_id, kind, name, is_public, created_at, updated_at) values ('x','g','w','personal','n',2,1,1)`).run()).toThrow();
    db.prepare('insert into spray_list_items (list_id, problem_id, position, added_at) values (?, ?, 1, 1)').run('l', 'p');
    expect(() => db.prepare('insert into spray_list_items (list_id, problem_id, position, added_at) values (?, ?, 2, 1)').run('l', 'p')).toThrow(/UNIQUE/i);
    db.prepare('insert into spray_bookmarks (user_id, problem_id, created_at) values (?, ?, 1)').run('u', 'p');
    expect(() => db.prepare('insert into spray_bookmarks (user_id, problem_id, created_at) values (?, ?, 2)').run('u', 'p')).toThrow(/UNIQUE/i);
  });
});

const SLUR = 'you f a g g o t';
let W: LWorld;
beforeEach(async () => {
  setup();
  W = await listsWorld();
});
const actCount = (kind: string) => count('spray_acts', `where kind = '${kind}'`);
const benchList = (wall: string) => rowsOf("select id, name, kind from spray_lists where wall_id = ? and kind = 'benchmarks' and deleted_at is null", wall);

describe('Review focus 2: benchmarks', () => {
  it('S marks a problem: the wall gets one Benchmarks list holding it, a second PUT writes no act, and b goes second', async () => {
    const r = await benchmark(W.S, W.a);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ benchmark: true });
    expect(benchList(W.w)).toHaveLength(1);
    expect(benchList(W.w)[0]).toMatchObject({ name: 'Benchmarks', kind: 'benchmarks' });
    const acts = actCount('list_item');
    expect(acts).toBe(1);
    expect(await (await benchmark(W.S, W.a)).json()).toEqual({ benchmark: true });
    expect(actCount('list_item')).toBe(acts);
    expect((await benchmark(W.S, W.b)).status).toBe(200);
    expect(benchList(W.w)).toHaveLength(1);
    const id = benchList(W.w)[0]!.id as string;
    expect(itemIds(id)).toEqual([W.a, W.b]);
    expect(rowsOf('select position from spray_list_items where list_id = ? and problem_id = ?', id, W.b)[0]!.position).toBe(2);
    // The list row names the staff row, never a player id.
    expect(rowsOf('select owner_id, gym_id from spray_lists where id = ?', id)[0]).toEqual({ owner_id: null, gym_id: 'sst' });
  });
  it('shows first on the wall for a climber, counted by what they can see, and Q sent a', async () => {
    await benchmark(W.S, W.a);
    await benchmark(W.S, W.b);
    const r = await wallLists(W.Q, W.w);
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.canEdit).toBe(false);
    expect(body.gym[0]).toMatchObject({ kind: 'benchmarks', name: 'Benchmarks', count: 1, sent: 1, pastCount: 0 });
    const staffView = (await (await wallLists(W.S, W.w)).json()).gym[0];
    expect(staffView).toMatchObject({ count: 2, sent: 0 });
  });
  it('stays first when a gym list with an earlier position was made before it; Q own list is in mine, never in gym', async () => {
    const warm = seedList({ wall: W.w, kind: 'official', name: 'Warm-ups', position: 0 });
    seedItems(warm, [W.a, W.c]);
    await benchmark(W.S, W.a);
    const q = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Project list' });
    const body = await (await wallLists(W.Q, W.w)).json();
    expect(body.gym.map((l: { name: string }) => l.name)).toEqual(['Benchmarks', 'Warm-ups']);
    expect(body.mine.map((l: { id: string }) => l.id)).toEqual([q]);
    expect(body.gym.every((l: { id: string }) => l.id !== q)).toBe(true);
  });
  it('is staff only: Q and M get 404, and S on z makes the other wall own list', async () => {
    await benchmark(W.S, W.a);
    await benchmark(W.S, W.b);
    expect((await benchmark(W.Q, W.a)).status).toBe(404);
    expect((await benchmark(W.M, W.a)).status).toBe(404);
    expect((await benchmark(W.Q, W.a, false)).status).toBe(404);
    expect((await benchmark(W.S, W.z)).status).toBe(200);
    expect(benchList(W.v)).toHaveLength(1);
    expect(itemIds(benchList(W.w)[0]!.id as string)).toHaveLength(2);
    expect(itemIds(benchList(W.v)[0]!.id as string)).toEqual([W.z]);
  });
  it('answers staff 409 for a hidden problem, and 404 for a draft, held, unknown or deleted one', async () => {
    const r = await benchmark(W.S, W.hp);
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe('problem_hidden');
    expect((await benchmark(W.S, W.dr)).status).toBe(404);
    expect((await benchmark(W.S, uuid())).status).toBe(404);
    // A held problem is invisible to staff who didn't set it: the same 404 as an unknown one.
    db().prepare("insert into moderation_holds (target_type, target_id, held_at) values ('spray_problem', ?, 1)").run(W.c);
    expect((await benchmark(W.S, W.c)).status).toBe(404);
    deleteProblem(W.del);
    expect((await benchmark(W.S, W.del)).status).toBe(404);
    expect(benchList(W.w)).toHaveLength(0);
  });
  it('removing it is idempotent and writes an act only when a row went', async () => {
    await benchmark(W.S, W.a);
    const acts = actCount('list_item');
    expect(await (await benchmark(W.S, W.a, false)).json()).toEqual({ benchmark: false });
    expect(actCount('list_item')).toBe(acts + 1);
    expect(await (await benchmark(W.S, W.a, false)).json()).toEqual({ benchmark: false });
    expect(actCount('list_item')).toBe(acts + 1);
  });
  it('deleting the benchmark list removes the mark everywhere, and the next PUT makes a new list', async () => {
    await benchmark(W.S, W.a);
    const first = benchList(W.w)[0]!.id as string;
    expect((await call('DELETE', `/api/spray/lists/${first}`, W.S)).status).toBe(204);
    expect(benchList(W.w)).toHaveLength(0);
    const body = await (await wallLists(W.S, W.w)).json();
    expect(body.gym.some((l: { kind: string }) => l.kind === 'benchmarks')).toBe(false);
    expect((await benchmark(W.S, W.a)).status).toBe(200);
    expect(benchList(W.w)).toHaveLength(1);
    expect(benchList(W.w)[0]!.id).not.toBe(first);
  });
  it('two parallel PUTs on a wall with no list leave exactly one live list holding both', async () => {
    const res = await Promise.all([benchmark(W.S, W.a), benchmark(W.S, W.c)]);
    expect(res.map((r) => r.status)).toEqual([200, 200]);
    expect(benchList(W.w)).toHaveLength(1);
    expect(itemIds(benchList(W.w)[0]!.id as string).sort()).toEqual([W.a, W.c].sort());
  });
  it('the benchmark mark refuses a staff member whose player account is suspended', async () => {
    db().prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 1e9, W.S.id);
    const r = await benchmark(W.S, W.a);
    expect(r.status).toBe(403);
    expect((await r.json()).error).toBe('suspended');
  });
  it('the first mark on a wall with 20 live gym lists gives 409 lists_full and adds nothing', async () => {
    for (let i = 0; i < 20; i++) seedList({ wall: W.w, kind: 'official', name: `L${i}`, position: i });
    const r = await benchmark(W.S, W.a);
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'lists_full', max: 20 });
    expect(benchList(W.w)).toHaveLength(0);
    expect(actCount('list_item')).toBe(0);
  });
  it('after a reset the list is still first, with past counts per viewer, and the page marks them not current', async () => {
    await benchmark(W.S, W.a);
    await benchmark(W.S, W.b);
    const p3 = await photoUp(W.S, W.w);
    await publishPhoto(W.S, W.w, p3);
    const s = (await (await wallLists(W.S, W.w)).json()).gym[0];
    const q = (await (await wallLists(W.Q, W.w)).json()).gym[0];
    expect(s).toMatchObject({ kind: 'benchmarks', count: 2, pastCount: 2 });
    expect(q).toMatchObject({ kind: 'benchmarks', count: 1, pastCount: 1 });
    const page = await (await getList(W.S, s.id)).json();
    expect(page.items.map((i: { id: string; current: boolean }) => [i.id, i.current])).toEqual([[W.a, false], [W.b, false]]);
  });
});

describe('Review focus 3: what a viewer sees in a list', () => {
  let blue: string;
  beforeEach(() => {
    blue = seedList({ wall: W.w, kind: 'circuit', name: 'Blue', color: 'blue' });
    seedItems(blue, [W.a, W.b, W.c, W.hp, W.o1, W.del]);
    deleteProblem(W.del);
  });
  it('Q sees a, c and o1 (o1 on the old photo), counts 3 with 1 sent, never the blocked, hidden or deleted ones', async () => {
    const page = await (await getList(W.Q, blue)).json();
    expect(page.items.map((i: { id: string }) => i.id)).toEqual([W.a, W.c, W.o1]);
    expect(page).toMatchObject({ kind: 'circuit', name: 'Blue', color: 'blue', count: 3, sent: 1, own: false, canEdit: false, owner: null, wall: { id: W.w, name: 'Steep', angleDeg: 40 } });
    expect(page.items.map((i: { current: boolean }) => i.current)).toEqual([true, true, false]);
    expect(page.items[0]).toMatchObject({ sent: true, benchmark: false, hidden: false });
    // c: Q's only send is voided.
    expect(page.items[1]).toMatchObject({ sent: false });
  });
  it('S sees a, b, c, hp (marked hidden) and o1, with count 5', async () => {
    const page = await (await getList(W.S, blue)).json();
    expect(page.items.map((i: { id: string }) => i.id)).toEqual([W.a, W.b, W.c, W.hp, W.o1]);
    expect(page.items.find((i: { id: string }) => i.id === W.hp).hidden).toBe(true);
    expect(page).toMatchObject({ count: 5, canEdit: true });
  });
  it('a problem Q reports leaves Q page and count', async () => {
    expect((await call('POST', '/api/reports', W.Q, { targetType: 'spray_problem', targetId: W.a, reason: 'spam' })).status).toBeLessThan(300);
    const page = await (await getList(W.Q, blue)).json();
    expect(page.items.map((i: { id: string }) => i.id)).toEqual([W.c, W.o1]);
    expect(page.count).toBe(2);
  });
  it('the raw bodies hold no email, no staff id and no created_by_staff', async () => {
    const staffRow = rowsOf('select id, email from setter_staff limit 1')[0] as { id: string; email: string };
    for (const who of [W.Q, W.S]) {
      for (const res of [await getList(who, blue), await wallLists(who, W.w)]) {
        const text = await res.text();
        expect(text).not.toContain(staffRow.email);
        expect(text).not.toContain(staffRow.id);
        expect(text).not.toMatch(/created_by_staff|createdByStaff|@/);
      }
    }
  });
  it('a gym list with no problem a climber can see is not listed for them, but staff see it empty', async () => {
    const empty = seedList({ wall: W.w, kind: 'official', name: 'Nothing yet' });
    const onlyB = seedList({ wall: W.w, kind: 'official', name: 'Only Bravo' });
    seedItems(onlyB, [W.b]);
    const q = (await (await wallLists(W.Q, W.w)).json()).gym.map((l: { id: string }) => l.id);
    expect(q).toEqual([blue]);
    const s = (await (await wallLists(W.S, W.w)).json()).gym.map((l: { id: string }) => l.id).sort();
    expect(s).toEqual([blue, empty, onlyB].sort());
  });
  it('a gym list opens for anyone who can see the wall, and each list summary carries its circuit colour', async () => {
    const body = await (await wallLists(W.R, W.w)).json();
    expect(body.gym[0]).toMatchObject({ id: blue, kind: 'circuit', color: 'blue', public: false });
    expect((await getList(W.P, blue)).status).toBe(200);
    expect((await getList(W.M, blue)).status).toBe(200);
  });
  it('a list holding 200 rows, one of them deleted, takes another problem: deleted ones do not count toward the cap', async () => {
    const L = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Big' });
    const ids = Array.from({ length: 199 }, (_, i) => seedProblem({ setter: W.P.id, photo: W.p2, wall: W.w, name: `B${i}` }));
    seedItems(L, [...ids, W.del]);
    const r = await addItem(W.Q, L, W.a);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ added: true, count: 200 });
    const full = await addItem(W.Q, L, W.c);
    expect(full.status).toBe(409);
    expect(await full.json()).toMatchObject({ error: 'list_full', max: 200 });
    const again = await addItem(W.Q, L, W.a);
    expect(await again.json()).toEqual({ added: false, count: 200 });
  });
});

describe('Review focus 4: private lists and the one 404', () => {
  let L: string;
  beforeEach(() => {
    L = seedList({ wall: W.w, kind: 'personal', owner: W.P, name: 'Pat private' });
    seedItems(L, [W.a]);
  });
  const vs = (path: (id: string) => string, method: string, body?: unknown) => async () => {
    const real = await call(method, path(L), W.Q, body);
    const none = await call(method, path(uuid()), W.Q, body);
    return [await raw(real), await raw(none)] as const;
  };
  it('GET, PATCH (bad body, filtered name), DELETE, PUT and DELETE of an item, PUT order: byte-equal to an unknown id, never 400, 409 or 429', async () => {
    const cases: [string, () => Promise<readonly [Awaited<ReturnType<typeof raw>>, Awaited<ReturnType<typeof raw>>]>][] = [
      ['get', vs((id) => `/api/spray/lists/${id}`, 'GET')],
      ['patch bad body', vs((id) => `/api/spray/lists/${id}`, 'PATCH', { nope: 1 })],
      ['patch filtered name', vs((id) => `/api/spray/lists/${id}`, 'PATCH', { name: SLUR })],
      ['delete', vs((id) => `/api/spray/lists/${id}`, 'DELETE')],
      ['put item', vs((id) => `/api/spray/lists/${id}/problems/${W.a}`, 'PUT')],
      ['put unknown item', vs((id) => `/api/spray/lists/${id}/problems/${uuid()}`, 'PUT')],
      ['delete item', vs((id) => `/api/spray/lists/${id}/problems/${W.a}`, 'DELETE')],
      ['put order', vs((id) => `/api/spray/lists/${id}/order`, 'PUT', { problems: [W.a] })],
    ];
    for (const [name, run] of cases) {
      const [real, none] = await run();
      expect(real.status, name).toBe(404);
      expect(real, name).toEqual(none);
    }
    expect(rowsOf('select name, deleted_at from spray_lists where id = ?', L)[0]).toEqual({ name: 'Pat private', deleted_at: null });
    expect(itemIds(L)).toEqual([W.a]);
  });
  it('the 404 carries no-store and Vary: Cookie', async () => {
    const r = await raw(await getList(W.Q, L));
    expect(r.cache).toBe('private, no-store');
    expect(r.vary).toMatch(/Cookie/);
    expect(JSON.parse(r.text)).toEqual({ error: 'not_found' });
  });
  it('a report on it, or on a gym list, is 404 target_not_found, as for a random id', async () => {
    const gym = seedList({ wall: W.w, kind: 'official', name: 'Gym' });
    for (const id of [L, gym, uuid()]) {
      const r = await call('POST', '/api/reports', W.Q, { targetType: 'spray_list', targetId: id, reason: 'spam' });
      expect(r.status).toBe(404);
      expect(await r.json()).toEqual({ error: 'target_not_found' });
    }
  });
  it('made public, Q opens it with the owner id and name; with show_name off the id is gone from the raw body', async () => {
    db().prepare('update spray_lists set is_public = 1 where id = ?').run(L);
    const page = await (await getList(W.Q, L)).json();
    expect(page).toMatchObject({ kind: 'personal', public: true, own: false, canEdit: false, owner: { id: W.P.id, name: 'Pat' } });
    db().prepare('update players set show_name = 0 where id = ?').run(W.P.id);
    const r = await getList(W.Q, L);
    const text = await r.text();
    expect(JSON.parse(text).owner).toEqual({ id: null, name: 'A climber' });
    expect(text).not.toContain(W.P.id);
  });
  it('the owner always opens it, with own and canEdit', async () => {
    const page = await (await getList(W.P, L)).json();
    expect(page).toMatchObject({ own: true, canEdit: true, public: false, owner: { id: W.P.id } });
  });
  describe('a public list is a 404 for Q when', () => {
    beforeEach(() => db().prepare('update spray_lists set is_public = 1 where id = ?').run(L));
    const gone = async () => expect((await raw(await getList(W.Q, L))).text).toBe((await raw(await getList(W.Q, uuid()))).text);
    it('Q blocked the owner', async () => {
      block(W.Q, W.P);
      await gone();
    });
    it('the owner blocked Q', async () => {
      block(W.P, W.Q);
      await gone();
    });
    it('the owner is suspended now', async () => {
      db().prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 1e9, W.P.id);
      await gone();
    });
    it('the owner is deleted', async () => {
      db().prepare('update players set deleted_at = ? where id = ?').run(Date.now(), W.P.id);
      await gone();
    });
    it('the owner is a private account Q is not in a crew with and did not follow before', async () => {
      db().prepare('update players set private_account = 1 where id = ?').run(W.P.id);
      await gone();
    });
    it('a moderation hold is open on it', async () => {
      db().prepare("insert into moderation_holds (target_type, target_id, held_at) values ('spray_list', ?, 1)").run(L);
      await gone();
      expect((await getList(W.P, L)).status).toBe(200);
    });
    it('Q reported it', async () => {
      db().prepare("insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values (?, ?, 'spray_list', ?, 'spam', 1)").run(uuid(), W.Q.id, L);
      await gone();
    });
    it('it is deleted', async () => {
      expect((await call('DELETE', `/api/spray/lists/${L}`, W.P)).status).toBe(204);
      await gone();
      expect((await getList(W.P, L)).status).toBe(404);
    });
  });
  it("a private account's public list opens to someone who followed it before and to its crew, never across a block", async () => {
    db().prepare('update spray_lists set is_public = 1 where id = ?').run(L);
    db().prepare('insert into follows (follower_id, followee_id, created_at) values (?, ?, 1)').run(W.Q.id, W.P.id);
    db().prepare('update players set private_account = 1 where id = ?').run(W.P.id);
    expect((await getList(W.Q, L)).status).toBe(200);
    expect((await getList(W.R, L)).status).toBe(404);
    db().prepare("insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Crew', 'ABC', ?, 0)").run(W.P.id);
    db().prepare("insert into crew_members (crew_id, user_id, joined_at) values ('cr1', ?, 0), ('cr1', ?, 0)").run(W.P.id, W.R.id);
    expect((await getList(W.R, L)).status).toBe(200);
    block(W.P, W.Q);
    expect((await getList(W.Q, L)).status).toBe(404);
  });
  it('a retired wall lists are a 404 for all, a draft wall for Q but not for S', async () => {
    const pub = seedList({ wall: W.v, kind: 'official', name: 'On v' });
    seedItems(pub, [W.z]);
    expect((await wallLists(W.Q, W.v)).status).toBe(200);
    db().prepare("update spray_walls set status = 'draft' where id = ?").run(W.v);
    expect((await wallLists(W.Q, W.v)).status).toBe(404);
    expect((await getList(W.Q, pub)).status).toBe(404);
    expect((await wallLists(W.S, W.v)).status).toBe(200);
    expect((await getList(W.S, pub)).status).toBe(200);
    db().prepare("update spray_walls set status = 'retired' where id = ?").run(W.v);
    for (const p of [W.Q, W.S, W.M]) {
      expect((await wallLists(p, W.v)).status).toBe(404);
      expect((await getList(p, pub)).status).toBe(404);
    }
    expect((await wallLists(W.Q, uuid())).status).toBe(404);
    expect((await wallLists(null, W.w)).status).toBe(401);
  });
});

describe('Review focus 5: creating, editing, caps and limits', () => {
  it('creates a personal list (201), replays it (200, no new act), and refuses a changed or foreign replay with 409 duplicate_id', async () => {
    const id = uuid();
    const body = { id, kind: 'personal', name: 'Project list' };
    const r = await mkList(W.Q, W.w, body);
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ id, kind: 'personal', name: 'Project list', public: false, count: 0, sent: 0, pastCount: 0, color: null });
    expect(rowsOf('select owner_id, gym_id, wall_id, created_by_staff from spray_lists where id = ?', id)[0]).toEqual({ owner_id: W.Q.id, gym_id: 'sst', wall_id: W.w, created_by_staff: null });
    const acts = actCount('list');
    expect(acts).toBe(1);
    const again = await mkList(W.Q, W.w, body);
    expect(again.status).toBe(200);
    expect((await again.json()).id).toBe(id);
    expect(actCount('list')).toBe(acts);
    expect(count('spray_lists', `where id = '${id}'`)).toBe(1);
    const other = await mkList(W.Q, W.w, { ...body, name: 'Another' });
    expect(other.status).toBe(409);
    expect((await other.json()).error).toBe('duplicate_id');
    const foreign = await mkList(W.R, W.w, body);
    expect(foreign.status).toBe(409);
    expect((await foreign.json()).error).toBe('duplicate_id');
  });
  it('Q cannot make a gym list (403 not_staff); S makes a gym list and a circuit, each with the staff row id and no player id', async () => {
    const no = await mkList(W.Q, W.w, { kind: 'official' });
    expect(no.status).toBe(403);
    expect((await no.json()).error).toBe('not_staff');
    expect((await mkList(W.M, W.w, { kind: 'official' })).status).toBe(403);
    const g = await mkList(W.S, W.w, { kind: 'official', name: 'Warm-ups', description: 'Easy ones first.' });
    expect(g.status).toBe(201);
    const c = await mkList(W.S, W.w, { kind: 'circuit', name: 'Endurance 1', color: 'blue' });
    expect(c.status).toBe(201);
    expect(await c.json()).toMatchObject({ kind: 'circuit', color: 'blue' });
    const rows = rowsOf("select kind, owner_id, created_by_staff, position from spray_lists where kind != 'personal' order by position");
    expect(rows.map((r) => [r.kind, r.owner_id, r.created_by_staff !== null])).toEqual([['official', null, true], ['circuit', null, true]]);
    expect(rows.map((r) => r.position)).toEqual([1, 2]);
    expect((await mkList(W.S, W.w, { kind: 'benchmarks', name: 'Benchmarks' })).status).toBe(400);
  });
  it('a suspended player gets 403 suspended on create before the body is read, but can still add to an own list', async () => {
    const r = await call('POST', `/api/spray/walls/${W.w}/lists`, W.X, undefined);
    expect(r.status).toBe(403);
    expect((await r.json()).error).toBe('suspended');
    expect((await mkList(W.X, W.w, {})).status).toBe(403);
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.X, name: 'Xena' });
    expect((await addItem(W.X, mine, W.a)).status).toBe(200);
    expect((await removeItem(W.X, mine, W.a)).status).toBe(204);
    expect((await call('PATCH', `/api/spray/lists/${mine}`, W.X, { public: true })).status).toBe(200);
    const rename = await call('PATCH', `/api/spray/lists/${mine}`, W.X, { name: 'New name' });
    expect(rename.status).toBe(403);
    expect((await rename.json()).error).toBe('suspended');
    expect((await call('DELETE', `/api/spray/lists/${mine}`, W.X)).status).toBe(204);
  });
  it('a suspended staff member is refused every gym list write', async () => {
    const g = seedList({ wall: W.w, kind: 'official', name: 'Gym' });
    db().prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 1e9, W.S.id);
    for (const r of [await mkList(W.S, W.w, { kind: 'official' }), await call('PATCH', `/api/spray/lists/${g}`, W.S, { name: 'x' }), await addItem(W.S, g, W.a)]) {
      expect(r.status).toBe(403);
      expect((await r.json()).error).toBe('suspended');
    }
  });
  it('caps: the 51st personal list gives 409 lists_full max 50, the 21st gym list max 20', async () => {
    for (let i = 0; i < 50; i++) seedList({ wall: i % 2 ? W.w : W.v, kind: 'personal', owner: W.Q, name: `L${i}` });
    const r = await mkList(W.Q, W.w, {});
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'lists_full', max: 50 });
    for (let i = 0; i < 20; i++) seedList({ wall: W.w, kind: 'official', name: `G${i}`, position: i });
    const g = await mkList(W.S, W.w, { kind: 'official' });
    expect(g.status).toBe(409);
    expect(await g.json()).toMatchObject({ error: 'lists_full', max: 20 });
    expect((await mkList(W.S, W.v, { kind: 'official' })).status).toBe(201);
  });
  it('ten parallel creates at 45 lists leave exactly 50 live', async () => {
    for (let i = 0; i < 45; i++) seedList({ wall: W.v, kind: 'personal', owner: W.Q, name: `L${i}` });
    const res = await Promise.all(Array.from({ length: 10 }, () => mkList(W.Q, W.w, {})));
    expect(res.filter((r) => r.status === 201)).toHaveLength(5);
    expect(res.filter((r) => r.status === 409)).toHaveLength(5);
    expect(count('spray_lists', `where owner_id = '${W.Q.id}' and deleted_at is null`)).toBe(50);
  });
  it('the 21st list act in an hour is 429 limit list, the 241st list_item act limit list_item, the 121st save limit save', async () => {
    seedActs(W.Q.id, 'list', 20);
    const r = await mkList(W.Q, W.w, {});
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: 'rate_limited', limit: 'list' });
    const L = seedList({ wall: W.w, kind: 'personal', owner: W.R, name: 'R list' });
    seedActs(W.R.id, 'list_item', 240);
    const i = await addItem(W.R, L, W.a);
    expect(i.status).toBe(429);
    expect(await i.json()).toMatchObject({ error: 'rate_limited', limit: 'list_item' });
    seedActs(W.P.id, 'save', 120);
    const s = await save(W.P, W.a);
    expect(s.status).toBe(429);
    expect(await s.json()).toMatchObject({ error: 'rate_limited', limit: 'save' });
  });
  it('filters the name and the description: no word echoed, a link refused', async () => {
    for (const name of [SLUR, 'раper nо']) {
      const r = await mkList(W.Q, W.w, { name });
      expect(r.status).toBe(400);
      const text = await r.text();
      expect(JSON.parse(text)).toEqual({ error: 'name_not_allowed' });
      expect(text).not.toMatch(/g g o t/);
    }
    const d = await mkList(W.S, W.w, { kind: 'official', description: 'see https://example.com now' });
    expect(d.status).toBe(400);
    expect((await d.json()).error).toBe('text_not_allowed');
    const bad = await mkList(W.S, W.w, { kind: 'official', description: `a ${SLUR} b` });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe('text_not_allowed');
    expect(count('spray_lists')).toBe(0);
  });
  it('PATCH: the owner renames and switches public; staff change a gym list name, description and colour; keys that do not fit the kind are 400', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    const r = await call('PATCH', `/api/spray/lists/${mine}`, W.Q, { name: 'Renamed', public: true });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ id: mine, name: 'Renamed', public: true });
    expect((await call('PATCH', `/api/spray/lists/${mine}`, W.Q, { description: 'x' })).status).toBe(400);
    expect((await call('PATCH', `/api/spray/lists/${mine}`, W.Q, { color: 'red' })).status).toBe(400);
    const circuit = seedList({ wall: W.w, kind: 'circuit', name: 'Blue', color: 'blue' });
    const c = await call('PATCH', `/api/spray/lists/${circuit}`, W.S, { name: 'Endurance 2', color: 'red', description: 'Long.' });
    expect(c.status).toBe(200);
    expect(rowsOf('select name, color, description from spray_lists where id = ?', circuit)[0]).toEqual({ name: 'Endurance 2', color: 'red', description: 'Long.' });
    expect((await call('PATCH', `/api/spray/lists/${circuit}`, W.S, { public: true })).status).toBe(400);
    const official = seedList({ wall: W.w, kind: 'official', name: 'G' });
    expect((await call('PATCH', `/api/spray/lists/${official}`, W.S, { color: 'red' })).status).toBe(400);
    const bench = (await benchmark(W.S, W.a), rowsOf("select id from spray_lists where kind = 'benchmarks'")[0]!.id as string);
    expect((await call('PATCH', `/api/spray/lists/${bench}`, W.S, { name: 'Faves' })).status).toBe(400);
    // Q cannot edit a gym list: the same 404 as an unknown id.
    expect((await call('PATCH', `/api/spray/lists/${circuit}`, W.Q, { name: 'x' })).status).toBe(404);
    expect((await call('PATCH', `/api/spray/lists/${mine}`, W.R, { name: 'x' })).status).toBe(404);
    expect((await call('PATCH', `/api/spray/lists/${mine}`, W.Q, {})).status).toBe(400);
  });
  it('a PATCH that changes nothing writes no act', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    const r = await call('PATCH', `/api/spray/lists/${mine}`, W.Q, { name: 'Mine', public: false });
    expect(r.status).toBe(200);
    expect(actCount('list')).toBe(0);
    await call('PATCH', `/api/spray/lists/${mine}`, W.Q, { name: 'Other' });
    expect(actCount('list')).toBe(1);
  });
  it('delete: soft, name wiped, items gone, the owner GET is then 404, a second delete is 404', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine', isPublic: true });
    seedItems(mine, [W.a, W.c]);
    expect((await call('DELETE', `/api/spray/lists/${mine}`, W.Q)).status).toBe(204);
    expect(rowsOf('select name, description, color, is_public, deleted_at is not null as gone from spray_lists where id = ?', mine)[0]).toEqual({ name: '', description: null, color: null, is_public: 0, gone: 1 });
    expect(itemIds(mine)).toEqual([]);
    expect((await getList(W.Q, mine)).status).toBe(404);
    expect((await call('DELETE', `/api/spray/lists/${mine}`, W.Q)).status).toBe(404);
  });
  it('adding: the problem rules are the S5 answers, same wall is required, a repeat is added false with no act', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    const ok = await addItem(W.Q, mine, W.a);
    expect(await ok.json()).toEqual({ added: true, count: 1 });
    const acts = actCount('list_item');
    expect(await (await addItem(W.Q, mine, W.a)).json()).toEqual({ added: false, count: 1 });
    expect(actCount('list_item')).toBe(acts);
    const c = await addItem(W.Q, mine, W.c);
    expect(await c.json()).toEqual({ added: true, count: 2 });
    expect(rowsOf('select problem_id, position from spray_list_items where list_id = ? order by position', mine).map((r) => r.position)).toEqual([1, 2]);
    // P's own draft: P adds it to P's list and gets 409; Q cannot see it (404); a hidden one is 404 for Q, 409 problem_hidden for S.
    const pl = seedList({ wall: W.w, kind: 'personal', owner: W.P, name: 'Pat' });
    expect(((await (await addItem(W.P, pl, W.dr)).json()) as { error: string }).error).toBe('not_published');
    expect((await addItem(W.P, pl, W.dr)).status).toBe(409);
    expect((await addItem(W.Q, mine, W.hp)).status).toBe(404);
    expect((await addItem(W.Q, mine, W.b)).status).toBe(404);
    const sl = seedList({ wall: W.w, kind: 'official', name: 'Staff' });
    const h = await addItem(W.S, sl, W.hp);
    expect(h.status).toBe(409);
    expect((await h.json()).error).toBe('problem_hidden');
    const z = await addItem(W.Q, mine, W.z);
    expect(z.status).toBe(409);
    expect((await z.json()).error).toBe('other_wall');
    expect((await addItem(W.Q, mine, uuid())).status).toBe(404);
    expect((await addItem(W.Q, mine, W.o1)).status).toBe(200);
  });
  it('a list stays writable by Q only: R cannot add to it and gets the 404', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    expect((await addItem(W.R, mine, W.a)).status).toBe(404);
    expect((await addItem(W.S, mine, W.a)).status).toBe(404);
    expect((await addItem(W.Q, uuid(), W.a)).status).toBe(404);
    expect((await addItem(null, mine, W.a)).status).toBe(401);
  });
  it('two parallel adds of the same problem leave one row and two 200s', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    const res = await Promise.all([addItem(W.Q, mine, W.a), addItem(W.Q, mine, W.a)]);
    expect(res.map((r) => r.status)).toEqual([200, 200]);
    expect(itemIds(mine)).toEqual([W.a]);
    expect(actCount('list_item')).toBe(1);
  });
  it('removing is idempotent 204, works on a problem the remover can no longer see, and writes an act only when a row went', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    seedItems(mine, [W.a, W.b]);
    expect((await removeItem(W.Q, mine, W.b)).status).toBe(204);
    expect(itemIds(mine)).toEqual([W.a]);
    expect(actCount('list_item')).toBe(1);
    expect((await removeItem(W.Q, mine, W.b)).status).toBe(204);
    expect((await removeItem(W.Q, mine, uuid())).status).toBe(204);
    expect(actCount('list_item')).toBe(1);
  });
  it('gym list items are staff only: S adds to a circuit, Q gets the 404', async () => {
    const circuit = seedList({ wall: W.w, kind: 'circuit', name: 'Blue', color: 'blue' });
    expect((await addItem(W.Q, circuit, W.a)).status).toBe(404);
    expect((await addItem(W.S, circuit, W.a)).status).toBe(200);
    expect((await addItem(W.S, circuit, W.c)).status).toBe(200);
    expect((await removeItem(W.Q, circuit, W.a)).status).toBe(404);
    expect(itemIds(circuit)).toEqual([W.a, W.c]);
  });
});

describe('Review focus 5: order', () => {
  it('PUT order with the exact members in a new order is 200, and the page follows it', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    seedItems(mine, [W.a, W.c, W.o1]);
    const r = await reorder(W.Q, mine, [W.o1, W.a, W.c]);
    expect(r.status).toBe(200);
    expect((await (await getList(W.Q, mine)).json()).items.map((i: { id: string }) => i.id)).toEqual([W.o1, W.a, W.c]);
  });
  it('S reorders Blue with the five problems S sees: del moves after them, and Q view follows', async () => {
    const blue = seedList({ wall: W.w, kind: 'circuit', name: 'Blue', color: 'blue' });
    seedItems(blue, [W.a, W.b, W.c, W.hp, W.o1, W.del]);
    deleteProblem(W.del);
    const r = await reorder(W.S, blue, [W.o1, W.hp, W.c, W.b, W.a]);
    expect(r.status).toBe(200);
    expect(itemIds(blue)).toEqual([W.o1, W.hp, W.c, W.b, W.a, W.del]);
    expect((await (await getList(W.Q, blue)).json()).items.map((i: { id: string }) => i.id)).toEqual([W.o1, W.c, W.a]);
    // A reorder with what Q sees misses b and hp for S: 409.
    const wrong = await reorder(W.S, blue, [W.a, W.c, W.o1]);
    expect(wrong.status).toBe(409);
    expect((await wrong.json()).error).toBe('order_changed');
  });
  it('P reorders a personal list holding R problem after R blocked P: 200 with P visible ids only', async () => {
    block(W.R, W.P);
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.P, name: 'Mine' });
    seedItems(mine, [W.a, W.b, W.c]);
    const r = await reorder(W.P, mine, [W.c, W.a]);
    expect(r.status).toBe(200);
    expect(itemIds(mine)).toEqual([W.c, W.a, W.b]);
  });
  it('a missing or extra id is 409 order_changed and changes nothing', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    seedItems(mine, [W.a, W.c]);
    for (const order of [[W.a], [W.a, W.c, W.o1], [W.a, uuid()]]) {
      const r = await reorder(W.Q, mine, order);
      expect(r.status).toBe(409);
      expect((await r.json()).error).toBe('order_changed');
    }
    expect(itemIds(mine)).toEqual([W.a, W.c]);
    expect((await reorder(W.Q, mine, [])).status).toBe(400);
  });
  it('a 17 KB body is 413', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    const r = await call('PUT', `/api/spray/lists/${mine}/order`, W.Q, { problems: [], pad: 'x'.repeat(17 * 1024) });
    expect(r.status).toBe(413);
  });
  it('200 ids go in one statement with the id list as a single bind', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    const ids = Array.from({ length: 200 }, (_, i) => seedProblem({ setter: W.P.id, photo: W.p2, wall: W.w, name: `B${i}` }));
    seedItems(mine, ids);
    const order = [...ids].reverse();
    const binds: number[] = [];
    const real = h.f.env.DB;
    h.f.env.DB = {
      ...real,
      prepare: (sql: string) => {
        const st = real.prepare(sql);
        return {
          ...st,
          bind: (...a: unknown[]) => {
            if (/json_each/.test(sql)) binds.push(a.length);
            return st.bind(...a);
          },
        };
      },
      batch: ((s: unknown[]) => real.batch(s as D1PreparedStatement[])) as D1Database['batch'],
    } as unknown as D1Database;
    try {
      expect((await reorder(W.Q, mine, order)).status).toBe(200);
    } finally {
      h.f.env.DB = real;
    }
    expect(binds.length).toBeGreaterThan(0);
    expect(Math.max(...binds)).toBeLessThanOrEqual(20);
    expect(itemIds(mine)).toEqual(order);
  });
  it('gym lists reorder on the wall: staff only, Benchmarks stays first, the benchmarks id is 400', async () => {
    const g1 = seedList({ wall: W.w, kind: 'official', name: 'One', position: 1 });
    const g2 = seedList({ wall: W.w, kind: 'circuit', name: 'Two', position: 2, color: 'red' });
    seedItems(g1, [W.a]);
    seedItems(g2, [W.a]);
    await benchmark(W.S, W.a);
    const bench = rowsOf("select id from spray_lists where kind = 'benchmarks'")[0]!.id as string;
    const url = `/api/spray/walls/${W.w}/lists/order`;
    expect((await call('PUT', url, W.S, { lists: [g2, g1] })).status).toBe(200);
    const names = async (p: typeof W.Q) => (await (await wallLists(p, W.w)).json()).gym.map((l: { name: string }) => l.name);
    expect(await names(W.Q)).toEqual(['Benchmarks', 'Two', 'One']);
    expect((await call('PUT', url, W.Q, { lists: [g1, g2] })).status).toBe(404);
    const inc = await call('PUT', url, W.S, { lists: [bench, g1, g2] });
    expect(inc.status).toBe(400);
    expect((await inc.json()).error).toBe('invalid');
    const miss = await call('PUT', url, W.S, { lists: [g1] });
    expect(miss.status).toBe(409);
    expect((await miss.json()).error).toBe('order_changed');
    expect(await names(W.Q)).toEqual(['Benchmarks', 'Two', 'One']);
  });
});

describe('Review focus 6: saves', () => {
  it('PUT saves, again changes nothing and writes no act, DELETE unsaves', async () => {
    expect(await (await save(W.Q, W.a)).json()).toEqual({ saved: true });
    expect(actCount('save')).toBe(1);
    expect(await (await save(W.Q, W.a)).json()).toEqual({ saved: true });
    expect(actCount('save')).toBe(1);
    expect(await (await save(W.Q, W.a, false)).json()).toEqual({ saved: false });
    expect(actCount('save')).toBe(2);
    expect(await (await save(W.Q, W.a, false)).json()).toEqual({ saved: false });
    expect(actCount('save')).toBe(2);
  });
  it('the wall lists carry saved: count, sent and onPhoto; the saved page is newest first with past versions marked', async () => {
    await save(W.Q, W.o1);
    await save(W.Q, W.a);
    await save(W.Q, W.c);
    const lists = await (await wallLists(W.Q, W.w)).json();
    expect(lists.saved).toEqual({ count: 3, sent: 1, onPhoto: 2 });
    const page = await (await call('GET', `/api/spray/walls/${W.w}/saved`, W.Q)).json();
    expect(page).toMatchObject({ id: null, kind: 'saved', name: 'Saved', count: 3, sent: 1, own: true, canEdit: false, owner: null, wall: { id: W.w } });
    expect(page.items.map((i: { id: string }) => i.id)).toEqual([W.c, W.a, W.o1]);
    expect(page.items.map((i: { current: boolean }) => i.current)).toEqual([true, true, false]);
    expect((await call('GET', `/api/spray/walls/${W.v}/saved`, W.Q)).status).toBe(200);
    expect((await call('GET', `/api/spray/walls/${uuid()}/saved`, W.Q)).status).toBe(404);
  });
  it('saves made in the same millisecond list in the order they were made, newest first', async () => {
    const ids = [W.o1, W.a, W.c].sort().reverse();
    const at = Date.now();
    for (const id of ids) db().prepare('insert into spray_bookmarks (user_id, problem_id, created_at) values (?, ?, ?)').run(W.Q.id, id, at);
    const page = await (await call('GET', `/api/spray/walls/${W.w}/saved`, W.Q)).json();
    expect(page.items.map((i: { id: string }) => i.id)).toEqual([...ids].reverse());
  });
  it('saving a hidden or draft problem as Q is 404; a saved problem the saver later cannot see stays but does not list or count', async () => {
    expect((await save(W.Q, W.hp)).status).toBe(404);
    expect((await save(W.Q, W.dr)).status).toBe(404);
    expect((await save(W.Q, W.b)).status).toBe(404);
    db().prepare('insert into spray_bookmarks (user_id, problem_id, created_at) values (?, ?, ?)').run(W.Q.id, W.b, Date.now());
    expect(count('spray_bookmarks')).toBe(1);
    const lists = await (await wallLists(W.Q, W.w)).json();
    expect(lists.saved).toEqual({ count: 0, sent: 0, onPhoto: 0 });
    expect((await (await call('GET', `/api/spray/walls/${W.w}/saved`, W.Q)).json()).items).toEqual([]);
  });
  it('a suspended player can still save; no answer carries a save count for anyone else', async () => {
    expect((await save(W.X, W.a)).status).toBe(200);
    await save(W.Q, W.a);
    await save(W.R, W.a);
    for (const res of [await getList(W.P, seedList({ wall: W.w, kind: 'official', name: 'g' })), await wallLists(W.P, W.w)]) {
      expect(await res.text()).not.toMatch(/saves|bookmark/i);
    }
  });
  it('seeded logs keep Q send of a: a saved list item counts it as sent', async () => {
    seedLogs(W.b, 1, { users: [W.Q.id] });
    await save(W.Q, W.a);
    expect((await (await wallLists(W.Q, W.w)).json()).saved.sent).toBe(1);
  });
});

describe('GET /problems/:id/lists', () => {
  it('Q gets saved, benchmark, canBenchmark false and personal lists on the wall with has; staff also get gym lists', async () => {
    const mine = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    seedList({ wall: W.v, kind: 'personal', owner: W.Q, name: 'Other wall' });
    seedList({ wall: W.w, kind: 'personal', owner: W.R, name: 'Not mine' });
    const g = seedList({ wall: W.w, kind: 'official', name: 'Gym' });
    seedItems(mine, [W.a]);
    seedItems(g, [W.a]);
    await save(W.Q, W.a);
    await benchmark(W.S, W.a);
    const q = await (await call('GET', `/api/spray/problems/${W.a}/lists`, W.Q)).json();
    expect(q).toEqual({ saved: true, benchmark: true, canBenchmark: false, lists: [{ id: mine, kind: 'personal', name: 'Mine', has: true }] });
    const s = await (await call('GET', `/api/spray/problems/${W.a}/lists`, W.S)).json();
    expect(s).toMatchObject({ saved: false, benchmark: true, canBenchmark: true });
    expect(s.lists.map((l: { id: string; has: boolean }) => [l.id, l.has])).toEqual([[g, true]]);
    expect((await call('GET', `/api/spray/problems/${W.hp}/lists`, W.Q)).status).toBe(404);
    expect((await call('GET', `/api/spray/problems/${uuid()}/lists`, W.Q)).status).toBe(404);
  });
});

describe('Review focus 7: reports, purge and export', () => {
  const report = (p: typeof W.Q, id: string) => call('POST', '/api/reports', p, { targetType: 'spray_list', targetId: id, reason: 'spam' });
  it('three reports on a public list hold it: a 404 for Q and R, still 200 for the owner, and Admin Remove renames it and makes it private', async () => {
    const L = seedList({ wall: W.w, kind: 'personal', owner: W.P, name: 'Rude list', isPublic: true });
    for (const who of [W.Q, W.R, W.S]) trustReporter(db(), who.id);
    for (const who of [W.Q, W.R, W.S]) expect((await report(who, L)).status).toBe(200);
    expect(rowsOf("select count(*) n from moderation_holds where target_type = 'spray_list' and target_id = ? and resolved_at is null", L)[0]).toEqual({ n: 1 });
    for (const who of [W.Q, W.R, W.M]) expect((await getList(who, L)).status).toBe(404);
    expect((await getList(W.P, L)).status).toBe(200);
    // A repeat from a reporter is thanked.
    expect((await report(W.Q, L)).status).toBe(200);
    expect((await report(W.P, L)).status).toBe(400);
    const O = await ownerPlayer();
    const admin = await (await call('GET', '/api/admin/reports', O)).json();
    expect(admin.items[0]).toMatchObject({ targetType: 'spray_list', targetId: L, label: 'Rude list', held: true });
    const res = await call('POST', '/api/admin/reports/resolve', O, { targetType: 'spray_list', targetId: L, action: 'remove' });
    expect(res.status).toBe(200);
    expect(rowsOf('select name, is_public from spray_lists where id = ?', L)[0]).toEqual({ name: 'Untitled list', is_public: 0 });
  });
  it('suspend7 suspends the owner of the list', async () => {
    const L = seedList({ wall: W.w, kind: 'personal', owner: W.P, name: 'Rude list', isPublic: true });
    for (const who of [W.Q, W.R, W.S]) await report(who, L);
    const O = await ownerPlayer();
    expect((await call('POST', '/api/admin/reports/resolve', O, { targetType: 'spray_list', targetId: L, action: 'suspend7' })).status).toBe(200);
    expect((rowsOf('select suspended_until from players where id = ?', W.P.id)[0]!.suspended_until as number) > Date.now()).toBe(true);
  });
  const purged = async (who: typeof W.P) => {
    db().prepare('update players set deleted_at = ? where id = ?').run(Date.now() - 31 * DAY, who.id);
    expect(await purgeDeleted(h.f.env, Date.now())).toEqual({ purged: 1 });
  };
  it('purging P removes P personal lists, their items, the reports and holds on them, and P saves', async () => {
    const L = seedList({ wall: W.w, kind: 'personal', owner: W.P, name: 'Pat list', isPublic: true });
    const other = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Quin list', isPublic: true });
    seedItems(L, [W.a, W.c]);
    seedItems(other, [W.a]);
    db().prepare("insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values (?, ?, 'spray_list', ?, 'spam', 1)").run(uuid(), W.Q.id, L);
    db().prepare("insert into moderation_holds (target_type, target_id, held_at) values ('spray_list', ?, 1)").run(L);
    db().prepare('insert or ignore into spray_bookmarks (user_id, problem_id, created_at) values (?, ?, 1), (?, ?, 1)').run(W.P.id, W.b, W.Q.id, W.a);
    await purged(W.P);
    expect(count('spray_lists', `where owner_id = '${W.P.id}'`)).toBe(0);
    expect(itemIds(L)).toEqual([]);
    expect(count('reports', "where target_type = 'spray_list'")).toBe(0);
    expect(count('moderation_holds', "where target_type = 'spray_list'")).toBe(0);
    expect(count('spray_bookmarks', `where user_id = '${W.P.id}'`)).toBe(0);
    // Q list and Q save stay.
    expect(itemIds(other)).toEqual([W.a]);
    expect(count('spray_bookmarks', `where user_id = '${W.Q.id}'`)).toBe(1);
  });
  it('purging S leaves the gym lists S made, with no player id on them', async () => {
    const g = seedList({ wall: W.w, kind: 'official', name: 'Gym' });
    seedItems(g, [W.a]);
    await benchmark(W.S, W.a);
    await purged(W.S);
    expect(count('spray_lists', "where kind != 'personal'")).toBe(2);
    expect(itemIds(g)).toEqual([W.a]);
  });
  it('purging a setter removes saves and list items of their draft, and keeps those of a published problem', async () => {
    const L = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Quin list' });
    seedItems(L, [W.dr, W.a]);
    db().prepare('insert into spray_bookmarks (user_id, problem_id, created_at) values (?, ?, 1), (?, ?, 1)').run(W.Q.id, W.dr, W.Q.id, W.a);
    await purged(W.P);
    expect(itemIds(L)).toEqual([W.a]);
    expect(rowsOf('select problem_id from spray_bookmarks where user_id = ?', W.Q.id).map((r) => r.problem_id)).toEqual([W.a]);
  });
  it('export has your lists with problem ids in order, and your saves, and none of anyone else', async () => {
    const L = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Quin list', isPublic: true });
    seedItems(L, [W.c, W.a, W.o1]);
    seedList({ wall: W.w, kind: 'personal', owner: W.R, name: 'Rae list' });
    seedList({ wall: W.w, kind: 'official', name: 'Gym' });
    const gone = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: '' });
    db().prepare('update spray_lists set deleted_at = 1 where id = ?').run(gone);
    await save(W.Q, W.a);
    await save(W.R, W.b);
    const body = JSON.parse(await (await call('GET', '/api/me/export', W.Q)).text());
    expect(body.sprayLists).toEqual([{ id: L, name: 'Quin list', public: true, wallId: W.w, createdAt: expect.any(Number), problems: [W.c, W.a, W.o1] }]);
    expect(body.spraySaves).toEqual([{ problemId: W.a, createdAt: expect.any(Number) }]);
  });
});

describe('the problem page and browse carry the lists', () => {
  const browse = (p: typeof W.Q | null, photo: string, qs = '') => call('GET', `/api/spray/photos/${photo}/problems${qs ? `?${qs}` : ''}`, p);
  const ids = async (r: Awaited<ReturnType<typeof browse>>) => ((await r.json()).items as { id: string }[]).map((i) => i.id).sort();
  it('GET /problems/:id says whether it is a benchmark', async () => {
    expect((await (await call('GET', `/api/spray/problems/${W.a}`, W.Q)).json()).benchmark).toBe(false);
    await benchmark(W.S, W.a);
    expect((await (await call('GET', `/api/spray/problems/${W.a}`, W.Q)).json()).benchmark).toBe(true);
    expect((await (await call('GET', `/api/spray/problems/${W.c}`, W.Q)).json()).benchmark).toBe(false);
  });
  it('the cards carry benchmark, and bench=1 lists the benchmarks on the photo', async () => {
    await benchmark(W.S, W.a);
    const page = await (await browse(W.Q, W.p2)).json();
    expect(page.items.find((i: { id: string }) => i.id === W.a).benchmark).toBe(true);
    expect(page.items.find((i: { id: string }) => i.id === W.c).benchmark).toBe(false);
    expect(await ids(await browse(W.Q, W.p2, 'bench=1'))).toEqual([W.a]);
    expect((await (await browse(W.Q, W.p2, 'bench=1')).json()).total).toBe(1);
  });
  it('saved=1 lists the problems the viewer saved on that photo', async () => {
    await save(W.Q, W.c);
    await save(W.Q, W.o1);
    await save(W.R, W.a);
    expect(await ids(await browse(W.Q, W.p2, 'saved=1'))).toEqual([W.c]);
    expect(await ids(await browse(W.Q, W.p1, 'saved=1'))).toEqual([W.o1]);
  });
  it('in=<list> lists the list problems on the photo, for a list the viewer can open', async () => {
    const g = seedList({ wall: W.w, kind: 'official', name: 'Gym' });
    seedItems(g, [W.a, W.c, W.o1, W.b]);
    expect(await ids(await browse(W.Q, W.p2, `in=${g}`))).toEqual([W.a, W.c].sort());
    expect(await ids(await browse(W.Q, W.p1, `in=${g}`))).toEqual([W.o1]);
    expect(await ids(await browse(W.S, W.p2, `in=${g}`))).toEqual([W.a, W.b, W.c].sort());
  });
  it('in=<private list> is the same page as in=<unknown>, and a public list opens; a list on another wall is empty', async () => {
    const L = seedList({ wall: W.w, kind: 'personal', owner: W.P, name: 'Pat' });
    seedItems(L, [W.a]);
    const priv = await raw(await browse(W.Q, W.p2, `in=${L}`));
    const none = await raw(await browse(W.Q, W.p2, `in=${uuid()}`));
    expect(priv).toEqual(none);
    expect(JSON.parse(priv.text)).toEqual({ items: [], nextCursor: null, total: 0 });
    db().prepare('update spray_lists set is_public = 1 where id = ?').run(L);
    expect(await ids(await browse(W.Q, W.p2, `in=${L}`))).toEqual([W.a]);
    const onV = seedList({ wall: W.v, kind: 'official', name: 'On v' });
    seedItems(onV, [W.z]);
    expect(JSON.parse((await raw(await browse(W.Q, W.p2, `in=${onV}`))).text).total).toBe(0);
    expect((await browse(W.Q, W.p2, 'in=x')).status).toBe(400);
  });
  it('a cursor made with bench=1 or in=<id> and sent without it is 400 cursor', async () => {
    const g = seedList({ wall: W.w, kind: 'official', name: 'Gym' });
    const ps = Array.from({ length: 30 }, (_, i) => seedProblem({ setter: W.P.id, photo: W.p2, wall: W.w, name: `N${i}` }));
    seedItems(g, ps);
    for (const p of ps) await benchmark(W.S, p);
    for (const qs of ['bench=1', `in=${g}`]) {
      const first = await (await browse(W.Q, W.p2, qs)).json();
      expect(first.nextCursor).toBeTruthy();
      const ok = await browse(W.Q, W.p2, `${qs}&cursor=${first.nextCursor}`);
      expect(ok.status).toBe(200);
      const bad = await browse(W.Q, W.p2, `cursor=${first.nextCursor}`);
      expect(bad.status).toBe(400);
      expect((await bad.json()).reason).toBe('cursor');
    }
  });
  it('after a reset, bench=1 on the new photo is empty and the old one still lists them', async () => {
    await benchmark(W.S, W.a);
    const p3 = await photoUp(W.S, W.w);
    await publishPhoto(W.S, W.w, p3);
    expect(await ids(await browse(W.Q, p3, 'bench=1'))).toEqual([]);
    expect(await ids(await browse(W.Q, W.p2, 'bench=1'))).toEqual([W.a]);
  });
});

describe('query plans', () => {
  it('no list, count, saved, benchmark or in= query scans a real table (the CTE of lists is the only SCAN)', async () => {
    const ids = Array.from({ length: 30 }, (_, i) => seedProblem({ setter: W.P.id, photo: W.p2, wall: W.w, name: `B${i}` }));
    const lists = Array.from({ length: 19 }, (_, i) => seedList({ wall: W.w, kind: 'official', name: `G${i}`, position: i }));
    for (const l of lists) seedItems(l, ids);
    await save(W.Q, ids[0]!);
    const seen: { sql: string; a: unknown[] }[] = [];
    const real = h.f.env.DB;
    h.f.env.DB = {
      ...real,
      prepare: (sql: string) => { const st = real.prepare(sql); return { ...st, bind: (...a: unknown[]) => { seen.push({ sql, a }); return st.bind(...a); } }; },
      batch: ((s: unknown[]) => real.batch(s as D1PreparedStatement[])) as D1Database['batch'],
    } as unknown as D1Database;
    try {
      await call('GET', `/api/spray/walls/${W.w}/lists`, W.Q);
      await call('GET', `/api/spray/lists/${lists[0]}`, W.Q);
      await call('GET', `/api/spray/walls/${W.w}/saved`, W.Q);
      await call('GET', `/api/spray/problems/${ids[0]}/lists`, W.S);
      await call('GET', `/api/spray/photos/${W.p2}/problems?in=${lists[0]}`, W.Q);
      await call('GET', `/api/spray/photos/${W.p2}/problems?bench=1`, W.Q);
      await call('GET', `/api/spray/photos/${W.p2}/problems?saved=1`, W.Q);
    } finally {
      h.f.env.DB = real;
    }
    const listy = seen.filter((s) => /spray_list_items|spray_lists|spray_bookmarks/.test(s.sql));
    expect(listy.length).toBeGreaterThan(5);
    for (const s of listy) {
      const plan = (db().prepare(`EXPLAIN QUERY PLAN ${s.sql}`).all(...(s.a as [])) as { detail: string }[]).map((r) => r.detail);
      const scans = plan.filter((d) => /^SCAN /.test(d) && !/^SCAN (ls|tally)\b/.test(d));
      expect(scans, s.sql.slice(0, 120)).toEqual([]);
    }
  });
});

describe('list review findings', () => {
  const retire = (wall: string) => db().prepare("update spray_walls set status = 'retired' where id = ?").run(wall);
  const fifty = () => Array.from({ length: 50 }, (_, i) => seedList({ wall: W.v, kind: 'personal', owner: W.Q, name: `Old ${i}` }));

  it('the owner can delete a personal list on a retired wall, but no one else, not a gym list, and no other write opens', async () => {
    const mine = seedList({ wall: W.v, kind: 'personal', owner: W.Q, name: 'Old' });
    seedItems(mine, [W.z]);
    const gym = seedList({ wall: W.v, kind: 'official', name: 'Gym' });
    retire(W.v);
    expect((await call('PATCH', `/api/spray/lists/${mine}`, W.Q, { name: 'x' })).status).toBe(404);
    expect((await removeItem(W.Q, mine, W.z)).status).toBe(404);
    expect((await call('DELETE', `/api/spray/lists/${mine}`, W.R)).status).toBe(404);
    expect((await call('DELETE', `/api/spray/lists/${gym}`, W.S)).status).toBe(404);
    expect((await call('DELETE', `/api/spray/lists/${mine}`, W.Q)).status).toBe(204);
    expect(rowsOf('select deleted_at from spray_lists where id = ?', mine)[0]!.deleted_at).not.toBeNull();
    expect(itemIds(mine)).toEqual([]);
  });
  it('lists on retired walls do not count toward the 50-list cap', async () => {
    fifty();
    retire(W.v);
    expect((await mkList(W.Q, W.w, {})).status).toBe(201);
  });
  it('a create refused by the hourly limit is 429, not lists_full, when the 50 lists are on a retired wall', async () => {
    fifty();
    retire(W.v);
    seedActs(W.Q.id, 'list', SPRAY_LIMITS.list);
    expect((await mkList(W.Q, W.w, {})).status).toBe(429);
  });
  it('the benchmark mark is read from the wall one benchmarks list, not from every list holding the problem', () => {
    const plan = (db().prepare(`EXPLAIN QUERY PLAN SELECT ${BENCHMARK_SQL('k')} AS b FROM spray_problems k WHERE k.id = ?`).all(W.a) as { detail: string }[]).map((r) => r.detail).join('\n');
    expect(plan).toMatch(/SEARCH bl USING INDEX \w+ \(wall_id=\? AND kind=\?\)/);
    expect(plan).not.toContain('spray_list_items_problem_idx');
  });
  it('adding a problem answers the count the caller can see', async () => {
    const L = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    seedItems(L, [W.b, W.hp]);
    expect(await (await addItem(W.Q, L, W.a)).json()).toEqual({ added: true, count: 1 });
    expect(await (await addItem(W.Q, L, W.a)).json()).toEqual({ added: false, count: 1 });
  });
  it('taking a problem out accepts an uppercase id and 404s a malformed one', async () => {
    const L = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    seedItems(L, [W.a]);
    expect((await removeItem(W.Q, L, 'not.an.id')).status).toBe(404);
    expect((await removeItem(W.Q, L, W.a.toUpperCase())).status).toBe(204);
    expect(itemIds(L)).toEqual([]);
  });
  it('browse refuses a repeated in', async () => {
    const id = uuid();
    const r = await call('GET', `/api/spray/photos/${W.p2}/problems?in=${id}&in=${id}`, W.Q);
    expect(r.status).toBe(400);
    expect((await r.json()).reason).toBe('shape');
  });
  it('export leaves deleted problems out of lists and saves', async () => {
    const L = seedList({ wall: W.w, kind: 'personal', owner: W.Q, name: 'Mine' });
    seedItems(L, [W.a, W.del]);
    await save(W.Q, W.a);
    await save(W.Q, W.del);
    deleteProblem(W.del);
    const body = JSON.parse(await (await call('GET', '/api/me/export', W.Q)).text());
    expect(body.sprayLists[0].problems).toEqual([W.a]);
    expect(body.spraySaves.map((s: { problemId: string }) => s.problemId)).toEqual([W.a]);
  });
});
