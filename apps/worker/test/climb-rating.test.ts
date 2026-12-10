// K7: PUT /api/climbs/:id/rating and the rating block on GET /api/climbs/:id.
import { beforeEach, describe, expect, it } from 'vitest';
import { ClimbPageSchema, ClimbRatingSchema } from '@vekt/shared';
import { app } from '../src/index';
import { addPlayer, DAY, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const NOW = Date.now();
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 20 * DAY})`);
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, set_at)
    values ('c1', 's1', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0, ${NOW - 20 * DAY}), ('c2', 's1', 2, 0, 0, 'V3', 3, '#7f0f7e', '[]', 0, ${NOW - 20 * DAY})`);
});

const hdr = (cookie?: string) => ({ origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.0.${++ip}`, ...(cookie ? { cookie } : {}) });
const put = (climb: string, body: unknown, cookie?: string) =>
  app.request(`${ORIGIN}/api/climbs/${climb}/rating`, { method: 'PUT', headers: hdr(cookie), body: JSON.stringify(body) }, f.env);
const getText = async (climb: string, cookie?: string) => (await app.request(`${ORIGIN}/api/climbs/${climb}`, { headers: hdr(cookie) }, f.env)).text();
const rating = async (climb: string, cookie: string) => ClimbPageSchema.parse(JSON.parse(await getText(climb, cookie))).rating;
const rows = (user?: string) => f.db.prepare(`select * from climb_ratings ${user ? `where user_id = '${user}'` : ''} order by user_id, climb_id`).all() as Record<string, number | null | string>[];

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, { method: 'POST', headers: hdr(), body: JSON.stringify({ key: 'a'.repeat(32), name }) }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, { method: 'POST', headers: hdr(cookie), body: JSON.stringify({ displayName: name, birthYear: 1990 }) }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const send = (user: string, climb = 'c1') => {
  const n = ++seq;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('a${n}', 'ca${n}', '${user}', '${climb}', 's1', 'w1', 'sst', 'vekt', 0, 0, 'CORE', ${NOW - n * 1000}, ${NOW - n * 1000}, 'verified', 1)`);
  return `a${n}`;
};
const voidSend = (ascentId: string, user: string) =>
  f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('${ascentId}', '${user}', 'v-${ascentId}', ${NOW})`);
/** Another climber with a live send and a row, written directly. */
const voter = (id: string, stars: number | null, grade: number | null, climb = 'c1') => {
  addPlayer(f.db, id);
  const a = send(id, climb);
  f.db.exec(`insert into climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at) values ('${id}', '${climb}', ${stars ?? 'null'}, ${grade ?? 'null'}, ${NOW}, ${NOW})`);
  return a;
};

describe('PUT /api/climbs/:id/rating', () => {
  it('stores a row, overwrites it, and clears it', async () => {
    const me = await player('Mat');
    send(me.id);
    const first = await put('c1', { stars: 4, gradeVote: 1 }, me.cookie);
    expect(first.status).toBe(200);
    expect(ClimbRatingSchema.parse(await first.json())).toMatchObject({ canRate: true, mine: { stars: 4, gradeVote: 1 } });
    const created = rows(me.id)[0]!;
    expect(created).toMatchObject({ stars: 4, grade_vote: 1 });
    f.db.exec(`update climb_ratings set created_at = 1000, updated_at = 1000`);
    expect((await put('c1', { stars: 2, gradeVote: null }, me.cookie)).status).toBe(200);
    const after = rows(me.id);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ stars: 2, grade_vote: null, created_at: 1000 });
    expect(after[0]!.updated_at).toBeGreaterThan(1000);
    expect((await put('c1', { stars: null, gradeVote: null }, me.cookie)).status).toBe(200);
    expect(rows()).toEqual([]);
  });

  it('refuses the signed out, a climber with no send, a deleted send, an unknown climb', async () => {
    const me = await player('Mat');
    expect((await put('c1', { stars: 3, gradeVote: null })).status).toBe(401);
    const noSend = await put('c1', { stars: 3, gradeVote: null }, me.cookie);
    expect(noSend.status).toBe(403);
    expect(await noSend.json()).toEqual({ error: 'no_send' });
    voidSend(send(me.id), me.id);
    expect((await put('c1', { stars: 3, gradeVote: null }, me.cookie)).status).toBe(403);
    expect((await put('nope', { stars: 3, gradeVote: null }, me.cookie)).status).toBe(404);
    expect(rows()).toEqual([]);
  });

  it('refuses a body out of range', async () => {
    const me = await player('Mat');
    send(me.id);
    for (const body of [{ stars: 6, gradeVote: null }, { stars: 0, gradeVote: null }, { stars: null, gradeVote: 2 }, { stars: 'a', gradeVote: null }, { stars: 3 }, null]) {
      expect((await put('c1', body, me.cookie)).status).toBe(400);
    }
  });

  it('refuses a suspended player', async () => {
    const me = await player('Mat');
    send(me.id);
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${me.id}'`);
    const res = await put('c1', { stars: 3, gradeVote: null }, me.cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'suspended' });
  });

  it('refuses a grade vote when the grade is hidden, takes stars alone', async () => {
    f.db.exec(`insert into setter_gyms (gym_id, hide_grades_days, hide_grades_days_rope) values ('sst', 30, 30)`);
    const me = await player('Mat');
    send(me.id);
    const bad = await put('c1', { stars: 3, gradeVote: 0 }, me.cookie);
    expect(bad.status).toBe(409);
    expect(await bad.json()).toEqual({ error: 'grade_hidden' });
    const ok = await put('c1', { stars: 3, gradeVote: null }, me.cookie);
    expect(ok.status).toBe(200);
    expect(ClimbRatingSchema.parse(await ok.json())).toMatchObject({ canVoteGrade: false, grade: null, mine: { stars: 3, gradeVote: null } });
  });

  it('allows 60 other climbs an hour, then 429, but re-saving a climb at the limit is fine', async () => {
    const me = await player('Mat');
    send(me.id, 'c1');
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, is_feature)
      values ${Array.from({ length: 60 }, (_, i) => `('x${i}', 's1', ${10 + i}, 0, 0, 'V1', 1, '#000', 0)`).join(', ')}`);
    for (let i = 0; i < 60; i++) {
      send(me.id, `x${i}`);
      f.db.exec(`insert into climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at) values ('${me.id}', 'x${i}', 3, null, ${NOW}, ${NOW})`);
    }
    const over = await put('c1', { stars: 4, gradeVote: null }, me.cookie);
    expect(over.status).toBe(429);
    expect(await over.json()).toEqual({ error: 'rate_limited' });
    expect((await put('x0', { stars: 5, gradeVote: null }, me.cookie)).status).toBe(200);
    f.db.exec(`update climb_ratings set updated_at = ${NOW - 2 * 3_600_000}`);
    expect((await put('c1', { stars: 4, gradeVote: null }, me.cookie)).status).toBe(200);
  });
});

describe('the rating block on the climb page', () => {
  it('is null signed out, with no crowd numbers in the raw text', async () => {
    voter('p1', 5, 1);
    voter('p2', 4, 0);
    voter('p3', 3, -1);
    const text = await getText('c1');
    expect(JSON.parse(text).rating).toBeNull();
    expect(text).not.toContain('softer');
    expect(text).not.toContain('average');
  });

  it('hides both parts from a sender who has not voted, whatever the crowd did', async () => {
    const me = await player('Mat');
    send(me.id);
    for (const p of ['p1', 'p2', 'p3', 'p4', 'p5']) voter(p, 5, 1);
    const text = await getText('c1', me.cookie);
    expect(text).not.toContain('softer');
    expect(text).not.toContain('average');
    expect(await rating('c1', me.cookie)).toEqual({ canRate: true, canVoteGrade: true, mine: null, stars: null, grade: null });
  });

  it('shows numbers at 3 votes and only counts below that', async () => {
    const me = await player('Mat');
    send(me.id);
    voter('p1', 5, 1);
    await put('c1', { stars: 4, gradeVote: 0 }, me.cookie);
    const two = await rating('c1', me.cookie);
    expect(two?.stars).toEqual({ votes: 2, average: null });
    expect(two?.grade).toEqual({ votes: 2, softer: null, asSet: null, harder: null });
    voter('p2', 2, -1);
    const three = await rating('c1', me.cookie);
    expect(three?.stars).toEqual({ votes: 3, average: 3.7 });
    expect(three?.grade).toEqual({ votes: 3, softer: 1, asSet: 1, harder: 1 });
    expect(three?.mine).toEqual({ stars: 4, gradeVote: 0 });
  });

  it('a viewer who rated stars but skipped the grade sees stars and not the spread; clearing the vote hides it again', async () => {
    const me = await player('Mat');
    send(me.id);
    voter('p1', 5, 1);
    voter('p2', 4, 0);
    await put('c1', { stars: 3, gradeVote: null }, me.cookie);
    const starsOnly = await rating('c1', me.cookie);
    expect(starsOnly?.stars).toEqual({ votes: 3, average: 4 });
    expect(starsOnly?.grade).toBeNull();
    await put('c1', { stars: 3, gradeVote: 1 }, me.cookie);
    expect((await rating('c1', me.cookie))?.grade).toEqual({ votes: 3, softer: 0, asSet: 1, harder: 2 });
    await put('c1', { stars: 3, gradeVote: null }, me.cookie);
    expect((await rating('c1', me.cookie))?.grade).toBeNull();
  });

  it('leaves out a voided send, a deleted player and a character; logging again counts again', async () => {
    const me = await player('Mat');
    send(me.id);
    await put('c1', { stars: 5, gradeVote: 0 }, me.cookie);
    const gone = voter('p1', 1, 1);
    voter('p2', 1, 1);
    voter('p3', 1, 1);
    f.db.exec(`update players set deleted_at = ${NOW} where id = 'p2'`);
    f.db.exec(`update players set is_character = 1 where id = 'p3'`);
    voidSend(gone, 'p1');
    expect((await rating('c1', me.cookie))?.stars).toEqual({ votes: 1, average: null });
    send('p1');
    expect((await rating('c1', me.cookie))?.stars).toEqual({ votes: 2, average: null });
  });

  it('a viewer whose own send was deleted can not rate and has no row shown', async () => {
    const me = await player('Mat');
    const a = send(me.id);
    await put('c1', { stars: 5, gradeVote: 0 }, me.cookie);
    voter('p1', 5, 0);
    voter('p2', 5, 0);
    voidSend(a, me.id);
    expect(await rating('c1', me.cookie)).toEqual({ canRate: false, canVoteGrade: true, mine: null, stars: null, grade: null });
    send(me.id);
    expect((await rating('c1', me.cookie))?.mine).toEqual({ stars: 5, gradeVote: 0 });
  });

  it('a hidden grade has no grade vote or spread, even for a voter', async () => {
    const me = await player('Mat');
    send(me.id);
    voter('p1', 5, 1);
    voter('p2', 5, 1);
    await put('c1', { stars: 5, gradeVote: 0 }, me.cookie);
    f.db.exec(`insert into setter_gyms (gym_id, hide_grades_days, hide_grades_days_rope) values ('sst', 30, 30)`);
    const r = await rating('c1', me.cookie);
    expect(r).toMatchObject({ canVoteGrade: false, grade: null });
    expect(r?.stars).toEqual({ votes: 3, average: 5 });
  });
});
