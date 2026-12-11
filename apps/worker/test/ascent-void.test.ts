// K6 task 1: DELETE (a void row) and PATCH (day, note) on /api/me/ascents/:id. The ascents row is never deleted.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import { purgeDeleted } from '../src/purge';
import { gymNoonMs } from '../src/visits';
import { DAY, HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const TODAY = '2026-11-18'; // NOW is 12:00 Chicago
const TZ = 'America/Chicago';
let f: Fixture;
let ip = 0;
let seq = 0;
const UUID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const room = { getState: async () => ({ layers: [], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {}, rebuild: async () => [], applyAscents: async () => [] };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 5 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.9.0.${++ip % 250}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    f.env,
  );

async function player(name: string, profile = true) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  if (profile) await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

/** A send of a fresh climb an hour ago; `counted: false` makes it a back-dated style send that took no territory. */
const send = (user: string, { counted = true, at = NOW - HOUR }: { counted?: boolean; at?: number } = {}) => {
  const n = ++seq;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('c${n}', 's1', ${n}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, geo_json, note, counts_for_territory)
    values ('a${n}', '${UUID(n)}', '${user}', 'c${n}', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${at}, ${at}, 'verified', '{"lat":1}', 'old note', ${counted ? 1 : 0})`);
  if (counted) f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x${n}', '${user}', 'sst', 30, 'send', 'a${n}', ${at})`);
  return { id: `a${n}`, clientId: UUID(n), climbId: `c${n}` };
};
const del = (id: string, cookie?: string) => call('DELETE', `/api/me/ascents/${id}`, undefined, cookie);
const patch = (id: string, body: unknown, cookie?: string) => call('PATCH', `/api/me/ascents/${id}`, body, cookie);
const n = (sql: string) => (f.db.prepare(sql).get() as { n: number }).n;
const row = (id: string) => f.db.prepare('select * from ascents where id = ?').get(id) as Record<string, unknown>;

describe('DELETE /api/me/ascents/:id', () => {
  it('voids the send: one void row, the ascent stays, note and position clear, nothing in the ledgers moves', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    f.db.exec(`insert into player_tiers (user_id, gym_id, tier) values ('${a.id}', 'sst', 'CORE')`);
    const xpBefore = f.db.prepare('select * from xp_ledger').all();
    const tiersBefore = f.db.prepare('select * from player_tiers').all();
    const res = await del(s.id, a.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(f.db.prepare('select ascent_id, user_id, client_id, voided_at from ascent_voids').all()).toEqual([
      { ascent_id: s.id, user_id: a.id, client_id: s.clientId, voided_at: NOW },
    ]);
    expect(row(s.id)).toMatchObject({ id: s.id, note: null, geo_json: null, counts_for_territory: 1 });
    expect(f.db.prepare('select * from xp_ledger').all()).toEqual(xpBefore);
    expect(f.db.prepare('select * from player_tiers').all()).toEqual(tiersBefore);
  });

  it('a second delete answers 200 and writes nothing more', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    expect((await del(s.id, a.cookie)).status).toBe(200);
    expect((await del(s.id, a.cookie)).status).toBe(200);
    expect(n('select count(*) n from ascent_voids')).toBe(1);
  });

  it('404 no_send for another player\'s send and an unknown id; 401 signed out; 403 without a profile or when suspended', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const s = send(a.id);
    for (const id of [s.id, 'nope']) {
      const res = await del(id, b.cookie);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'no_send' });
    }
    expect(n('select count(*) n from ascent_voids')).toBe(0);
    expect((await del(s.id)).status).toBe(401);
    const bare = await player('Bare', false);
    expect((await del(s.id, bare.cookie)).status).toBe(403);
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${a.id}'`);
    expect((await del(s.id, a.cookie)).status).toBe(403);
    expect(n('select count(*) n from ascent_voids')).toBe(0);
  });

  it('allows 30 deletes in an hour, refuses the 31st with 429, and works again an hour later', async () => {
    const a = await player('Ada');
    for (let i = 0; i < 30; i++) f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('gone${i}', '${a.id}', 'cg${i}', ${NOW - i * 1000})`);
    const s = send(a.id);
    const res = await del(s.id, a.cookie);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(n(`select count(*) n from ascent_voids where ascent_id = '${s.id}'`)).toBe(0);
    expect(row(s.id).note).toBe('old note');
    vi.setSystemTime(NOW + HOUR + 1000);
    expect((await del(s.id, a.cookie)).status).toBe(200);
    expect(n(`select count(*) n from ascent_voids where ascent_id = '${s.id}'`)).toBe(1);
  });

  it('ascents stay append-only for a live player; ascent_voids rows cannot be updated, and delete only after the account is deleted', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    await del(s.id, a.cookie);
    expect(() => f.db.exec(`delete from ascents where id = '${s.id}'`)).toThrow(/append-only/);
    expect(() => f.db.exec(`update ascent_voids set voided_at = 1`)).toThrow(/ascent_voids is append-only/);
    expect(() => f.db.exec(`delete from ascent_voids`)).toThrow(/ascent_voids is append-only/);
    f.db.exec(`update players set deleted_at = ${NOW} where id = '${a.id}'`);
    f.db.exec(`delete from ascent_voids`);
    f.db.exec(`delete from ascents where id = '${s.id}'`);
    expect(n('select count(*) n from ascent_voids')).toBe(0);
  });

  it('a replayed log of the voided send comes back accepted, and nothing is written', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    await del(s.id, a.cookie);
    const counts = () => [n('select count(*) n from ascents'), n('select count(*) n from xp_ledger'), n('select count(*) n from ascent_voids')];
    const before = counts();
    const res = await call('POST', '/api/log', { gym: 'sst', sends: [{ clientId: s.clientId, climbId: s.climbId, isFlash: false, isRepeat: false, tappedAt: NOW - HOUR, geo: null }] }, a.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { accepted: { clientId: string; ascentId: string }[]; rejected: unknown[] };
    expect(body.accepted).toMatchObject([{ clientId: s.clientId, ascentId: s.id }]);
    expect(body.rejected).toEqual([]);
    expect(counts()).toEqual(before);
  });

  it('logging the climb again after deleting its counted send is a repeat: no second XP row', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    await del(s.id, a.cookie);
    const res = await call('POST', '/api/log', { gym: 'sst', sends: [{ clientId: '11111111-1111-4111-8111-111111111111', climbId: s.climbId, isFlash: false, isRepeat: false, tappedAt: NOW - 60_000, geo: null }] }, a.cookie);
    expect(res.status).toBe(200);
    expect(f.db.prepare("select is_repeat from ascents where client_id = '11111111-1111-4111-8111-111111111111'").get()).toEqual({ is_repeat: 1 });
    expect(n('select count(*) n from xp_ledger')).toBe(1);
  });
});

describe('PATCH /api/me/ascents/:id', () => {
  it('stores a note on a live send (trimmed); an empty note clears it', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    const res = await patch(s.id, { note: '  new beta  ' }, a.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, sessionId: `${a.id}:sst:${TODAY}` });
    expect(row(s.id).note).toBe('new beta');
    expect((await patch(s.id, { note: '' }, a.cookie)).status).toBe(200);
    expect(row(s.id).note).toBeNull();
  });

  it('a voided send answers 404 no_send and keeps no note', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    await del(s.id, a.cookie);
    const res = await patch(s.id, { note: 'back again' }, a.cookie);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'no_send' });
    expect(row(s.id).note).toBeNull();
  });

  it('401 signed out, 404 for another player or an unknown id, 403 when suspended', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const s = send(a.id);
    expect((await patch(s.id, { note: 'x' })).status).toBe(401);
    expect((await patch(s.id, { note: 'x' }, b.cookie)).status).toBe(404);
    expect((await patch('nope', { note: 'x' }, a.cookie)).status).toBe(404);
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${a.id}'`);
    expect((await patch(s.id, { note: 'x' }, a.cookie)).status).toBe(403);
    expect(row(s.id).note).toBe('old note');
  });

  it('moves a send that took no territory to a past day at gym noon, and reports that day\'s session', async () => {
    const a = await player('Ada');
    const s = send(a.id, { counted: false });
    const res = await patch(s.id, { day: '2026-11-15' }, a.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, sessionId: `${a.id}:sst:2026-11-15` });
    expect(row(s.id).effective_at).toBe(gymNoonMs('2026-11-15', TZ));
  });

  it('day = today puts the send at or before now, on today', async () => {
    const a = await player('Ada');
    const s = send(a.id, { counted: false, at: gymNoonMs('2026-11-15', TZ) });
    const res = await patch(s.id, { day: TODAY }, a.cookie);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { sessionId: string }).sessionId).toBe(`${a.id}:sst:${TODAY}`);
    expect(row(s.id).effective_at as number).toBeLessThanOrEqual(NOW);
    expect(row(s.id).effective_at as number).toBeGreaterThan(NOW - DAY);
  });

  it('refuses a day on a send that took territory (409 day_locked) or holds one, and changes nothing', async () => {
    const a = await player('Ada');
    const counted = send(a.id);
    const res = await patch(counted.id, { day: '2026-11-15' }, a.cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'day_locked' });
    expect(row(counted.id).effective_at).toBe(NOW - HOUR);
    const held = send(a.id, { counted: false });
    f.db.exec(`update ascents set hold_until = ${NOW + DAY} where id = '${held.id}'`);
    expect((await patch(held.id, { day: '2026-11-15' }, a.cookie)).status).toBe(409);
  });

  it('400 bad_day for a future day, 90 days back, before the set started, or a day that does not exist', async () => {
    const a = await player('Ada');
    const s = send(a.id, { counted: false });
    for (const day of ['2026-11-19', '2026-08-20', '2026-11-12', '2026-02-30']) {
      const res = await patch(s.id, { day }, a.cookie);
      expect(res.status, day).toBe(400);
      expect(await res.json()).toEqual({ error: 'bad_day' });
    }
    expect(row(s.id).effective_at).toBe(NOW - HOUR);
  });

  it('400 invalid for an empty body, a malformed day or a note over 500', async () => {
    const a = await player('Ada');
    const s = send(a.id, { counted: false });
    for (const body of [{}, { day: '15 Nov' }, { note: 'x'.repeat(501) }]) {
      const res = await patch(s.id, body, a.cookie);
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ error: 'invalid' });
    }
  });
});

describe('PUT /api/me/sends/:clientId/note on a voided send', () => {
  it('answers 200 and leaves the note null', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    await del(s.id, a.cookie);
    const res = await call('PUT', `/api/me/sends/${s.clientId}/note`, { note: 'late' }, a.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(row(s.id).note).toBeNull();
    expect((await call('PUT', '/api/me/sends/nope/note', { note: 'x' }, a.cookie)).status).toBe(404);
  });
});

describe('purge', () => {
  it('removes the player\'s voids and ascents together', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    await del(s.id, a.cookie);
    f.db.exec(`update players set deleted_at = ${NOW - 40 * DAY} where id = '${a.id}'`);
    await purgeDeleted(f.env, NOW);
    expect(n('select count(*) n from ascent_voids')).toBe(0);
    expect(n('select count(*) n from ascents')).toBe(0);
  });
});
