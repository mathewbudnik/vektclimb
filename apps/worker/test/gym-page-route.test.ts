// K14: GET /api/gyms/:slug/page, POST /api/gyms/:slug/posts, DELETE /api/gyms/:slug/posts/:id.
import { beforeEach, describe, expect, it } from 'vitest';
import { GymPageSchema, gradeLabelOf, GYM_POST_MAX } from '@vekt/shared';
import { GYM_POSTS_PER_DAY } from '../src/routes/gymPage';
import { DAY, addMemorial, addPlayer } from './sets-fixture';
import { setterFixture, type SetterFixture } from './setter-fixture';

const NOW = Date.now();
let f: SetterFixture;
let seq = 0;
/** A word on the NEVER list (the one climb-comments.test.ts uses). */
const SLUR = 'you are a f a g g o t';

type P = { cookie: string; id: string; email: string };

beforeEach(() => {
  f = setterFixture();
  addMemorial(f.db);
});

/** A finished player (profile done), signed in. */
async function player(name: string): Promise<P> {
  const s = await f.signIn(name);
  const r = await f.call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, s.cookie);
  expect(r.status).toBe(200);
  return s;
}
const staff = async (name: string, gym = 'sst', role: 'admin' | 'setter' = 'setter') => {
  const p = await player(name);
  f.addStaff(p.email, role, gym);
  // addStaff names the row after the email's local part, which the page treats as no name; give a real one.
  f.db.prepare('update setter_staff set name = ? where email = ? and gym_id = ?').run(`${name} Setter`, p.email.toLowerCase(), gym);
  return p;
};
const get = (p: P | null, slug = 'sst') => f.call('GET', `/api/gyms/${slug}/page`, undefined, p?.cookie);
const post = (p: P | null, body: unknown, slug = 'sst') => f.call('POST', `/api/gyms/${slug}/posts`, body, p?.cookie);
const del = (p: P | null, id: string, slug = 'sst') => f.call('DELETE', `/api/gyms/${slug}/posts/${id}`, undefined, p?.cookie);
const page = async (p: P, slug = 'sst') => {
  const res = await get(p, slug);
  expect(res.status).toBe(200);
  return GymPageSchema.parse(await res.json());
};
const posts = (slug = 'sst') =>
  f.db.prepare('select id, gym_id, author_id, staff_id, body, created_at, deleted_at from gym_posts where gym_id = ? order by created_at, id').all(slug) as {
    id: string; gym_id: string; author_id: string; staff_id: string | null; body: string; created_at: number; deleted_at: number | null;
  }[];

/** A set with an id, wall and start. */
const mkSet = (id: string, wall: string, startedAt: number, status = 'turf') =>
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('${id}', '${wall}', '${status}', ${startedAt})`);
const mkClimb = (id: string, set: string, o: { grade?: string; at?: number | null; removed?: boolean; color?: string; idx?: number } = {}) =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, set_at, removed_at)
    values ('${id}', '${set}', ${o.idx ?? ++seq}, 0, 0, '${o.grade ?? 'V3'}', 3, '${o.color ?? '#7f0f7e'}', '[]', 0, ${o.at ?? 'null'}, ${o.removed ? NOW : 'null'})`);
