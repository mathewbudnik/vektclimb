// GET /api/feed: raids, new sets and your week, worked out on read next to the session cards.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { weekOf } from '@vekt/engine';
import { FeedResponseSchema, divisionMeta, type FeedCard, type NewSetCard, type RaidCard, type WeekCard } from '@vekt/shared';
import { app } from '../src/index';
import { DAY, HOUR, NOW, addMemorial, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;
let layers: unknown[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  layers = [];
  const room = { getState: async () => ({ layers, asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {} };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 60 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.9.0.${++ip % 250}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    f.env,
  );

async function player(name: string) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}
type P = Awaited<ReturnType<typeof player>>;

const cards = async (p: P, query = ''): Promise<FeedCard[]> => {
  const res = await call('GET', `/api/feed${query}`, undefined, p.cookie);
  expect(res.status).toBe(200);
  return FeedResponseSchema.parse(await res.json()).cards;
};
const ofType = async <T extends FeedCard['type']>(p: P, type: T, query = '') =>
  (await cards(p, query)).filter((c): c is Extract<FeedCard, { type: T }> => c.type === type);

/** A live layer for `w1:CORE`, rows are [userId, live points] top first. */
const hold = (rows: Array<[string, number]>) => {
  layers = [
    {
      key: 'w1:CORE', unit: 'w1', unitKind: 'wall', tier: 'CORE', heldPct: 1, contested: false, fading: false,
      holder: rows[0] ? { userId: rows[0][0], displayName: rows[0][0] } : null,
      standings: rows.map(([userId, live]) => ({ userId, displayName: userId, live })),
    },
  ];
};
const lost = (owner: string, taker: string | null, at: number, unit = 'w1') => {
  const id = `e${++seq}`;
  f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
    values ('${id}', 'sst', '${unit}:CORE', '${unit}', 'wall', 'CORE', 'lost', '${owner}', ${taker ? `'${taker}'` : 'null'}, ${at})`);
  return id;
};
const addClimb = (setId: string, label: string, grade: number | null, removed = false) =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, removed_at)
    values ('k${++seq}', '${setId}', ${seq}, 0, 0, '${label}', ${grade ?? 'null'}, '#7f0f7e', '[]', 0, ${removed ? NOW - HOUR : 'null'})`);
const newSet = (id: string, wall: string, at: number) => f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('${id}', '${wall}', 'fresh', ${at})`);

describe('raid cards', () => {
  it('shows who took your piece with the takeBack note, and goes once you hold it again', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const id = lost(a.id, b.id, NOW - 2 * HOUR);
    hold([[b.id, 200], [a.id, 120]]);
    const [raid] = await ofType(a, 'raid');
    expect(raid).toMatchObject({
      id: `raid:sst:w1:${id}`, type: 'raid', at: NOW - 2 * HOUR, gym: 'sst', wallId: 'w1', pieceName: 'The Arch',
      note: '1 more send takes it back', cta: 'Take it back',
    });
    expect(raid!.taker).toMatchObject({ userId: b.id, name: 'Bo' });
    expect(await ofType(a, 'raid', '?view=gym')).toEqual([]);
    expect(await ofType(b, 'raid')).toEqual([]);

    hold([[a.id, 300], [b.id, 200]]);
    expect(await ofType(a, 'raid')).toEqual([]);
  });

  it('keeps only the newest loss of a piece, and none when nobody took it', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    lost(a.id, b.id, NOW - 5 * HOUR);
    const newest = lost(a.id, c.id, NOW - HOUR);
    lost(a.id, null, NOW - 3 * HOUR, 'w2');
    hold([[c.id, 200], [a.id, 100]]);
    const raids = await ofType(a, 'raid');
    expect(raids.map((r) => r.id)).toEqual([`raid:sst:w1:${newest}`]);
    expect(raids[0]!.taker.userId).toBe(c.id);
  });

  it('drops a raid once either side blocks the taker; a hidden-name taker reads as "A climber"', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    lost(a.id, b.id, NOW - HOUR);
    hold([[b.id, 200], [a.id, 120]]);
    f.db.exec(`update players set show_name = 0 where id = '${b.id}'`);
    expect((await ofType(a, 'raid'))[0]!.taker.name).toBe('A climber');
    f.db.exec(`update players set show_name = 1 where id = '${b.id}'`);
    expect((await call('POST', '/api/blocks', { userId: b.id }, a.cookie)).status).toBe(200);
    expect(await ofType(a, 'raid')).toEqual([]);
  });

  it('a private-account taker is still named (territory names stay), but with no grade and no follow for a stranger', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    lost(a.id, b.id, NOW - HOUR);
    hold([[b.id, 200], [a.id, 120]]);
    f.db.exec(`update players set private_account = 1 where id = '${b.id}'`);
    expect((await ofType(a, 'raid'))[0]!.taker).toMatchObject({ userId: b.id, name: 'Bo', followable: false, grade: null });
  });

  it('drops a raid by a game character', async () => {
    const a = await player('Ada');
    f.db.exec(`insert into players (id, display_name, birth_year, is_character) values ('char-1', 'Bot', 1990, 1)`);
    lost(a.id, 'char-1', NOW - HOUR);
    hold([['char-1', 200], [a.id, 120]]);
    expect(await ofType(a, 'raid')).toEqual([]);
  });
});

describe('new set cards', () => {
  it('gives one card per wall per set day at the home gym, in the gym and following views', async () => {
    const a = await player('Ada');
    addMemorial(f.db);
    newSet('s2', 'w1', NOW - 2 * DAY);
    addClimb('s2', 'V2', 2);
    addClimb('s2', 'V5', 5);
    addClimb('s2', 'V9', 9, true); // removed: not counted
    newSet('s3', 'memorial-w1', NOW - 2 * DAY);
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('km', 's3', 1, 0, 0, 'V1', 1, '#7f0f7e', '[]', 0)`);
    for (const view of ['gym', 'following']) {
      const sets = await ofType(a, 'newSet', `?view=${view}`);
      expect(sets).toHaveLength(1);
      expect(sets[0]).toMatchObject({ type: 'newSet', at: NOW - 2 * DAY, gym: 'sst', wallIds: ['w1'], wallName: 'The Arch', climbs: 2, low: 'V2', high: 'V5' });
      expect(sets[0]!.id).toMatch(/^set:sst:w1:\d{4}-\d{2}-\d{2}$/);
    }
    expect(await ofType(a, 'newSet', '?view=crew')).toEqual([]);
  });

  it('follows the home gym when it is not the default', async () => {
    const a = await player('Ada');
    addMemorial(f.db);
    f.db.exec(`update players set home_gym_id = 'memorial' where id = '${a.id}'`);
    newSet('s2', 'w1', NOW - DAY);
    newSet('s3', 'memorial-w1', NOW - DAY);
    addClimb('s2', 'V1', 1);
    addClimb('s3', 'V2', 2);
    const sets = (await ofType(a, 'newSet', '?view=gym')) as NewSetCard[];
    expect(sets.map((s) => s.gym)).toEqual(['memorial']);
  });

  it('leaves out sets older than the four-week window', async () => {
    const a = await player('Ada');
    newSet('s2', 'w1', NOW - 40 * DAY);
    expect(await ofType(a, 'newSet')).toEqual([]);
  });
});

