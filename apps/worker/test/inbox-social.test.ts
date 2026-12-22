// K9: the five social kinds in inboxItems (comment, reply, respect, follow, friend_grade).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { holdName, pieceName, sessionId, theIfNamed } from '@vekt/shared';
import { inboxItems, type SourcedItem } from '../src/inbox/items';
import { addMemorial, addPlayer, fixture, type Fixture } from './sets-fixture';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 25, 18); // Wed 25 Nov, 12:00 in Chicago
const SINCE = NOW - 14 * DAY;
const DAY_KEY = '2026-11-25';
const SESSION = sessionId('me', 'sst', DAY_KEY);
const SESSION_URL = `/session/${encodeURIComponent(SESSION)}`;
const ALL = { comment: true, reply: true, respect: true, follow: true, friend_grade: true };
let f: Fixture;
let seq = 0;

beforeEach(() => {
  f = fixture();
  addMemorial(f.db);
  addPlayer(f.db, 'me', 'Mat');
  addPlayer(f.db, 'sam', 'Sam');
  addPlayer(f.db, 'ana', 'Ana');
});
afterEach(() => vi.restoreAllMocks());

const items = (social: Partial<Record<keyof typeof ALL, boolean>> | null = ALL, who = 'me', gym = 'sst') =>
  inboxItems(f.env.DB, who, { since: SINCE, now: NOW, selectedGym: gym, leagueGyms: 'all', limit: 50, ...(social ? { social } : {}) });
const kind = (list: SourcedItem[], k: SourcedItem['kind']) => list.filter((i) => i.kind === k);

const sComment = (id: string, owner: string, author: string, at = NOW - 5 * 60_000, body = `body-${id}`, day = DAY_KEY, gym = 'sst') =>
  f.db.exec(`insert into session_comments (id, owner_id, gym_slug, day, author_id, body, created_at) values ('${id}', '${owner}', '${gym}', '${day}', '${author}', '${body}', ${at})`);
const cComment = (id: string, climb: string, author: string, at: number, o: { deleted?: boolean; body?: string } = {}) =>
  f.db.exec(`insert into climb_comments (id, climb_id, author_id, parent_id, body, created_at, deleted_at) values ('${id}', '${climb}', '${author}', null, '${o.body ?? `body-${id}`}', ${at}, ${o.deleted ? at + 1 : 'null'})`);
const follow = (a: string, b: string, at = NOW - 5 * 60_000) => f.db.exec(`insert into follows (follower_id, followee_id, created_at) values ('${a}', '${b}', ${at})`);
const block = (a: string, b: string) => f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${a}', '${b}', 0)`);
const respect = (user: string, type: string, target: string, at = NOW - 5 * 60_000) =>
  f.db.exec(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values ('r${++seq}', '${user}', '${type}', '${target}', 'RESPECT', ${at})`);
const priv = (user: string, day = DAY_KEY) => f.db.exec(`insert into session_privacy (user_id, gym_slug, day, private, updated_at) values ('${user}', 'sst', '${day}', 1, 0)`);

const climbRow = (id: string, label: string, numeric: number) => {
  f.db.exec(`insert or ignore into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 20 * DAY})`);
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', 's1', ${++seq}, 0, 0, '${label}', ${numeric}, '#7f0f7e', '[]', 0)`);
};
const send = (user: string, climb: string, at: number, o: { counts?: number; reason?: string } = {}) => {
  const id = `a${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason)
    values ('${id}', 'c${id}', '${user}', '${climb}', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${at}, ${at}, 'verified', ${o.counts ?? 1}, ${o.reason ? `'${o.reason}'` : 'null'})`);
  return id;
};
/** Sam's V3 well before the window, then a V5 an hour ago. */
const samClimbsHigher = (o: { counts?: number; reason?: string } = {}) => {
  climbRow('g3', 'V3', 3);
  climbRow('g5', 'V5', 5);
  send('sam', 'g3', NOW - 20 * DAY);
  return send('sam', 'g5', NOW - HOUR, o);
};

