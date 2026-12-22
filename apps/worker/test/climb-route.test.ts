// GET /api/climbs/:id: the climb page's read. Game-free; hidden grades and setter names follow the gym's settings.
import { beforeEach, describe, expect, it } from 'vitest';
import { ClimbPageSchema, ClimbSendersSchema } from '@vekt/shared';
import { app } from '../src/index';
import { addPlayer, DAY, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const NOW = Date.now();
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 20 * DAY}), ('old', 'w1', 'archived', ${NOW - 90 * DAY})`);
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, set_at, consensus_grade)
    values ('c1', 's1', 1, 0, 0, 'V4', 4, '#7f0f7e', '["crimpy"]', 0, ${NOW - 20 * DAY}, 5)`);
});

const get = (id: string, cookie?: string) =>
  app.request(`${ORIGIN}/api/climbs/${id}`, { headers: { origin: ORIGIN, 'cf-connecting-ip': `10.8.0.${++ip}`, ...(cookie ? { cookie } : {}) } }, f.env);
const page = async (id: string, cookie?: string) => {
  const res = await get(id, cookie);
  expect(res.status).toBe(200);
  return ClimbPageSchema.parse(await res.json());
};

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.8.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.8.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const send = (user: string, o: { climb?: string; at?: number; eff?: number; counts?: boolean; reason?: string; flash?: boolean; repeat?: boolean } = {}) =>
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason)
    values ('a${++seq}', 'ca${seq}', '${user}', '${o.climb ?? 'c1'}', 's1', 'w1', 'sst', 'vekt', ${o.flash ? 1 : 0}, ${o.repeat ? 1 : 0}, 'CORE', ${o.at ?? NOW - seq * 1000}, ${o.eff ?? o.at ?? NOW - seq * 1000}, 'verified',
    ${o.counts === false ? 0 : 1}, ${o.reason ? `'${o.reason}'` : 'null'})`);

describe('climb page route', () => {
  it('reads the basic fields, signed out', async () => {
    addPlayer(f.db, 'p1', 'Ann');
    send('p1');
    const p = await page('c1');
    expect(p).toMatchObject({
      id: 'c1', gymSlug: 'sst', wallId: 'w1', wallName: 'The Arch', grade: 'V4', gradeNumeric: 4, kind: 'boulder', holdColor: '#7f0f7e', holdColor2: null,
      setDate: NOW - 20 * DAY, setters: [], setterTags: ['crimpy'], crowdGrade: 5, sends: 1, recentSenders: [], youSent: false, youProject: false, live: true,
    });
  });

  it('carries a rating block only for a signed-in viewer', async () => {
    const me = await player('Mat');
    expect((await page('c1')).rating).toBeNull();
    expect((await page('c1', me.cookie)).rating).toEqual({ canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null });
    send(me.id);
    expect((await page('c1', me.cookie)).rating).toMatchObject({ canRate: true });
  });

  it('is game-free', async () => {
    const body = (await (await get('c1')).json()) as Record<string, unknown>;
    for (const k of ['xp', 'holder', 'holderId', 'bounty', 'bounties', 'scout', 'scouts', 'faName', 'faOpen', 'territory', 'canScout']) expect(body).not.toHaveProperty(k);
  });

  it('says which grade scale the wall uses', async () => {
    f.db.exec(`update walls set kind = 'rope' where id = 'w1'`);
    expect((await page('c1')).kind).toBe('rope');
  });

  it('404s an unknown climb', async () => {
    expect((await get('nope')).status).toBe(404);
  });

  it('a retired climb is still served, not live', async () => {
    f.db.exec(`update climbs set removed_at = ${NOW} where id = 'c1'`);
    expect((await page('c1')).live).toBe(false);
    f.db.exec(`update climbs set removed_at = null where id = 'c1'`);
    f.db.exec(`update sets set status = 'archived' where id = 's1'`);
    expect((await page('c1')).live).toBe(false);
  });

  it('a grade hidden on a new set reads V?, null, and hides the crowd grade', async () => {
    f.db.exec(`insert into setter_gyms (gym_id, hide_grades_days, hide_grades_days_rope) values ('sst', 30, 30)`);
    const p = await page('c1');
    expect(p).toMatchObject({ grade: 'V?', gradeNumeric: null, crowdGrade: null });
    f.db.exec(`update setter_gyms set hide_grades_days = 7, hide_grades_days_rope = 7`);
    expect((await page('c1')).grade).toBe('V4');
  });

  it('setter names come from the linked setter climb and are dropped when the gym hides them', async () => {
    f.db.exec(`insert into setter_staff (id, gym_id, email, name, role, added_at) values ('st1', 'sst', 'k@x.co', 'Kai', 'setter', 0)`);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, live_set_id, created_at) values ('ss1', 'sst', 'w1', 'Set', ${NOW}, 'current', 's1', 0)`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, setter_ids_json, live_climb_id, created_at, updated_at) values ('sc1', 'ss1', 'w1', '["st1"]', 'c1', 0, 0)`);
    expect((await page('c1')).setters).toEqual(['Kai']);
    f.db.exec(`insert into setter_gyms (gym_id, hide_setters) values ('sst', 1)`);
    expect((await page('c1')).setters).toEqual([]);
  });

  it('counts every real send whatever the game said (unverified, stale, outside hours), not repeats', async () => {
    for (const u of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']) addPlayer(f.db, u);
    send('p1');
    send('p1', { repeat: true });
    send('p2', { counts: false, reason: 'game_off' });
    send('p3', { counts: false, reason: 'unverified' });
    send('p5', { counts: false, reason: 'stale' });
    send('p6', { counts: false, reason: 'outside_hours' });
    send('p4', { repeat: true });
    expect((await page('c1')).sends).toBe(5);
  });

  it('lists and marks as youSent a send the game did not score', async () => {
    const t = await player('Tess');
    send(t.id, { counts: false, reason: 'unverified' });
    const p = await page('c1', t.cookie);
    expect(p.youSent).toBe(true);
    expect(p.recentSenders.map((s) => s.id)).toEqual([t.id]);
  });

  it('lists senders for a signed-in viewer, newest first, flash marked, and counts a blocked one without listing them', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'p1', 'Ann');
    addPlayer(f.db, 'p2', 'Bo');
    send('p1', { at: NOW - 3000 });
    send('p2', { at: NOW - 1000, flash: true });
    f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${me.id}', 'p1', 0)`);
    const p = await page('c1', me.cookie);
    expect(p.sends).toBe(2);
    expect(p.recentSenders).toEqual([{ id: 'p2', name: 'Bo', at: NOW - 1000, flash: true }]);
  });

  it('a signed-in account with no finished profile gets the anonymous view', async () => {
    addPlayer(f.db, 'p1', 'Ann');
    send('p1');
    const res = await app.request(`${ORIGIN}/api/auth/preview`, {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.8.3.${++ip}` },
      body: JSON.stringify({ key: 'a'.repeat(32), name: 'Newbie' }),
    }, f.env);
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const p = await page('c1', cookie);
    expect(p.sends).toBe(1);
    expect(p.recentSenders).toEqual([]);
    expect(p.rating).toBeNull();
  });

  it('orders senders by when the send happened, not when it arrived', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'p1', 'Ann');
    addPlayer(f.db, 'p2', 'Bo');
    send('p1', { at: NOW - 1000, eff: NOW - 3 * DAY });
    send('p2', { at: NOW - 2000, eff: NOW - DAY });
    const p = await page('c1', me.cookie);
    expect(p.recentSenders.map((s) => [s.name, s.at])).toEqual([['Bo', NOW - DAY], ['Ann', NOW - 3 * DAY]]);
  });

  it('leaves out hidden names and private sessions, but keeps the viewer', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'p1', 'Ann');
    addPlayer(f.db, 'p2', 'Bo');
    addPlayer(f.db, 'p3', 'Cy');
    f.db.exec(`update players set show_name = 0 where id = 'p1'`);
    send('p1');
    send('p2');
    send('p3');
    send(me.id);
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(NOW - 5000);
    f.db.exec(`insert into session_privacy (user_id, gym_slug, day, private, updated_at) values ('p2', 'sst', '${day}', 1, 0)`);
    const p = await page('c1', me.cookie);
    expect(p.recentSenders.map((s) => s.name).sort()).toEqual(['Cy', 'Mat']);
    expect(p.youSent).toBe(true);
  });

  it('shows youSent, youProject and tag counts', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'p1', 'Ann');
    f.db.exec(`insert into projects (user_id, climb_id, created_at) values ('${me.id}', 'c1', 0)`);
    f.db.exec(`insert into climb_tags (user_id, climb_id, terrain, hold, movement, at) values ('p1', 'c1', 'slab', 'crimp', null, 0), ('${me.id}', 'c1', 'slab', null, null, 0)`);
    const p = await page('c1', me.cookie);
    expect(p).toMatchObject({ youProject: true, youSent: false });
    expect(p.climberTags).toEqual([{ tag: 'slab', count: 2 }, { tag: 'crimp', count: 1 }]);
  });

  it('a held send is neither counted nor youSent', async () => {
    const me = await player('Mat');
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until)
      values ('h1', 'ch1', '${me.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${NOW - 1000}, ${NOW - 1000}, 'verified', 1, ${NOW + DAY})`);
    const p = await page('c1', me.cookie);
    expect(p).toMatchObject({ sends: 0, youSent: false, recentSenders: [] });
  });

  it('lists a hidden-name sender who is in the viewer crew', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'p1', 'Ann');
    f.db.exec(`update players set show_name = 0 where id = 'p1'`);
    f.db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr', 'sst', 'Crew', 'ABC234', '${me.id}', 0)`);
    f.db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cr', '${me.id}', 0), ('cr', 'p1', 0)`);
    send('p1');
    expect((await page('c1', me.cookie)).recentSenders.map((s) => s.name)).toEqual(['Ann']);
  });

  it('counts but does not list a sender who blocked the viewer', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'p1', 'Ann');
    f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('p1', '${me.id}', 0)`);
    send('p1');
    const p = await page('c1', me.cookie);
    expect(p.sends).toBe(1);
    expect(p.recentSenders).toEqual([]);
  });

  it("shows the viewer their own private-session send", async () => {
    const me = await player('Mat');
    send(me.id);
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(NOW - 1000);
    f.db.exec(`insert into session_privacy (user_id, gym_slug, day, private, updated_at) values ('${me.id}', 'sst', '${day}', 1, 0)`);
    expect((await page('c1', me.cookie)).recentSenders.map((s) => s.name)).toEqual(['Mat']);
  });
});

describe('who sent it', () => {
  const senders = async (cookie: string, id = 'c1') => {
    const res = await get(`${id}/senders`, cookie);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    return ClimbSendersSchema.parse(await res.json());
  };

  it('names everyone past the climb page\'s ten, newest first, the viewer marked, once each', async () => {
    const me = await player('Mat');
    for (let i = 0; i < 12; i++) {
      addPlayer(f.db, `p${i}`, `Climber ${i}`);
      send(`p${i}`, { at: NOW - (i + 2) * 1000, flash: i === 0 });
    }
    send('p0', { at: NOW - 500, repeat: true });
    send(me.id, { at: NOW - 1000 });
    const r = await senders(me.cookie);
    expect(r.unnamed).toBe(0);
    expect(r.people).toHaveLength(13);
    expect(r.people[0]).toEqual({ userId: me.id, name: 'Mat', own: true, at: NOW - 1000, flash: false });
    expect(r.people[1]).toEqual({ userId: 'p0', name: 'Climber 0', own: false, at: NOW - 2000, flash: true });
    expect((await page('c1', me.cookie)).recentSenders).toHaveLength(10);
  });

  it('counts but never names a private account, a hidden name, a private day, a suspended or a blocked climber', async () => {
    const me = await player('Mat');
    for (const [id, name] of [['p1', 'Ann'], ['p2', 'Bo'], ['p3', 'Cy'], ['p4', 'Di'], ['p5', 'Ed'], ['p6', 'Flo']] as const) {
      addPlayer(f.db, id, name);
      send(id, { at: NOW - 5000 });
    }
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(NOW - 5000);
    f.db.exec(`update players set private_account = 1 where id = 'p1'; update players set show_name = 0 where id = 'p2'; update players set suspended_until = ${NOW + DAY} where id = 'p4';
      insert into session_privacy (user_id, gym_slug, day, private, updated_at) values ('p3', 'sst', '${day}', 1, 0);
      insert into blocks (blocker_id, blocked_id, created_at) values ('p5', '${me.id}', 0)`);
    const r = await senders(me.cookie);
    expect(r.people.map((p) => p.name)).toEqual(['Flo']);
    expect(r.unnamed).toBe(5);
    expect((await page('c1', me.cookie)).recentSenders.map((s) => s.name)).toEqual(['Flo']);
  });

  it('names a private account to its crew and to someone who followed it before, never across a block', async () => {
    const [me, ann, bo] = [await player('Mat'), await player('Ann'), await player('Bo')];
    send(ann.id, { at: NOW - 5000 });
    f.db.exec(`insert into follows (follower_id, followee_id, created_at) values ('${me.id}', '${ann.id}', 0);
      update players set private_account = 1 where id = '${ann.id}';
      insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Crew', 'ABC', '${bo.id}', 0);
      insert into crew_members (crew_id, user_id, joined_at) values ('cr1', '${bo.id}', 0), ('cr1', '${ann.id}', 0)`);
    const stranger = await player('Cy');
    expect((await senders(me.cookie)).people.map((p) => p.name)).toEqual(['Ann']);
    expect((await senders(bo.cookie)).people.map((p) => p.name)).toEqual(['Ann']);
    expect((await senders(stranger.cookie)).people).toEqual([]);
    f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${ann.id}', '${me.id}', 0)`);
    expect((await senders(me.cookie)).people).toEqual([]);
  });

  it('a private account still sees its own send', async () => {
    const me = await player('Mat');
    f.db.exec(`update players set private_account = 1 where id = '${me.id}'`);
    send(me.id);
    expect((await senders(me.cookie)).people.map((p) => p.own)).toEqual([true]);
  });

  it('needs a signed-in climber, and 404s for an unknown climb', async () => {
    expect((await get('c1/senders')).status).toBe(401);
    expect((await get('nope/senders', (await player('Mat')).cookie)).status).toBe(404);
  });
});
