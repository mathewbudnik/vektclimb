// GET /api/feed: milestones (a new hardest grade, a level, a Division promotion) and the gym's night, worked out on read.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localMidnight, weekOf } from '@vekt/engine';
import { FeedResponseSchema, divisionMeta, type FeedCard } from '@vekt/shared';
import { app } from '../src/index';
import { localDay } from '../src/sessionGroups';
import { putBackStatements } from '../src/sets/putBack';
import { DAY, HOUR, NOW, addMemorial, addPlayer, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const YESTERDAY = '2026-11-17'; // NOW is 12:00 Chicago on the 18th
const NIGHT_AT = localMidnight(2026, 11, 18, 'America/Chicago');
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
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.7.0.${++ip % 250}`, ...(cookie ? { cookie } : {}) },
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

const ofType = async <T extends FeedCard['type']>(p: P, type: T, query = '') => {
  const res = await call('GET', `/api/feed${query}`, undefined, p.cookie);
  expect(res.status).toBe(200);
  return FeedResponseSchema.parse(await res.json()).cards.filter((c): c is Extract<FeedCard, { type: T }> => c.type === type);
};
const follow = async (by: P, who: string) => expect((await call('POST', `/api/follows/${who}`, undefined, by.cookie)).status).toBe(200);
const block = async (by: P, who: string) => expect((await call('POST', '/api/blocks', { userId: who }, by.cookie)).status).toBe(200);

const send = (user: string, at: number, label = 'V4', grade = 4, o: { counts?: boolean; holdUntil?: number; gym?: string; reason?: string } = {}) => {
  const climbId = `c${++seq}`;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${climbId}', 's1', ${seq}, 0, 0, '${label}', ${grade}, '#7f0f7e', '[]', 0)`);
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until, reason)
    values ('a${seq}', 'ca${seq}', '${user}', '${climbId}', 's1', '${o.gym === 'memorial' ? 'memorial-w1' : 'w1'}', '${o.gym ?? 'sst'}', 'vekt', 0, 'CORE', ${at}, ${at}, 'verified', ${o.counts === false ? 0 : 1}, ${o.holdUntil ?? 'null'}, ${o.reason ? `'${o.reason}'` : 'null'})`);
  return `a${seq}`;
};
const xp = (user: string, amount: number, at: number, kind = 'send', ref?: string) =>
  f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x${++seq}', '${user}', 'sst', ${amount}, '${kind}', '${ref ?? `r${seq}`}', ${at})`);
const took = (user: string, unit: string, at: number) =>
  f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
    values ('e${++seq}', 'sst', '${unit}:CORE', '${unit}', 'wall', 'CORE', 'held', '${user}', null, ${at})`);
const keepPrivate = (user: string, day: string) =>
  f.db.exec(`insert into session_privacy (user_id, gym_slug, day, private, updated_at) values ('${user}', 'sst', '${day}', 1, ${NOW})`);
const congratulate = (user: string, target: string) =>
  f.db.exec(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values ('r${++seq}', '${user}', 'milestone', '${target}', 'RESPECT', ${NOW})`);