describe('comment', () => {
  it('a comment on my session: id, title, gym, url; detail null', async () => {
    sComment('k1', 'me', 'sam');
    const [it1, ...rest] = kind(await items(), 'comment');
    expect(rest).toEqual([]);
    expect(it1).toMatchObject({
      id: 'comment:k1', kind: 'comment', title: 'Sam commented on your session', detail: null, gymSlug: 'sst', url: SESSION_URL, actorId: 'sam', at: NOW - 5 * 60_000,
    });
  });

  it('names another gym in the title', async () => {
    sComment('k1', 'me', 'sam', NOW - 60_000, 'x', DAY_KEY, 'memorial');
    expect(kind(await items(ALL, 'me', 'sst'), 'comment')[0]!.title).toBe('Sam commented on your session at Memorial City');
    expect(kind(await items(ALL, 'me', 'memorial'), 'comment')[0]!.title).toBe('Sam commented on your session');
  });

  it('only when its entry is true; absent or false derives nothing', async () => {
    sComment('k1', 'me', 'sam');
    expect(kind(await items({ comment: false }), 'comment')).toEqual([]);
    expect(kind(await items({}), 'comment')).toEqual([]);
    expect(kind(await items(null), 'comment')).toEqual([]);
  });

  it('never my own comment on my own session', async () => {
    sComment('k1', 'me', 'me');
    expect(kind(await items(), 'comment')).toEqual([]);
  });

  it('a report or an open hold removes it; a resolved hold does not', async () => {
    sComment('k1', 'me', 'sam');
    sComment('k2', 'me', 'sam');
    sComment('k3', 'me', 'sam');
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rp1', 'ana', 'comment', 'k1', 'spam', 0)`);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('comment', 'k2', 0)`);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at, resolved_at, resolution) values ('comment', 'k3', 0, 1, 'cleared')`);
    expect(kind(await items(), 'comment').map((i) => i.id)).toEqual(['comment:k3']);
  });

  it('a private session day gives nothing', async () => {
    sComment('k1', 'me', 'sam');
    priv('me');
    expect(kind(await items(), 'comment')).toEqual([]);
    expect(kind(await items(), 'reply')).toEqual([]);
  });

  it('is bounded by the window', async () => {
    sComment('old', 'me', 'sam', SINCE - 1);
    sComment('future', 'me', 'sam', NOW + 1);
    expect(kind(await items(), 'comment')).toEqual([]);
  });

  it('no title, detail or url holds the comment body', async () => {
    sComment('k1', 'me', 'sam', NOW - 1000, 'MARKER-SESSION-BODY');
    sComment('k0', 'ana', 'me', NOW - 9000, 'MARKER-MINE', DAY_KEY);
    sComment('k2', 'ana', 'sam', NOW - 1000, 'MARKER-REPLY-BODY');
    climbRow('c1', 'V4', 4);
    cComment('m1', 'c1', 'me', NOW - 9000, { body: 'MARKER-CMINE' });
    cComment('m2', 'c1', 'sam', NOW - 1000, { body: 'MARKER-CLIMB-BODY' });
    const list = await items();
    expect(list.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(list)).not.toContain('MARKER');
  });
});

