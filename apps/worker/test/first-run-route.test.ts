// K22: GET /api/me/checklist, POST /api/me/checklist/hide, POST /api/me/checklist/invited, PUT /api/me/body.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChecklistSchema } from '@vekt/shared';
import { app } from '../src/index';
import { DAY, HOUR, NOW, addPlayer, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 20 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, cookie?: string, body?: unknown) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.8.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    },
    f.env,
  );

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.8.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.8.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}
type P = Awaited<ReturnType<typeof player>>;

const list = async (p: P) => {
  const res = await call('GET', '/api/me/checklist', p.cookie);
  expect(res.status).toBe(200);
  return ChecklistSchema.parse(await res.json());
};
const row = (id: string) => f.db.prepare('select created_at, invited_at, checklist_hidden_at, height_cm, reach_cm from players where id = ?').get(id) as {
  created_at: number; invited_at: number | null; checklist_hidden_at: number | null; height_cm: number | null; reach_cm: number | null;
};
const body = (id: string) => f.db.prepare('select height_cm, reach_cm from players where id = ?').get(id);
const send = (user: string) => {
  const n = ++seq;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('c${n}', 's1', ${n}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('a${n}', 'ca${n}', '${user}', 'c${n}', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);
  return `a${n}`;
};
const voidSend = (id: string) => f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) select id, user_id, client_id, ${NOW} from ascents where id = '${id}'`);
const subscribe = (user: string) => f.db.exec(`insert into push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at) values ('ps${++seq}', '${user}', 'https://push.example/${seq}', 'k', 'a', ${NOW})`);
const nativeToken = (user: string) => f.db.exec(`insert into native_push_tokens (token, player_id, platform, created_at) values ('tok${++seq}', '${user}', 'ios', ${NOW})`);
const followReal = async (by: P, who: P) => expect((await call('POST', `/api/follows/${who.id}`, by.cookie)).status).toBe(200);
const setCreated = (id: string, at: number) => f.db.prepare('update players set created_at = ? where id = ?').run(at, id);

const NONE = { notifications: false, follow: false, climb: false, invite: false };

describe('checklist: who may ask', () => {
  it('signed out is 401 on all four routes', async () => {
    for (const [m, p] of [['GET', '/api/me/checklist'], ['POST', '/api/me/checklist/hide'], ['POST', '/api/me/checklist/invited'], ['PUT', '/api/me/body']] as const) {
      expect((await call(m, p)).status, `${m} ${p}`).toBe(401);
    }
  });

  it('an unfinished profile is 403 on all four routes', async () => {
    const res = await app.request(`${ORIGIN}/api/auth/preview`, {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.8.3.${++ip}` },
      body: JSON.stringify({ key: 'a'.repeat(32), name: 'Half' }),
    }, f.env);
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    for (const [m, p] of [['GET', '/api/me/checklist'], ['POST', '/api/me/checklist/hide'], ['POST', '/api/me/checklist/invited'], ['PUT', '/api/me/body']] as const) {
      const r = await call(m, p, cookie, m === 'PUT' ? { heightCm: null, reachCm: null } : undefined);
      expect(r.status, `${m} ${p}`).toBe(403);
      expect(await r.json()).toEqual({ error: 'profile_incomplete' });
    }
  });

  it('every answer is private, no-store and varies on Cookie', async () => {
    const me = await player('Mat');
    const all = [
      await call('GET', '/api/me/checklist', me.cookie),
      await call('POST', '/api/me/checklist/hide', me.cookie),
      await call('POST', '/api/me/checklist/invited', me.cookie),
      await call('PUT', '/api/me/body', me.cookie, { heightCm: 180, reachCm: null }),
      await call('PUT', '/api/me/body', me.cookie, { heightCm: 6, reachCm: null }),
    ];
    for (const r of all) {
      expect(r.headers.get('cache-control')).toBe('private, no-store');
      expect(r.headers.get('vary')).toMatch(/cookie/i);
    }
  });
});

