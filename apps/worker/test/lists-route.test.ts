// K11: /api/lists and /api/me/lists. Private lists, blocks, holds and reports all give the one 404.
import { beforeEach, describe, expect, it } from 'vitest';
import { ListPageSchema, LISTS_MAX, LIST_ITEMS_MAX, MyListsSchema, gradeLabelOf } from '@vekt/shared';
import { app } from '../src/index';
import { addMemorial, DAY, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const NOW = Date.now();
const HOUR = 3_600_000;
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  f = fixture();
  addMemorial(f.db);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 20 * DAY}), ('s0', 'w1', 'archived', ${NOW - 90 * DAY}), ('sm', 'memorial-w1', 'turf', ${NOW - 5 * DAY})`);
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, set_at, removed_at) values
    ('c1', 's1', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0, ${NOW - 20 * DAY}, null),
    ('c2', 's1', 2, 0, 0, 'V5', 5, '#111111', '[]', 0, ${NOW - 20 * DAY}, null),
    ('c3', 's1', 3, 0, 0, 'V6', 6, '#111111', '[]', 0, ${NOW - 20 * DAY}, null),
    ('old', 's0', 1, 0, 0, 'V3', 3, '#7f0f7e', '[]', 0, ${NOW - 90 * DAY}, null),
    ('gone', 's1', 4, 0, 0, 'V2', 2, '#7f0f7e', '[]', 0, ${NOW - 20 * DAY}, ${NOW - HOUR}),
    ('mc1', 'sm', 1, 0, 0, 'V1', 1, '#222222', '[]', 0, ${NOW - 5 * DAY}, null)`);
});

const hdr = (cookie?: string) => ({ origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.0.${++ip}`, ...(cookie ? { cookie } : {}) });
const call = (method: string, path: string, cookie?: string, body?: unknown) =>
  app.request(`${ORIGIN}${path}`, { method, headers: hdr(cookie), ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, f.env);
const create = (cookie: string, body: unknown) => call('POST', '/api/lists', cookie, body);
const getList = (id: string, cookie?: string) => call('GET', `/api/lists/${id}`, cookie);
const mine = async (cookie: string, climb?: string) => {
  const res = await call('GET', `/api/me/lists${climb ? `?climb=${climb}` : ''}`, cookie);
  expect(res.status).toBe(200);
  return MyListsSchema.parse(await res.json()).lists;
};
const add = (list: string, climb: string, cookie: string) => call('PUT', `/api/lists/${list}/climbs/${climb}`, cookie);

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, { method: 'POST', headers: hdr(), body: JSON.stringify({ key: 'a'.repeat(32), name }) }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, { method: 'POST', headers: hdr(cookie), body: JSON.stringify({ displayName: name, birthYear: 1990 }) }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}
type P = Awaited<ReturnType<typeof player>>;

async function make(p: P, name = 'Warm up', pub = false): Promise<string> {
  const res = await create(p.cookie, { name, public: pub });
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
}
/** Everything a client could compare between two responses. */
const shape = async (res: Response) => ({ status: res.status, body: await res.text(), cc: res.headers.get('cache-control') });
const block = (blocker: string, blocked: string) => f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${blocker}', '${blocked}', ${NOW})`);
const hold = (type: string, id: string) => f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('${type}', '${id}', ${NOW})`);
const listRows = () => f.db.prepare('select * from lists').all() as { id: string; owner_id: string; name: string; is_public: number; deleted_at: number | null }[];
const itemCount = (list: string) => (f.db.prepare('select count(*) n from list_items where list_id = ?').get(list) as { n: number }).n;
const send = (user: string, climb: string, o: { counts?: boolean; reason?: string; holdUntil?: number } = {}) =>
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason, hold_until)
    values ('a${++seq}', 'ca${seq}', '${user}', '${climb}', 's1', 'w1', 'sst', 'vekt', 0, 0, 'CORE', ${NOW - 1000}, ${NOW - 1000}, 'verified', ${o.counts === false ? 0 : 1},
    ${o.reason ? `'${o.reason}'` : 'null'}, ${o.holdUntil ?? 'null'})`);