/** A post written straight into the table. */
const putPost = (author: string, o: { id?: string; gym?: string; body?: string; at?: number; staff?: string | null; deleted?: boolean } = {}) => {
  const id = o.id ?? `gp${++seq}`;
  f.db.exec(`insert into gym_posts (id, gym_id, author_id, staff_id, body, created_at, deleted_at)
    values ('${id}', '${o.gym ?? 'sst'}', '${author}', ${o.staff ? `'${o.staff}'` : 'null'}, '${o.body ?? 'hello'}', ${o.at ?? NOW - 1000}, ${o.deleted ? NOW : 'null'})`);
  return id;
};
const staffName = (p: P, gym = 'sst') => (f.db.prepare('select name from setter_staff where email = ? and gym_id = ?').get(p.email.toLowerCase(), gym) as { name: string }).name;
const staffRow = (email: string, gym = 'sst') => (f.db.prepare('select id from setter_staff where email = ? and gym_id = ?').get(email.toLowerCase(), gym) as { id: string }).id;
const send = (user: string, climb: string, o: { gym?: string } = {}) => {
  const n = ++seq;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    select 'a${n}', 'ca${n}', '${user}', c.id, c.set_id, s.wall_id, '${o.gym ?? 'sst'}', 'vekt', 0, 0, 'CORE', ${NOW - n * 1000}, ${NOW - n * 1000}, 'verified', 1 from climbs c join sets s on s.id = c.set_id where c.id = '${climb}'`);
  return `a${n}`;
};
/** A rater with a live send; `stars` null leaves a grade-only row. */
const rater = (climb: string, stars: number | null, o: { character?: boolean; deleted?: boolean; voided?: boolean; noSend?: boolean } = {}) => {
  const id = `rt${++seq}`;
  addPlayer(f.db, id);
  if (o.character) f.db.exec(`update players set is_character = 1 where id = '${id}'`);
  if (o.deleted) f.db.exec(`update players set deleted_at = ${NOW} where id = '${id}'`);
  if (!o.noSend) {
    const a = send(id, climb);
    if (o.voided) f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) values ('${a}', '${id}', 'v-${a}', ${NOW})`);
  }
  f.db.exec(`insert into climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at) values ('${id}', '${climb}', ${stars ?? 'null'}, null, ${NOW}, ${NOW})`);
};
const rate = (climb: string, ...stars: number[]) => stars.forEach((s) => rater(climb, s));
const hideGrades = (days: number, ropeDays = days) =>
  f.db.exec(`insert or replace into setter_gyms (gym_id, hide_grades_days, hide_grades_days_rope) values ('sst', ${days}, ${ropeDays})`);

describe('review focus 1: a player who is not staff', () => {
  it('cannot post or delete: every answer is the same 403 not_staff', async () => {
    const s = await staff('Sam');
    const p = await player('Pat');
    const p1 = putPost(s.id, { id: 'p1', staff: staffRow(s.email) });
    const answers = [
      await post(p, { body: 'a good note' }),
      await post(p, {}),
      await post(p, { body: SLUR }),
      await del(p, p1),
      await del(p, crypto.randomUUID()),
    ];
    const seen = await Promise.all(answers.map(async (r) => ({ status: r.status, body: await r.text(), cc: r.headers.get('cache-control') })));
    for (const a of seen) expect(a).toEqual({ status: 403, body: JSON.stringify({ error: 'not_staff' }), cc: 'private, no-store' });
    expect(posts().filter((r) => r.deleted_at === null).map((r) => r.id)).toEqual(['p1']);
  });

  it('signed out is 401 and an unfinished profile is 403 profile_incomplete', async () => {
    expect((await get(null)).status).toBe(401);
    expect((await post(null, { body: 'x' })).status).toBe(401);
    expect((await del(null, 'p1')).status).toBe(401);
    const raw = await f.signIn('Raw');
    expect(await (await get(raw)).json()).toEqual({ error: 'profile_incomplete' });
    expect((await get(raw)).status).toBe(403);
    expect((await post(raw, { body: 'x' })).status).toBe(403);
  });

  it('a removed staff row is not staff', async () => {
    const s = await staff('Sam');
    f.db.exec(`update setter_staff set removed_at = ${NOW} where email = '${s.email}'`);
    const res = await post(s, { body: 'hi' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'not_staff' });
    expect((await page(s)).canPost).toBe(false);
  });

  it('a bad slug is 400 and an unknown gym is 404, before anything else', async () => {
    const p = await player('Pat');
    expect((await get(p, 'Bad Slug')).status).toBe(400);
    expect(await (await get(p, 'Bad Slug')).json()).toEqual({ error: 'bad_slug' });
    const missing = await get(p, 'nowhere');
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: 'gym_not_found' });
    expect(missing.headers.get('cache-control')).toBe('private, no-store');
    expect((await post(p, { body: 'x' }, 'nowhere')).status).toBe(404);
  });

  it('reads canPost false and canDelete false for them, canPost true for staff', async () => {
    const s = await staff('Sam');
    const p = await player('Pat');
    putPost(s.id, { staff: staffRow(s.email) });
    const mine = await page(p);
    expect(mine.canPost).toBe(false);
    const items = mine.news.filter((n) => n.kind === 'post');
    expect(items.length).toBe(1);
    expect(items.every((n) => n.kind === 'post' && !n.canDelete)).toBe(true);
    const theirs = await page(s);
    expect(theirs.canPost).toBe(true);
    expect(theirs.news.every((n) => n.kind !== 'post' || n.canDelete)).toBe(true);
  });
});

