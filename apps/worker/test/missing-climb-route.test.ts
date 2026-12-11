// K23: POST /api/missing-climbs. A climber says a climb on a wall isn't in the app; it lands in /admin/reports as 'missing_climb'.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminReportsSchema } from '@vekt/shared';
import { app } from '../src/index';
import { purgeDeleted } from '../src/purge';
import { MISSING_CLIMB_PER_DAY, MISSING_CLIMB_PER_HOUR } from '../src/routes/missingClimb';
import { DAY, HOUR, NOW, addMemorial, addPlayer, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  for (let i = 3; i <= 30; i++) f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('w${i}', 'sst', 'Wall ${i}', '[]', '{}', ${i})`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.7.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    f.env,
  );

async function player(name: string) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  const { email } = f.db.prepare('select email from user where id = ?').get(id) as { email: string };
  return { cookie, id, email };
}
type P = Awaited<ReturnType<typeof player>>;

const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T;
const miss = (by: P, wallId: string, extra: Record<string, unknown> = {}, gym = 'sst') => call('POST', '/api/missing-climbs', { gym, wallId, ...extra }, by.cookie);
const rows = (id?: string) =>
  f.db.prepare(`select reporter_id, target_id, note, created_at from reports where target_type = 'missing_climb' ${id ? `and reporter_id = '${id}'` : ''} order by created_at, target_id`).all() as {
    reporter_id: string; target_id: string; note: string | null; created_at: number;
  }[];
const owner = (p: P) => {
  (f.env as { OWNER_EMAILS?: string }).OWNER_EMAILS = ` other@example.invalid , ${p.email.toUpperCase()} `;
  return p;
};
type AdminList = { items: { targetType: string; targetId: string; label: string; held: boolean; reports: { reason: string; note: string | null; at: number }[] }[] };
const adminList = async (p: P) => json<AdminList>(await call('GET', '/api/admin/reports', undefined, p.cookie));
const resolve = (p: P, targetType: string, targetId: string, action: string) => call('POST', '/api/admin/reports/resolve', { targetType, targetId, action }, p.cookie);
const advance = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe('a plain report', () => {
  it('lands in the owner list as Missing climb with wall, gym and note, and Seen clears it', async () => {
    const p = await player('Ada');
    const boss = owner(await player('Boss'));
    const res = await miss(p, 'w1', { note: 'Orange V4 left of the arete' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(rows(p.id)).toEqual([{ reporter_id: p.id, target_id: 'w1', note: 'Orange V4 left of the arete', created_at: NOW }]);

    const list = await adminList(boss);
    expect(AdminReportsSchema.safeParse(list).success).toBe(true);
    expect(list.items).toEqual([
      { targetType: 'missing_climb', targetId: 'w1', label: 'The Arch, SST', held: false, reports: [{ reason: 'missing_climb', note: 'Orange V4 left of the arete', at: NOW }] },
    ]);
    expect((await resolve(boss, 'missing_climb', 'w1', 'keep')).status).toBe(200);
    expect((await adminList(boss)).items).toEqual([]);
  });

  it('responses carry no player id or email, and mine lists the report', async () => {
    const p = await player('Ada');
    const res = await miss(p, 'w1', { note: 'x' });
    const raw = await res.text();
    expect(raw).not.toContain(p.id);
    expect(raw).not.toContain(p.email);
    expect(await json(await call('GET', '/api/reports/mine', undefined, p.cookie))).toEqual({ items: [{ targetType: 'missing_climb', targetId: 'w1' }] });
  });

  it('is equal with the game off and on', async () => {
    const out: unknown[] = [];
    for (const off of ['*', '']) {
      (f.env as { GAME_OFF_GYMS?: string }).GAME_OFF_GYMS = off;
      const p = await player(`P${off === '*' ? 'a' : 'b'}`);
      const res = await miss(p, 'w1');
      out.push([res.status, await res.json()]);
    }
    expect(out[0]).toEqual(out[1]);
  });

  it('no note is stored as null, and a blank note too', async () => {
    const p = await player('Ada');
    expect((await miss(p, 'w1')).status).toBe(200);
    expect((await miss(p, 'w2', { note: '   ' })).status).toBe(200);
    expect(rows(p.id).map((r) => r.note)).toEqual([null, null]);
  });

  it('signed out is 401', async () => {
    expect((await call('POST', '/api/missing-climbs', { gym: 'sst', wallId: 'w1' })).status).toBe(401);
  });
});

describe('spam: dedupe, rate limit, suspended', () => {
  it('a same-day repeat is 200, changes nothing, and keeps the first note', async () => {
    const p = await player('Ada');
    expect((await miss(p, 'w1', { note: 'first' })).status).toBe(200);
    advance(30 * 60_000);
    const again = await miss(p, 'w1', { note: 'second' });
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ ok: true });
    expect(rows(p.id)).toEqual([{ reporter_id: p.id, target_id: 'w1', note: 'first', created_at: NOW }]);
  });

  it('after 25 hours a repeat replaces the row and shows in the queue again', async () => {
    const p = await player('Ada');
    const boss = owner(await player('Boss'));
    await miss(p, 'w1', { note: 'first' });
    advance(25 * HOUR);
    expect((await miss(p, 'w1', { note: 'third' })).status).toBe(200);
    expect(rows(p.id)).toEqual([{ reporter_id: p.id, target_id: 'w1', note: 'third', created_at: NOW + 25 * HOUR }]);
    const list = await adminList(boss);
    expect(list.items.map((i) => [i.targetId, i.reports[0]?.note])).toEqual([['w1', 'third']]);
  });

  it('after the owner marked the wall Seen, a repeat replaces the row at once', async () => {
    const p = await player('Ada');
    const boss = owner(await player('Boss'));
    await miss(p, 'w1', { note: 'first' });
    advance(60_000);
    await resolve(boss, 'missing_climb', 'w1', 'keep');
    advance(60_000);
    expect((await miss(p, 'w1', { note: 'again' })).status).toBe(200);
    expect(rows(p.id)[0]).toMatchObject({ note: 'again', created_at: NOW + 120_000 });
    expect((await adminList(boss)).items.map((i) => i.targetId)).toEqual(['w1']);
  });

  it('a re-report in the same millisecond as Seen still shows in the queue', async () => {
    const p = await player('Ada');
    const boss = owner(await player('Boss'));
    await miss(p, 'w1', { note: 'first' });
    await resolve(boss, 'missing_climb', 'w1', 'keep'); // clock is frozen: same ms
    expect((await miss(p, 'w1', { note: 'again' })).status).toBe(200);
    expect((await adminList(boss)).items.map((i) => i.reports[0]?.note)).toEqual(['again']);
  });

  it('signed-out errors carry no-store too', async () => {
    const res = await call('POST', '/api/missing-climbs', { gym: 'sst', wallId: 'w1' });
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('five different walls in an hour are fine and the sixth is 429', async () => {
    const p = await player('Ada');
    for (let i = 1; i <= MISSING_CLIMB_PER_HOUR; i++) expect((await miss(p, `w${i}`)).status).toBe(200);
    const sixth = await miss(p, 'w6');
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toEqual({ error: 'rate_limited' });
    expect(rows(p.id)).toHaveLength(MISSING_CLIMB_PER_HOUR);
    advance(61 * 60_000);
    expect((await miss(p, 'w6')).status).toBe(200);
  });

  it('twenty in a day (spread over hours) are fine and the 21st is 429', async () => {
    const p = await player('Ada');
    let n = 0;
    for (let batch = 0; batch < 4; batch++) {
      for (let i = 0; i < MISSING_CLIMB_PER_HOUR; i++) expect((await miss(p, `w${++n}`)).status).toBe(200);
      advance(61 * 60_000);
    }
    expect(n).toBe(MISSING_CLIMB_PER_DAY);
    expect((await miss(p, 'w21')).status).toBe(429);
    expect(rows(p.id)).toHaveLength(MISSING_CLIMB_PER_DAY);
    advance(DAY);
    expect((await miss(p, 'w21')).status).toBe(200);
  });

  it('ten parallel reports on ten walls leave exactly five rows', async () => {
    const p = await player('Ada');
    const out = await Promise.all(Array.from({ length: 10 }, (_, i) => miss(p, `w${i + 1}`)));
    expect(out.filter((r) => r.status === 200)).toHaveLength(5);
    expect(out.filter((r) => r.status === 429)).toHaveLength(5);
    expect(rows(p.id)).toHaveLength(5);
  });

  it('missing-climb reports do not use the generic budget, and abuse reports do not block them', async () => {
    const p = await player('Ada');
    let n = 0;
    for (let batch = 0; batch < 4; batch++) {
      for (let i = 0; i < MISSING_CLIMB_PER_HOUR; i++) await miss(p, `w${++n}`);
      advance(61 * 60_000);
    }
    expect(rows(p.id)).toHaveLength(20);
    addPlayer(f.db, 'victim', 'Victim');
    expect((await call('POST', '/api/reports', { targetType: 'player', targetId: 'victim', reason: 'spam' }, p.cookie)).status).toBe(200);

    const q = await player('Bo');
    for (let i = 0; i < 20; i++) {
      addPlayer(f.db, `t${i}`, `T${i}`);
      expect((await call('POST', '/api/reports', { targetType: 'player', targetId: `t${i}`, reason: 'spam' }, q.cookie)).status).toBe(200);
    }
    expect((await call('POST', '/api/reports', { targetType: 'player', targetId: 'victim', reason: 'spam' }, q.cookie)).status).toBe(429);
    expect((await miss(q, 'w1')).status).toBe(200);
  });

  it('a suspended player gets 403 suspended and no row', async () => {
    const p = await player('Ada');
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${p.id}'`);
    const res = await miss(p, 'w1', { note: 'x' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'suspended' });
    expect(rows()).toEqual([]);
  });

  it('a same-day repeat costs at most 7 statements', async () => {
    const p = await player('Ada');
    await miss(p, 'w1');
    const real = f.env.DB.prepare.bind(f.env.DB);
    let n = 0;
    (f.env.DB as { prepare: unknown }).prepare = (sql: string) => (n++, real(sql));
    expect((await miss(p, 'w1', { note: 'again' })).status).toBe(200);
    (f.env.DB as { prepare: unknown }).prepare = real;
    // requirePlayer 3 (session, user, player), suspended 1, wall lookup 1, upsert 1, follow-up read 1.
    expect(n).toBeLessThanOrEqual(7);
  });
});

