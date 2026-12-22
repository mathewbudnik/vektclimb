// GET /api/climbers/:id: the climber page. Who may open it, what a private account hides, and which sends fill the pyramid.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClimberProfileSchema, FollowListSchema, parseSessionId, type ClimberProfile } from '@vekt/shared';
import { app } from '../src/index';
import { canOpenSession } from '../src/routes/sessionDetail';
import { DAY, HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const TODAY = '2026-11-18'; // NOW is 12:00 Chicago
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const room = { getState: async () => ({ layers: [], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {}, rebuild: async () => [] };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 120 * DAY})`);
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

const climb = (label = 'V4', grade = 4) => {
  const id = `c${++seq}`;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', 's1', ${seq}, 0, 0, '${label}', ${grade}, '#7f0f7e', '[]', 0)`);
  return id;
};
type SendOpts = { eff?: number; label?: string; grade?: number; flash?: boolean; counts?: boolean; reason?: string; hold?: number; climbId?: string; repeat?: boolean };
const send = (user: string, at: number, o: SendOpts = {}) => {
  const id = `a${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason, hold_until)
    values ('${id}', 'ca${seq}', '${user}', '${o.climbId ?? climb(o.label, o.grade)}', 's1', 'w1', 'sst', 'vekt', ${o.flash ? 1 : 0}, ${o.repeat ? 1 : 0}, 'CORE', ${at}, ${o.eff ?? at}, 'verified', ${o.counts === false ? 0 : 1}, ${o.reason ? `'${o.reason}'` : 'null'}, ${o.hold ?? 'null'})`);
  return id;
};
const privateDay = (user: string, day: string) => f.db.exec(`insert into session_privacy (user_id, gym_slug, day, private, updated_at) values ('${user}', 'sst', '${day}', 1, 0)`);
const block = (a: P, b: P) => f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${a.id}', '${b.id}', 0)`);
const hold = (user: string) => f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('player', '${user}', 0)`);
const voidSend = (id: string) => f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) select id, user_id, client_id, ${NOW} from ascents where id = '${id}'`);
const follow = async (by: P, who: P) => expect((await call('POST', `/api/follows/${who.id}`, undefined, by.cookie)).status).toBe(200);
const crew = (a: P, b: P) => {
  f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Crew', 'ABC', '${a.id}', 0)`);
  f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr1', '${a.id}', 0), ('cr1', '${b.id}', 0)`);
};

const raw = (viewer: P, id: string) => call('GET', `/api/climbers/${encodeURIComponent(id)}`, undefined, viewer.cookie);
const page = async (viewer: P, target: P) => {
  const res = await raw(viewer, target.id);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  return ClimberProfileSchema.parse(await res.json()) as ClimberProfile & { climbing: NonNullable<ClimberProfile['climbing']> };
};
const status = async (viewer: P, id: string) => (await raw(viewer, id)).status;