describe('review focus 2: staff of another gym, and owners', () => {
  it('staff at SST cannot post or delete at Memorial, and the slug names the gym for deletes', async () => {
    const s = await staff('Sam');
    const other = await player('Mo');
    const m1 = putPost(other.id, { id: 'm1', gym: 'memorial' });
    const res = await post(s, { body: 'hi' }, 'memorial');
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'not_staff' });
    expect((await del(s, m1, 'memorial')).status).toBe(403);
    const wrong = await del(s, m1, 'sst');
    expect(wrong.status).toBe(404);
    expect(await wrong.json()).toEqual({ error: 'not_found' });
    expect(posts('memorial')[0]!.deleted_at).toBeNull();
  });

  it('an owner with no staff row posts at both gyms as the gym, and nothing is written to setter_staff', async () => {
    const o = await player('Boss');
    f.env.OWNER_EMAILS = ` other@example.invalid , ${o.email.toUpperCase()} `;
    f.addStaff('someone@example.invalid', 'setter');
    const before = f.db.prepare('select * from setter_staff order by id').all();
    const a = await post(o, { body: 'Owner note' });
    const b = await post(o, { body: 'Memorial note' }, 'memorial');
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(await a.json()).toMatchObject({ kind: 'post', body: 'Owner note', author: 'SST', fromGym: true, canDelete: true });
    expect(await b.json()).toMatchObject({ author: 'Memorial City', fromGym: true });
    expect(f.db.prepare('select * from setter_staff order by id').all()).toEqual(before);
    expect(posts().map((r) => r.staff_id)).toEqual([null]);
    expect((await page(o)).canPost).toBe(true);
    expect((await del(o, posts()[0]!.id)).status).toBe(204);
  });

  it('staff at both gyms: each post shows on its own gym page only', async () => {
    const s = await staff('Sam');
    f.addStaff(s.email, 'setter', 'memorial');
    expect((await post(s, { body: 'sst note' })).status).toBe(201);
    expect((await post(s, { body: 'memorial note' }, 'memorial')).status).toBe(201);
    const bodies = async (slug: string) => (await page(s, slug)).news.flatMap((n) => (n.kind === 'post' ? [n.body] : []));
    expect(await bodies('sst')).toEqual(['sst note']);
    expect(await bodies('memorial')).toEqual(['memorial note']);
  });

  it('the email match ignores case and spaces', async () => {
    const p = await player('Pat');
    // The staff row is stored lower case; the signed-in account's email comes in with capitals and spaces.
    f.db.exec(`insert into setter_staff (id, gym_id, email, name, role, added_at) values ('st-x', 'sst', '${p.email.toLowerCase()}', 'Pat S', 'setter', 0)`);
    expect((await post(p, { body: 'before' })).status).toBe(201);
    f.db.prepare('update user set email = ? where id = ?').run(`  ${p.email.toUpperCase()}  `, p.id);
    expect((await post(p, { body: 'ok' })).status).toBe(201);
    f.db.exec(`update setter_staff set removed_at = ${NOW}`);
    expect((await post(p, { body: 'removed' })).status).toBe(403);
  });
});

