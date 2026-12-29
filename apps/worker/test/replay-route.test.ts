// GET /api/replay follows ?gym= (spec multi-gym).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import { HOUR, NOW, addMemorial, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  addMemorial(f.db);
});
afterEach(() => vi.useRealTimers());

async function player(name: string) {
  const call = (path: string, body: unknown, cookie?: string) =>
    app.request(`${ORIGIN}${path}`, {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.8.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }, f.env);
  const res = await call('/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const event = (gym: string, wall: string, user: string, at: number, n: number) =>
  f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
    values ('e${n}', '${gym}', '${wall}:BASE', '${wall}', 'wall', 'BASE', 'held', '${user}', null, ${at})`);

describe('GET /api/replay with ?gym=', () => {
  it('replay follows ?gym=', async () => {
    const me = await player('Mat');
    event('sst', 'w1', me.id, NOW - HOUR, 1);
    event('memorial', 'memorial-w1', me.id, NOW - 2 * HOUR, 2);
    const walls = async (q: string) => {
      const res = await app.request(`${ORIGIN}/api/replay?since=0${q}`, { headers: { origin: ORIGIN, cookie: me.cookie, 'cf-connecting-ip': `10.8.1.${++ip}` } }, f.env);
      expect(res.status).toBe(200);
      return ((await res.json()) as { events: { wall: string }[] }).events.map((e) => e.wall);
    };
    expect(await walls('')).toEqual(['The Arch']);
    expect(await walls('&gym=sst')).toEqual(['The Arch']);
    expect(await walls('&gym=memorial')).toEqual(['Memorial Wall']);
  });

  it('an event stored per tier (layer_key w1:CORE) is still a replay event, pointing at the wall layer', async () => {
    const me = await player('Mat');
    f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
      values ('old1', 'sst', 'w1:CORE', 'w1', 'wall', 'CORE', 'held', '${me.id}', null, ${NOW - HOUR})`);
    const res = await app.request(`${ORIGIN}/api/replay?since=0`, { headers: { origin: ORIGIN, cookie: me.cookie, 'cf-connecting-ip': `10.8.3.${++ip}` } }, f.env);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { events: unknown[] }).events).toEqual([
      { type: 'held', wall: 'The Arch', layerKey: 'w1', tier: 'CORE', at: NOW - HOUR },
    ]);
  });

  it('a wall that changed hands a month ago is still told: sets stay up for weeks', async () => {
    const me = await player('Mat');
    event('sst', 'w1', me.id, NOW - 30 * 24 * HOUR, 1);
    event('sst', 'w1', me.id, NOW - 91 * 24 * HOUR, 2);
    const res = await app.request(`${ORIGIN}/api/replay?since=0`, { headers: { origin: ORIGIN, cookie: me.cookie, 'cf-connecting-ip': `10.8.4.${++ip}` } }, f.env);
    expect(((await res.json()) as { events: { at: number }[] }).events.map((e) => e.at)).toEqual([NOW - 30 * 24 * HOUR]);
  });

  it('an unknown gym is 404', async () => {
    const me = await player('Mat');
    const res = await app.request(`${ORIGIN}/api/replay?since=0&gym=nonsense`, { headers: { origin: ORIGIN, cookie: me.cookie, 'cf-connecting-ip': `10.8.2.${++ip}` } }, f.env);
    expect(res.status).toBe(404);
  });
});