describe('actor rules, on every kind', () => {
  const seedAll = (actor: string) => {
    sComment('kc', 'me', actor);
    sComment('kmine', 'ana', 'me', NOW - HOUR); // my comment in ana's session
    sComment('kr', 'ana', actor); // then the actor's, a reply
    follow(actor, 'me');
    respect(actor, 'session', SESSION);
    climbRow('cc1', 'V4', 4);
    cComment('cm', 'cc1', 'me', NOW - HOUR);
    cComment('cr', 'cc1', actor, NOW - 60_000);
  };
  const kinds = async () => (await items()).filter((i) => i.actorId === 'sam').map((i) => i.kind).sort();

  it('shows all four actor kinds for a plain actor', async () => {
    seedAll('sam');
    expect(await kinds()).toEqual(['comment', 'follow', 'reply', 'reply', 'respect']);
  });

  it('I block them: nothing', async () => {
    seedAll('sam');
    block('me', 'sam');
    expect(await kinds()).toEqual([]);
  });

  it('they block me: nothing', async () => {
    seedAll('sam');
    block('sam', 'me');
    expect(await kinds()).toEqual([]);
  });

  it('a suspended actor gives nothing and reappears once it has passed', async () => {
    seedAll('sam');
    f.db.exec(`update players set suspended_until = ${NOW + HOUR} where id = 'sam'`);
    expect(await kinds()).toEqual([]);
    f.db.exec(`update players set suspended_until = ${NOW} where id = 'sam'`);
    expect((await kinds()).length).toBe(5);
  });

  it('a deleted or character actor gives nothing', async () => {
    seedAll('sam');
    f.db.exec(`update players set deleted_at = 1 where id = 'sam'`);
    expect(await kinds()).toEqual([]);
    f.db.exec(`update players set deleted_at = null, is_character = 1 where id = 'sam'`);
    expect(await kinds()).toEqual([]);
  });

  it('friend_grade: a followee I block gives nothing, even with the follow row left in place', async () => {
    samClimbsHigher();
    follow('me', 'sam');
    expect(kind(await items(), 'friend_grade')).toHaveLength(1);
    block('me', 'sam');
    expect(kind(await items(), 'friend_grade')).toEqual([]);
  });

  it('friend_grade: they block me', async () => {
    samClimbsHigher();
    follow('me', 'sam');
    block('sam', 'me');
    expect(kind(await items(), 'friend_grade')).toEqual([]);
  });

  it('reply on a session: a block between me and the session owner removes it', async () => {
    sComment('kmine', 'ana', 'me', NOW - HOUR);
    sComment('kr', 'ana', 'sam');
    expect(kind(await items(), 'reply')).toHaveLength(1);
    block('me', 'ana');
    expect(kind(await items(), 'reply')).toEqual([]);
  });

  it('self actions: own comment, own Respect row, own follow row', async () => {
    sComment('kown', 'me', 'me');
    respect('me', 'session', SESSION);
    follow('me', 'me');
    const list = await items();
    expect(kind(list, 'comment')).toEqual([]);
    expect(kind(list, 'respect')).toEqual([]);
    expect(kind(list, 'follow')).toEqual([]);
    // my own later comment in a thread I am in
    sComment('kmine', 'ana', 'me', NOW - HOUR);
    sComment('kmine2', 'ana', 'me', NOW - 60_000);
    expect(kind(await items(), 'reply')).toEqual([]);
  });
});