describe('climber route: the page', () => {
  it('signed out gets 401', async () => {
    expect((await call('GET', '/api/climbers/x')).status).toBe(401);
  });

  it('a plain page: name, flags, pyramid, hardest, best flash, sessions newest first', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - HOUR, { label: 'V3', grade: 3 });
    send(b.id, NOW - 2 * HOUR, { label: 'V5', grade: 5, flash: true });
    send(b.id, NOW - 3 * DAY, { label: 'V6', grade: 6 });
    const p = await page(a, b);
    expect(p).toMatchObject({ userId: b.id, name: 'Bo', own: false, privateAccount: false, followable: true, following: false });
    expect(p.climbing).toMatchObject({ hardest: 6, hardestFlash: 5 });
    expect(p.climbing.pyramid.all).toMatchObject({ sends: 3, flashes: 1, hardest: 6 });
    expect(p.climbing.pyramid.d30.rows.map((r) => [r.grade, r.sends])).toEqual([[6, 1], [5, 1], [4, 0], [3, 1], [2, 0], [1, 0], [0, 0]]);
    expect(p.climbing.sessions.map((s) => [s.day, s.sends, s.flashes, s.hardest])).toEqual([[TODAY, 2, 1, 'V5'], ['2026-11-15', 1, 0, 'V6']]);
  });

  it('an empty climber has a page with no hardest and no sessions', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const p = await page(a, b);
    expect(p.climbing).toMatchObject({ hardest: null, hardestFlash: null, sessions: [] });
    expect(p.climbing.pyramid.all.sends).toBe(0);
  });

  it('at most 10 sessions, none older than 84 days; the pyramid still counts older sends', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    for (let i = 0; i < 12; i++) send(b.id, NOW - (i + 1) * 3 * DAY);
    send(b.id, NOW - 90 * DAY, { label: 'V8', grade: 8 });
    const p = await page(a, b);
    expect(p.climbing.sessions).toHaveLength(10);
    const days = p.climbing.sessions.map((s) => s.day);
    expect(days).toEqual([...days].sort().reverse());
    expect(p.climbing.pyramid.all.sends).toBe(13);
    expect(p.climbing.hardest).toBe(8);
    expect(p.climbing.sessions.every((s) => s.day >= '2026-08-25')).toBe(true);
  });

  it('every listed session id parses and opens for the viewer', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - HOUR);
    send(b.id, NOW - 5 * DAY);
    const p = await page(a, b);
    expect(p.climbing.sessions).toHaveLength(2);
    for (const s of p.climbing.sessions) {
      const target = parseSessionId(s.id);
      expect(target).toMatchObject({ userId: b.id, gym: s.gym, day: s.day });
      expect(await canOpenSession(f.env.DB, a.id, target!, NOW)).not.toBeNull();
    }
  });

  it('own page: own true; follow state follows the follow route', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    expect(await page(a, a)).toMatchObject({ own: true, followable: false });
    await follow(a, b);
    // followable is feedPeople's (canFollow's) answer and does not turn off once you follow; the button hides on `following`.
    expect(await page(a, b)).toMatchObject({ following: true, followable: true });
  });

  it('the response carries exactly these keys, and no game words', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - HOUR, { flash: true });
    const res = await raw(a, b.id);
    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['climbing', 'followable', 'following', 'follows', 'name', 'own', 'privateAccount', 'up', 'userId']);
    expect(Object.keys(body.climbing as object).sort()).toEqual(['hardest', 'hardestFlash', 'pyramid', 'sessions']);
    expect(Object.keys((body.climbing as { sessions: object[] }).sessions[0]!).sort()).toEqual(['day', 'flashes', 'gym', 'hardest', 'id', 'sends']);
  });
});

describe('climber route: private account (Review Focus 1)', () => {
  const MARKERS = ['MARK-B', 'V9'];
  const seedPrivate = async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - HOUR, { label: 'V9', grade: 9, flash: true });
    send(b.id, NOW - 2 * DAY, { label: 'MARK-B', grade: 5 });
    privateDay(b.id, '2026-11-10');
    f.db.exec(`update players set private_account = 1 where id = '${b.id}'`);
    return { a, b };
  };
  const keys = ['climbing', 'followable', 'following', 'follows', 'name', 'own', 'privateAccount', 'up', 'userId'];

  it('a stranger gets the name only, and may not follow', async () => {
    const { a, b } = await seedPrivate();
    const res = await raw(a, b.id);
    expect(res.status).toBe(200);
    const text = await res.text();
    const body = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(keys);
    expect(body).toMatchObject({ name: 'Bo', own: false, privateAccount: true, followable: false, following: false, climbing: null, up: [], follows: null });
    for (const m of MARKERS) expect(text.replaceAll(b.id, '')).not.toContain(m); // the random id can spell one by chance
    expect((await call('POST', `/api/follows/${b.id}`, undefined, a.cookie)).status).toBe(404);
    expect(f.db.prepare('select count(*) as n from follows').get()).toEqual({ n: 0 });
  });

  it('someone who followed before it went private still sees the whole page', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - HOUR, { label: 'V9', grade: 9 });
    await follow(a, b);
    expect((await call('POST', '/api/me/privacy', { privateAccount: true }, b.cookie)).status).toBe(200);
    expect(f.db.prepare('select count(*) as n from follows').get()).toEqual({ n: 1 }); // going private keeps the follows
    expect(await page(a, b)).toMatchObject({ privateAccount: true, following: true, followable: false, follows: { followers: 1, following: 0 } });
    expect((await page(a, b)).climbing.hardest).toBe(9);
    // Unfollowing gives it up, and the follow can't be made again.
    expect((await call('DELETE', `/api/follows/${b.id}`, undefined, a.cookie)).status).toBe(200);
    expect(await page(a, b)).toMatchObject({ climbing: null, follows: null });
    expect((await call('POST', `/api/follows/${b.id}`, undefined, a.cookie)).status).toBe(404);
  });

  it('a crewmate sees the whole page and may follow', async () => {
    const { a, b } = await seedPrivate();
    crew(a, b);
    expect(await page(a, b)).toMatchObject({ privateAccount: true, followable: true });
    expect((await page(a, b)).climbing.hardest).toBe(9);
    await follow(a, b);
  });

  it('a block wins over a follow', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b);
    f.db.exec(`update players set private_account = 1 where id = '${b.id}'`);
    block(b, a);
    expect(await status(a, b.id)).toBe(404);
  });

  it('the owner still sees their climbing; switching it off brings it back for others', async () => {
    const { a, b } = await seedPrivate();
    const own = await page(b, b);
    expect(own).toMatchObject({ own: true, privateAccount: true });
    expect(own.climbing.hardest).toBe(9);
    f.db.exec(`update players set private_account = 0 where id = '${b.id}'`);
    expect((await page(a, b)).climbing.hardest).toBe(9);
  });
});