describe('the plain flow', () => {
  it('create, add, rename, publish, read, delete', async () => {
    const me = await player('Mat');
    const res = await create(me.cookie, { name: '  Weekend  ' });
    expect(res.status).toBe(201);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const made = (await res.json()) as { id: string };
    expect(Object.keys(made).sort()).toEqual(['count', 'id', 'name', 'public', 'updatedAt']);
    expect(made).toMatchObject({ name: 'Weekend', public: false, count: 0 });
    expect(await mine(me.cookie)).toMatchObject([{ id: made.id, name: 'Weekend', count: 0 }]);

    const a1 = await add(made.id, 'c1', me.cookie);
    expect(a1.status).toBe(200);
    expect(await a1.json()).toEqual({ added: true, count: 1 });
    await add(made.id, 'mc1', me.cookie);
    expect((await mine(me.cookie, 'c1'))[0]).toMatchObject({ count: 2, has: true });
    expect((await mine(me.cookie, 'c2'))[0]).toMatchObject({ has: false });
    expect((await mine(me.cookie))[0]).not.toHaveProperty('has');

    const ren = await call('PATCH', `/api/lists/${made.id}`, me.cookie, { name: 'Trip' });
    expect(await ren.json()).toMatchObject({ name: 'Trip', public: false });
    const pub = await call('PATCH', `/api/lists/${made.id}`, me.cookie, { public: true });
    expect(await pub.json()).toMatchObject({ name: 'Trip', public: true });

    const body = (await (await getList(made.id, me.cookie)).json()) as { items: object[] };
    const page = ListPageSchema.parse(body);
    expect(page).toMatchObject({ name: 'Trip', public: true, own: true, owner: { id: me.id, name: 'Mat' } });
    expect(page.items.map((i) => [i.climbId, i.gymSlug])).toEqual([['c1', 'sst'], ['mc1', 'memorial']]);
    expect(Object.keys(body).sort()).toEqual(['id', 'items', 'name', 'own', 'owner', 'public', 'updatedAt']);
    expect(Object.keys(body.items[0]!).sort()).toEqual(
      ['addedAt', 'climbId', 'grade', 'gymSlug', 'holdColor', 'holdColor2', 'kind', 'live', 'wallId', 'wallName', 'youSent'],
    );
    // Field names only: the body's random ids can spell "xp" or "ink" by chance.
    const keys = (v: unknown): string[] => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]) : []);
    for (const k of keys(body)) expect(k).not.toMatch(/^(xp|level|division|tier|ink|territory)/i);

    expect((await call('DELETE', `/api/lists/${made.id}`, me.cookie)).status).toBe(204);
    expect((await getList(made.id, me.cookie)).status).toBe(404);
    expect(await mine(me.cookie)).toEqual([]);
    expect(itemCount(made.id)).toBe(0);
    expect(listRows()[0]).toMatchObject({ name: '', is_public: 0 });
    expect(listRows()[0]!.deleted_at).not.toBeNull();
  });

  it('signed out is 401 everywhere', async () => {
    for (const [m, p] of [['GET', '/api/me/lists'], ['POST', '/api/lists'], ['GET', '/api/lists/x'], ['PATCH', '/api/lists/x'], ['DELETE', '/api/lists/x'], ['PUT', '/api/lists/x/climbs/c1'], ['DELETE', '/api/lists/x/climbs/c1']] as const) {
      expect((await call(m, p)).status).toBe(401);
    }
  });

  it('remove a climb is idempotent and works on a retired one', async () => {
    const me = await player('Mat');
    const id = await make(me);
    f.db.exec(`insert into list_items (list_id, climb_id, added_at) values ('${id}', 'old', ${NOW})`);
    expect((await call('DELETE', `/api/lists/${id}/climbs/old`, me.cookie)).status).toBe(204);
    expect((await call('DELETE', `/api/lists/${id}/climbs/old`, me.cookie)).status).toBe(204);
    expect(itemCount(id)).toBe(0);
  });
});

