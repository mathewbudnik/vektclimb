// inboxItems: the one item builder the inbox route and the push sweep share (spec C2 push notifications).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InboxSchema } from '@vekt/shared';
import { app } from '../src/index';
import { inboxItems } from '../src/inbox/items';
import { addMemorial, addPlayer, fixture, type Fixture } from './sets-fixture';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 25, 18);
const SINCE = NOW - 14 * DAY;
const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  addMemorial(f.db);
});
afterEach(() => vi.useRealTimers());

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.6.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.6.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const items = (playerId: string, selectedGym: string, leagueGyms: 'selected' | 'all') =>
  inboxItems(f.env.DB, playerId, { since: SINCE, now: NOW, selectedGym, leagueGyms, limit: 50 });

const lost = (user: string, prev: string | null, at: number, gym = 'sst', unit = 'w1') =>
  f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
    values ('e${++seq}', '${gym}', '${unit}:BASE', '${unit}', 'wall', 'BASE', 'lost', '${user}', ${prev ? `'${prev}'` : 'null'}, ${at})`);
const week = (user: string, gym: string, weekStart: number, floor: number, result: string, rank: number | null) =>
  f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no, result, final_rank, final_veks)
    values ('${gym}', ${weekStart}, '${user}', ${floor}, 0, '${result}', ${rank ?? 'null'}, 10)`);

