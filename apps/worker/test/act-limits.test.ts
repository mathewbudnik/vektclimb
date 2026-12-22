// Hourly limits on follow, block, crew-reaction and feed-reaction writes (act_requests), counted before any other work.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import { ACT_LIMITS, type ActKind } from '../src/act';
import { NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const HOUR = 3_600_000;
let f: Fixture;
let ip = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body: unknown, cookie: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.8.0.${++ip}`, cookie },
      body: JSON.stringify(body),
    },
    f.env,
  );

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.8.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

/** Uses up the hour's quota for `kind`, all but `left`, as if those writes had just happened. */
const spend = (userId: string, kind: ActKind, left = 0) => {
  for (let i = 0; i < ACT_LIMITS[kind] - left; i++) f.db.exec(`insert into act_requests (user_id, kind, at) values ('${userId}', '${kind}', ${NOW - HOUR / 2})`);
};

describe('hourly write limits', () => {
  const routes: { kind: ActKind; send: (cookie: string, other: string) => Response | Promise<Response> }[] = [
    { kind: 'follow', send: (cookie, other) => call('POST', `/api/follows/${other}`, undefined, cookie) },
    { kind: 'block', send: (cookie, other) => call('POST', '/api/blocks', { userId: other }, cookie) },
    { kind: 'reaction', send: (cookie) => call('POST', '/api/reactions', { targetType: 'ascent', targetId: 'nope', kind: 'SEND' }, cookie) },
    { kind: 'feed_reaction', send: (cookie, other) => call('POST', '/api/feed/reactions', { targetType: 'session', targetId: `${other}:sst:2026-11-18`, kind: 'SEND' }, cookie) },
  ];

  for (const { kind, send } of routes) {
    it(`${kind}: the last write of the hour goes through, the next is 429, and an hour later it works again`, async () => {
      const me = await player('Mat');
      const other = await player('Zed');
      spend(me.id, kind, 1);
      expect((await send(me.cookie, other.id)).status).not.toBe(429);
      const res = await send(me.cookie, other.id);
      expect(res.status).toBe(429);
      expect(await res.json()).toEqual({ error: 'rate_limited' });
      vi.setSystemTime(NOW + HOUR);
      expect((await send(me.cookie, other.id)).status).not.toBe(429);
    });
  }
});