describe('grade milestones', () => {
  it('gives one card for a send harder than every earlier scored send; a tie or a second one gives none', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - 40 * DAY, 'V3', 3);
    send(b.id, NOW - 35 * DAY, 'V4', 4);
    send(b.id, NOW - 34 * DAY, 'V9', 9, { counts: false }); // unscored: never counts as earlier
    send(b.id, NOW - 4 * DAY, 'V4', 4); // a tie: no card
    send(b.id, NOW - 3 * DAY, 'V5', 5);
    send(b.id, NOW - 2 * DAY, 'V5', 5); // a second V5: no second card
    const grades = (await ofType(a, 'milestone')).filter((m) => m.kind === 'grade');
    expect(grades).toHaveLength(1);
    expect(grades[0]).toMatchObject({ id: `${b.id}:grade:5`, type: 'milestone', kind: 'grade', value: 'V5', at: NOW - 3 * DAY, congrats: 0, mine: false });
    expect(grades[0]!.person).toMatchObject({ userId: b.id, name: 'Bo' });
  });

  it('game-off sends count as sends: a new hardest grade from them still gives a card', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - 40 * DAY, 'V3', 3, { counts: false, reason: 'game_off' });
    send(b.id, NOW - 3 * DAY, 'V5', 5, { counts: false, reason: 'game_off' });
    const grades = (await ofType(a, 'milestone')).filter((m) => m.kind === 'grade');
    expect(grades.map((m) => m.id)).toEqual([`${b.id}:grade:5`]);
  });

  it("a climber's first scored send ever is no milestone: it beats nothing", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - 3 * DAY, 'V2', 2);
    expect(await ofType(a, 'milestone')).toEqual([]);
  });

  it('several new highs on one day are one card, for the hardest', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - 40 * DAY, 'V3', 3);
    send(b.id, NOW - 3 * DAY, 'V4', 4);
    send(b.id, NOW - 3 * DAY + HOUR, 'V5', 5);
    const grades = await ofType(a, 'milestone');
    expect(grades.map((m) => [m.id, m.value, m.at])).toEqual([[`${b.id}:grade:5`, 'V5', NOW - 3 * DAY + HOUR]]);
  });

  it("a first-ever day of V2 then V4 is one V4 card: the window's earlier sends count as earlier", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - 3 * DAY, 'V2', 2);
    send(b.id, NOW - 3 * DAY + HOUR, 'V4', 4);
    expect((await ofType(a, 'milestone')).map((m) => m.value)).toEqual(['V4']);
  });

  it('counts congratulations on the milestone id, minus blocked climbers', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const d = await player('Di');
    await follow(a, b.id);
    send(b.id, NOW - 40 * DAY, 'V3', 3);
    send(b.id, NOW - 3 * DAY, 'V5', 5);
    const id = `${b.id}:grade:5`;
    congratulate(a.id, id);
    congratulate(c.id, id);
    congratulate(d.id, id);
    await block(a, d.id);
    const [m] = await ofType(a, 'milestone');
    expect(m).toMatchObject({ id, congrats: 2, mine: true });
  });
});

describe('level milestones', () => {
  it('walks the XP before the window and the window ledger with levelOf: one card per level reached', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    xp(b.id, 350, NOW - 40 * DAY); // level 2 before the window
    xp(b.id, 30, NOW - 5 * DAY); // 380: still level 2
    xp(b.id, 50, NOW - 4 * DAY); // 430: level 3
    xp(b.id, 20, NOW - 3 * DAY); // 450: still level 3
    const levels = (await ofType(a, 'milestone')).filter((m) => m.kind === 'level');
    expect(levels).toHaveLength(1);
    expect(levels[0]).toMatchObject({ id: `${b.id}:level:3`, kind: 'level', value: '3', at: NOW - 4 * DAY });
  });
});

describe('level milestones on one day', () => {
  it('two level crossings on one day are one card, for the highest', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    xp(b.id, 350, NOW - 40 * DAY); // level 2
    xp(b.id, 100, NOW - 4 * DAY); // 450: level 3
    xp(b.id, 500, NOW - 4 * DAY + HOUR); // 950: level 4
    const levels = await ofType(a, 'milestone');
    expect(levels.map((m) => [m.id, m.value, m.at])).toEqual([[`${b.id}:level:4`, '4', NOW - 4 * DAY + HOUR]]);
  });

  it('a bank that Reset plan took back is no level, and the real one later is', async () => {
    const [a, b] = [await player('Ana'), await player('Bo')];
    await follow(a, b.id);
    xp(b.id, 350, NOW - 40 * DAY); // level 2
    f.db.exec(`insert into bank_events (id, set_id, tier, user_id, xp, share, created_at) values ('b1', 's1', 'CORE', '${b.id}', 600, 'pool70', ${NOW - 4 * DAY})`);
    xp(b.id, 600, NOW - 4 * DAY, 'bank', 'b1');
    await f.env.DB.batch(putBackStatements(f.env.DB, 's1', NOW - 4 * DAY));
    expect(await ofType(a, 'milestone')).toEqual([]);
    xp(b.id, 600, NOW - DAY, 'bank', 'b2');
    expect((await ofType(a, 'milestone')).map((m) => [m.value, m.at])).toEqual([['4', NOW - DAY]]);
  });

  it('a jump from level 2 to 4 in one row is one card for level 4', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    xp(b.id, 350, NOW - 40 * DAY);
    xp(b.id, 600, NOW - 4 * DAY); // 950: level 4
    expect((await ofType(a, 'milestone')).map((m) => m.value)).toEqual(['4']);
  });
});