describe('review focus 3: the body, the filter, suspension and the daily cap', () => {
  it('a word on the filter is 400 post_not_allowed and the body does not echo it', async () => {
    const s = await staff('Sam');
    const res = await post(s, { body: SLUR });
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'post_not_allowed' });
    expect(text).not.toContain('g g o t');
    expect(posts()).toEqual([]);
  });

  it.each([
    ['the filtered word split with a zero-width space', 'fu​ck'],
    ['only invisible characters', '​‌⁠'],
    ['a bidi override', 'Hello‮'],
    ['a bidi isolate', '⁦x'],
    ['a tab inside text', 'a\tb'],
    ['a carriage return', 'a\r\nb'],
    ['only spaces and newlines', '  \n \n '],
    ['501 characters', 'x'.repeat(GYM_POST_MAX + 1)],
  ])('refuses %s as invalid', async (_n, body) => {
    const s = await staff('Sam');
    const res = await post(s, { body });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid', field: 'body', max: GYM_POST_MAX });
  });

  it('keeps newlines and the emoji joiner', async () => {
    const s = await staff('Sam');
    const a = await post(s, { body: 'Hours:\nMon 6-10\nTue 6-10' });
    expect(a.status).toBe(201);
    expect((await a.json()).body).toBe('Hours:\nMon 6-10\nTue 6-10');
    expect((await post(s, { body: 'Send it 🧗‍♀️' })).status).toBe(201);
  });

  it('a suspended staff member cannot post (403 suspended) but can still delete', async () => {
    const s = await staff('Sam');
    const id = putPost(s.id, { staff: staffRow(s.email) });
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${s.id}'`);
    const res = await post(s, { body: 'hello' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'suspended' });
    expect((await del(s, id)).status).toBe(204);
  });

  it('the 11th post in 24 hours is 429, even when earlier ones were deleted', async () => {
    const s = await staff('Sam');
    for (let i = 0; i < GYM_POSTS_PER_DAY; i++) expect((await post(s, { body: `note ${i}` })).status).toBe(201);
    const first = posts()[0]!.id;
    expect((await del(s, first)).status).toBe(204);
    const res = await post(s, { body: 'one more' });
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(posts().length).toBe(GYM_POSTS_PER_DAY);
    // The other gym has its own count, and a day later the count has room again.
    f.addStaff(s.email, 'setter', 'memorial');
    expect((await post(s, { body: 'elsewhere' }, 'memorial')).status).toBe(201);
    f.db.exec(`update gym_posts set created_at = created_at - ${2 * DAY} where gym_id = 'sst'`);
    expect((await post(s, { body: 'fresh day' })).status).toBe(201);
  });

  it('ten parallel posts at a count of 5 leave exactly 10', async () => {
    const s = await staff('Sam');
    for (let i = 0; i < 5; i++) putPost(s.id, { staff: staffRow(s.email) });
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => post(s, { body: `p${i}` })));
    expect(results.filter((r) => r.status === 201).length).toBe(5);
    expect(results.filter((r) => r.status === 429).length).toBe(5);
    expect(posts().length).toBe(10);
  });

  it('a delete of an unknown or already deleted post is 404 not_found', async () => {
    const s = await staff('Sam');
    const id = putPost(s.id, { staff: staffRow(s.email) });
    expect((await del(s, id)).status).toBe(204);
    expect(posts()[0]).toMatchObject({ body: '' });
    expect(posts()[0]!.deleted_at).not.toBeNull();
    const again = await del(s, id);
    expect(again.status).toBe(404);
    expect(await again.json()).toEqual({ error: 'not_found' });
    expect((await del(s, crypto.randomUUID())).status).toBe(404);
  });
});