describe('climber route: who may open it (Review Focus 2 and 3)', () => {
  it('a block either way is the same 404 as an unknown id, and unblocking reopens', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const unknown = await raw(a, 'nobody');
    const unknownText = await unknown.text();
    expect(unknown.status).toBe(404);
    expect(JSON.parse(unknownText)).toEqual({ error: 'not_found' });
    const same = async (viewer: P, id: string) => {
      const res = await raw(viewer, id);
      expect([res.status, res.headers.get('cache-control'), await res.text()]).toEqual([404, 'private, no-store', unknownText]);
    };
    block(a, b);
    await same(a, b.id);
    await same(b, a.id);
    f.db.exec('delete from blocks');
    block(b, a);
    await same(a, b.id);
    await same(b, a.id);
    f.db.exec('delete from blocks');
    expect(await status(a, b.id)).toBe(200);
    expect(await status(b, a.id)).toBe(200);
  });

  it('a hidden name: 404 for a stranger, even one who followed first; 200 for a crewmate and self', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    await follow(a, b);
    f.db.exec(`update players set show_name = 0 where id = '${b.id}'`);
    expect(await status(a, b.id)).toBe(404);
    expect(await status(c, b.id)).toBe(404);
    expect(await status(b, b.id)).toBe(200);
    crew(c, b);
    expect(await status(c, b.id)).toBe(200);
  });

  it('a moderation hold on the name: 404 for everyone else, crewmates too', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    crew(a, b);
    hold(b.id);
    expect(await status(a, b.id)).toBe(404);
    expect(await status(b, b.id)).toBe(200);
  });

  it('deleted, character and suspended are 404; an expired suspension opens again', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    f.db.exec(`update players set deleted_at = ${NOW - HOUR} where id = '${b.id}'`);
    expect(await status(a, b.id)).toBe(404);
    f.db.exec(`update players set deleted_at = null where id = '${b.id}'`);
    f.db.exec(`insert into players (id, display_name, birth_year, is_character) values ('char-pebble', 'Pebble', 1990, 1)`);
    expect(await status(a, 'char-pebble')).toBe(404);
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${b.id}'`);
    expect(await status(a, b.id)).toBe(404);
    f.db.exec(`update players set suspended_until = ${NOW - 1} where id = '${b.id}'`);
    expect(await status(a, b.id)).toBe(200);
  });
});

