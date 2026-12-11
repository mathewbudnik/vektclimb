// PUT /api/me/sends/:clientId/note: a private note on a send (K5 task 3). Owner-only, never in the feed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionDetailSchema } from '@vekt/shared';
import { app } from '../src/index';
import { purgeDeleted } from '../src/purge';
import { DAY, HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const TODAY = '2026-11-18'; // NOW is 12:00 Chicago
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const room = { getState: async () => ({ layers: [], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {}, rebuild: async () => [] };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 5 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.8.0.${++ip % 250}`, ...(cookie ? { cookie } : {}) },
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
type P = Awaited<ReturnType<typeof player>>;

/** A scored send of a fresh climb an hour ago. */
const send = (user: string) => {
  const n = ++seq;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('c${n}', 's1', ${n}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('a${n}', 'ca${n}', '${user}', 'c${n}', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);
  return { id: `a${n}`, clientId: `ca${n}` };
};
const put = (clientId: string, body: unknown, cookie?: string) => call('PUT', `/api/me/sends/${clientId}/note`, body, cookie);
const stored = (id: string) => (f.db.prepare('select note from ascents where id = ?').get(id) as { note: string | null }).note;

describe('PUT /api/me/sends/:clientId/note', () => {
  it('signed out gets 401; a player with no profile gets 403', async () => {
    expect((await put('ca1', { note: 'x' })).status).toBe(401);
    const bare = await player('Bare', false);
    expect((await put('ca1', { note: 'x' }, bare.cookie)).status).toBe(403);
  });

  it('stores the note trimmed on the caller\'s own send', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    const res = await put(s.clientId, { note: '  felt strong on the left  ' }, a.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(stored(s.id)).toBe('felt strong on the left');
  });

  it('an empty or blank note clears it (stored as null)', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    await put(s.clientId, { note: 'keep' }, a.cookie);
    expect((await put(s.clientId, { note: '' }, a.cookie)).status).toBe(200);
    expect(stored(s.id)).toBeNull();
    await put(s.clientId, { note: 'again' }, a.cookie);
    expect((await put(s.clientId, { note: '   ' }, a.cookie)).status).toBe(200);
    expect(stored(s.id)).toBeNull();
  });

  it('accepts 500 characters and refuses 501 or a bad body (400)', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    expect((await put(s.clientId, { note: 'x'.repeat(500) }, a.cookie)).status).toBe(200);
    expect((await put(s.clientId, { note: 'y'.repeat(501) }, a.cookie)).status).toBe(400);
    expect((await put(s.clientId, { nope: 1 }, a.cookie)).status).toBe(400);
    expect(stored(s.id)).toBe('x'.repeat(500));
  });

  it('404 no_send for another player\'s send or a missing one, and changes nothing', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const s = send(a.id);
    const res = await put(s.clientId, { note: 'mine now' }, b.cookie);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'no_send' });
    expect(stored(s.id)).toBeNull();
    expect((await put('nope', { note: 'x' }, a.cookie)).status).toBe(404);
  });
});

describe('who sees a note', () => {
  const detail = (viewer: P, owner: P) => call('GET', `/api/sessions/${owner.id}/sst/${TODAY}`, undefined, viewer.cookie);

  it('the session page carries it for its owner only', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const s = send(a.id);
    send(a.id); // a second send, no note
    await put(s.clientId, { note: 'secret beta' }, a.cookie);

    const mine = SessionDetailSchema.parse(await (await detail(a, a)).json());
    expect(mine.climbs.map((k) => k.note).sort()).toEqual([null, 'secret beta']);

    const theirs = await (await detail(b, a)).text();
    expect(theirs).not.toContain('secret beta');
    expect(SessionDetailSchema.parse(JSON.parse(theirs)).climbs.every((k) => !('note' in k))).toBe(true);
  });

  it('the feed never carries it', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const s = send(a.id);
    await put(s.clientId, { note: 'secret beta' }, a.cookie);
    await call('POST', `/api/follows/${a.id}`, undefined, b.cookie);
    const res = await call('GET', '/api/feed', undefined, b.cookie);
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain('secret beta');
    expect(await (await call('GET', '/api/feed', undefined, a.cookie)).text()).not.toContain('secret beta');
  });

  it('the data export has a note on each ascent, and purge removes the row with it', async () => {
    const a = await player('Ada');
    const s = send(a.id);
    await put(s.clientId, { note: 'for me' }, a.cookie);
    const body = (await (await call('GET', '/api/me/export', undefined, a.cookie)).json()) as { ascents: { id: string; note: string | null }[] };
    expect(body.ascents.find((r) => r.id === s.id)?.note).toBe('for me');

    f.db.exec(`update players set deleted_at = ${NOW - 40 * DAY} where id = '${a.id}'`);
    await purgeDeleted(f.env, NOW);
    expect(f.db.prepare('select count(*) n from ascents where user_id = ?').get(a.id)).toEqual({ n: 0 });
  });
});