describe('review focus 4: hidden grades and set-date order', () => {
  it('a hidden boulder grade reads the placeholder in New this week and Classics, and never appears in the body', async () => {
    hideGrades(30, 30);
    mkSet('s1', 'w1', NOW - 2 * DAY);
    mkClimb('hid', 's1', { grade: 'V7', at: null });
    rate('hid', 5, 5, 5);
    const p = await player('Pat');
    const res = await get(p);
    const text = await res.text();
    expect(text).not.toContain('V7');
    const body = GymPageSchema.parse(JSON.parse(text));
    expect(body.newThisWeek.map((r) => r.grade)).toEqual([gradeLabelOf(null, 'boulder')]);
    expect(body.classics.map((r) => r.grade)).toEqual([gradeLabelOf(null, 'boulder')]);
  });

  it('a rope wall with a zero rope setting shows its grade while boulders hide theirs', async () => {
    hideGrades(30, 0);
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('wr', 'sst', 'Rope wall', '[]', '{}', 5)`);
    f.db.exec(`insert into setter_walls (wall_id, kind) values ('wr', 'rope')`);
    mkSet('s1', 'w1', NOW - 2 * DAY);
    mkSet('sr', 'wr', NOW - 2 * DAY);
    mkClimb('b1', 's1', { grade: 'V7' });
    mkClimb('r1', 'sr', { grade: '5.11a' });
    const p = await player('Pat');
    const rows = (await page(p)).newThisWeek;
    expect(rows.find((r) => r.climbId === 'r1')).toMatchObject({ kind: 'rope', grade: '5.11a' });
    expect(rows.find((r) => r.climbId === 'b1')).toMatchObject({ kind: 'boulder', grade: gradeLabelOf(null, 'boulder') });
  });

  it('orders by set date, not grade, and the order follows the dates', async () => {
    mkSet('s1', 'w1', NOW - 3 * DAY);
    mkClimb('low', 's1', { grade: 'V1', at: NOW - 2 * DAY });
    mkClimb('high', 's1', { grade: 'V9', at: NOW - 1 * DAY });
    const p = await player('Pat');
    expect((await page(p)).newThisWeek.map((r) => r.climbId)).toEqual(['high', 'low']);
    f.db.exec(`update climbs set set_at = ${NOW - 1 * DAY} where id = 'low'; update climbs set set_at = ${NOW - 2 * DAY} where id = 'high'`);
    expect((await page(p)).newThisWeek.map((r) => r.climbId)).toEqual(['low', 'high']);
  });

  it('has no numeric grade on any row', async () => {
    mkSet('s1', 'w1', NOW - 2 * DAY);
    mkClimb('c', 's1');
    rate('c', 5, 5, 5);
    const p = await player('Pat');
    const text = await (await get(p)).text();
    expect(text).not.toContain('gradeNumeric');
    expect(text).not.toContain('grade_numeric');
  });
});

describe('review focus 5: retired climbs and sets', () => {
  it('shows only the live climb in New this week and Classics, and counts it alone', async () => {
    mkSet('s1', 'w1', NOW - 2 * DAY);
    mkSet('sold', 'w2', NOW - 2 * DAY, 'archived');
    mkClimb('fresh1', 's1', { at: NOW - 2 * DAY });
    mkClimb('gone', 's1', { at: NOW - 2 * DAY, removed: true });
    mkClimb('old', 'sold', { at: NOW - 2 * DAY });
    for (const c of ['fresh1', 'gone', 'old']) rate(c, 5, 5, 5);
    const p = await player('Pat');
    const body = await page(p);
    expect(body.newThisWeek.map((r) => r.climbId)).toEqual(['fresh1']);
    expect(body.newThisWeekTotal).toBe(1);
    expect(body.classics.map((r) => r.climbId)).toEqual(['fresh1']);
    expect(body.news.filter((n) => n.kind === 'set').map((n) => n.id)).toEqual(['set:s1']);
  });

  it('a current set whose only climb was removed is not news', async () => {
    mkSet('s1', 'w1', NOW - 2 * DAY);
    mkClimb('gone', 's1', { removed: true });
    const p = await player('Pat');
    expect((await page(p)).news).toEqual([]);
  });
});

describe('classics', () => {
  const ids = async () => (await page(await player('Pat'))).classics.map((r) => r.climbId);
  beforeEach(() => mkSet('s1', 'w1', NOW - 20 * DAY));

  it('needs 3 raters averaging 4.0 or more', async () => {
    mkClimb('two', 's1');
    rate('two', 5, 5);
    mkClimb('low', 's1');
    rate('low', 4, 4, 3);
    mkClimb('exact', 's1');
    rate('exact', 4, 4, 4);
    expect(await ids()).toEqual(['exact']);
  });

  it('does not count voided sends, characters, deleted players, or raters with no send', async () => {
    mkClimb('c', 's1');
    rate('c', 5, 5);
    rater('c', 5, { voided: true });
    rater('c', 5, { character: true });
    rater('c', 5, { deleted: true });
    rater('c', 5, { noSend: true });
    rater('c', null);
    expect(await ids()).toEqual([]);
    rater('c', 5);
    expect(await ids()).toEqual(['c']);
  });

  it('orders by average, then raters, and keeps ten', async () => {
    for (let i = 0; i < 12; i++) {
      mkClimb(`k${i}`, 's1');
      rate(`k${i}`, 4, 4, 4);
    }
    mkClimb('best', 's1');
    rate('best', 5, 5, 5);
    mkClimb('many', 's1');
    rate('many', 4, 4, 4, 4);
    const list = await ids();
    expect(list.length).toBe(10);
    expect(list.slice(0, 2)).toEqual(['best', 'many']);
  });

  it('rows carry exactly the climb row keys, no stars, average, raters or rank', async () => {
    mkClimb('c', 's1', { at: NOW - 20 * DAY });
    rate('c', 5, 5, 5);
    const body = await (await get(await player('Pat'))).json();
    expect(Object.keys(body.classics[0]).sort()).toEqual(['climbId', 'grade', 'holdColor', 'holdColor2', 'kind', 'setDate', 'wallId', 'wallName']);
    expect(body.classics[0].setDate).toBe(NOW - 20 * DAY);
  });
});

describe('classics: the viewer\'s own stars never count', () => {
  beforeEach(() => mkSet('s1', 'w1', NOW - 20 * DAY));
  const viewerRates = (viewer: P, climb: string, stars: number) => {
    send(viewer.id, climb);
    f.db.exec(`insert or replace into climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at) values ('${viewer.id}', '${climb}', ${stars}, null, ${NOW}, ${NOW})`);
  };
  const inClassics = async (viewer: P) => (await page(viewer)).classics.map((r) => r.climbId);

  it('two others at 5 and the viewer at 1 or 5 never make a classic', async () => {
    const v = await player('Vee');
    mkClimb('c', 's1');
    rate('c', 5, 5);
    viewerRates(v, 'c', 1);
    expect(await inClassics(v)).toEqual([]);
    viewerRates(v, 'c', 5);
    expect(await inClassics(v)).toEqual([]);
  });

  it('three others at 4 or more make it a classic whatever the viewer rated', async () => {
    const v = await player('Vee');
    mkClimb('c', 's1');
    rate('c', 4, 4, 5);
    expect(await inClassics(v)).toEqual(['c']);
    viewerRates(v, 'c', 1);
    expect(await inClassics(v)).toEqual(['c']);
    // Others below 4.0 stay out even when the viewer rates 5.
    mkClimb('d', 's1');
    rate('d', 4, 4, 3);
    viewerRates(v, 'd', 5);
    expect(await inClassics(v)).toEqual(['c']);
  });
});

describe('news', () => {
  it('lists posts and new sets newest first with the staff name', async () => {
    const s = await staff('Sam');
    const p = await player('Pat');
    mkSet('s1', 'w1', NOW - 3 * DAY);
    mkClimb('c1', 's1');
    mkClimb('c2', 's1');
    putPost(s.id, { id: 'older', body: 'older', at: NOW - 5 * DAY, staff: staffRow(s.email) });
    expect((await post(s, { body: 'newest' })).status).toBe(201);
    const news = (await page(p)).news;
    expect(news.map((n) => n.id)).toEqual([expect.any(String), 'set:s1', 'older']);
    expect(news[0]).toMatchObject({ kind: 'post', body: 'newest', author: staffName(s), fromGym: false, canDelete: false });
    expect(news[1]).toMatchObject({ kind: 'set', wallId: 'w1', wallName: 'The Arch', climbs: 2, at: NOW - 3 * DAY });
  });

  it('leaves out a post and a set 31 days old, and an archived set', async () => {
    const s = await staff('Sam');
    mkSet('olds', 'w1', NOW - 31 * DAY);
    mkClimb('co', 'olds');
    mkSet('arch', 'w2', NOW - 2 * DAY, 'archived');
    mkClimb('ca', 'arch');
    putPost(s.id, { at: NOW - 31 * DAY, staff: staffRow(s.email) });
    expect((await page(s)).news).toEqual([]);
  });

  it('a plain flow: post, read as a climber, delete, gone', async () => {
    const s = await staff('Sam');
    const p = await player('Pat');
    const created = await post(s, { body: 'Hours: 6-10' });
    expect(created.status).toBe(201);
    const { id } = await created.json();
    const first = (await page(p)).news[0]!;
    expect(first).toMatchObject({ kind: 'post', id, body: 'Hours: 6-10', author: staffName(s) });
    expect((await del(s, id)).status).toBe(204);
    expect((await page(p)).news).toEqual([]);
  });

  it('reads the author from the staff row live, and the gym name when it hides setters', async () => {
    const s = await staff('Sam');
    const p = await player('Pat');
    putPost(s.id, { staff: staffRow(s.email) });
    f.db.exec(`update setter_staff set name = 'Renamed Setter' where email = '${s.email}'`);
    const open = await (await get(p)).text();
    expect(JSON.parse(open).news[0]).toMatchObject({ author: 'Renamed Setter', fromGym: false });
    f.db.exec(`insert into setter_gyms (gym_id, hide_setters) values ('sst', 1)`);
    const hidden = await (await get(p)).text();
    expect(JSON.parse(hidden).news[0]).toMatchObject({ author: 'SST', fromGym: true });
    expect(hidden).not.toContain('Renamed Setter');
  });

  it('blocks change neither the post nor its author', async () => {
    const s = await staff('Sam');
    const p = await player('Pat');
    putPost(s.id, { staff: staffRow(s.email) });
    const before = await (await get(p)).text();
    f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${p.id}', '${s.id}', ${NOW}), ('${s.id}', '${p.id}', ${NOW})`);
    expect(await (await get(p)).text()).toBe(before);
  });

  it('holds and reports: a held post is gone for others and other staff but not its author; your own report hides it from you', async () => {
    const s = await staff('Sam');
    const mate = await staff('Mate');
    const p = await player('Pat');
    const id = putPost(s.id, { staff: staffRow(s.email) });
    const bodies = async (who: P) => (await page(who)).news.filter((n) => n.kind === 'post').length;
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('gym_post', '${id}', ${NOW})`);
    expect([await bodies(p), await bodies(mate), await bodies(s)]).toEqual([0, 0, 1]);
    f.db.exec(`update moderation_holds set resolved_at = ${NOW}`);
    expect(await bodies(p)).toBe(1);
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rp1', '${p.id}', 'gym_post', '${id}', 'spam', ${NOW})`);
    expect([await bodies(p), await bodies(mate)]).toEqual([0, 1]);
  });

  it('an author whose account is deleted has no posts shown', async () => {
    const s = await staff('Sam');
    const p = await player('Pat');
    putPost(s.id, { staff: staffRow(s.email) });
    f.db.exec(`update players set deleted_at = ${NOW} where id = '${s.id}'`);
    expect((await page(p)).news).toEqual([]);
  });
});

