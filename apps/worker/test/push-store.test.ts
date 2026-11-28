// Push storage (spec C2 push notifications): a player's switches, subscriptions, sent ids and throttles (0019).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { purgeDeleted } from '../src/purge';
import { DAY, addPlayer, fixture, type Fixture } from './sets-fixture';

const NOW = Date.UTC(2026, 10, 25, 18);
let f: Fixture;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const room = { rebuild: async () => {}, forgetNames: async () => {} };
  (f.env as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
});
afterEach(() => vi.useRealTimers());

const seedPush = (id: string) => {
  f.db.exec(`insert into push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at)
    values ('ps-${id}', '${id}', 'https://push.example.invalid/${id}', 'key', 'secret', ${NOW})`);
  f.db.exec(`insert into push_sent (user_id, item_id, at) values ('${id}', 'item-1', ${NOW})`);
  f.db.exec(`insert into push_throttle (user_id, key, at) values ('${id}', 'wall_taken', ${NOW})`);
};

const pushRows = (id: string) =>
  ['push_subscriptions', 'push_sent', 'push_throttle'].map(
    (t) => (f.db.prepare(`select count(*) n from ${t} where user_id = ?`).get(id) as { n: number }).n,
  );

describe('push storage', () => {
  it('a new player has the default push switches', () => {
    addPlayer(f.db, 'p1');
    expect(
      f.db.prepare('select push_wall_taken, push_new_set, push_league, push_crew_send, push_quiet, push_baseline_at from players where id = ?').get('p1'),
    ).toEqual({ push_wall_taken: 1, push_new_set: 1, push_league: 1, push_crew_send: 0, push_quiet: 1, push_baseline_at: null });
  });

  it("the purge removes a player's subscriptions, sent ids and throttles", async () => {
    addPlayer(f.db, 'gone');
    addPlayer(f.db, 'mate');
    f.db.exec(`update players set deleted_at = ${NOW - 31 * DAY} where id = 'gone'`);
    seedPush('gone');
    seedPush('mate');
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(pushRows('gone')).toEqual([0, 0, 0]);
    expect(pushRows('mate')).toEqual([1, 1, 1]);
  });
});