describe('checklist: the steps', () => {
  it('a brand-new account shows the list with nothing done', async () => {
    const me = await player('Mat');
    expect(await list(me)).toEqual({ show: true, done: NONE });
    expect(row(me.id).checklist_hidden_at).toBeNull();
  });

  it('a browser push subscription ticks notifications, and so does a native token on its own', async () => {
    const a = await player('Ann');
    subscribe(a.id);
    expect(await list(a)).toEqual({ show: true, done: { ...NONE, notifications: true } });
    const b = await player('Bo');
    nativeToken(b.id);
    expect(await list(b)).toEqual({ show: true, done: { ...NONE, notifications: true } });
  });

  it('following a real climber ticks follow', async () => {
    const me = await player('Mat');
    const other = await player('Bo');
    await followReal(me, other);
    expect(await list(me)).toEqual({ show: true, done: { ...NONE, follow: true } });
    expect(await list(other)).toEqual({ show: true, done: NONE });
  });

  it('a logged send ticks climb', async () => {
    const me = await player('Mat');
    send(me.id);
    expect(await list(me)).toEqual({ show: true, done: { ...NONE, climb: true } });
  });

  it('POST invited ticks invite, and keeps the first time', async () => {
    const me = await player('Mat');
    expect(await (await call('POST', '/api/me/checklist/invited', me.cookie)).json()).toEqual({ ok: true });
    const first = row(me.id).invited_at;
    expect(first).toBe(NOW);
    vi.setSystemTime(NOW + HOUR);
    await call('POST', '/api/me/checklist/invited', me.cookie);
    expect(row(me.id).invited_at).toBe(first);
    expect(await list(me)).toEqual({ show: true, done: { ...NONE, invite: true } });
  });

  it('steps in any order: each read shows exactly what is done so far', async () => {
    const me = await player('Mat');
    const other = await player('Bo');
    send(me.id);
    expect((await list(me)).done).toEqual({ ...NONE, climb: true });
    await call('POST', '/api/me/checklist/invited', me.cookie);
    expect((await list(me)).done).toEqual({ ...NONE, climb: true, invite: true });
    await followReal(me, other);
    expect((await list(me)).done).toEqual({ ...NONE, climb: true, invite: true, follow: true });
    expect(row(me.id).checklist_hidden_at).toBeNull();
    subscribe(me.id);
    // The read that first sees all four still shows the list, with four ticks, and latches.
    expect(await list(me)).toEqual({ show: true, done: { notifications: true, follow: true, climb: true, invite: true } });
    expect(row(me.id).checklist_hidden_at).toBe(NOW);
    expect((await list(me)).show).toBe(false);
  });

  it('after the latch, deleting the only send does not bring the list back', async () => {
    const me = await player('Mat');
    const other = await player('Bo');
    const a = send(me.id);
    await call('POST', '/api/me/checklist/invited', me.cookie);
    await followReal(me, other);
    subscribe(me.id);
    expect((await list(me)).show).toBe(true);
    voidSend(a);
    const after = await list(me);
    expect(after.show).toBe(false);
    expect(after.done.climb).toBe(false);
  });

  it('a character, a deleted climber and a voided send do not tick', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'bot1', 'Bot');
    f.db.exec(`update players set is_character = 1 where id = 'bot1'`);
    f.db.exec(`insert into follows (follower_id, followee_id, created_at) values ('${me.id}', 'bot1', ${NOW})`);
    expect((await list(me)).done.follow).toBe(false);
    const gone = await player('Gone');
    await followReal(me, gone);
    expect((await list(me)).done.follow).toBe(true);
    f.db.exec(`update players set deleted_at = ${NOW} where id = '${gone.id}'`);
    expect((await list(me)).done.follow).toBe(false);
    voidSend(send(me.id));
    expect((await list(me)).done.climb).toBe(false);
    expect((await list(me)).show).toBe(true);
  });
});

describe('checklist: blocks and a racing latch', () => {
  it('a block in either direction stops a follow from counting', async () => {
    const me = await player('Mat');
    const a = await player('Ann');
    const b = await player('Bo');
    await followReal(me, a);
    await followReal(me, b);
    expect((await list(me)).done.follow).toBe(true);
    f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${me.id}', '${a.id}', ${NOW})`);
    expect((await list(me)).done.follow).toBe(true); // Bo still counts
    f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${b.id}', '${me.id}', ${NOW})`);
    expect((await list(me)).done.follow).toBe(false);
  });

  it('when another read latches between the SELECT and the UPDATE, this one answers show false', async () => {
    const me = await player('Mat');
    const other = await player('Bo');
    send(me.id);
    await call('POST', '/api/me/checklist/invited', me.cookie);
    await followReal(me, other);
    subscribe(me.id);
    const realPrepare = f.env.DB.prepare.bind(f.env.DB);
    (f.env.DB as { prepare: unknown }).prepare = (sql: string) => {
      if (sql.startsWith('UPDATE players SET checklist_hidden_at = ?1')) f.db.prepare('update players set checklist_hidden_at = ? where id = ?').run(NOW - 1, me.id);
      return realPrepare(sql);
    };
    expect(await list(me)).toEqual({ show: false, done: { notifications: true, follow: true, climb: true, invite: true } });
  });
});