describe('post author and held posts', () => {
  it('an owner whose staff row was auto-added (name is the email local part) shows the gym name', async () => {
    const o = await player('Boss');
    f.env.OWNER_EMAILS = o.email;
    f.db.exec(`insert into setter_staff (id, gym_id, email, name, role, added_at) values ('st-o', 'sst', '${o.email.toLowerCase()}', '${o.email.split('@')[0]!.toUpperCase()}', 'admin', 0)`);
    const res = await post(o, { body: 'From the owner' });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ author: 'SST', fromGym: true });
    const text = await (await get(o)).text();
    expect(JSON.parse(text).news[0]).toMatchObject({ author: 'SST', fromGym: true });
    expect(text).not.toContain(o.email.split('@')[0]!);
  });

  it('other staff cannot delete a held post (404); its author can; a resolved hold lets them', async () => {
    const s = await staff('Sam');
    const mate = await staff('Mate');
    const id = putPost(s.id, { staff: staffRow(s.email) });
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('gym_post', '${id}', ${NOW})`);
    const res = await del(mate, id);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
    expect(posts()[0]!.deleted_at).toBeNull();
    expect((await del(s, id)).status).toBe(204);
    const id2 = putPost(s.id, { staff: staffRow(s.email) });
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at, resolved_at) values ('gym_post', '${id2}', ${NOW}, ${NOW})`);
    expect((await del(mate, id2)).status).toBe(204);
  });
});

