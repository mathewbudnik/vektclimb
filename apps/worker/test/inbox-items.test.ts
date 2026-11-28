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
    lost(me.id, 'ana', NOW - 4 * HOUR, 'memorial', 'memorial-w1');
    lost(me.id, null, NOW - 6 * HOUR);
    week(me.id, 'sst', NOW - 9 * DAY, 0, 'up', 3);
    week(me.id, 'memorial', NOW - 10 * DAY, 1, 'down', 2);

    for (const gym of ['sst', 'memorial']) {
      const res = await app.request(`${ORIGIN}/api/me/inbox?gym=${gym}`, {
        headers: { origin: ORIGIN, cookie: me.cookie, 'cf-connecting-ip': `10.6.3.${++ip}` },
      }, f.env);
      const route = InboxSchema.parse(await res.json()).items;
      const mine = (await items(me.id, gym, 'selected')).map(({ gymSlug: _g, wallId: _w, hasTaker: _h, ...item }) => item);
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

  it('marks a taken wall with its unit and a faded wall without a taker', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'ana', 'Ana');
    lost(me.id, 'ana', NOW - HOUR);
    lost(me.id, null, NOW - 2 * HOUR, 'memorial', 'memorial-w1');
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 3 * HOUR})`);
    const got = (await items(me.id, 'sst', 'selected')).map((i) => [i.kind, i.gymSlug, i.wallId, i.hasTaker, i.title]);
    expect(got).toEqual([
      ['wall_taken', 'sst', 'w1', true, 'Ana took The Arch'],
      ['wall_taken', 'memorial', 'memorial-w1', false, 'You lost Memorial Wall at Memorial City'],
      ['new_set', 'sst', null, false, 'New set on The Arch'],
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
});