describe('Review focus 1: the private list oracle', () => {
  it('a stranger gets byte-equal 404s for a private list and an unknown id', async () => {
    const a = await player('Ann');
    const b = await player('Bea');
    const L = await make(b);
    await add(L, 'c1', b.cookie);
    const ghost = crypto.randomUUID();
    const tries: [string, (id: string) => Response | Promise<Response>][] = [
      ['GET', (id) => getList(id, a.cookie)],
      ['PATCH bad body', (id) => call('PATCH', `/api/lists/${id}`, a.cookie, { nope: 1 })],
      ['PATCH filtered', (id) => call('PATCH', `/api/lists/${id}`, a.cookie, { name: 'you f a g g o t' })],
      ['DELETE', (id) => call('DELETE', `/api/lists/${id}`, a.cookie)],
      ['PUT retired', (id) => add(id, 'old', a.cookie)],
      ['PUT unknown climb', (id) => add(id, 'nope', a.cookie)],
      ['DELETE climb', (id) => call('DELETE', `/api/lists/${id}/climbs/c1`, a.cookie)],
    ];
    for (const [name, run] of tries) {
      const real = await shape(await run(L));
      const none = await shape(await run(ghost));
      expect(real.status, name).toBe(404);
      expect(real.cc, name).toBe('private, no-store');
      expect(JSON.parse(real.body), name).toEqual({ error: 'not_found' });
      expect(real, name).toEqual(none);
    }
    expect(itemCount(L)).toBe(1);
    expect(listRows().find((r) => r.id === L)).toMatchObject({ name: 'Warm up', deleted_at: null });
  });

  it('public opens it, private again closes it', async () => {
    const a = await player('Ann');
    const b = await player('Bea');
    const L = await make(b, 'Trip', true);
    expect((await getList(L, a.cookie)).status).toBe(200);
    await call('PATCH', `/api/lists/${L}`, b.cookie, { public: false });
    expect((await getList(L, a.cookie)).status).toBe(404);
    expect((await getList(L, b.cookie)).status).toBe(200);
  });

  it('POST /api/reports on a private list id is 404 target_not_found, equal to an unknown id', async () => {
    const a = await player('Ann');
    const b = await player('Bea');
    const L = await make(b);
    const post = (id: string) => call('POST', '/api/reports', a.cookie, { targetType: 'list', targetId: id, reason: 'spam' });
    const real = await shape(await post(L));
    const none = await shape(await post(crypto.randomUUID()));
    expect(real.status).toBe(404);
    expect(JSON.parse(real.body)).toEqual({ error: 'target_not_found' });
    expect(real).toEqual(none);
    await call('PATCH', `/api/lists/${L}`, b.cookie, { public: true });
    expect((await post(L)).status).toBe(200);
  });
});

describe('Review focus 2: retired climbs stay', () => {
  it('the page keeps live, archived and removed climbs in added order', async () => {
    const b = await player('Bea');
    const L = await make(b, 'All', true);
    f.db.exec(`insert into list_items (list_id, climb_id, added_at) values ('${L}', 'c1', 1), ('${L}', 'old', 2), ('${L}', 'gone', 3), ('${L}', 'ghost-row', 4)`);
    const res = await getList(L, b.cookie);
    expect(res.status).toBe(200);
    const page = ListPageSchema.parse(await res.json());
    expect(page.items.map((i) => [i.climbId, i.live])).toEqual([['c1', true], ['old', false], ['gone', false]]);
  });

  it('adding a retired climb is 409, an unknown one 404, one already in is 200 added:false', async () => {
    const b = await player('Bea');
    const L = await make(b);
    for (const c of ['old', 'gone']) {
      const res = await add(L, c, b.cookie);
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'climb_retired' });
    }
    const unknown = await add(L, 'nope', b.cookie);
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({ error: 'climb_not_found' });
    f.db.exec(`insert into list_items (list_id, climb_id, added_at) values ('${L}', 'old', 1)`);
    const again = await add(L, 'old', b.cookie);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ added: false, count: 1 });
    expect((await call('DELETE', `/api/lists/${L}/climbs/old`, b.cookie)).status).toBe(204);
    expect(itemCount(L)).toBe(0);
  });
});