describe('inboxItems', () => {
  it('names a lost wall without reading every gym\'s walls and regions', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'sam', 'Sam');
    lost(me.id, 'sam', NOW - HOUR);
    const sql: string[] = [];
    const db = f.env.DB;
    const spy = { ...db, prepare: (q: string) => (sql.push(q), db.prepare(q)), batch: db.batch.bind(db) } as unknown as D1Database;
    const got = await inboxItems(spy, me.id, { since: SINCE, now: NOW, selectedGym: 'sst', leagueGyms: 'selected', limit: 50 });
    expect(got.map((i) => i.kind)).toEqual(['wall_taken']);
    expect(got[0]).toMatchObject({ wall: expect.any(String), title: expect.stringContaining('Sam took') });
    expect(sql.filter((q) => /FROM (walls|regions) WHERE gym_id = \?/.test(q))).toEqual([]);
    expect(sql).not.toContain('SELECT id FROM gyms');
  });

  it('returns the same items as the route for the selected gym', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'sam', 'Sam');
    addPlayer(f.db, 'ana', 'Ana');
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Low Tide', 'ABC234', '${me.id}', 0)`);
    f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr1', '${me.id}', 0), ('cr1', 'sam', 0)`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 3 * HOUR}), ('ms1', 'memorial-w1', 'turf', ${NOW - 5 * HOUR})`);
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('c1', 's1', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0), ('mc1', 'ms1', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('a1', 'ca1', 'sam', 'mc1', 'ms1', 'memorial-w1', 'memorial', 'vekt', 1, 'CORE', ${NOW - 2 * HOUR}, ${NOW - 2 * HOUR}, 'verified', 1)`);
    f.db.exec(`insert into new_set_ready (set_id, ready_at) values ('s1', ${NOW - 3 * HOUR}), ('ms1', ${NOW - 5 * HOUR})`);
    lost(me.id, 'ana', NOW - 4 * HOUR, 'memorial', 'memorial-w1');
    lost(me.id, null, NOW - 6 * HOUR);
    week(me.id, 'sst', NOW - 9 * DAY, 0, 'up', 3);
    week(me.id, 'memorial', NOW - 10 * DAY, 1, 'down', 2);

    for (const gym of ['sst', 'memorial']) {
      const res = await app.request(`${ORIGIN}/api/me/inbox?gym=${gym}`, {
        headers: { origin: ORIGIN, cookie: me.cookie, 'cf-connecting-ip': `10.6.3.${++ip}` },
      }, f.env);
      const route = InboxSchema.parse(await res.json()).items.map(({ href: _href, ...item }) => item); // href is the route's own (push/compose urlOf)
      const mine = (await items(me.id, gym, 'selected')).map(({ gymSlug: _g, wallId: _w, hasTaker: _h, tier: _t, ...item }) => item);
      expect(route.length).toBeGreaterThanOrEqual(5);
      expect(mine).toEqual(route);
    }
  });

  it('leagueGyms all returns closed weeks from every gym', async () => {
    const me = await player('Mat');
    week(me.id, 'sst', NOW - 9 * DAY, 0, 'up', 3);
    week(me.id, 'memorial', NOW - 10 * DAY, 1, 'down', null);
    const league = async (leagueGyms: 'selected' | 'all') =>
      (await items(me.id, 'sst', leagueGyms)).filter((i) => i.kind === 'league_week').map((i) => [i.gymSlug, i.title, i.detail]);
    expect(await league('selected')).toEqual([['sst', 'Week ended: you finished 3rd', 'Promoted to Silver']]);
    expect(await league('all')).toEqual([
      ['sst', 'Week ended: you finished 3rd', 'Promoted to Silver'],
      ['memorial', 'Week ended at Memorial City', 'Moved down to Bronze'],
    ]);
  });

  it('a lost wall carries no tier label in its detail', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'ana', 'Ana');
    lost(me.id, 'ana', NOW - HOUR);
    const got = (await items(me.id, 'sst', 'selected')).filter((i) => i.kind === 'wall_taken');
    expect(got.map((i) => [i.detail, i.tier])).toEqual([[null, 'BASE']]);
  });

  it('marks a taken wall with its unit and a faded wall without a taker', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'ana', 'Ana');
    lost(me.id, 'ana', NOW - HOUR);
    lost(me.id, null, NOW - 2 * HOUR, 'memorial', 'memorial-w1');
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 3 * HOUR})`);
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('c1', 's1', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
    f.db.exec(`insert into new_set_ready (set_id, ready_at) values ('s1', ${NOW - 3 * HOUR})`);
    const got = (await items(me.id, 'sst', 'selected')).map((i) => [i.kind, i.gymSlug, i.wallId, i.hasTaker, i.title]);
    expect(got).toEqual([
      ['wall_taken', 'sst', 'w1', true, 'Ana took The Arch'],
      ['wall_taken', 'memorial', 'memorial-w1', false, 'You lost Memorial Wall at Memorial City'],
      ['new_set', 'sst', 'w1', false, 'New set on The Arch at Silver Street'],
    ]);
  });

  it("shows climbers' names for Plastic's: a Zone wall and a region of Zones", async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'ana', 'Ana');
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('w15', 'sst', 'Zone 15', '[]', '{}', 15)`);
    f.db.exec(`insert into regions (id, gym_id, name, wall_ids_json, override) values ('rg1', 'sst', 'Zone 6 / Zone 7', '[]', 0)`);
    lost(me.id, 'ana', NOW - HOUR, 'sst', 'w15');
    lost(me.id, 'ana', NOW - 2 * HOUR, 'sst', 'rg1');
    const got = await items(me.id, 'sst', 'selected');
    expect(got.map((i) => [i.title, i.wall])).toEqual([
      ['Ana took Comp Wall 15', 'Comp Wall 15'],
      ['Ana took the Hummingbird', 'Hummingbird'],
    ]);
  });

  it('uses unit names passed in instead of loading them', async () => {
    const me = await player('Mat');
    const ana = await player('Ana');
    lost(me.id, ana.id, NOW - HOUR);
    const got = await inboxItems(f.env.DB, me.id, {
      since: SINCE, now: NOW, selectedGym: 'sst', leagueGyms: 'all', limit: 50, unitNames: new Map([['w1', 'Passed Wall']]),
    });
    expect(got.map((i) => i.title)).toEqual(['Ana took Passed Wall']);
  });

  it('a crewmate game-off send is a crew_send item; an unscored one is not', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'sam', 'Sam');
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Low Tide', 'ABC234', '${me.id}', 0)`);
    f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr1', '${me.id}', 0), ('cr1', 'sam', 0)`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 3 * HOUR})`);
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('c1', 's1', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason)
      values ('a1', 'ca1', 'sam', 'c1', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${NOW - 2 * HOUR}, ${NOW - 2 * HOUR}, 'verified', 0, 'game_off'),
             ('a2', 'ca2', 'sam', 'c1', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 0, 'stale')`);
    const got = (await items(me.id, 'sst', 'selected')).filter((i) => i.kind === 'crew_send');
    expect(got.map((i) => i.id)).toEqual(['send:a1']);
  });

  describe('bounties', () => {
    // NOW is Wednesday noon in Houston; this week opened Monday 00:00 there (06:00 UTC).
    const THIS_WEEK = Date.UTC(2026, 10, 23, 6);
    const LAST_WEEK = THIS_WEEK - 7 * DAY;
    const bounty = (id: string, o: { week?: number; tier?: string; kind?: 'hold' | 'climb'; wall?: string; sealed?: number; void?: boolean } = {}) =>
      f.db.exec(`insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, climb_id, sealed, reward_xp, share_xp, void_at, created_at)
        values ('${id}', 'sst', ${o.week ?? THIS_WEEK}, '${o.tier ?? 'CORE'}', '${o.kind ?? 'hold'}', '${id}', '${o.wall ?? 'w1'}', null, ${o.sealed ?? 0}, 45, 10, ${o.void ? NOW - HOUR : 'null'}, ${o.week ?? THIS_WEEK})`);
    const paid = (ledgerId: string, user: string, bountyId: string, xp: number, at = THIS_WEEK - 1) =>
      f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('${ledgerId}', '${user}', 'sst', ${xp}, 'bounty', '${bountyId}', ${at})`);
    const tier = (user: string, t: string) =>
      f.db.exec(`insert into player_tiers (user_id, gym_id, tier, provisional) values ('${user}', 'sst', '${t}', 0)`);
    const bountyItems = async (playerId: string, now = NOW) =>
      (await inboxItems(f.env.DB, playerId, { since: SINCE, now, selectedGym: 'sst', leagueGyms: 'selected', limit: 50 })).filter((i) => i.kind.startsWith('bount'));

    it('collapses a week of hold payouts into one row at 08:00 after the close', async () => {
      const me = await player('Mat');
      addPlayer(f.db, 'sam', 'Sam');
      bounty('h1', { week: LAST_WEEK, wall: 'w1' });
      bounty('h2', { week: LAST_WEEK, wall: 'w2' });
      bounty('c1', { week: LAST_WEEK, kind: 'climb' });
      paid(`bounty:h1:${me.id}`, me.id, 'h1', 45);
      paid(`bounty:h2:${me.id}`, me.id, 'h2', 45);
      paid('bounty:c1', me.id, 'c1', 50, NOW - 3 * DAY); // a climb claim: the tick moment showed it already
      paid('bounty:h1:sam', 'sam', 'h1', 45);
      const got = await bountyItems(me.id);
      expect(got.map((i) => [i.kind, i.at, i.title, i.detail])).toEqual([
        ['bounty_paid', THIS_WEEK + 8 * HOUR, "You held 2 bounty walls to the week's end", 'Bounties +90'],
      ]);
    });

    it('names the wall when one hold paid, and waits for 08:00', async () => {
      const me = await player('Mat');
      bounty('h1', { week: LAST_WEEK, wall: 'w2' });
      paid(`bounty:h1:${me.id}`, me.id, 'h1', 45);
      expect((await bountyItems(me.id, THIS_WEEK + 7 * HOUR)).length).toBe(0);
      const [item] = await bountyItems(me.id);
      expect([item?.title, item?.detail, item?.wall]).toEqual(["You held Cave to the week's end", 'Bounties +45', 'Cave']);
    });

    it("counts this week's live bounties in your own band, never an amount", async () => {
      const me = await player('Mat');
      tier(me.id, 'CORE');
      bounty('a', { kind: 'hold' });
      bounty('b', { kind: 'climb', sealed: 1 });
      bounty('c', { tier: 'BASE' });
      bounty('d', { void: true });
      bounty('old', { week: LAST_WEEK });
      const got = await bountyItems(me.id);
      expect(got.map((i) => [i.kind, i.id, i.at, i.title, i.detail])).toEqual([
        ['bounties_up', `bounties:sst:${THIS_WEEK}`, THIS_WEEK + 8 * HOUR, '2 bounties on the map this week', null],
      ]);
      expect(JSON.stringify(got)).not.toMatch(/45|\+/);
    });

    it('shows no bounties before 08:00, or to a player with no band yet', async () => {
      const me = await player('Mat');
      bounty('a');
      expect(await bountyItems(me.id)).toEqual([]);
      tier(me.id, 'CORE');
      expect(await bountyItems(me.id, THIS_WEEK + 7 * HOUR)).toEqual([]);
    });
  });
});