describe('reply', () => {
  it('session: a later comment by someone else in a thread I am in', async () => {
    sComment('kmine', 'ana', 'me', NOW - HOUR);
    sComment('kearlier', 'ana', 'sam', NOW - 2 * HOUR);
    sComment('kr', 'ana', 'sam', NOW - 60_000);
    const url = `/session/${encodeURIComponent(sessionId('ana', 'sst', DAY_KEY))}`;
    const replies = kind(await items(), 'reply');
    expect(replies.map((r) => r.id)).toEqual(['reply:s:kr']);
    expect(replies[0]).toMatchObject({ title: "Sam also commented on Ana's session", gymSlug: 'sst', url, actorId: 'sam', detail: null });
  });

  it("the owner's own comment reads 'their session'", async () => {
    sComment('kmine', 'ana', 'me', NOW - HOUR);
    sComment('kr', 'ana', 'ana');
    expect(kind(await items(), 'reply')[0]!.title).toBe('Ana also commented on their session');
  });

  it('I am the session owner: a later comment is a comment, never also a reply', async () => {
    sComment('kmine', 'me', 'ana', NOW - HOUR); // not mine: ana's comment on my session
    sComment('k2', 'me', 'sam');
    const list = await items();
    expect(kind(list, 'reply')).toEqual([]);
    expect(kind(list, 'comment').map((i) => i.id).sort()).toEqual(['comment:k2', 'comment:kmine']);
  });

  it('I commented twice: one reply per later comment', async () => {
    sComment('km1', 'ana', 'me', NOW - 3 * HOUR);
    sComment('km2', 'ana', 'me', NOW - 2 * HOUR);
    sComment('kr', 'ana', 'sam');
    expect(kind(await items(), 'reply').map((i) => i.id)).toEqual(['reply:s:kr']);
  });

  it('a reported or held reply is not derived', async () => {
    sComment('km', 'ana', 'me', NOW - 3 * HOUR);
    sComment('k1', 'ana', 'sam');
    sComment('k2', 'ana', 'sam');
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rp1', 'ana', 'comment', 'k1', 'spam', 0)`);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('comment', 'k2', 0)`);
    expect(kind(await items(), 'reply')).toEqual([]);
  });

  it('climb: title, id, gym, url', async () => {
    climbRow('c1', 'V4', 4);
    cComment('m1', 'c1', 'me', NOW - HOUR);
    cComment('m2', 'c1', 'sam', NOW - 60_000);
    const replies = kind(await items(), 'reply');
    expect(replies).toHaveLength(1);
    const what = ['V4', holdName('#7f0f7e')].filter(Boolean).join(' ');
    expect(replies[0]).toMatchObject({
      id: 'reply:c:m2', title: `Sam also commented on ${what} on ${theIfNamed(pieceName('sst', 'The Arch'))}`, gymSlug: 'sst', url: '/climb/c1', actorId: 'sam', detail: null,
    });
  });

  it('climb: a soft-deleted later comment gives nothing; so does my own deleted comment', async () => {
    climbRow('c1', 'V4', 4);
    cComment('m1', 'c1', 'me', NOW - HOUR);
    cComment('m2', 'c1', 'sam', NOW - 60_000, { deleted: true });
    expect(kind(await items(), 'reply')).toEqual([]);
    climbRow('c2', 'V4', 4);
    cComment('n1', 'c2', 'me', NOW - HOUR, { deleted: true });
    cComment('n2', 'c2', 'sam', NOW - 60_000);
    expect(kind(await items(), 'reply')).toEqual([]);
  });

  it('climb: two of my comments give one reply per later comment', async () => {
    climbRow('c1', 'V4', 4);
    cComment('m1', 'c1', 'me', NOW - 3 * HOUR);
    cComment('m2', 'c1', 'me', NOW - 2 * HOUR);
    cComment('m3', 'c1', 'sam', NOW - 60_000);
    expect(kind(await items(), 'reply').map((i) => i.id)).toEqual(['reply:c:m3']);
  });

  it('climb: a reported climb comment is not derived', async () => {
    climbRow('c1', 'V4', 4);
    cComment('m1', 'c1', 'me', NOW - HOUR);
    cComment('m2', 'c1', 'sam', NOW - 60_000);
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rp1', 'ana', 'climb_comment', 'm2', 'spam', 0)`);
    expect(kind(await items(), 'reply')).toEqual([]);
  });

  it('a session owner who is deleted, hidden or a character gives no reply; hidden but followed or in my crew does', async () => {
    sComment('kmine', 'ana', 'me', NOW - HOUR);
    sComment('kr', 'ana', 'sam');
    expect(kind(await items(), 'reply')).toHaveLength(1);
    f.db.exec(`update players set show_name = 0 where id = 'ana'`);
    expect(kind(await items(), 'reply')).toEqual([]);
    follow('me', 'ana');
    expect(kind(await items(), 'reply')).toHaveLength(1);
    f.db.exec(`delete from follows`);
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Low Tide', 'ABC234', 'me', 0)`);
    f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr1', 'me', 0), ('cr1', 'ana', 0)`);
    expect(kind(await items(), 'reply')).toHaveLength(1);
    f.db.exec(`delete from crew_members`);
    expect(kind(await items(), 'reply')).toEqual([]);
    f.db.exec(`update players set show_name = 1, deleted_at = 1 where id = 'ana'`);
    expect(kind(await items(), 'reply')).toEqual([]);
    f.db.exec(`update players set deleted_at = null where id = 'ana'`);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('player', 'ana', 0)`);
    expect(kind(await items(), 'reply')).toEqual([]);
  });

  it('a private session owner gives a reply only while I follow them or share a crew', async () => {
    sComment('kmine', 'ana', 'me', NOW - HOUR);
    sComment('kr', 'ana', 'sam');
    f.db.exec(`update players set private_account = 1 where id = 'ana'`);
    expect(kind(await items(), 'reply')).toEqual([]);
    follow('me', 'ana');
    expect(kind(await items(), 'reply')).toHaveLength(1);
    f.db.exec(`delete from follows`);
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Low Tide', 'ABC234', 'me', 0)`);
    f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr1', 'me', 0), ('cr1', 'ana', 0)`);
    expect(kind(await items(), 'reply')).toHaveLength(1);
  });

  it('switch off: no reply rows', async () => {
    sComment('kmine', 'ana', 'me', NOW - HOUR);
    sComment('kr', 'ana', 'sam');
    expect(kind(await items({ ...ALL, reply: false }), 'reply')).toEqual([]);
  });
});

