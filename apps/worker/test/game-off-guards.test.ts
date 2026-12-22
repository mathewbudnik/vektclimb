// A game-off gym runs no bounties, league weeks or characters (cron, league route) and no "bounties are up" inbox item.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { app } from '../src/index';
import { inboxItems } from '../src/inbox/items';
import { addMemorial, addPlayer, fixture, type Fixture } from './sets-fixture';

const ensureBounties = vi.hoisted(() => vi.fn(async () => {}));
const ensureWeek = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../src/bounties', async (orig) => ({ ...(await orig<typeof import('../src/bounties')>()), ensureBounties }));
vi.mock('../src/league', async (orig) => ({ ...(await orig<typeof import('../src/league')>()), ensureWeek }));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const THIS_WEEK = Date.UTC(2026, 10, 23, 6); // Mon 23 Nov 00:00 Houston
const NOW = THIS_WEEK + 2 * DAY + 18 * HOUR; // Wed noon
let f: Fixture;

beforeEach(() => {
  ensureBounties.mockClear();
  ensureWeek.mockClear();
  f = fixture();
  addMemorial(f.db);
  const room = { getState: async () => ({ layers: [] }), podiumAt: async () => [], heldAt: async () => [], holdBountiesAt: async () => [] };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
});

const gymsOf = (spy: typeof ensureBounties) => (spy.mock.calls as unknown as unknown[][]).map((c) => c[1]).sort();

describe('game-off gyms', () => {
  it('the cron opens no bounties and rolls no week for a game-off gym, and still does for a game-on one', async () => {
    await worker.scheduled!({ cron: '*/10 * * * *', scheduledTime: NOW } as ScheduledController, { ...f.env, GAME_OFF_GYMS: 'sst' }, {} as ExecutionContext);
    expect(gymsOf(ensureBounties)).toEqual(['memorial']);
    expect(gymsOf(ensureWeek)).toEqual(['memorial']);
  });

  it('the league route closes no week and opens no bounties for a game-off gym, and does for a game-on one', async () => {
    const env = { ...f.env, GAME_OFF_GYMS: 'sst' };
    // A signed-in read: only those roll the week lazily.
    const headers = { origin: 'http://localhost', 'content-type': 'application/json', 'cf-connecting-ip': '10.8.0.1' };
    const login = await app.request('http://localhost/api/auth/preview', { method: 'POST', headers, body: JSON.stringify({ key: 'a'.repeat(32), name: 'Pat' }) }, env);
    const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    await app.request('http://localhost/api/me/profile', { method: 'POST', headers: { ...headers, cookie }, body: JSON.stringify({ displayName: 'Pat', birthYear: 1990 }) }, env);
    expect((await app.request('/api/gyms/sst/league', { headers: { cookie } }, env)).status).toBe(200);
    expect(ensureBounties).not.toHaveBeenCalled();
    expect(ensureWeek).not.toHaveBeenCalled();
    expect((await app.request('/api/gyms/memorial/league', { headers: { cookie } }, env)).status).toBe(200);
    expect(ensureBounties).toHaveBeenCalledTimes(1);
    expect(ensureWeek).toHaveBeenCalledTimes(1);
  });

  describe('inbox bounties_up', () => {
    const items = (home: string, env: { GAME_OFF_GYMS?: string }) =>
      inboxItems(f.env.DB, 'p1', { since: NOW - 14 * DAY, now: NOW, selectedGym: home, leagueGyms: 'all', limit: 50, env }).then((r) => r.filter((i) => i.kind === 'bounties_up'));

    it('is left out for a game-off home gym and kept for a game-on one', async () => {
      addPlayer(f.db, 'p1', 'Pat');
      for (const [gym, wall] of [['sst', 'w1'], ['memorial', 'memorial-w1']]) {
        f.db.exec(`insert into player_tiers (user_id, gym_id, tier, provisional) values ('p1', '${gym}', 'CORE', 0)`);
        f.db.exec(`insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, climb_id, sealed, reward_xp, share_xp, void_at, created_at)
          values ('b-${gym}', '${gym}', ${THIS_WEEK}, 'CORE', 'hold', 'b-${gym}', '${wall}', null, 0, 45, 10, null, ${THIS_WEEK})`);
      }
      const env = { GAME_OFF_GYMS: 'sst' };
      f.db.exec(`update players set home_gym_id = 'sst' where id = 'p1'`);
      expect(await items('sst', env)).toEqual([]);
      f.db.exec(`update players set home_gym_id = 'memorial' where id = 'p1'`);
      expect((await items('memorial', env)).map((i) => i.id)).toEqual([`bounties:memorial:${THIS_WEEK}`]);
    });
  });
});