describe('Review focus 3: owners and visibility', () => {
  it('a block either way is the unknown-id 404, and unblocking opens it', async () => {
    const a = await player('Ann');
    const b = await player('Bea');
    const LB = await make(b, 'B list', true);
    const LA = await make(a, 'A list', true);
    const ghost = await shape(await getList(crypto.randomUUID(), a.cookie));
    block(a.id, b.id);
    expect(await shape(await getList(LB, a.cookie))).toEqual(ghost);
    expect((await getList(LA, b.cookie)).status).toBe(404);
    f.db.exec('delete from blocks');
    block(b.id, a.id);
    expect(await shape(await getList(LB, a.cookie))).toEqual(ghost);
    expect((await getList(LA, b.cookie)).status).toBe(404);
    f.db.exec('delete from blocks');
    expect((await getList(LB, a.cookie)).status).toBe(200);
    expect((await getList(LA, b.cookie)).status).toBe(200);
  });

  it('show_name = 0 is "A climber" with no id, except for a crewmate', async () => {
    const a = await player('Ann');
    const b = await player('Bea');
    const L = await make(b, 'Mine', true);
    f.db.exec(`update players set show_name = 0 where id = '${b.id}'`);
    const res = await getList(L, a.cookie);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text).owner).toEqual({ id: null, name: 'A climber' });
    expect(text).not.toContain(b.id);
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr', 'sst', 'Crew', 'ABC234', '${a.id}', 0)`);
    f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr', '${a.id}', 0), ('cr', '${b.id}', 0)`);
    expect((await (await getList(L, a.cookie)).json() as { owner: object }).owner).toEqual({ id: b.id, name: 'Bea' });
  });

  it('a hold on the player reads "A climber"', async () => {
    const a = await player('Ann');
    const b = await player('Bea');
    const L = await make(b, 'Mine', true);
    hold('player', b.id);
    expect((await (await getList(L, a.cookie)).json() as { owner: object }).owner).toEqual({ id: null, name: 'A climber' });
  });

  it('a deleted, character or suspended owner is the 404; an expired suspension opens', async () => {
    const a = await player('Ann');
    const b = await player('Bea');
    const L = await make(b, 'Mine', true);
    f.db.exec(`update players set deleted_at = ${NOW} where id = '${b.id}'`);
    expect((await getList(L, a.cookie)).status).toBe(404);
    f.db.exec(`update players set deleted_at = null, is_character = 1 where id = '${b.id}'`);
    expect((await getList(L, a.cookie)).status).toBe(404);
    f.db.exec(`update players set is_character = 0, suspended_until = ${NOW + DAY} where id = '${b.id}'`);
    expect((await getList(L, a.cookie)).status).toBe(404);
    expect((await getList(L, b.cookie)).status).toBe(200);
    f.db.exec(`update players set suspended_until = ${NOW - 1000} where id = '${b.id}'`);
    expect((await getList(L, a.cookie)).status).toBe(200);
  });

  it("a private account's public lists open to its crew and earlier followers only, never across a block", async () => {
    const [a, b, c, d] = [await player('Ann'), await player('Bea'), await player('Cy'), await player('Di')];
    const L = await make(b, 'Mine', true);
    f.db.exec(`insert into follows (follower_id, followee_id, created_at) values ('${c.id}', '${b.id}', 0);
      update players set private_account = 1 where id = '${b.id}';
      insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Crew', 'ABC', '${d.id}', 0);
      insert into crew_members (crew_id, user_id, joined_at) values ('cr1', '${d.id}', 0), ('cr1', '${b.id}', 0)`);
    const unknown = await shape(await getList('nope', a.cookie));
    expect(await shape(await getList(L, a.cookie))).toEqual(unknown);
    expect((await getList(L, b.cookie)).status).toBe(200);
    expect((await getList(L, c.cookie)).status).toBe(200);
    expect((await getList(L, d.cookie)).status).toBe(200);
    block(b.id, c.id);
    expect((await getList(L, c.cookie)).status).toBe(404);
  });

  it('a hold on the list is a 404 for strangers and 200 for the owner; your own report hides it from you', async () => {
    const a = await player('Ann');
    const c = await player('Cy');
    const b = await player('Bea');
    const L = await make(b, 'Mine', true);
    expect((await getList(L, c.cookie)).status).toBe(200);
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rp1', '${a.id}', 'list', '${L}', 'spam', ${NOW})`);
    expect((await getList(L, a.cookie)).status).toBe(404);
    expect((await getList(L, c.cookie)).status).toBe(200);
    hold('list', L);
    expect((await getList(L, c.cookie)).status).toBe(404);
    expect((await getList(L, b.cookie)).status).toBe(200);
  });
});