describe('shape and privacy', () => {
  it('has the exact key sets and no id or email of the poster', async () => {
    const s = await staff('Sam');
    const p = await player('Pat');
    mkSet('s1', 'w1', NOW - 2 * DAY);
    mkClimb('c1', 's1', { at: NOW - 2 * DAY });
    rate('c1', 5, 5, 5);
    putPost(s.id, { staff: staffRow(s.email) });
    const res = await get(p);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(res.headers.get('vary')).toContain('Cookie');
    const text = await res.text();
    const body = JSON.parse(text);
    GymPageSchema.parse(body);
    expect(Object.keys(body).sort()).toEqual(['canPost', 'classics', 'following', 'gym', 'home', 'hours', 'newThisWeek', 'newThisWeekTotal', 'news']);
    expect(body.gym).toEqual({ slug: 'sst', name: 'SST' });
    const post = body.news.find((n: { kind: string }) => n.kind === 'post');
    const set = body.news.find((n: { kind: string }) => n.kind === 'set');
    expect(Object.keys(post).sort()).toEqual(['at', 'author', 'body', 'canDelete', 'fromGym', 'id', 'kind']);
    expect(Object.keys(set).sort()).toEqual(['at', 'climbs', 'id', 'kind', 'wallId', 'wallName']);
    expect(Object.keys(body.newThisWeek[0]).sort()).toEqual(['climbId', 'grade', 'holdColor', 'holdColor2', 'kind', 'setDate', 'wallId', 'wallName']);
    for (const secret of [s.id, staffRow(s.email), s.email, p.email]) expect(text).not.toContain(secret);
    // Field names only: the body's random ids can spell "xp" or "ink" by chance.
    const keys = (v: unknown): string[] => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]) : []);
    for (const k of keys(body)) expect(k).not.toMatch(/^(xp|level|division|tier|territory|crown|scout|bounty|ink)/i);
  });

  it('is the same with the game off for every gym and on', async () => {
    const p = await player('Pat');
    mkSet('s1', 'w1', NOW - 2 * DAY);
    mkClimb('c1', 's1', { at: NOW - 2 * DAY });
    f.env.GAME_OFF_GYMS = '*';
    const off = await (await get(p)).text();
    f.env.GAME_OFF_GYMS = '';
    expect(await (await get(p)).text()).toBe(off);
  });

  it('caps New this week at 60 rows with the full total', async () => {
    mkSet('s1', 'w1', NOW - 2 * DAY);
    for (let i = 0; i < 65; i++) mkClimb(`n${i}`, 's1', { at: NOW - 2 * DAY + i });
    const body = await page(await player('Pat'));
    expect(body.newThisWeek.length).toBe(60);
    expect(body.newThisWeekTotal).toBe(65);
  });

  it('leaves out climbs set more than a week ago or in the future', async () => {
    mkSet('s1', 'w1', NOW - 20 * DAY);
    mkClimb('week', 's1', { at: NOW - 8 * DAY });
    mkClimb('future', 's1', { at: NOW + DAY });
    mkClimb('in', 's1', { at: NOW - 6 * DAY });
    expect((await page(await player('Pat'))).newThisWeek.map((r) => r.climbId)).toEqual(['in']);
  });

  it('reads with a bounded number of statements', async () => {
    const s = await staff('Sam');
    mkSet('s1', 'w1', NOW - 2 * DAY);
    mkClimb('c1', 's1', { at: NOW - 2 * DAY });
    putPost(s.id, { staff: staffRow(s.email) });
    const p = await player('Pat');
    const real = f.env.DB.prepare.bind(f.env.DB);
    let n = 0;
    f.env.DB.prepare = (sql: string) => (n++, real(sql));
    expect((await get(p)).status).toBe(200);
    f.env.DB.prepare = real;
    // Measured on this fixture; the plan estimated about 13. A rise means a new query on the page's read path.
    expect(n).toBeLessThanOrEqual(MEASURED_STATEMENTS + 2);
  });
});