describe('your week', () => {
  const closed = () => {
    const week = weekOf(weekOf(NOW, 'America/Chicago').start - 1, 'America/Chicago');
    return week;
  };
  const sendAt = (user: string, at: number) =>
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('wk${++seq}', 's1', ${seq}, 0, 0, 'V3', 3, '#7f0f7e', '[]', 0);
      insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('wa${seq}', 'wc${seq}', '${user}', 'wk${seq}', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${at}, ${at}, 'verified', 1)`);
  const pay = (user: string, wall: string, week: { start: number; endsAt: number }, xp = 40) => {
    const ref = `hold:sst:${week.start}:${wall}:CORE`;
    f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('${ref}:${user}', '${user}', 'sst', ${xp}, 'hold', '${ref}', ${week.endsAt - 1})`);
  };

  it('gives the viewer one card for a closed week with its hold XP and division, and nobody else', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const week = closed();
    sendAt(a.id, week.start + 2 * HOUR);
    pay(a.id, 'w1', week);
    pay(a.id, 'w2', week, 30);
    pay(b.id, 'w1', week);
    f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no, result, final_rank) values ('sst', ${week.start}, '${a.id}', 1, 0, 'up', 1)`);
    const weeks = (await ofType(a, 'week')) as WeekCard[];
    expect(weeks).toHaveLength(1);
    expect(weeks[0]).toMatchObject({ type: 'week', at: week.endsAt, sessions: 1, piecesHeld: 2, holdXp: 70, division: { floor: divisionMeta(1).name, result: 'up' } });
    expect(weeks[0]!.id).toBe(`week:${weeks[0]!.weekStart}`);
    expect(await ofType(a, 'week', '?view=gym')).toEqual([]);

    const theirs = (await ofType(b, 'week')) as WeekCard[];
    expect(theirs).toHaveLength(1);
    expect(theirs[0]).toMatchObject({ holdXp: 40, piecesHeld: 1, division: null });
  });

  it('has no card for the open week or one that closed before the window', async () => {
    const a = await player('Ada');
    const open = weekOf(NOW, 'America/Chicago');
    pay(a.id, 'w1', { start: open.start, endsAt: open.endsAt });
    const old = weekOf(NOW - 50 * DAY, 'America/Chicago');
    pay(a.id, 'w1', old);
    expect(await ofType(a, 'week')).toEqual([]);
  });
});