describe('climber route: which sends count (Review Focus 4 and 5)', () => {
  it('game-off sends fill the page', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - HOUR, { counts: false, reason: 'game_off', label: 'V6', grade: 6, flash: true });
    const p = await page(a, b);
    expect(p.climbing).toMatchObject({ hardest: 6, hardestFlash: 6 });
    expect(p.climbing.sessions).toHaveLength(1);
    expect(JSON.stringify(p)).not.toMatch(/\b(xp|level|division|tier|ink)\b/i);
  });

  it('stale and unverified sends are absent; a held send appears once its hold passes', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - HOUR, { counts: false, reason: 'stale', label: 'V7', grade: 7 });
    send(b.id, NOW - HOUR, { counts: false, reason: 'unverified', label: 'V8', grade: 8 });
    send(b.id, NOW - HOUR, { counts: false, reason: 'held', hold: NOW + HOUR, label: 'V9', grade: 9 });
    expect((await page(a, b)).climbing.pyramid.all.sends).toBe(0);
    f.db.exec(`update ascents set counts_for_territory = 1, reason = null where hold_until is not null`);
    expect((await page(a, b)).climbing.hardest).toBeNull(); // still held
    f.db.exec(`update ascents set hold_until = ${NOW - 1} where hold_until is not null`);
    const p = await page(a, b);
    expect(p.climbing).toMatchObject({ hardest: 9 });
    expect(p.climbing.pyramid.all.sends).toBe(1);
  });

  it('a send logged today for 40 days ago is in all and d90, not d30, and its session is on that day', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - HOUR, { eff: NOW - 40 * DAY, label: 'V5', grade: 5 });
    const p = await page(a, b);
    expect([p.climbing.pyramid.all.sends, p.climbing.pyramid.d90.sends, p.climbing.pyramid.d30.sends]).toEqual([1, 1, 0]);
    expect(p.climbing.sessions.map((s) => s.day)).toEqual(['2026-10-09']);
  });

  it('a send dated in the future is absent', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - HOUR, { eff: NOW + 2 * HOUR, label: 'V9', grade: 9 });
    expect((await page(a, b)).climbing.pyramid.all.sends).toBe(0);
  });

  it('voiding the only send of a climb drops it and lowers hardest', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - 2 * HOUR, { label: 'V3', grade: 3 });
    const top = send(b.id, NOW - HOUR, { label: 'V7', grade: 7 });
    expect((await page(a, b)).climbing.hardest).toBe(7);
    voidSend(top);
    const p = await page(a, b);
    expect(p.climbing.hardest).toBe(3);
    expect(p.climbing.pyramid.all.sends).toBe(1);
  });

  it('voiding a unique send that has a live repeat keeps one send of that climb', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const k = climb('V6', 6);
    const first = send(b.id, NOW - 3 * DAY, { climbId: k });
    send(b.id, NOW - HOUR, { climbId: k, repeat: true });
    voidSend(first);
    const p = await page(a, b);
    expect(p.climbing.pyramid.all).toMatchObject({ sends: 1, hardest: 6 });
    expect(p.climbing.sessions.map((s) => s.day)).toEqual([TODAY]);
  });

  it('a send on a private day (logged on it or back-dated onto it) is absent everywhere', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - HOUR, { label: 'V3', grade: 3 });
    send(b.id, NOW - 2 * DAY, { label: 'V9', grade: 9, flash: true });
    send(b.id, NOW - HOUR, { eff: NOW - 5 * DAY, label: 'V8', grade: 8 });
    privateDay(b.id, '2026-11-16');
    privateDay(b.id, '2026-11-13');
    const p = await page(a, b);
    expect(p.climbing).toMatchObject({ hardest: 3, hardestFlash: null });
    expect(p.climbing.pyramid.all.sends).toBe(1);
    expect(p.climbing.sessions.map((s) => s.day)).toEqual([TODAY]);
    // The owner's own page is the same honest preview.
    expect((await page(b, b)).climbing.hardest).toBe(3);
  });
});

describe('climber route: cost', () => {
  // Measured on this fixture: requirePlayer's own lookups plus the route's reads, with the climbs on the walls now and both follow lists.
  const MEASURED = 20;
  it('reads a fixed number of statements however many sessions there are', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    for (let i = 0; i < 8; i++) send(b.id, NOW - (i + 1) * 2 * DAY);
    const db = f.env.DB;
    const prepare = db.prepare.bind(db);
    let n = 0;
    db.prepare = ((q: string) => (n++, prepare(q))) as typeof db.prepare;
    expect(await status(a, b.id)).toBe(200);
    db.prepare = prepare;
    expect(n).toBeLessThanOrEqual(MEASURED + 2);
  });
});