/** The number of statements one GET issues (see the commit body). */
const MEASURED_STATEMENTS = 15;

describe('following and home (K21)', () => {
  it('following and home reflect the viewer', async () => {
    const p = await player('Mat');
    expect(await page(p, 'memorial')).toMatchObject({ following: false, home: false });
    f.db.prepare('insert into gym_follows (user_id, gym_slug, created_at) values (?, ?, 1)').run(p.id, 'memorial');
    expect(await page(p, 'memorial')).toMatchObject({ following: true, home: false });
    f.db.prepare("update players set home_gym_id = 'sst' where id = ?").run(p.id);
    expect(await page(p, 'sst')).toMatchObject({ following: false, home: true });
    expect(await page(p, 'memorial')).toMatchObject({ following: true, home: false });
  });
});

describe('opening hours (the map-first gym sheet)', () => {
  it("sends the gym's week and time zone, and null when the stored week does not read as one", async () => {
    f.db.prepare('update gyms set open_hours_json = ? where id = ?').run(JSON.stringify({ mon: ['06:00', '23:00'], sun: ['08:00', '20:00'] }), 'sst');
    const p = await player('Hana');
    expect((await page(p)).hours).toEqual({ timezone: 'America/Chicago', days: { mon: ['06:00', '23:00'], sun: ['08:00', '20:00'] } });
    f.db.prepare('update gyms set open_hours_json = ? where id = ?').run('{"mon": ["six", "eleven"]}', 'sst');
    expect((await page(p)).hours).toBeNull();
    f.db.prepare('update gyms set open_hours_json = ? where id = ?').run('not json', 'sst');
    const res = await get(p);
    expect(res.status).toBe(200);
    expect(GymPageSchema.parse(await res.json()).hours).toBeNull();
  });
});