describe('note text', () => {
  it('a NEVER-list word is 400 note_not_allowed, names no word, writes no row', async () => {
    const p = await player('Ada');
    const res = await miss(p, 'w1', { note: 'nigger on the arete' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'note_not_allowed' });
    expect(rows()).toEqual([]);
  });

  it.each([
    ['invisible only', '​‌⁠'],
    ['bidi override', 'Orange‮ V4'],
    ['bidi isolate', '⁦x'],
    ['tab', 'a\tb'],
    ['crlf', 'a\r\nb'],
    ['Hangul filler only', 'ㅤ'],
    ['201 characters', 'a'.repeat(201)],
  ])('%s is 400 invalid on note', async (_n, note) => {
    const p = await player('Ada');
    const res = await miss(p, 'w1', { note });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid', field: 'note' });
    expect(rows()).toEqual([]);
  });

  it('keeps a newline and the emoji joiner', async () => {
    const p = await player('Ada');
    expect((await miss(p, 'w1', { note: 'Orange V4\nleft of the arete' })).status).toBe(200);
    expect((await miss(p, 'w2', { note: 'Pink \u{1F9D7}‍♀️' })).status).toBe(200);
    expect(rows(p.id).map((r) => r.note)).toEqual(['Orange V4\nleft of the arete', 'Pink \u{1F9D7}‍♀️']);
  });

  it('the generic door refuses missing_climb', async () => {
    const p = await player('Ada');
    for (const reason of ['missing_climb', 'other']) {
      const res = await call('POST', '/api/reports', { targetType: 'missing_climb', targetId: 'w1', reason }, p.cookie);
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ error: 'invalid' });
    }
    expect(rows()).toEqual([]);
  });
});