describe('respect', () => {
  it('on my session and on my milestone', async () => {
    respect('sam', 'session', SESSION, NOW - 120_000);
    respect('ana', 'milestone', 'me:grade:5', NOW - 60_000);
    const list = kind(await items(), 'respect');
    expect(list.map((i) => i.id)).toEqual(['respect:milestone:me:grade:5:ana', `respect:session:${SESSION}:sam`]);
    expect(list[0]).toMatchObject({ title: 'Ana gave you Respect', gymSlug: 'sst', url: '/feed', actorId: 'ana', detail: null });
    expect(list[1]).toMatchObject({ title: 'Sam gave you Respect', gymSlug: 'sst', url: SESSION_URL, actorId: 'sam' });
  });

  it("a session at another gym keeps that gym; a milestone uses the selected gym", async () => {
    respect('sam', 'session', sessionId('me', 'memorial', DAY_KEY));
    respect('ana', 'milestone', 'me:level:3');
    const list = kind(await items(ALL, 'me', 'sst'), 'respect');
    expect(list.find((i) => i.actorId === 'sam')).toMatchObject({ gymSlug: 'memorial', title: 'Sam gave you Respect' });
    expect(list.find((i) => i.actorId === 'ana')).toMatchObject({ gymSlug: 'sst' });
  });

  it("another player's id that starts with mine is not mine", async () => {
    respect('sam', 'session', sessionId('me_x', 'sst', DAY_KEY));
    respect('sam', 'session', sessionId('me:x', 'sst', DAY_KEY));
    respect('sam', 'milestone', 'me:x:grade:5');
    respect('sam', 'milestone', 'me_x:grade:5');
    expect(kind(await items(), 'respect')).toEqual([]);
  });

  it('only RESPECT on a session or milestone counts', async () => {
    f.db.exec(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values ('rx1', 'sam', 'session', '${SESSION}', 'SEND', ${NOW - 1000})`);
    respect('sam', 'ascent', `${SESSION}`);
    expect(kind(await items(), 'respect')).toEqual([]);
  });

  it('Respect on a session that is now private gives nothing; a milestone is unaffected', async () => {
    respect('sam', 'session', SESSION);
    respect('ana', 'milestone', 'me:grade:5');
    priv('me');
    expect(kind(await items(), 'respect').map((i) => i.actorId)).toEqual(['ana']);
  });

  it('toggling gives one item (same id)', async () => {
    respect('sam', 'session', SESSION, NOW - 120_000);
    f.db.exec(`delete from reactions`);
    respect('sam', 'session', SESSION, NOW - 60_000);
    expect(kind(await items(), 'respect').map((i) => i.id)).toEqual([`respect:session:${SESSION}:sam`]);
  });
});

describe('follow', () => {
  it('a new follower', async () => {
    follow('sam', 'me');
    follow('me', 'ana'); // mine, not theirs
    const list = kind(await items(), 'follow');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'follow:sam', title: 'Sam followed you', gymSlug: 'sst', url: '/climber/sam', actorId: 'sam', detail: null });
  });

  it('a hidden follower opens the feed, not a page that would 404', async () => {
    f.db.exec(`update players set show_name = 0 where id = 'sam'`);
    follow('sam', 'me');
    follow('ana', 'me');
    const urls = Object.fromEntries(kind(await items(), 'follow').map((i) => [i.actorId, i.url]));
    expect(urls).toEqual({ sam: '/feed', ana: '/climber/ana' });
  });

  it('a follow of a private account still yields the item', async () => {
    f.db.exec(`update players set private_account = 1 where id = 'me'`);
    follow('sam', 'me');
    expect(kind(await items(), 'follow').map((i) => i.id)).toEqual(['follow:sam']);
  });

  it('switch off', async () => {
    follow('sam', 'me');
    expect(kind(await items({ ...ALL, follow: false }), 'follow')).toEqual([]);
  });
});

describe('friend_grade', () => {
  it("a followee's real send above their best appears once", async () => {
    follow('me', 'sam');
    samClimbsHigher();
    const list = kind(await items(), 'friend_grade');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: 'grade:sam:grade:5', title: 'Sam sent V5 for the first time', detail: `The ${holdName('#7f0f7e').toLowerCase()} one on ${pieceName('sst', 'The Arch')}.`,
      gymSlug: 'sst', url: `/session/${encodeURIComponent(sessionId('sam', 'sst', DAY_KEY))}`, actorId: 'sam',
    });
  });

  it('someone I do not follow gives nothing', async () => {
    samClimbsHigher();
    expect(kind(await items(), 'friend_grade')).toEqual([]);
  });

  it('their first send ever is not a new grade', async () => {
    follow('me', 'sam');
    climbRow('g5', 'V5', 5);
    send('sam', 'g5', NOW - HOUR);
    expect(kind(await items(), 'friend_grade')).toEqual([]);
  });

  it('a send at a game-off gym counts; a stale one does not; a voided one does not', async () => {
    follow('me', 'sam');
    const id = samClimbsHigher({ counts: 0, reason: 'game_off' });
    expect(kind(await items(), 'friend_grade')).toHaveLength(1);
    f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('${id}', 'sam', 'c${id}', ${NOW})`);
    expect(kind(await items(), 'friend_grade')).toEqual([]);
  });

  it('a stale (back-dated, game-on gym) send does not count', async () => {
    follow('me', 'sam');
    samClimbsHigher({ counts: 0, reason: 'stale' });
    expect(kind(await items(), 'friend_grade')).toEqual([]);
  });

  it('a grade on a private session day gives nothing', async () => {
    follow('me', 'sam');
    samClimbsHigher();
    priv('sam');
    expect(kind(await items(), 'friend_grade')).toEqual([]);
  });

  it('switch off derives nothing', async () => {
    follow('me', 'sam');
    samClimbsHigher();
    expect(kind(await items({ ...ALL, friend_grade: false }), 'friend_grade')).toEqual([]);
  });

  it('nobody followed: the grade path runs no queries', async () => {
    samClimbsHigher();
    const prepare = vi.spyOn(f.env.DB, 'prepare');
    await items();
    const sql = prepare.mock.calls.map(([s]) => s);
    expect(sql.some((s) => /FROM ascents a JOIN climbs c/.test(s) && /grade_numeric/.test(s))).toBe(false);
    expect(sql.some((s) => /FROM follows/.test(s) && /followee_id/.test(s))).toBe(true);
  });
});
