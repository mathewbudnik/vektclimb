// pushSweep: the cron step that turns new inbox items into pushes (spec C2 push notifications).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pushSweep, pushSweepFor } from '../src/push/sweep';
import { DAY, HOUR, addMemorial, addPlayer, fixture, type Fixture } from './sets-fixture';

const { sendPush } = vi.hoisted(() => ({ sendPush: vi.fn() }));
vi.mock('../src/push/webpush', () => ({ sendPush }));

const MIN = 60_000;
// 12:00 in Chicago (CST, UTC-6).
const NOW = Date.UTC(2026, 10, 25, 18);
let f: Fixture;
let seq = 0;

beforeEach(() => {
  f = fixture();
  addMemorial(f.db);
  sendPush.mockReset();
  sendPush.mockResolvedValue('ok');
  addPlayer(f.db, 'me', 'Mat');
  f.db.exec(`update players set home_gym_id = 'sst' where id = 'me'`);
});
afterEach(() => vi.restoreAllMocks());

const subscribe = (user: string, device = 'phone') =>
  f.db.exec(`insert into push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at)
    values ('ps-${user}-${device}', '${user}', 'https://push.example.invalid/${user}/${device}', 'key', 'secret', 0)`);
const baselined = (user: string) => f.db.exec(`update players set push_baseline_at = 1 where id = '${user}'`);
const lost = (user: string, prev: string | null, at: number, unit = 'w1', gym = 'sst') =>
  f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
    values ('e${++seq}', '${gym}', '${unit}:BASE', '${unit}', 'wall', 'BASE', 'lost', '${user}', ${prev ? `'${prev}'` : 'null'}, ${at})`);
const newSet = (id: string, wall: string, at: number) =>
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('${id}', '${wall}', 'turf', ${at})`);
const climb = (id: string, set: string) =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', '${set}', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
const ascent = (id: string, user: string, climbId: string, set: string, wall: string, gym: string, at: number) =>
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('${id}', 'c${id}', '${user}', '${climbId}', '${set}', '${wall}', '${gym}', 'vekt', 0, 'CORE', ${at}, ${at}, 'verified', 1)`);
const week = (user: string, gym: string, weekStart: number, result: string | null) =>
  f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no, result, final_rank, final_veks)
    values ('${gym}', ${weekStart}, '${user}', 0, 0, ${result ? `'${result}'` : 'null'}, 2, 10)`);

/** [endpoint, body] for every sendPush call so far. */
const sentBodies = () => sendPush.mock.calls.map(([, sub, payload]) => [sub.endpoint, payload.body]);
const bodies = () => sendPush.mock.calls.map(([, , payload]) => payload.body);

