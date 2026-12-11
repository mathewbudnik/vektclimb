// S5: the feed with spray sends against the same feed with only ascents, on the sets fixture: the same statements, and no grade milestone
// from a spray send (a milestone feeds a push, and a spray send sends none).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedResponseSchema } from '@vekt/shared';
import { app } from '../src/index';
import { DAY, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const room = { getState: async () => ({ layers: [], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {} };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 60 * DAY})`);
});
afterEach(() => vi.useRealTimers());
const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(`${ORIGIN}${path}`, { method, headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.8.0.${++ip % 250}`, ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }, f.env);
async function player(name: string) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}
async function counted<T>(run: () => Promise<T>): Promise<{ out: T; n: number }> {
  const real = f.env.DB;
  let n = 0;
  f.env.DB = { ...real, prepare: (sql: string) => (n++, real.prepare(sql)), batch: real.batch.bind(real) } as unknown as D1Database;
  try {
    return { out: await run(), n };
  } finally {
    f.env.DB = real;
  }
}

/** Q has two ascents today (V3 then V4: a V4 grade milestone); R follows Q. */
async function world() {
  const q = await player('Quin');
  const r = await player('Rae');
  await call('POST', `/api/follows/${q.id}`, undefined, r.cookie);
  for (const g of [3, 4]) {
    const id = `c${++seq}`;
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature) values ('${id}', 's1', ${seq}, 0, 0, 'V${g}', ${g}, '#7f0f7e', '[]', 0)`);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('a${seq}', 'ca${seq}', '${q.id}', '${id}', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${NOW - 3600_000 + seq}, ${NOW - 3600_000 + seq}, 'verified', 1)`);
  }
  return { q, r };
}
const spray = (userId: string, grade: number) => {
  f.db.exec(`insert into spray_walls (id, gym_id, name, angle_deg, status, current_photo_id, created_at, updated_at, published_at) values ('sw1', 'sst', 'Spray A', 40, 'published', 'sp1', 1, 1, 1)`);
  f.db.exec(`insert into spray_wall_photos (id, wall_id, gym_id, version, blob_key, content_type, bytes, width, height, created_at, published_at) values ('sp1', 'sw1', 'sst', 1, 'k', 'image/jpeg', 1, 2048, 1536, 1, 1)`);
  f.db.exec(`insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, grade, foot_rule, status, created_at, updated_at, published_at) values ('pr', 'sw1', 'sst', 'sp1', '${userId}', 'Line', ${grade}, 'marked', 'published', 1, 1, 1)`);
  f.db.exec(`insert into spray_logs (id, client_id, user_id, problem_id, wall_id, gym_id, result, tries, day, at, logged_at, updated_at) values ('l1', 'c-l1', '${userId}', 'pr', 'sw1', 'sst', 'send', null, '2026-11-18', ${NOW - 1800_000}, ${NOW - 1800_000}, 1)`);
};
const feed = async (who: { cookie: string }) => FeedResponseSchema.parse(await (await call('GET', '/api/feed', undefined, who.cookie)).json());

describe('the feed with spray sends', () => {
  it('prepares the same statements with a spray send as with only ascents, and counts the send in the session card', async () => {
    const { q, r } = await world();
    const before = await counted(async () => call('GET', '/api/feed', undefined, r.cookie));
    const cardBefore = (await feed(r)).cards.find((c) => c.type === 'session');
    expect(cardBefore).toMatchObject({ sends: 2 });
    spray(r.id, 9);
    f.db.exec(`update spray_logs set user_id = '${q.id}' where id = 'l1'`);
    const after = await counted(async () => call('GET', '/api/feed', undefined, r.cookie));
    expect(after.n).toBe(before.n);
    const cardAfter = (await feed(r)).cards.find((c) => c.type === 'session');
    expect(cardAfter).toMatchObject({ sends: 3 });
  });
  it('a spray V9 send makes no grade milestone: the V4 one from the ascents stays', async () => {
    const { q, r } = await world();
    const milestones = async () => (await feed(r)).cards.flatMap((c) => (c.type === 'milestone' ? [`${c.kind}:${c.value}`] : []));
    expect(await milestones()).toEqual(['grade:V4']);
    spray(q.id, 9);
    expect(await milestones()).toEqual(['grade:V4']);
  });
});
