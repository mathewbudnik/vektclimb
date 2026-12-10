// GET /api/me/inbox and POST /api/me/inbox/seen: notifications derived at read time (plan notifications-inbox).
import { DEFAULT_CONFIG } from '@vekt/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InboxSchema } from '@vekt/shared';
import { app } from '../src/index';
import { addMemorial, addPlayer, fixture, type Fixture } from './sets-fixture';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 25, 18); // Wed 25 Nov
const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, cookie?: string) =>
  app.request(`${ORIGIN}${path}`, { method, headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.5.0.${++ip}`, ...(cookie ? { cookie } : {}) } }, f.env);

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.5.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.5.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const inbox = async (cookie: string) => {
  const res = await call('GET', '/api/me/inbox', cookie);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  return InboxSchema.parse(await res.json());
};
const lost = (user: string, prev: string | null, at: number) =>
  f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
    values ('e${++seq}', 'sst', 'w1:BASE', 'w1', 'wall', 'BASE', 'lost', '${user}', ${prev ? `'${prev}'` : 'null'}, ${at})`);
const set = (id: string, at: number) =>
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('${id}', 'w1', 'turf', ${at})`);
/** The tick that first saw the set complete; its push hour is the next full hour. */
const ready = (setId: string, at: number) => f.db.exec(`insert into new_set_ready (set_id, ready_at) values ('${setId}', ${at})`);
const climb = (setId: string, over: { locked?: boolean } = {}) => {
  const id = `c${++seq}`;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, scout_locked_at)
    values ('${id}', '${setId}', ${seq}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0, ${over.locked ? NOW : 'null'})`);
  return id;
};
const send = (user: string, climbId: string, at: number, o: { flash?: boolean; holdUntil?: number } = {}) =>
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until)
    values ('a${++seq}', 'ca${seq}', '${user}', '${climbId}', (select set_id from climbs where id = '${climbId}'), 'w1', 'sst', 'vekt', ${o.flash ? 1 : 0}, 'CORE', ${at}, ${at}, 'verified', 1, ${o.holdUntil ?? 'null'})`);
const week = (user: string, weekStart: number, floor: number, result: string, rank: number | null) =>
  f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no, result, final_rank, final_veks)
    values ('sst', ${weekStart}, '${user}', ${floor}, 0, '${result}', ${rank ?? 'null'}, 10)`);
const crew = (...ids: string[]) => {
  f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Low Tide', 'ABC234', '${ids[0]}', 0)`);
  for (const id of ids) f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr1', '${id}', 0)`);
};