describe('Review focus 4: caps and duplicates', () => {
  const seedLists = (owner: string, n: number, createdAt = NOW - 3 * HOUR) => {
    for (let i = 0; i < n; i++) f.db.exec(`insert into lists (id, owner_id, name, is_public, created_at, updated_at) values ('seed${owner}${i}', '${owner}', 'L${i}', 0, ${createdAt}, ${createdAt})`);
  };

  it('the 51st live list is 409 lists_full; deleting one frees a place', async () => {
    const me = await player('Mat');
    seedLists(me.id, LISTS_MAX);
    const res = await create(me.cookie, { name: 'One more' });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'lists_full', max: 50 });
    expect((await call('DELETE', `/api/lists/seed${me.id}0`, me.cookie)).status).toBe(204);
    expect((await create(me.cookie, { name: 'One more' })).status).toBe(201);
  });

  it('the 11th create in an hour is 429, even after deleting', async () => {
    const me = await player('Mat');
    for (let i = 0; i < 10; i++) {
      const id = await make(me, `L${i}`);
      if (i < 3) await call('DELETE', `/api/lists/${id}`, me.cookie);
    }
    const res = await create(me.cookie, { name: 'Eleven' });
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
  });

  it('ten parallel creates at 49 lists leave exactly 50', async () => {
    const me = await player('Mat');
    seedLists(me.id, 49);
    const res = await Promise.all(Array.from({ length: 10 }, (_, i) => create(me.cookie, { name: `P${i}` })));
    expect(res.filter((r) => r.status === 201)).toHaveLength(1);
    expect(listRows().filter((r) => r.deleted_at === null && r.owner_id === me.id)).toHaveLength(50);
  });

  it('a full list: a new climb is 409 list_full, one already in is 200 added:false', async () => {
    const me = await player('Mat');
    const L = await make(me);
    f.db.exec('begin');
    for (let i = 0; i < LIST_ITEMS_MAX; i++) {
      const id = `x${i}`;
      f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, set_at) values ('${id}', 's1', ${100 + i}, 0, 0, 'V1', 1, '#111111', '[]', 0, ${NOW})`);
      f.db.exec(`insert into list_items (list_id, climb_id, added_at) values ('${L}', '${id}', ${i})`);
    }
    f.db.exec('commit');
    const full = await add(L, 'c1', me.cookie);
    expect(full.status).toBe(409);
    expect(await full.json()).toEqual({ error: 'list_full', max: 200 });
    const dup = await add(L, 'x5', me.cookie);
    expect(dup.status).toBe(200);
    expect(await dup.json()).toEqual({ added: false, count: 200 });
  });

  it('adding the same climb twice in parallel leaves one row and two 200s', async () => {
    const me = await player('Mat');
    const L = await make(me);
    const res = await Promise.all([add(L, 'c1', me.cookie), add(L, 'c1', me.cookie)]);
    expect(res.map((r) => r.status)).toEqual([200, 200]);
    expect(itemCount(L)).toBe(1);
  });
});

describe('Review focus 5: names, suspension, game-off', () => {
  it('a NEVER word, a mixed-script name and a 41-character name are refused, on create and rename', async () => {
    const me = await player('Mat');
    const L = await make(me);
    for (const name of ['you f a g g o t', 'раper nо']) {
      for (const res of [await create(me.cookie, { name }), await call('PATCH', `/api/lists/${L}`, me.cookie, { name })]) {
        expect(res.status).toBe(400);
        const text = await res.text();
        expect(JSON.parse(text)).toEqual({ error: 'name_not_allowed' });
        expect(text).not.toMatch(/g g o t/);
      }
    }
    for (const res of [await create(me.cookie, { name: 'x'.repeat(41) }), await call('PATCH', `/api/lists/${L}`, me.cookie, { name: 'x'.repeat(41) })]) {
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid', field: 'name', max: 40 });
    }
    expect(listRows()).toHaveLength(1);
  });

  it('a suspended climber cannot create or patch (403) but can add', async () => {
    const me = await player('Mat');
    const L = await make(me);
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${me.id}'`);
    const made = await create(me.cookie, { name: 'New' });
    expect(made.status).toBe(403);
    expect(await made.json()).toEqual({ error: 'suspended' });
    expect((await call('PATCH', `/api/lists/${L}`, me.cookie, { name: 'Renamed' })).status).toBe(403);
    expect((await call('PATCH', `/api/lists/${L}`, me.cookie, { public: true })).status).toBe(403);
    expect((await add(L, 'c1', me.cookie)).status).toBe(200);
  });

  it('youSent follows REAL_SEND: game-off counts, held and voided do not', async () => {
    const me = await player('Mat');
    const L = await make(me);
    for (const c of ['c1', 'c2', 'c3']) await add(L, c, me.cookie);
    send(me.id, 'c1', { counts: false, reason: 'game_off' });
    send(me.id, 'c2', { holdUntil: NOW + DAY });
    send(me.id, 'c3');
    f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) select id, user_id, client_id, ${NOW} from ascents where climb_id = 'c3'`);
    const page = ListPageSchema.parse(await (await getList(L, me.cookie)).json());
    expect(page.items.map((i) => [i.climbId, i.youSent])).toEqual([['c1', true], ['c2', false], ['c3', false]]);
  });

  it('a hidden grade reads the placeholder label', async () => {
    const me = await player('Mat');
    const L = await make(me);
    await add(L, 'c1', me.cookie);
    f.db.exec(`insert into setter_gyms (gym_id, hide_grades_days, hide_grades_days_rope) values ('sst', 30, 30)`);
    f.db.exec(`update sets set started_at = ${NOW - 5 * DAY} where id = 's1'`);
    const page = ListPageSchema.parse(await (await getList(L, me.cookie)).json());
    expect(page.items[0]!.grade).toBe(gradeLabelOf(null, 'boulder'));
  });
});

/** Measured: 10 statements for a one-gym list of 3 climbs. */
const BUDGET = 10;

describe('fix wave', () => {
  it('invisible names are 400 invalid', async () => {
    const me = await player('Mat');
    for (const name of ['\u200b', 'ab\u202ecd', 'a\nb']) expect((await create(me.cookie, { name })).status).toBe(400);
  });

  it('a bad body names the failing field', async () => {
    const me = await player('Mat');
    const L = await make(me);
    expect(await (await create(me.cookie, { name: 'ok', public: 'yes' })).json()).toMatchObject({ error: 'invalid', field: 'public' });
    expect(await (await call('PATCH', `/api/lists/${L}`, me.cookie, { public: 'x' })).json()).toMatchObject({ field: 'public' });
  });

  it('a suspended owner gets 403 before a 400 on PATCH, a stranger still the 404', async () => {
    const me = await player('Mat');
    const other = await player('Bea');
    const L = await make(me);
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${me.id}'`);
    expect((await call('PATCH', `/api/lists/${L}`, me.cookie, {})).status).toBe(403);
    expect((await call('PATCH', `/api/lists/${L}`, other.cookie, {})).status).toBe(404);
  });

  it('the write guards hold when the list is deleted after the ownership check', async () => {
    const me = await player('Mat');
    const L = await make(me);
    f.db.exec(`update lists set deleted_at = ${NOW}, name = '' where id = '${L}'`);
    // The SQL itself: an insert and an update against a deleted list change nothing.
    const ins = f.db.prepare(`INSERT INTO list_items (list_id, climb_id, added_at) SELECT ?1, 'c1', 1 WHERE EXISTS (SELECT 1 FROM lists WHERE id = ?1 AND deleted_at IS NULL)`).run(L);
    expect(ins.changes).toBe(0);
    expect((await add(L, 'c1', me.cookie)).status).toBe(404);
    expect((await call('PATCH', `/api/lists/${L}`, me.cookie, { public: true })).status).toBe(404);
    expect(itemCount(L)).toBe(0);
  });

  it('a 200-climb list reads whole, with youSent across chunks', async () => {
    const me = await player('Mat');
    const L = await make(me);
    f.db.exec('begin');
    for (let i = 0; i < LIST_ITEMS_MAX; i++) {
      f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, set_at) values ('y${i}', 's1', ${300 + i}, 0, 0, 'V1', 1, '#111111', '[]', 0, ${NOW})`);
      f.db.exec(`insert into list_items (list_id, climb_id, added_at) values ('${L}', 'y${i}', ${i})`);
    }
    f.db.exec('commit');
    send(me.id, 'y0');
    send(me.id, 'y199');
    const page = ListPageSchema.parse(await (await getList(L, me.cookie)).json());
    expect(page.items).toHaveLength(200);
    expect(page.items.filter((i) => i.youSent).map((i) => i.climbId)).toEqual(['y0', 'y199']);
  });
});

describe('statement count', () => {
  it('a one-gym list of 3 climbs reads in a bounded number of statements', async () => {
    const me = await player('Mat');
    const L = await make(me, 'Three', true);
    for (const c of ['c1', 'c2', 'c3']) await add(L, c, me.cookie);
    const real = f.env.DB.prepare.bind(f.env.DB);
    let n = 0;
    (f.env.DB as { prepare: unknown }).prepare = (sql: string) => {
      n++;
      return real(sql);
    };
    expect((await getList(L, me.cookie)).status).toBe(200);
    (f.env.DB as { prepare: unknown }).prepare = real;
    expect(n).toBeLessThanOrEqual(BUDGET);
  });
});