describe('wall and gym', () => {
  const noStore = (r: Response) => expect(r.headers.get('cache-control')).toBe('private, no-store');

  it('an unknown wall is 404 wall_not_found', async () => {
    const p = await player('Ada');
    const res = await miss(p, 'nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'wall_not_found' });
    noStore(res);
    expect(rows()).toEqual([]);
  });

  it("another gym's wall is 404 for the wrong gym and 200 for the right one", async () => {
    addMemorial(f.db);
    const p = await player('Ada');
    const wrong = await miss(p, 'memorial-w1');
    expect(wrong.status).toBe(404);
    expect(await wrong.json()).toEqual({ error: 'wall_not_found' });
    noStore(wrong);
    expect((await miss(p, 'memorial-w1', {}, 'memorial')).status).toBe(200);
    expect(rows(p.id).map((r) => r.target_id)).toEqual(['memorial-w1']);
  });

  it('a malformed slug is 400 on gym; a well-formed slug with no gym is 404 gym_not_found', async () => {
    const p = await player('Ada');
    const bad = await miss(p, 'w1', {}, 'NOPE!');
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: 'invalid', field: 'gym' });
    noStore(bad);
    for (const gym of ['nowhere', 'memorial']) {
      const res = await miss(p, 'w1', {}, gym);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'gym_not_found' });
      noStore(res);
    }
    expect(rows()).toEqual([]);
  });

  it('a retired wall is 404 wall_not_found', async () => {
    f.db.exec(`insert into setter_walls (wall_id, retired_at) values ('w2', ${NOW - DAY})`);
    const p = await player('Ada');
    const res = await miss(p, 'w2');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'wall_not_found' });
    expect(rows()).toEqual([]);
  });
});