describe('inbox route', () => {
  it('signed out gets 401', async () => {
    expect((await call('GET', '/api/me/inbox')).status).toBe(401);
    expect((await call('POST', '/api/me/inbox/seen')).status).toBe(401);
  });

  it('is empty for a player with nothing yet', async () => {
    const me = await player('Mat');
    expect(await inbox(me.cookie)).toEqual({ items: [], unread: 0 });
  });

  it('lists all four kinds, newest first', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'sam', 'Sam');
    addPlayer(f.db, 'ana', 'Ana');
    crew(me.id, 'sam');
    lost(me.id, 'ana', NOW - 4 * HOUR);
    set('s1', NOW - 3 * HOUR);
    for (let i = 0; i < 3; i++) climb('s1');
    climb('s1', { locked: true }); // a locked climb is still a climb on the wall
    week(me.id, NOW - 9 * DAY, 0, 'up', 3); // closed 2 days ago
    const sc = climb('s1');
    send('sam', sc, NOW - HOUR, { flash: true });
    ready('s1', NOW - 3 * HOUR + 60_000); // pushes at the next full hour, NOW - 2h
    const { items } = await inbox(me.cookie);
    expect(items.map((i) => [i.kind, i.title, i.detail])).toEqual([
      ['crew_send', 'Sam flashed V4 Purple on The Arch', null],
      ['new_set', 'New set on The Arch at Silver Street', '5 climbs'],
      ['wall_taken', 'Ana took The Arch', null],
      ['league_week', 'Week ended: you finished 3rd', 'Promoted to Silver'],
    ]);
    // A tap opens where the push would: the taken wall, the gym's map, the league; a crew send has nowhere better.
    expect(items.map((i) => i.href)).toEqual([undefined, '/?gym=sst&wall=w1', '/?gym=sst&wall=w1', '/stack?gym=sst']);
  });

  it('says "You lost" when nobody took the wall, and a plain send is "sent"', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'sam', 'Sam');
    crew(me.id, 'sam');
    lost(me.id, null, NOW - HOUR);
    send('sam', climb(((set('s9', NOW - 20 * DAY)), 's9')), NOW - 2 * HOUR);
    const { items } = await inbox(me.cookie);
    expect(items.map((i) => i.title)).toEqual(['You lost The Arch', 'Sam sent V4 Purple on The Arch']);
  });

  it('leaves out a set with no climbs, other players, your own sends, held sends and old items', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'sam', 'Sam');
    addPlayer(f.db, 'ana', 'Ana');
    addPlayer(f.db, 'zed', 'Zed'); // not in my crew
    crew(me.id, 'sam');
    set('s1', NOW - HOUR);
    set('empty', NOW - HOUR); // no climbs: nothing to push
    ready('empty', NOW - HOUR);
    set('old', NOW - 15 * DAY);
    lost('ana', me.id, NOW - HOUR); // someone else's loss
    lost(me.id, 'ana', NOW - 15 * DAY);
    week(me.id, NOW - 30 * DAY, 1, 'stay', 2);
    const c1 = climb('s1');
    ready('s1', NOW - HOUR);
    send(me.id, c1, NOW - HOUR);
    send('zed', c1, NOW - HOUR);
    send('sam', c1, NOW - HOUR, { holdUntil: NOW + HOUR });
    send('sam', c1, NOW - 15 * DAY);
    const { items } = await inbox(me.cookie);
    expect(items.map((i) => [i.kind, i.detail])).toEqual([['new_set', '1 climb']]);
  });

  it('leaves out a set that has already ended (a newer set replaced it)', async () => {
    const me = await player('Mat');
    set('gone', NOW - 3 * DAY);
    f.db.exec(`update sets set ended_at = ${NOW - HOUR}, status = 'archived' where id = 'gone'`);
    set('live', NOW - HOUR);
    climb('gone');
    climb('live');
    ready('gone', NOW - 3 * DAY);
    ready('live', NOW - HOUR);
    const { items } = await inbox(me.cookie);
    expect(items.map((i) => i.id)).toEqual(['newset:w1:2026-11-25']);
  });

  it('an open league week (no result) and its stay/down wording', async () => {
    const me = await player('Mat');
    week(me.id, NOW - 12 * DAY, 2, 'stay', 11);
    week(me.id, NOW - 9 * DAY, 2, 'down', null);
    f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no) values ('sst', ${NOW - 2 * DAY}, '${me.id}', 1, 0)`);
    const { items } = await inbox(me.cookie);
    expect(items.map((i) => [i.title, i.detail])).toEqual([
      ['Week ended', 'Moved down to Silver'],
      ['Week ended: you finished 11th', 'Stayed in Gold'],
    ]);
  });

  it('unread counts items after the seen marker; POST /seen zeroes it', async () => {
    const me = await player('Mat');
    lost(me.id, null, NOW - 2 * HOUR);
    lost(me.id, null, NOW - HOUR);
    expect((await inbox(me.cookie)).unread).toBe(2);
    f.db.exec(`update players set inbox_seen_at = ${NOW - 90 * 60_000} where id = '${me.id}'`);
    expect((await inbox(me.cookie)).unread).toBe(1);
    const res = await call('POST', '/api/me/inbox/seen', me.cookie);
    expect(await res.json()).toEqual({ ok: true });
    const after = await inbox(me.cookie);
    expect(after.unread).toBe(0);
    expect(after.items).toHaveLength(2);
    vi.setSystemTime(NOW + HOUR);
    lost(me.id, null, NOW + 30 * 60_000);
    expect((await inbox(me.cookie)).unread).toBe(1);
  });

  it("a private crewmate's sends and takes read their real name; a private stranger's take reads A climber", async () => {
    const me = await player('Mat');
    const mate = await player('Sam');
    const stranger = await player('Zed');
    crew(me.id, mate.id);
    f.db.exec(`update players set show_name = 0 where id in ('${mate.id}', '${stranger.id}')`);
    set('s1', NOW - 20 * DAY);
    send(mate.id, climb('s1'), NOW - 2 * HOUR, { flash: true });
    lost(me.id, mate.id, NOW - 3 * HOUR);
    lost(me.id, stranger.id, NOW - 4 * HOUR);
    const titles = (await inbox(me.cookie)).items.filter((i) => i.kind !== 'new_set').map((i) => i.title);
    expect(titles).toEqual(['Sam flashed V4 Purple on The Arch', 'Sam took The Arch', 'A climber took The Arch']);
  });

  it('a loss stored per tier (layer_key w1:CORE) still reads as the lost wall, with what the wall layer needs now', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'ana', 'Ana');
    f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
      values ('old1', 'sst', 'w1:CORE', 'w1', 'wall', 'CORE', 'lost', '${me.id}', 'ana', ${NOW - HOUR})`);
    const wall = {
      key: 'w1', unit: 'w1', unitKind: 'wall', heldPct: 0.6, contested: false, fading: false,
      holder: { userId: 'ana', displayName: 'Ana' },
      standings: [{ userId: 'ana', displayName: 'Ana', live: 200 }, { userId: me.id, displayName: 'Mat', live: 120 }],
    };
    (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => ({ getState: async () => ({ layers: [wall] }) }) };
    const { items } = await inbox(me.cookie);
    expect(items.filter((i) => i.kind === 'wall_taken')).toEqual([
      expect.objectContaining({ title: 'Ana took The Arch', detail: '1 more send takes it back', cta: 'Take it back', href: '/?gym=sst&wall=w1' }),
    ]);
  });

  it('caps at 50 items', async () => {
    const me = await player('Mat');
    for (let i = 0; i < 60; i++) lost(me.id, null, NOW - i * 1000 - 1000);
    expect((await inbox(me.cookie)).items).toHaveLength(50);
  });

  it('wall_taken, crew_send and new_set span gyms; titles name a gym that is not the selected one', async () => {
    addMemorial(f.db);
    const me = await player('Mat');
    addPlayer(f.db, 'sam', 'Sam');
    addPlayer(f.db, 'ana', 'Ana');
    crew(me.id, 'sam');
    // Mat has an ascent at memorial, so its new sets show up.
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms1', 'memorial-w1', 'turf', ${NOW - 20 * DAY})`);
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('mc1', 'ms1', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0), ('mc2', 'ms1', 2, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
    const ascent = (id: string, user: string, climbId: string, at: number) =>
      f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
        values ('${id}', 'c${id}', '${user}', '${climbId}', 'ms1', 'memorial-w1', 'memorial', 'vekt', 0, 'CORE', ${at}, ${at}, 'verified', 1)`);
    ascent('am1', me.id, 'mc1', NOW - 9 * DAY);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms2', 'memorial-w1', 'turf', ${NOW - 3 * HOUR})`);
    f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
      values ('em1', 'memorial', 'memorial-w1:BASE', 'memorial-w1', 'wall', 'BASE', 'lost', '${me.id}', 'ana', ${NOW - 4 * HOUR})`);
    ascent('am2', 'sam', 'mc2', NOW - 2 * HOUR);
    set('s1', NOW - 5 * HOUR); // sst: the default gym
    climb('s1');
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('mc3', 'ms2', 3, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
    ready('s1', NOW - 5 * HOUR);
    ready('ms2', NOW - 3 * HOUR);

    const titles = async (q = '') => {
      const res = await call('GET', `/api/me/inbox${q}`, me.cookie);
      expect(res.status).toBe(200);
      return InboxSchema.parse(await res.json()).items.map((i) => i.title);
    };
    expect(await titles()).toEqual([
      'Sam sent V4 Purple on Memorial Wall at Memorial City',
      'New set on Memorial Wall at Memorial City',
      'Ana took Memorial Wall at Memorial City',
      'New set on The Arch at Silver Street',
    ]);
    expect(await titles('?gym=memorial')).toEqual([
      'Sam sent V4 Purple on Memorial Wall',
      'New set on Memorial Wall at Memorial City',
      'Ana took Memorial Wall',
      'New set on The Arch at Silver Street',
    ]);
  });

  it('new_set follows the home gym, with no ascent there', async () => {
    addMemorial(f.db);
    const me = await player('Mat');
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms3', 'memorial-w1', 'turf', ${NOW - 3 * HOUR})`);
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('mc4', 'ms3', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
    ready('ms3', NOW - 3 * HOUR);
    const kinds = async () => InboxSchema.parse(await (await call('GET', '/api/me/inbox', me.cookie)).json()).items.map((i) => i.kind);
    expect(await kinds()).not.toContain('new_set');
    f.db.exec(`update players set home_gym_id = 'memorial' where id = '${me.id}'`);
    expect(await kinds()).toContain('new_set');
  });

  it('new_set resolves the home gym slug to its gym id, even when they differ', async () => {
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
      ('gym-uuid-2', 'memorial', 'Memorial City', 'America/Chicago', 29.78, -95.55, '{}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('mw1', 'gym-uuid-2', 'Memorial Wall', '[]', '{}', 0)`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms9', 'mw1', 'turf', ${NOW - 3 * HOUR})`);
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('mc9', 'ms9', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
    ready('ms9', NOW - 3 * HOUR);
    const me = await player('Mat');
    const kinds = async () => InboxSchema.parse(await (await call('GET', '/api/me/inbox', me.cookie)).json()).items.map((i) => i.kind);
    expect(await kinds()).not.toContain('new_set');
    f.db.exec(`update players set home_gym_id = 'memorial' where id = '${me.id}'`);
    expect(await kinds()).toContain('new_set');
  });

  describe('social kinds (K9)', () => {
    const social = (me: { id: string }) => {
      addPlayer(f.db, 'sam', 'Sam');
      f.db.exec(`insert into session_comments (id, owner_id, gym_slug, day, author_id, body, created_at) values ('k1', '${me.id}', 'sst', '2026-11-25', 'sam', 'SECRET-BODY', ${NOW - HOUR})`);
      f.db.exec(`insert into follows (follower_id, followee_id, created_at) values ('sam', '${me.id}', ${NOW - 2 * HOUR})`);
    };
    const prefs = (cookie: string, body: object) => app.request(`${ORIGIN}/api/push/prefs`, {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.5.4.${++ip}`, cookie }, body: JSON.stringify(body),
    }, f.env);

    it('shows comment and follow rows with an href, and no actorId, url or comment text', async () => {
      const me = await player('Mat');
      social(me);
      const res = await call('GET', '/api/me/inbox', me.cookie);
      const raw = await res.json() as { items: Record<string, unknown>[] };
      const parsed = InboxSchema.parse(raw);
      expect(parsed.items.map((i) => [i.kind, i.title, i.href])).toEqual([
        ['comment', 'Sam commented on your session', `/session/${encodeURIComponent(`${me.id}:sst:2026-11-25`)}`],
        ['follow', 'Sam followed you', '/climber/sam'],
      ]);
      for (const i of raw.items) {
        expect(i).not.toHaveProperty('actorId');
        expect(i).not.toHaveProperty('url');
        expect(i).not.toHaveProperty('gymSlug');
      }
      expect(JSON.stringify(raw)).not.toContain('SECRET-BODY');
    });

    it('switching comment off through the prefs route hides it, and follow stays', async () => {
      const me = await player('Mat');
      social(me);
      expect((await prefs(me.cookie, { comment: false })).status).toBe(200);
      expect((await inbox(me.cookie)).items.map((i) => i.kind)).toEqual(['follow']);
      await prefs(me.cookie, { comment: true });
      expect((await inbox(me.cookie)).items.map((i) => i.kind)).toEqual(['comment', 'follow']);
    });
  });
});