describe('promotion milestones', () => {
  it("gives a card for a week closed in the window with result 'up'", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    const week = weekOf(weekOf(NOW, 'America/Chicago').start - 1, 'America/Chicago');
    f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no, result, final_rank) values ('sst', ${week.start}, '${b.id}', 1, 0, 'up', 1)`);
    const promos = (await ofType(a, 'milestone')).filter((m) => m.kind === 'promotion');
    expect(promos).toHaveLength(1);
    expect(promos[0]).toMatchObject({ kind: 'promotion', value: divisionMeta(2).name, at: week.endsAt });
    expect(promos[0]!.id.length).toBeLessThanOrEqual(64);
  });
});

describe('milestone audiences (Review Focus 2)', () => {
  it("a milestone from a private day shows to its climber only, never in This gym", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - 40 * DAY, 'V3', 3);
    send(b.id, NOW - 26 * HOUR, 'V5', 5); // yesterday, Chicago
    keepPrivate(b.id, YESTERDAY);
    expect(await ofType(a, 'milestone')).toEqual([]);
    expect(await ofType(a, 'milestone', '?view=gym')).toEqual([]);
    expect((await ofType(b, 'milestone')).map((m) => m.value)).toEqual(['V5']);
    expect(await ofType(b, 'milestone', '?view=gym')).toEqual([]);
  });

  it('a level reached on a private day is hidden too, even with no session card in the window', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    xp(b.id, 390, NOW - 40 * DAY);
    xp(b.id, 20, NOW - 26 * HOUR);
    keepPrivate(b.id, YESTERDAY);
    expect(await ofType(a, 'milestone')).toEqual([]);
  });

  it("a level paid today for a send logged on a private day stays hidden: the send's day decides", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    xp(b.id, 390, NOW - 40 * DAY);
    const ascent = send(b.id, NOW - 26 * HOUR, 'V0', 0); // synced late: the XP row is written today
    send(b.id, NOW - 40 * DAY, 'V9', 9); // so the V0 is no grade milestone
    xp(b.id, 20, NOW - HOUR, 'send', ascent);
    keepPrivate(b.id, YESTERDAY);
    expect(await ofType(a, 'milestone')).toEqual([]);
    expect((await ofType(b, 'milestone')).map((m) => m.kind)).toEqual(['level']);
  });

  it('a level paid today for a send logged before the window on a private day stays hidden', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    xp(b.id, 390, NOW - 50 * DAY);
    const ascent = send(b.id, NOW - 40 * DAY, 'V0', 0); // synced very late
    xp(b.id, 20, NOW - HOUR, 'send', ascent);
    keepPrivate(b.id, localDay('America/Chicago')(NOW - 40 * DAY));
    expect(await ofType(a, 'milestone')).toEqual([]);
    expect((await ofType(b, 'milestone')).map((m) => m.kind)).toEqual(['level']);
  });

  it('a back-dated send in a private day gives no grade milestone to a follower', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - 40 * DAY, 'V4', 4);
    const back = send(b.id, NOW - HOUR, 'V6', 6, { counts: false, reason: 'game_off' });
    f.db.exec(`update ascents set effective_at = ${NOW - 26 * HOUR} where id = '${back}'`);
    keepPrivate(b.id, YESTERDAY);
    expect(await ofType(a, 'milestone')).toEqual([]);
    expect((await ofType(b, 'milestone')).map((m) => m.value)).toEqual(['V6']);
  });

  it('a level paid for a back-dated send in a private day stays hidden from a follower', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    xp(b.id, 390, NOW - 40 * DAY);
    const back = send(b.id, NOW - HOUR, 'V0', 0, { counts: false, reason: 'game_off' });
    f.db.exec(`update ascents set effective_at = ${NOW - 26 * HOUR} where id = '${back}'`);
    xp(b.id, 20, NOW - HOUR, 'send', back);
    keepPrivate(b.id, YESTERDAY);
    expect(await ofType(a, 'milestone')).toEqual([]);
  });

  it('This gym shows only milestones from the home gym; Following shows them all', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    addMemorial(f.db);
    await follow(a, b.id);
    send(b.id, NOW - 40 * DAY, 'V3', 3);
    send(b.id, NOW - 3 * DAY, 'V5', 5, { gym: 'memorial' });
    expect((await ofType(a, 'milestone')).map((m) => m.value)).toEqual(['V5']);
    expect(await ofType(a, 'milestone', '?view=gym')).toEqual([]);
  });

  it('a hidden-name stranger has no milestone in This gym; an earlier follower sees it as "A climber"; blocks hide it', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    await follow(c, b.id);
    xp(b.id, 390, NOW - 40 * DAY); // no sends: nothing else in the request learns about Bo
    xp(b.id, 20, NOW - 2 * DAY);
    expect((await ofType(a, 'milestone', '?view=gym')).map((m) => m.kind)).toEqual(['level']);
    f.db.exec(`update players set show_name = 0 where id = '${b.id}'`);
    expect(await ofType(a, 'milestone', '?view=gym')).toEqual([]);
    const [seen] = await ofType(c, 'milestone');
    expect(seen!.person.name).toBe('A climber');
    await block(b, c.id);
    expect(await ofType(c, 'milestone')).toEqual([]);
  });

  it("a private account's milestones reach its crew and earlier followers only; blocks hide them", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const d = await player('Di');
    await follow(c, b.id);
    xp(b.id, 390, NOW - 40 * DAY);
    xp(b.id, 20, NOW - 2 * DAY);
    f.db.exec(`update players set private_account = 1 where id = '${b.id}';
      insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Crew', 'ABC', '${d.id}', 0);
      insert into crew_members (crew_id, user_id, joined_at) values ('cr1', '${d.id}', 0), ('cr1', '${b.id}', 0)`);
    expect(await ofType(a, 'milestone', '?view=gym')).toEqual([]);
    expect((await ofType(c, 'milestone')).map((m) => m.person.name)).toEqual(['Bo']);
    expect((await ofType(d, 'milestone', '?view=crew')).map((m) => m.person.name)).toEqual(['Bo']);
    await block(b, c.id);
    expect(await ofType(c, 'milestone')).toEqual([]);
  });

  it('a character never has a milestone', async () => {
    const a = await player('Ada');
    addPlayer(f.db, 'char-1', 'Bot');
    f.db.exec(`update players set is_character = 1 where id = 'char-1'`);
    xp('char-1', 390, NOW - 40 * DAY);
    xp('char-1', 20, NOW - 2 * DAY);
    expect(await ofType(a, 'milestone', '?view=gym')).toEqual([]);
  });
});

describe("the gym's night", () => {
  /** Five real climbers and a character climb yesterday; everyone takes The Arch, the character takes Cave over and over. */
  async function busyNight() {
    const a = await player('Ada');
    const b = await player('Bo');
    const h = await player('Hal');
    const p = await player('Pia');
    const c = await player('Cy');
    addPlayer(f.db, 'char-1', 'Bot');
    f.db.exec(`update players set is_character = 1 where id = 'char-1'`);
    const at = NOW - 26 * HOUR; // 10:00 Chicago yesterday
    for (const who of [b, h, p, a, c]) send(who.id, at, 'V2', 2);
    send(b.id, at + HOUR, 'V3', 3);
    send('char-1', at, 'V2', 2);
    took(b.id, 'w1', at + 1);
    took(h.id, 'w1', at + 2);
    took(p.id, 'w1', at + 3);
    took(a.id, 'w1', at + 4);
    took(c.id, 'w1', at + 5);
    for (let i = 0; i < 6; i++) took('char-1', 'w2', at + 10 + i);
    f.db.exec(`update players set show_name = 0 where id = '${h.id}'`);
    keepPrivate(p.id, YESTERDAY);
    return { a, b, h, p, c };
  }

  it('counts everyone but names only nameable takers of the busiest wall, in order', async () => {
    const { a } = await busyNight();
    for (const view of ['?view=gym', '']) {
      const nights = await ofType(a, 'night', view);
      expect(nights).toHaveLength(1);
      expect(nights[0]).toMatchObject({
        id: `night:sst:${YESTERDAY}`, type: 'night', at: NIGHT_AT, gym: 'sst', day: YESTERDAY,
        climbers: 5, sends: 6, piecesTaken: 5, changedWallIds: ['w1'],
        sentence: 'The Arch went Bo, then you, then Cy.',
      });
    }
    expect(await ofType(a, 'night', '?view=crew')).toEqual([]);
  });

  it('leaves blocked climbers out of the sentence, and keeps the card with an empty sentence when nobody is left', async () => {
    const { a, b, c } = await busyNight();
    await block(a, c.id);
    expect((await ofType(a, 'night', '?view=gym'))[0]!.sentence).toBe('The Arch went Bo, then you.');
    const viewer = await player('Vi');
    await block(viewer, b.id);
    await block(viewer, c.id);
    await block(viewer, a.id);
    const [night] = await ofType(viewer, 'night', '?view=gym');
    expect(night).toMatchObject({ climbers: 5, sends: 6, piecesTaken: 5, sentence: '' });
  });

  it('names a private account only to its crew and earlier followers', async () => {
    const { a, b, c } = await busyNight();
    await follow(a, c.id);
    f.db.exec(`update players set private_account = 1 where id in ('${b.id}', '${c.id}')`);
    expect((await ofType(a, 'night', '?view=gym'))[0]!.sentence).toBe('The Arch went you, then Cy.');
  });

  it('a night with nobody taking anything still shows, with no walls and an empty sentence', async () => {
    const a = await player('Ada');
    for (const id of ['u1', 'u2', 'u3', 'u4', 'u5']) {
      addPlayer(f.db, id);
      send(id, NOW - 26 * HOUR, 'V2', 2);
    }
    const [night] = await ofType(a, 'night', '?view=gym');
    expect(night).toMatchObject({ climbers: 5, sends: 5, piecesTaken: 0, changedWallIds: [], sentence: '' });
  });

  it('two different takers with the same name are both named', async () => {
    const a = await player('Ada');
    for (const id of ['u1', 'u2', 'u3', 'u4', 'u5']) {
      addPlayer(f.db, id, id === 'u1' || id === 'u2' ? 'Sam' : id);
      send(id, NOW - 26 * HOUR, 'V2', 2);
    }
    took('u1', 'w1', NOW - 26 * HOUR + 1);
    took('u2', 'w1', NOW - 26 * HOUR + 2);
    expect((await ofType(a, 'night', '?view=gym'))[0]!.sentence).toBe('The Arch went Sam, then Sam.');
  });

  it('a day with 4 climbers has no card, and neither does today', async () => {
    const a = await player('Ada');
    for (const id of ['u1', 'u2', 'u3', 'u4']) {
      addPlayer(f.db, id);
      send(id, NOW - 26 * HOUR, 'V2', 2);
    }
    for (const id of ['u1', 'u2', 'u3', 'u4', a.id]) send(id, NOW - HOUR, 'V2', 2);
    expect(await ofType(a, 'night', '?view=gym')).toEqual([]);
  });
});