describe('checklist: age and hide', () => {
  it('an account 31 days old gets show false, and 29 days still shows', async () => {
    const me = await player('Mat');
    setCreated(me.id, NOW - 31 * DAY);
    expect(await list(me)).toEqual({ show: false, done: NONE });
    setCreated(me.id, NOW - 29 * DAY);
    expect((await list(me)).show).toBe(true);
  });

  it('an old account that finishes all four is not latched', async () => {
    const me = await player('Mat');
    setCreated(me.id, NOW - 31 * DAY);
    send(me.id);
    await list(me);
    expect(row(me.id).checklist_hidden_at).toBeNull();
  });

  it('hide twice keeps the first time, and a second cookie for the same player sees it hidden', async () => {
    const me = await player('Mat');
    const again = await player('Mat');
    expect(again.id).toBe(me.id);
    expect(again.cookie).not.toBe(me.cookie);
    expect(await (await call('POST', '/api/me/checklist/hide', me.cookie)).json()).toEqual({ ok: true });
    expect(row(me.id).checklist_hidden_at).toBe(NOW);
    vi.setSystemTime(NOW + HOUR);
    await call('POST', '/api/me/checklist/hide', me.cookie);
    expect(row(me.id).checklist_hidden_at).toBe(NOW);
    expect((await list(me)).show).toBe(false);
    expect((await list(again)).show).toBe(false);
  });
});

describe('PUT /api/me/body', () => {
  const put = (p: P, b: unknown) => call('PUT', '/api/me/body', p.cookie, b);

  it('stores whole centimetres and answers with them', async () => {
    const me = await player('Mat');
    const res = await put(me, { heightCm: 187, reachCm: 239 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ heightCm: 187, reachCm: 239 });
    expect(body(me.id)).toMatchObject({ height_cm: 187, reach_cm: 239 });
  });

  it('accepts the bounds, and null clears a stored value', async () => {
    const me = await player('Mat');
    for (const b of [{ heightCm: 100, reachCm: 280 }, { heightCm: 250, reachCm: 100 }]) expect((await put(me, b)).status).toBe(200);
    expect(await (await put(me, { heightCm: null, reachCm: null })).json()).toEqual({ heightCm: null, reachCm: null });
    expect(body(me.id)).toMatchObject({ height_cm: null, reach_cm: null });
  });

  it('refuses units, types, a missing key and an extra key with 400 and the field, and writes nothing', async () => {
    const me = await player('Mat');
    await put(me, { heightCm: 170, reachCm: 175 });
    const before = body(me.id);
    const bad: [unknown, string][] = [
      [{ heightCm: 6, reachCm: 175 }, 'heightCm'],
      [{ heightCm: 70, reachCm: 175 }, 'heightCm'],
      [{ heightCm: 99, reachCm: 175 }, 'heightCm'],
      [{ heightCm: 251, reachCm: 175 }, 'heightCm'],
      [{ heightCm: -5, reachCm: 175 }, 'heightCm'],
      [{ heightCm: 180.5, reachCm: 175 }, 'heightCm'],
      [{ heightCm: '180', reachCm: 175 }, 'heightCm'],
      [{ heightCm: 1e9, reachCm: 175 }, 'heightCm'],
      [{ heightCm: true, reachCm: 175 }, 'heightCm'],
      [{ heightCm: 180, reachCm: 281 }, 'reachCm'],
      [{ heightCm: 180, reachCm: 99 }, 'reachCm'],
      [{ heightCm: 180 }, 'reachCm'],
      [{ reachCm: 180 }, 'heightCm'],
      [{ heightCm: 180, reachCm: 180, public: true }, 'body'],
      ['not json', 'body'],
      [null, 'body'],
    ];
    for (const [b, field] of bad) {
      const res = await put(me, b);
      expect(res.status, JSON.stringify(b)).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid', field });
      expect(body(me.id)).toEqual(before);
    }
  });

  it('the database refuses an out-of-range value written directly', async () => {
    const me = await player('Mat');
    expect(() => f.db.prepare('update players set height_cm = 6 where id = ?').run(me.id)).toThrow();
    expect(() => f.db.prepare('update players set reach_cm = 281 where id = ?').run(me.id)).toThrow();
    expect(() => f.db.prepare('update players set height_cm = 187, reach_cm = 239 where id = ?').run(me.id)).not.toThrow();
  });
});