describe('pushSweep', () => {
  it('first sweep after subscribing sends nothing', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    subscribe('me');
    lost('me', 'ana', NOW - HOUR);
    expect(await pushSweep(f.env, NOW)).toEqual({ players: 1, sent: 0 });
    expect(sendPush).not.toHaveBeenCalled();
    expect(f.db.prepare(`select push_baseline_at b from players where id = 'me'`).get()).toEqual({ b: NOW });

    await pushSweep(f.env, NOW + 5 * MIN);
    expect(sendPush).not.toHaveBeenCalled();

    lost('me', 'ana', NOW + 6 * MIN, 'w2');
    await pushSweep(f.env, NOW + 10 * MIN);
    expect(bodies()).toEqual(['Ana took Cave']);
  });

  it('an item is pushed once across two sweeps', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    subscribe('me');
    baselined('me');
    lost('me', 'ana', NOW - MIN);
    expect(await pushSweep(f.env, NOW)).toEqual({ players: 1, sent: 1 });
    expect(await pushSweep(f.env, NOW + 5 * MIN)).toEqual({ players: 1, sent: 0 });
    expect(bodies()).toEqual(['Ana took The Arch']);

    // A sweep that throws while sending has already recorded the item, so the next one doesn't resend it.
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    lost('me', 'ana', NOW + 6 * MIN, 'w2');
    sendPush.mockRejectedValueOnce(new Error('network'));
    await pushSweep(f.env, NOW + 10 * MIN);
    expect(error).toHaveBeenCalledOnce();
    await pushSweep(f.env, NOW + 15 * MIN);
    expect(sendPush).toHaveBeenCalledTimes(2);
  });

  it('a gone subscription is removed and the other device still gets it', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    subscribe('me', 'old');
    subscribe('me', 'new');
    baselined('me');
    lost('me', 'ana', NOW - MIN);
    sendPush.mockImplementation(async (_env, sub) => (sub.endpoint.endsWith('/old') ? 'gone' : 'ok'));
    expect(await pushSweep(f.env, NOW)).toEqual({ players: 1, sent: 1 });
    expect(sentBodies()).toEqual(
      expect.arrayContaining([
        ['https://push.example.invalid/me/old', 'Ana took The Arch'],
        ['https://push.example.invalid/me/new', 'Ana took The Arch'],
      ]),
    );
    expect(f.db.prepare(`select id from push_subscriptions where user_id = 'me'`).all()).toEqual([{ id: 'ps-me-new' }]);
  });

  it("quiet hours edges in the home gym's time zone", async () => {
    addPlayer(f.db, 'ana', 'Ana');
    subscribe('me');
    baselined('me');
    // Chicago is UTC-6 on these days; one wall per check so the wall throttle never applies.
    const chicago = (day: number, h: number, m = 0) => Date.UTC(2026, 10, day, h + 6, m);
    const checks: [string, number][] = [
      ['q1', chicago(25, 21, 59)],
      ['q2', chicago(25, 22)],
      ['q3', chicago(25, 23, 30)],
      ['q4', chicago(26, 7, 59)],
      ['q5', chicago(26, 8)],
    ];
    for (const [wall, at] of checks) {
      f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('${wall}', 'sst', 'Wall ${wall}', '[]', '{}', 9)`);
      lost('me', 'ana', at - MIN, wall);
      await pushSweep(f.env, at);
    }
    expect(bodies()).toEqual(['Ana took Wall q1', 'Ana took Wall q5']);
    // Skipped, not queued: the quiet items never arrive later.
    await pushSweep(f.env, chicago(26, 9));
    expect(sendPush).toHaveBeenCalledTimes(2);
  });

  it('a league week that closes in quiet hours is held and pushed at 08:00', async () => {
    subscribe('me');
    baselined('me');
    const chicago = (day: number, h: number, m = 0) => Date.UTC(2026, 10, day, h + 6, m);
    // The week closes at Monday 00:00; the result lands overnight.
    week('me', 'sst', chicago(23, 0) - 7 * DAY, 'up');
    await pushSweep(f.env, chicago(23, 0, 10));
    await pushSweep(f.env, chicago(23, 7, 50));
    expect(sendPush).not.toHaveBeenCalled();
    await pushSweep(f.env, chicago(23, 8));
    expect(bodies()).toEqual(['Week ended: you finished 2nd · Promoted to Silver']);
    await pushSweep(f.env, chicago(23, 8, 10));
    expect(sendPush).toHaveBeenCalledTimes(1);
  });

  it('with quiet hours off the league week pushes straight away', async () => {
    subscribe('me');
    baselined('me');
    f.db.exec(`update players set push_quiet = 0 where id = 'me'`);
    const chicago = (day: number, h: number, m = 0) => Date.UTC(2026, 10, day, h + 6, m);
    week('me', 'sst', chicago(23, 0) - 7 * DAY, 'up');
    await pushSweep(f.env, chicago(23, 0, 10));
    expect(sendPush).toHaveBeenCalledTimes(1);
  });

  it('a private taker reads A climber in the push', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    f.db.exec(`update players set show_name = 0 where id = 'ana'`);
    subscribe('me');
    baselined('me');
    lost('me', 'ana', NOW - MIN);
    await pushSweep(f.env, NOW);
    expect(bodies()).toEqual(['A climber took The Arch']);
  });

  it('a faded wall with no taker is never pushed', async () => {
    subscribe('me');
    baselined('me');
    lost('me', null, NOW - MIN);
    expect(await pushSweep(f.env, NOW)).toEqual({ players: 1, sent: 0 });
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('a second take of the same wall within 60 minutes is not pushed', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    addPlayer(f.db, 'sam', 'Sam');
    subscribe('me');
    baselined('me');
    lost('me', 'ana', NOW - MIN);
    await pushSweep(f.env, NOW);
    lost('me', 'sam', NOW + 30 * MIN);
    await pushSweep(f.env, NOW + 31 * MIN);
    lost('me', 'ana', NOW + 61 * MIN);
    await pushSweep(f.env, NOW + 62 * MIN);
    expect(bodies()).toEqual(['Ana took The Arch', 'Ana took The Arch']);
  });

  it('new sets only push for the home gym', async () => {
    subscribe('me');
    baselined('me');
    // An ascent at Memorial puts Memorial's sets in the inbox too.
    newSet('old', 'memorial-w1', NOW - 30 * DAY);
    climb('mc0', 'old');
    ascent('a0', 'me', 'mc0', 'old', 'memorial-w1', 'memorial', NOW - 30 * DAY);
    newSet('ms1', 'memorial-w1', NOW - 2 * MIN);
    climb('mc1', 'ms1');
    newSet('s1', 'w1', NOW - 2 * MIN);
    climb('c1', 's1');
    newSet('s2', 'w2', NOW - MIN);
    climb('c2', 's2');
    await pushSweep(f.env, NOW);
    expect(sendPush.mock.calls.map(([, , p]) => [p.body, p.url, p.tag])).toEqual([['2 new sets at Silver Street', '/?gym=sst', 'new_set']]);

    // A third wall waits for its own full hour.
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('w3', 'sst', 'Slab', '[]', '{}', 9)`);
    newSet('s3', 'w3', NOW + HOUR);
    climb('c3', 's3');
    await pushSweep(f.env, NOW + HOUR + MIN);
    expect(sendPush).toHaveBeenCalledOnce();
    await pushSweep(f.env, NOW + 2 * HOUR);
    expect(bodies().slice(1)).toEqual(['New set on Slab at Silver Street: 1 climb']);
  });

  it('a player with no home gym gets no new-set push, burns no claim, and gets it after following', async () => {
    subscribe('me');
    baselined('me');
    newSet('s1', 'w1', NOW - 2 * MIN);
    climb('c1', 's1');
    // Positive control: the same wall with a home gym does push.
    await pushSweep(f.env, NOW);
    expect(sendPush).toHaveBeenCalledOnce();
    sendPush.mockClear();
    f.db.exec(`delete from push_sent; delete from push_throttle;`);

    f.db.exec(`update players set home_gym_id = null where id = 'me'`);
    await pushSweep(f.env, NOW);
    expect(sendPush).not.toHaveBeenCalled();
    expect(f.db.prepare(`select count(*) n from push_sent where item_id like '%newset:%'`).get()).toEqual({ n: 0 });

    // Following the gym inside the freshness window sends the push that was never claimed.
    f.db.exec(`insert into gym_follows (user_id, gym_slug, created_at) values ('me', 'sst', ${NOW})`);
    await pushSweep(f.env, NOW + 10 * MIN);
    expect(bodies()).toEqual(['New set on The Arch at Silver Street: 1 climb']);
  });

  it('a new-set push writes one hourly key, across gyms and walls', async () => {
    subscribe('me');
    baselined('me');
    newSet('s1', 'w1', NOW - 2 * MIN);
    climb('c1', 's1');
    await pushSweep(f.env, NOW);
    expect(f.db.prepare(`select key, at from push_throttle where user_id = 'me'`).all()).toEqual([{ key: 'newset', at: NOW }]);
  });

  describe('bounties', () => {
    // Monday 30 Nov, 00:00 in Chicago: the week that NOW sits in has just closed.
    const MONDAY = Date.UTC(2026, 10, 30, 6);
    const bounty = (id: string, week: number, kind: 'hold' | 'climb' = 'hold') =>
      f.db.exec(`insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, climb_id, sealed, reward_xp, share_xp, void_at, created_at)
        values ('${id}', 'sst', ${week}, 'CORE', '${kind}', '${id}', 'w1', null, 0, 45, 10, null, ${week})`);
    beforeEach(() => {
      f.db.exec(`insert into player_tiers (user_id, gym_id, tier, provisional) values ('me', 'sst', 'CORE', 0)`);
      bounty('last', MONDAY - 7 * DAY);
      f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('bounty:last:me', 'me', 'sst', 45, 'bounty', 'last', ${MONDAY - 1})`);
      bounty('next', MONDAY, 'climb');
      subscribe('me');
      baselined('me');
    });

    it('a payout and the new week reach the phone at 08:00, not in the night', async () => {
      await pushSweep(f.env, MONDAY + 7 * HOUR + 55 * MIN);
      expect(sendPush).not.toHaveBeenCalled();
      await pushSweep(f.env, MONDAY + 8 * HOUR + 5 * MIN);
      expect(sendPush.mock.calls.map(([, , p]) => [p.body, p.url, p.tag])).toEqual([
        ["You held The Arch to the week's end · Bounties +45", '/?gym=sst', 'bounty_paid:sst'],
        ['1 bounty on the map this week', '/?gym=sst', 'bounties_up:sst'],
      ]);
      await pushSweep(f.env, MONDAY + 8 * HOUR + 15 * MIN);
      expect(sendPush).toHaveBeenCalledTimes(2);
    });

    it('payouts follow the league switch and new bounties the new-set switch', async () => {
      f.db.exec(`update players set push_league = 0 where id = 'me'`);
      await pushSweep(f.env, MONDAY + 8 * HOUR + 5 * MIN);
      expect(bodies()).toEqual(['1 bounty on the map this week']);

      f.db.exec(`update players set push_league = 1, push_new_set = 0 where id = 'me'`);
      bounty('next2', MONDAY + 7 * DAY);
      await pushSweep(f.env, MONDAY + 7 * DAY + 8 * HOUR + 5 * MIN);
      expect(sendPush).toHaveBeenCalledOnce();
    });
  });

  it('crew sends are off by default and push once switched on', async () => {
    addPlayer(f.db, 'sam', 'Sam');
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Low Tide', 'ABC234', 'me', 0)`);
    f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr1', 'me', 0), ('cr1', 'sam', 0)`);
    newSet('s1', 'w1', NOW - DAY);
    climb('c1', 's1');
    climb('c2', 's1');
    subscribe('me');
    f.db.exec(`update players set push_baseline_at = 1, push_new_set = 0 where id = 'me'`);
    ascent('a1', 'sam', 'c1', 's1', 'w1', 'sst', NOW - MIN);
    await pushSweep(f.env, NOW);
    expect(sendPush).not.toHaveBeenCalled();

    f.db.exec(`update players set push_crew_send = 1 where id = 'me'`);
    ascent('a2', 'sam', 'c2', 's1', 'w1', 'sst', NOW + 4 * MIN);
    await pushSweep(f.env, NOW + 5 * MIN);
    expect(sendPush.mock.calls.map(([, , p]) => [p.body, p.url])).toEqual([['Sam sent V4 Purple on The Arch', '/inbox']]);
  });

  it('a player with no subscription is skipped', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    lost('me', 'ana', NOW - MIN);
    expect(await pushSweep(f.env, NOW)).toEqual({ players: 0, sent: 0 });
    expect(f.db.prepare(`select push_baseline_at b from players where id = 'me'`).get()).toEqual({ b: null });
    expect(f.db.prepare(`select count(*) n from push_sent`).get()).toEqual({ n: 0 });
  });

  it('two gyms closing the same week both reach the push', async () => {
    subscribe('me');
    baselined('me');
    const weekStart = NOW - 7 * DAY - HOUR;
    week('me', 'sst', weekStart, 'up');
    week('me', 'memorial', weekStart, null);
    await pushSweep(f.env, NOW);
    f.db.exec(`update league_members set result = 'stay' where gym_id = 'memorial'`);
    await pushSweep(f.env, NOW + 5 * MIN);
    expect(sendPush.mock.calls.map(([, , p]) => [p.body, p.url])).toEqual([
      ['Week ended: you finished 2nd · Promoted to Silver', '/stack?gym=sst'],
      ['Week ended: you finished 2nd at Memorial City · Stayed in Bronze', '/stack?gym=memorial'],
    ]);
  });

  it('prunes sent ids older than 14 days', async () => {
    subscribe('me');
    baselined('me');
    f.db.exec(`insert into push_sent (user_id, item_id, at) values ('me', 'old', ${NOW - 15 * DAY}), ('me', 'recent', ${NOW - 13 * DAY})`);
    await pushSweep(f.env, NOW);
    expect(f.db.prepare(`select item_id from push_sent`).all()).toEqual([{ item_id: 'recent' }]);
  });

  it('prunes throttle rows older than 2 days', async () => {
    subscribe('me');
    baselined('me');
    f.db.exec(`insert into push_throttle (user_id, key, at) values ('me', 'wall:old', ${NOW - 2 * DAY - MIN}), ('me', 'wall:recent', ${NOW - DAY})`);
    await pushSweep(f.env, NOW);
    expect(f.db.prepare(`select key from push_throttle`).all()).toEqual([{ key: 'wall:recent' }]);
  });

  it('the same wall taken twice in one sweep pushes only the newest take', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    addPlayer(f.db, 'sam', 'Sam');
    subscribe('me');
    baselined('me');
    lost('me', 'ana', NOW - 3 * MIN);
    lost('me', 'sam', NOW - MIN);
    await pushSweep(f.env, NOW);
    expect(bodies()).toEqual(['Sam took The Arch']);
  });

  it('loads the gyms and unit names once per sweep, not once per player', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    subscribe('me');
    subscribe('ana');
    baselined('me');
    baselined('ana');
    const prepare = vi.spyOn(f.env.DB, 'prepare');
    expect((await pushSweep(f.env, NOW)).players).toBe(2);
    const sqls = prepare.mock.calls.map(([sql]) => String(sql));
    expect(sqls.filter((q) => q.includes('FROM gyms') && !q.includes('JOIN') && !q.includes('WHERE'))).toHaveLength(1);
    expect(sqls.filter((q) => q.includes('FROM walls WHERE gym_id'))).toHaveLength(2); // sst and memorial, once each
  });

  it('two sweeps racing over the same fresh item send it once', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    subscribe('me');
    baselined('me');
    lost('me', 'ana', NOW - MIN);
    await Promise.all([pushSweep(f.env, NOW), pushSweepFor(f.env, ['me'], NOW)]);
    expect(sendPush).toHaveBeenCalledOnce();
  });

  it('pushSweepFor sweeps only the named, subscribed players', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    addPlayer(f.db, 'sam', 'Sam');
    subscribe('me');
    subscribe('ana');
    baselined('me');
    baselined('ana');
    lost('me', 'sam', NOW - MIN);
    lost('ana', 'sam', NOW - MIN, 'w2');
    expect(await pushSweepFor(f.env, ['me', 'sam'], NOW)).toBe(1);
    expect(sentBodies()).toEqual([['https://push.example.invalid/me/phone', 'Sam took The Arch']]);
  });

  it('pushSweepFor respects quiet hours and the wall throttle', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    addPlayer(f.db, 'sam', 'Sam');
    subscribe('me');
    baselined('me');
    // 23:00 in Chicago (UTC-6): quiet.
    const night = Date.UTC(2026, 10, 25, 5);
    lost('me', 'ana', night - MIN, 'w2');
    await pushSweepFor(f.env, ['me'], night);
    expect(sendPush).not.toHaveBeenCalled();

    // 12:00: the first take pushes; a second take of the same wall 30 minutes later doesn't.
    lost('me', 'ana', NOW - MIN);
    await pushSweepFor(f.env, ['me'], NOW);
    lost('me', 'sam', NOW + 29 * MIN);
    await pushSweepFor(f.env, ['me'], NOW + 30 * MIN);
    expect(bodies()).toEqual(['Ana took The Arch']);
  });

  it('five takes in five nudges within 10 minutes push once; the cron groups the rest', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values
      ('w3', 'sst', 'Slab', '[]', '{}', 2), ('w4', 'sst', 'Prow', '[]', '{}', 3), ('w5', 'sst', 'Roof', '[]', '{}', 4)`);
    subscribe('me');
    f.db.exec(`update players set push_baseline_at = 1, push_new_set = 0 where id = 'me'`);
    const walls = ['w1', 'w2', 'w3', 'w4', 'w5'];
    for (const [n, wall] of walls.entries()) {
      lost('me', 'ana', NOW + n * MIN, wall);
      await pushSweepFor(f.env, ['me'], NOW + n * MIN + 1000);
    }
    expect(bodies()).toEqual(['Ana took The Arch']);

    await pushSweep(f.env, NOW + 5 * MIN);
    expect(bodies()).toEqual(['Ana took The Arch', 'Ana took Roof and 3 more']);
  });

  it('a nudge leaves a player who was never swept to the cron', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    subscribe('me');
    lost('me', 'ana', NOW - MIN);
    expect(await pushSweepFor(f.env, ['me'], NOW)).toBe(0);
    expect(f.db.prepare(`select push_baseline_at b from players where id = 'me'`).get()).toEqual({ b: null });
    expect(f.db.prepare(`select count(*) n from push_sent`).get()).toEqual({ n: 0 });
  });

  it('a nudge leaves a fresh crew send and new set for the cron', async () => {
    addPlayer(f.db, 'ana', 'Ana');
    addPlayer(f.db, 'sam', 'Sam');
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Low Tide', 'ABC234', 'me', 0)`);
    f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr1', 'me', 0), ('cr1', 'sam', 0)`);
    subscribe('me');
    f.db.exec(`update players set push_baseline_at = 1, push_crew_send = 1 where id = 'me'`);
    newSet('s1', 'w2', NOW - 2 * MIN);
    climb('c1', 's1');
    ascent('a1', 'sam', 'c1', 's1', 'w2', 'sst', NOW - MIN);
    lost('me', 'ana', NOW - MIN);

    await pushSweepFor(f.env, ['me'], NOW);
    expect(bodies()).toEqual(['Ana took The Arch']);
    expect(f.db.prepare(`select item_id from push_sent where item_id not like '%lost:%'`).all()).toEqual([]);

    await pushSweep(f.env, NOW + MIN);
    expect(bodies().slice(1)).toEqual(['Sam sent V4 Purple on Cave']);

    // The wall is complete at that sweep; its push goes at the next full hour.
    await pushSweep(f.env, NOW + HOUR);
    expect(bodies().slice(2)).toEqual(['New set on Cave at Silver Street: 1 climb']);
  });
});