describe('on the walls now', () => {
  it('lists their live climbs newest first, dated by the first send, and marks the ones you sent', async () => {
    const [me, ann] = [await player('Mat'), await player('Ann')];
    const [a, b, gone, removed] = [climb('V4', 4), climb('V6', 6), climb('V2', 2), climb('V3', 3)];
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('old', 'w1', 'archived', ${NOW - 200 * DAY}); update climbs set set_id = 'old' where id = '${gone}'; update climbs set removed_at = ${NOW} where id = '${removed}'`);
    send(ann.id, NOW - 3 * DAY, { climbId: a, flash: true });
    send(ann.id, NOW - HOUR, { climbId: a, repeat: true });
    send(ann.id, NOW - DAY, { climbId: b });
    send(ann.id, NOW - DAY, { climbId: gone });
    send(ann.id, NOW - DAY, { climbId: removed });
    send(me.id, NOW - DAY, { climbId: a });
    const { up } = await page(me, ann);
    expect(up).toEqual([
      { climbId: b, gym: 'sst', wall: expect.any(String), grade: 'V6', holdColor: '#7f0f7e', at: NOW - DAY, flash: false, youSent: false },
      { climbId: a, gym: 'sst', wall: expect.any(String), grade: 'V4', holdColor: '#7f0f7e', at: NOW - 3 * DAY, flash: true, youSent: true },
    ]);
  });

  it('leaves out a private day, and everything for a private account', async () => {
    const [me, ann] = [await player('Mat'), await player('Ann')];
    send(ann.id, NOW - HOUR);
    privateDay(ann.id, TODAY);
    expect((await page(me, ann)).up).toEqual([]);
    expect((await page(ann, ann)).climbing).not.toBeNull();
    f.db.exec(`delete from session_privacy; update players set private_account = 1 where id = '${ann.id}'`);
    expect(await page(me, ann)).toMatchObject({ climbing: null, up: [], follows: null });
    expect((await page(ann, ann)).up).toHaveLength(1);
  });

  it('keeps a grade the gym is hiding hidden', async () => {
    const [me, ann] = [await player('Mat'), await player('Ann')];
    f.db.exec(`update sets set started_at = ${NOW - DAY} where id = 's1'; insert or replace into setter_gyms (gym_id, hide_grades_days) values ('sst', 7)`);
    send(ann.id, NOW - HOUR, { label: 'V6', grade: 6 });
    expect((await page(me, ann)).up[0]!.grade).toBe('V?');
  });
});

describe('followers and following', () => {
  const list = async (viewer: P, id: string, side: 'followers' | 'following') => {
    const res = await call('GET', `/api/climbers/${id}/${side}`, undefined, viewer.cookie);
    return { status: res.status, names: res.status === 200 ? FollowListSchema.parse(await res.json()).people.map((p) => p.name) : [] };
  };

  it('lists both sides, and the page counts what the lists show', async () => {
    const [me, ann, bo, cy] = [await player('Mat'), await player('Ann'), await player('Bo'), await player('Cy')];
    await follow(me, ann);
    await follow(bo, ann);
    await follow(ann, cy);
    expect((await list(me, ann.id, 'followers')).names.sort()).toEqual(['Bo', 'Mat']);
    expect((await list(me, ann.id, 'following')).names).toEqual(['Cy']);
    expect((await page(me, ann)).follows).toEqual({ followers: 2, following: 1 });
    f.db.exec(`update players set show_name = 0 where id = '${bo.id}'`);
    block(cy, me);
    expect((await list(me, ann.id, 'followers')).names).toEqual(['Mat']);
    expect((await list(me, ann.id, 'following')).names).toEqual([]);
    expect((await page(me, ann)).follows).toEqual({ followers: 1, following: 0 });
  });

  it('404s for a private account, a block and an unknown climber; open to the owner, a follower and a crewmate', async () => {
    const [me, ann, bo, cy] = [await player('Mat'), await player('Ann'), await player('Bo'), await player('Cy')];
    await follow(bo, ann);
    f.db.exec(`update players set private_account = 1 where id = '${ann.id}'`);
    expect((await list(me, ann.id, 'followers')).status).toBe(404);
    expect((await list(ann, ann.id, 'followers')).status).toBe(200);
    expect((await list(bo, ann.id, 'followers')).names).toEqual(['Bo']);
    crew(cy, ann);
    expect((await list(cy, ann.id, 'followers')).names).toEqual(['Bo']);
    f.db.exec(`update players set private_account = 0 where id = '${ann.id}'`);
    block(ann, me);
    expect((await list(me, ann.id, 'following')).status).toBe(404);
    expect((await list(me, 'nobody', 'following')).status).toBe(404);
  });
});