describe('deleted and purged players', () => {
  it('a player inside the 30-day wait gets 403 deleted and no row', async () => {
    const p = await player('Ada');
    f.db.exec(`update players set deleted_at = ${NOW - DAY} where id = '${p.id}'`);
    const res = await miss(p, 'w1');
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: 'deleted' });
    expect(rows()).toEqual([]);
  });

  it('purge removes their rows and leaves another player on the same wall', async () => {
    const gone = await player('Gone');
    const other = await player('Other');
    const boss = owner(await player('Boss'));
    await miss(gone, 'w1', { note: 'mine' });
    await miss(other, 'w1', { note: 'theirs' });
    f.db.exec(`update players set deleted_at = ${NOW - 31 * DAY} where id = '${gone.id}'`);
    await purgeDeleted(f.env, NOW);
    expect(rows(gone.id)).toEqual([]);
    expect(rows(other.id)).toHaveLength(1);
    expect((await adminList(boss)).items.map((i) => i.reports.map((r) => r.note))).toEqual([['theirs']]);
  });
});

describe('the queue', () => {
  it('resolve remove on a missing climb is 400 action and touches nothing', async () => {
    const p = await player('Ada');
    const boss = owner(await player('Boss'));
    await miss(p, 'w1');
    for (const action of ['remove', 'suspend7', 'suspend_forever']) {
      const res = await resolve(boss, 'missing_climb', 'w1', action);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid', field: 'action' });
    }
    expect(rows(p.id)).toHaveLength(1);
    expect(f.db.prepare('select count(*) n from walls').get()).toEqual({ n: 30 });
    expect(f.db.prepare("select count(*) n from moderation_holds where target_type = 'missing_climb'").get()).toEqual({ n: 0 });
  });

  it('setter staff who are not owners get 404 on the admin list (the pinned departure)', async () => {
    const staff = await player('Staff');
    f.db.exec(`insert into setter_staff (id, gym_id, email, name, role, added_at) values ('st1', 'sst', '${staff.email}', 'Staff', 'setter', 0)`);
    owner(await player('Boss'));
    expect((await call('GET', '/api/admin/reports', undefined, staff.cookie)).status).toBe(404);
  });

  it('the report never creates a hold', async () => {
    const p = await player('Ada');
    await miss(p, 'w1');
    expect(f.db.prepare("select count(*) n from moderation_holds where target_type = 'missing_climb'").get()).toEqual({ n: 0 });
  });
});