describe('social pushes (K9)', () => {
  const DAY_KEY = '2026-11-25';
  const SESSION = `me:sst:${DAY_KEY}`;
  const SESSION_URL = `/session/${encodeURIComponent(SESSION)}`;
  const payloads = () => sendPush.mock.calls.map(([, , p]) => p as { body: string; url: string; tag: string });
  const sComment = (id: string, owner: string, author: string, at: number, day = DAY_KEY) =>
    f.db.exec(`insert into session_comments (id, owner_id, gym_slug, day, author_id, body, created_at) values ('${id}', '${owner}', 'sst', '${day}', '${author}', 'body-${id}', ${at})`);
  const follow = (a: string, b: string, at: number) => f.db.exec(`insert into follows (follower_id, followee_id, created_at) values ('${a}', '${b}', ${at})`);
  const respect = (user: string, at: number, target = SESSION) =>
    f.db.exec(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values ('r${++seq}', '${user}', 'session', '${target}', 'RESPECT', ${at})`);

  beforeEach(() => {
    addPlayer(f.db, 'sam', 'Sam');
    addPlayer(f.db, 'ana', 'Ana');
    subscribe('me');
    baselined('me');
  });

  it('one comment pushes once, with the inbox title and the session url, no comment text', async () => {
    sComment('k1', 'me', 'sam', NOW - MIN);
    expect(await pushSweep(f.env, NOW)).toEqual({ players: 1, sent: 1 });
    expect(payloads()).toEqual([{ title: 'VEKT', body: 'Sam commented on your session', url: SESSION_URL, tag: 'comment' }]);
    expect(JSON.stringify(sendPush.mock.calls.map((c) => c[2]))).not.toContain('body-k1');
    expect(await pushSweep(f.env, NOW + 5 * MIN)).toEqual({ players: 1, sent: 0 });
  });

  it('two comments by two people in one sweep give one push opening the inbox', async () => {
    sComment('k1', 'me', 'sam', NOW - 2 * MIN);
    sComment('k2', 'me', 'ana', NOW - MIN);
    await pushSweep(f.env, NOW);
    expect(payloads()).toEqual([{ title: 'VEKT', body: 'Ana commented on your session and 1 more', url: '/inbox', tag: 'comment' }]);
  });

  it('comment, Respect and follow by one actor within an hour give one push', async () => {
    sComment('k1', 'me', 'sam', NOW - 3 * MIN);
    respect('sam', NOW - 2 * MIN);
    follow('sam', 'me', NOW - MIN);
    await pushSweep(f.env, NOW);
    expect(payloads().map((p) => p.body)).toEqual(['Sam followed you']);
    expect(f.db.prepare(`select count(*) n from push_throttle where key = 'from:sam'`).get()).toEqual({ n: 1 });
    // The dropped two are claimed, not delayed.
    await pushSweep(f.env, NOW + 5 * MIN);
    expect(sendPush).toHaveBeenCalledTimes(1);
  });

  it('the same actor 61 minutes later pushes again; 59 minutes later does not', async () => {
    sComment('k1', 'me', 'sam', NOW - MIN);
    await pushSweep(f.env, NOW);
    sComment('k2', 'me', 'sam', NOW + 58 * MIN);
    await pushSweep(f.env, NOW + 59 * MIN);
    expect(sendPush).toHaveBeenCalledTimes(1);
    sComment('k3', 'me', 'sam', NOW + 60 * MIN);
    await pushSweep(f.env, NOW + 61 * MIN);
    expect(payloads().map((p) => p.body)).toEqual(['Sam commented on your session', 'Sam commented on your session']);
  });

  it('a retried comment (two rows) pushes once', async () => {
    sComment('k1', 'me', 'sam', NOW - 2 * MIN);
    sComment('k2', 'me', 'sam', NOW - MIN);
    await pushSweep(f.env, NOW);
    expect(sendPush).toHaveBeenCalledTimes(1);
    expect(payloads()[0]!.body).toBe('Sam commented on your session');
  });

  it('Respect toggled off and on pushes once', async () => {
    respect('sam', NOW - 2 * MIN);
    await pushSweep(f.env, NOW);
    f.db.exec('delete from reactions');
    respect('sam', NOW + 70 * MIN);
    await pushSweep(f.env, NOW + 71 * MIN);
    expect(payloads().map((p) => p.body)).toEqual(['Sam gave you Respect']);
  });

  it('a comment deleted before the sweep is never pushed', async () => {
    sComment('k1', 'me', 'sam', NOW - MIN);
    f.db.exec(`delete from session_comments where id = 'k1'`);
    await pushSweep(f.env, NOW);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('comment off: nothing pushed; on again 2 hours later: still nothing for the old comment', async () => {
    f.db.exec(`update players set push_comment = 0 where id = 'me'`);
    sComment('k1', 'me', 'sam', NOW - MIN);
    await pushSweep(f.env, NOW);
    expect(sendPush).not.toHaveBeenCalled();
    f.db.exec(`update players set push_comment = 1 where id = 'me'`);
    await pushSweep(f.env, NOW + 2 * HOUR);
    expect(sendPush).not.toHaveBeenCalled();
    sComment('k2', 'me', 'sam', NOW + 2 * HOUR + 5 * MIN);
    await pushSweep(f.env, NOW + 2 * HOUR + 10 * MIN);
    expect(sendPush).toHaveBeenCalledTimes(1);
  });

  it('off at 0, event at 10 minutes, on at 20, sweep at 25: nothing pushed (the event was claimed while off)', async () => {
    f.db.exec(`update players set push_comment = 0, push_follow = 0, push_respect = 0 where id = 'me'`);
    await pushSweep(f.env, NOW);
    sComment('k1', 'me', 'sam', NOW + 10 * MIN);
    follow('ana', 'me', NOW + 10 * MIN);
    respect('sam', NOW + 10 * MIN);
    await pushSweep(f.env, NOW + 12 * MIN);
    f.db.exec(`update players set push_comment = 1, push_follow = 1, push_respect = 1 where id = 'me'`);
    await pushSweep(f.env, NOW + 25 * MIN);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('each switch gates only its own kind', async () => {
    f.db.exec(`update players set push_follow = 0 where id = 'me'`);
    sComment('k1', 'me', 'sam', NOW - MIN);
    follow('ana', 'me', NOW - MIN);
    await pushSweep(f.env, NOW);
    expect(payloads().map((p) => p.body)).toEqual(['Sam commented on your session']);
  });

  it('a social item older than 30 minutes on the first sweep after baseline is claimed, not pushed', async () => {
    sComment('k1', 'me', 'sam', NOW - 31 * MIN);
    sComment('k2', 'me', 'ana', NOW - 29 * MIN);
    await pushSweep(f.env, NOW);
    expect(payloads().map((p) => p.body)).toEqual(['Ana commented on your session']);
    expect(f.db.prepare(`select count(*) n from push_sent where item_id = 'social|comment:k1'`).get()).toEqual({ n: 1 });
  });

  it('quiet hours drop a comment for good (not held like a league week)', async () => {
    const night = NOW + 11 * HOUR; // 23:00 Chicago
    sComment('k1', 'me', 'sam', night - MIN);
    await pushSweep(f.env, night);
    await pushSweep(f.env, night + 10 * 60 * MIN);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('a blocked actor is never pushed', async () => {
    f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('me', 'sam', 0)`);
    sComment('k1', 'me', 'sam', NOW - MIN);
    follow('sam', 'me', NOW - MIN);
    await pushSweep(f.env, NOW);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('a follow opens the climber page; the tap of a single Respect on a session opens it', async () => {
    follow('sam', 'me', NOW - MIN);
    respect('ana', NOW - MIN);
    await pushSweep(f.env, NOW);
    expect(payloads().sort((a, b) => a.tag.localeCompare(b.tag))).toEqual([
      { title: 'VEKT', body: 'Sam followed you', url: '/climber/sam', tag: 'follow' },
      { title: 'VEKT', body: 'Ana gave you Respect', url: SESSION_URL, tag: 'respect' },
    ].sort((a, b) => a.tag.localeCompare(b.tag)));
  });

  it('a take nudge sends no social item and leaves it for the cron', async () => {
    addPlayer(f.db, 'bo', 'Bo');
    sComment('k1', 'me', 'sam', NOW - MIN);
    lost('me', 'bo', NOW - MIN);
    await pushSweepFor(f.env, ['me'], NOW);
    expect(payloads().map((p) => p.body)).toEqual(['Bo took The Arch']);
    expect(f.db.prepare(`select count(*) n from push_sent where item_id like 'social|%'`).get()).toEqual({ n: 0 });
    await pushSweep(f.env, NOW + MIN);
    expect(payloads().map((p) => p.body)).toEqual(['Bo took The Arch', 'Sam commented on your session']);
  });
});
