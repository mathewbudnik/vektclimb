// K22: height and reach are the owner's alone. Nothing another climber can read carries them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MeSchema } from '@vekt/shared';
import { app } from '../src/index';
import { DAY, HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const room = { getState: async () => ({ layers: [], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {}, rebuild: async () => [] };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 20 * DAY})`);
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('c1', 's1', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, cookie?: string, body?: unknown) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.6.0.${++ip % 250}`, ...(cookie ? { cookie } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    f.env,
  );

async function player(name: string) {
  const res = await call('POST', '/api/auth/preview', undefined, { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', cookie, { displayName: name, birthYear: 1990 });
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}
type P = Awaited<ReturnType<typeof player>>;

const KEYS = /heightCm|reachCm|height_cm|reach_cm/;
const putBody = (p: P, heightCm: number | null = 187, reachCm: number | null = 239) => call('PUT', '/api/me/body', p.cookie, { heightCm, reachCm });
const sendAt = (user: string) =>
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('a-${user}', 'ca-${user}', '${user}', 'c1', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);

describe('body size stays with its owner', () => {
  it('no endpoint another climber reads carries height or reach', async () => {
    const a = await player('Ann');
    const b = await player('Bo');
    sendAt(a.id);
    expect((await putBody(a)).status).toBe(200);
    // B follows A, shares the gym (B has a send too), A commented and made a public list.
    expect((await call('POST', `/api/follows/${a.id}`, b.cookie)).status).toBe(200);
    sendAt(b.id);
    expect((await call('POST', '/api/climbs/c1/comments', a.cookie, { body: 'Nice crimp' })).status).toBe(201);
    const made = await call('POST', '/api/lists', a.cookie, { name: 'Warm up', public: true });
    expect(made.status).toBe(201);
    const listId = ((await made.json()) as { id: string }).id;
    expect((await call('PUT', `/api/lists/${listId}/climbs/c1`, a.cookie)).status).toBe(200);

    const paths = [
      `/api/climbers/${a.id}`,
      '/api/feed?view=following',
      '/api/feed?view=gym',
      '/api/me/following',
      '/api/gyms/sst/page',
      '/api/climbs/c1',
      '/api/climbs/c1/comments',
      `/api/lists/${listId}`,
      '/api/gyms/sst/league',
    ];
    for (const path of paths) {
      const res = await call('GET', path, b.cookie);
      expect(res.status, path).toBe(200);
      const text = await res.text();
      expect(text, path).not.toMatch(KEYS);
      if (path.startsWith('/api/climbers/')) {
        expect(text).not.toContain('187');
        expect(text).not.toContain('239');
      }
    }
    // The owner's own /api/me has them.
    expect(MeSchema.parse(await (await call('GET', '/api/me', a.cookie)).json()).body).toEqual({ heightCm: 187, reachCm: 239 });
    // And B's own does not carry A's.
    expect(MeSchema.parse(await (await call('GET', '/api/me', b.cookie)).json()).body).toEqual({ heightCm: null, reachCm: null });
  });
});

describe('body size and the account state', () => {
  it('a suspended climber can still save and export it', async () => {
    const a = await player('Ann');
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${a.id}'`);
    const saved = await putBody(a);
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ heightCm: 187, reachCm: 239 });
    const exp = await call('GET', '/api/me/export', a.cookie);
    expect(exp.status).toBe(200);
    const { player: p } = (await exp.json()) as { player: Record<string, unknown> };
    expect(p).toMatchObject({ heightCm: 187, reachCm: 239, invitedAt: null, checklistHiddenAt: null });
  });

  it('a deleted account is refused 403 deleted, and restore brings the values back', async () => {
    const a = await player('Ann');
    expect((await putBody(a)).status).toBe(200);
    expect((await call('POST', '/api/me/delete', a.cookie)).status).toBe(200);
    // Delete signs out everywhere; signing in again with the same name gives the same player and a new cookie.
    const back = await call('POST', '/api/auth/preview', undefined, { key: 'a'.repeat(32), name: 'Ann' });
    a.cookie = back.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const refused = await putBody(a, 150, 150);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: 'deleted' });
    expect(f.db.prepare('select height_cm, reach_cm from players where id = ?').get(a.id)).toMatchObject({ height_cm: 187, reach_cm: 239 });
    expect((await call('POST', '/api/me/restore', a.cookie)).status).toBe(200);
    expect(MeSchema.parse(await (await call('GET', '/api/me', a.cookie)).json()).body).toEqual({ heightCm: 187, reachCm: 239 });
  });
});
