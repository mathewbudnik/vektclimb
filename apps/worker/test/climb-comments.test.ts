// K8: GET/POST /api/climbs/:id/comments and DELETE /api/climb-comments/:id.
import { beforeEach, describe, expect, it } from 'vitest';
import { ClimbCommentSchema, ClimbCommentsPageSchema, COMMENT_MAX, type ClimbComment } from '@vekt/shared';
import { app } from '../src/index';
import { DAY, addPlayer, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const NOW = Date.now();
const HOUR = 3_600_000;
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 20 * DAY}), ('s0', 'w1', 'archived', ${NOW - 90 * DAY})`);
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature, set_at)
    values ('c1', 's1', 1, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0, ${NOW - 20 * DAY}), ('old', 's0', 1, 0, 0, 'V3', 3, '#7f0f7e', '[]', 0, ${NOW - 90 * DAY})`);
});

const hdr = (cookie?: string) => ({ origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.8.0.${++ip}`, ...(cookie ? { cookie } : {}) });
const list = (climb: string, cookie?: string, cursor?: string) =>
  app.request(`${ORIGIN}/api/climbs/${climb}/comments${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, { headers: hdr(cookie) }, f.env);
const post = (climb: string, body: unknown, cookie?: string) =>
  app.request(`${ORIGIN}/api/climbs/${climb}/comments`, { method: 'POST', headers: hdr(cookie), body: JSON.stringify(body) }, f.env);
const del = (id: string, cookie?: string) => app.request(`${ORIGIN}/api/climb-comments/${id}`, { method: 'DELETE', headers: hdr(cookie) }, f.env);
const page = async (climb: string, cookie: string, cursor?: string) => {
  const res = await list(climb, cookie, cursor);
  expect(res.status).toBe(200);
  return ClimbCommentsPageSchema.parse(await res.json());
};
const bodies = async (climb: string, cookie: string) => (await page(climb, cookie)).items.map((k) => k.body);
const rows = () => f.db.prepare('select * from climb_comments order by created_at, id').all() as { id: string; author_id: string; body: string; deleted_at: number | null; parent_id: string | null }[];

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, { method: 'POST', headers: hdr(), body: JSON.stringify({ key: 'a'.repeat(32), name }) }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, { method: 'POST', headers: hdr(cookie), body: JSON.stringify({ displayName: name, birthYear: 1990 }) }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}
type P = Awaited<ReturnType<typeof player>>;

/** A comment written straight into the table. */
const put = (author: string, body: string, at: number, o: { climb?: string; id?: string; deleted?: boolean } = {}) => {
  const id = o.id ?? `k${++seq}`;
  f.db.exec(`insert into climb_comments (id, climb_id, author_id, parent_id, body, created_at, deleted_at)
    values ('${id}', '${o.climb ?? 'c1'}', '${author}', null, '${body}', ${at}, ${o.deleted ? at : 'null'})`);
  return id;
};
const block = (blocker: string, blocked: string) => f.db.exec(`insert into blocks (blocker_id, blocked_id, created_at) values ('${blocker}', '${blocked}', ${NOW})`);
const hold = (id: string) => f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('climb_comment', '${id}', ${NOW})`);
const reportBy = (reporter: string, id: string) =>
  f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('rp${++seq}', '${reporter}', 'climb_comment', '${id}', 'spam', ${NOW})`);

describe('POST /api/climbs/:id/comments', () => {
  it('posts without any send and the comment is in the first page', async () => {
    const me = await player('Mat');
    const res = await post('c1', { body: '  Sharp crimp on the third move  ' }, me.cookie);
    expect(res.status).toBe(201);
    const made = ClimbCommentSchema.parse(await res.json());
    expect(made).toMatchObject({ body: 'Sharp crimp on the third move', own: true, author: { userId: me.id } });
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ climb_id: 'c1', author_id: me.id, parent_id: null, deleted_at: null });
    const first = await page('c1', me.cookie);
    expect(first.items.map((k) => k.id)).toEqual([made.id]);
    expect(first.total).toBe(1);
  });

  it('refuses a NEVER word: 400 comment_not_allowed, no row, the word is not echoed', async () => {
    const me = await player('Mat');
    const res = await post('c1', { body: 'you are a f a g g o t' }, me.cookie);
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'comment_not_allowed' });
    expect(text).not.toMatch(/g g o t/);
    expect(rows()).toEqual([]);
  });

  it('a refused comment does not count toward the hourly limit', async () => {
    const me = await player('Mat');
    for (let i = 0; i < 25; i++) expect((await post('c1', { body: 'heil hitler' }, me.cookie)).status).toBe(400);
    expect((await post('c1', { body: 'fine' }, me.cookie)).status).toBe(201);
  });

  it('an ordinary swear word still posts', async () => {
    const me = await player('Mat');
    expect((await post('c1', { body: 'that crimp is fucking sharp' }, me.cookie)).status).toBe(201);
  });

  it.each([['empty', ''], ['whitespace only', '   \n '], ['501 characters', 'x'.repeat(COMMENT_MAX + 1)]])('%s is 400 invalid', async (_n, body) => {
    const me = await player('Mat');
    const res = await post('c1', { body }, me.cookie);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'invalid' });
    expect(rows()).toEqual([]);
  });

  it.each([
    ['250 lines', 'a\n'.repeat(250)],
    ['three line breaks in a row', 'top\n\n\nout'],
    ['stacked marks', 'a' + '\u0301'.repeat(40)],
    ['a link', 'beta at https://example.com'],
    ['a direction mark', 'nice\u200e'],
  ])('%s is 400 invalid', async (_n, body) => {
    const me = await player('Mat');
    const res = await post('c1', { body }, me.cookie);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'invalid' });
    expect(rows()).toEqual([]);
  });

  it('a few lines with one blank line still post', async () => {
    const me = await player('Mat');
    expect((await post('c1', { body: 'Start low\n\nmatch the jug\nthen big move' }, me.cookie)).status).toBe(201);
  });

  it('500 characters is fine', async () => {
    const me = await player('Mat');
    expect((await post('c1', { body: 'x'.repeat(COMMENT_MAX) }, me.cookie)).status).toBe(201);
  });

  it('a suspended player gets 403 suspended and nothing is stored', async () => {
    const me = await player('Mat');
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${me.id}'`);
    const res = await post('c1', { body: 'hello' }, me.cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'suspended' });
    expect(rows()).toEqual([]);
  });

  it('profile incomplete is 403, signed out is 401', async () => {
    const res = await app.request(`${ORIGIN}/api/auth/preview`, { method: 'POST', headers: hdr(), body: JSON.stringify({ key: 'a'.repeat(32), name: 'Raw' }) }, f.env);
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const half = await post('c1', { body: 'hi' }, cookie);
    expect(half.status).toBe(403);
    expect(await half.json()).toEqual({ error: 'profile_incomplete' });
    expect((await post('c1', { body: 'hi' })).status).toBe(401);
    expect((await list('c1')).status).toBe(401);
    expect((await del('x')).status).toBe(401);
  });

  it('an unknown climb is 404 climb_not_found, on read and on post', async () => {
    const me = await player('Mat');
    const res = await post('nope', { body: 'hi' }, me.cookie);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'climb_not_found' });
    expect((await list('nope', me.cookie)).status).toBe(404);
  });

  it('a retired climb: read 200, post 409 climb_retired, own delete 204', async () => {
    const me = await player('Mat');
    const id = put(me.id, 'from before', NOW - DAY, { climb: 'old' });
    f.db.exec(`update climbs set removed_at = ${NOW - HOUR} where id = 'c1'`);
    for (const climb of ['old', 'c1']) {
      const res = await post(climb, { body: 'hi' }, me.cookie);
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'climb_retired' });
    }
    expect(await bodies('old', me.cookie)).toEqual(['from before']);
    expect((await del(id, me.cookie)).status).toBe(204);
    expect(await bodies('old', me.cookie)).toEqual([]);
  });

  it('the 21st post in an hour is 429, and deleted comments still count', async () => {
    const me = await player('Mat');
    for (let i = 0; i < 19; i++) put(me.id, `n${i}`, NOW - 1000 - i, { deleted: i % 2 === 0 });
    expect((await post('c1', { body: 'twentieth' }, me.cookie)).status).toBe(201);
    const res = await post('c1', { body: 'twenty-first' }, me.cookie);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(rows()).toHaveLength(20);
  });

  it('comments older than an hour do not count', async () => {
    const me = await player('Mat');
    for (let i = 0; i < 20; i++) put(me.id, `n${i}`, NOW - HOUR - 60_000 - i);
    expect((await post('c1', { body: 'fresh' }, me.cookie)).status).toBe(201);
  });

  it('two parallel posts at 19 end at 20 rows', async () => {
    const me = await player('Mat');
    for (let i = 0; i < 19; i++) put(me.id, `n${i}`, NOW - 1000 - i);
    const [a, b] = await Promise.all([post('c1', { body: 'one' }, me.cookie), post('c1', { body: 'two' }, me.cookie)]);
    expect([a.status, b.status].sort()).toEqual([201, 429]);
    expect(rows()).toHaveLength(20);
  });

  it('a retry with the same id gives back the stored comment, once; a different body or author is 409 duplicate_id', async () => {
    const me = await player('Mat');
    const other = await player('Oli');
    const id = '6F1C1C0E-3A52-4F3E-9C55-2A1A5B0F8C11';
    const first = await post('c1', { id, body: 'Heel hook' }, me.cookie);
    expect(first.status).toBe(201);
    const made = ClimbCommentSchema.parse(await first.json());
    expect(made.id).toBe(id.toLowerCase());
    const again = await post('c1', { id, body: 'Heel hook' }, me.cookie);
    expect(again.status).toBe(200);
    expect(ClimbCommentSchema.parse(await again.json())).toEqual(made);
    expect(rows()).toHaveLength(1);
    expect(await (await post('c1', { id, body: 'Toe hook' }, me.cookie)).json()).toEqual({ error: 'duplicate_id' });
    expect((await post('c1', { id, body: 'Heel hook' }, other.cookie)).status).toBe(409);
    expect((await post('c2', { id, body: 'Heel hook' }, me.cookie)).status).toBe(409);
    expect(rows()).toHaveLength(1);
    expect((await post('c1', { id: 'not-a-uuid', body: 'x' }, me.cookie)).status).toBe(400);
  });

  it('two retries at once with one id make one comment', async () => {
    const me = await player('Mat');
    const id = '9d1c1c0e-3a52-4f3e-9c55-2a1a5b0f8c11';
    const [a, b] = await Promise.all([post('c1', { id, body: 'same' }, me.cookie), post('c1', { id, body: 'same' }, me.cookie)]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(rows()).toHaveLength(1);
  });

  it('a retry at the hourly limit still gets its stored comment back', async () => {
    const me = await player('Mat');
    const id = '7d1c1c0e-3a52-4f3e-9c55-2a1a5b0f8c11';
    expect((await post('c1', { id, body: 'first' }, me.cookie)).status).toBe(201);
    for (let i = 0; i < 19; i++) put(me.id, 'old', NOW - 1000);
    expect((await post('c1', { id, body: 'first' }, me.cookie)).status).toBe(200);
  });

  it('a body carrying parentId makes a top-level comment', async () => {
    const me = await player('Mat');
    const parent = put(me.id, 'parent', NOW - 5000);
    expect((await post('c1', { body: 'reply?', parentId: parent }, me.cookie)).status).toBe(201);
    expect(rows().every((r) => r.parent_id === null)).toBe(true);
    expect(await bodies('c1', me.cookie)).toEqual(['reply?', 'parent']);
  });

  it('the author comes from the session, not the body', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    await post('c1', { body: 'mine', authorId: other.id }, me.cookie);
    expect(rows()[0]!.author_id).toBe(me.id);
  });

  it('sends no-store', async () => {
    const me = await player('Mat');
    const res = await post('c1', { body: 'hi' }, me.cookie);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });
});

describe('GET /api/climbs/:id/comments', () => {
  it('sends private, no-store and Vary: Cookie', async () => {
    const me = await player('Mat');
    const res = await list('c1', me.cookie);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(res.headers.get('vary')).toMatch(/Cookie/i);
  });

  it('newest first; 25 comments give 20 and a cursor, then 5 and null, total 25', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    for (let i = 1; i <= 25; i++) put(other.id, `c${i}`, NOW - (26 - i) * 1000);
    const first = await page('c1', me.cookie);
    expect(first.items).toHaveLength(20);
    expect(first.items[0]!.body).toBe('c25');
    expect(first.items[19]!.body).toBe('c6');
    expect(first.total).toBe(25);
    expect(first.nextCursor).toEqual(expect.any(String));
    const second = await page('c1', me.cookie, first.nextCursor!);
    expect(second.items.map((k) => k.body)).toEqual(['c5', 'c4', 'c3', 'c2', 'c1']);
    expect(second.nextCursor).toBeNull();
  });

  it('exactly 20 comments has no cursor', async () => {
    const me = await player('Mat');
    for (let i = 0; i < 20; i++) put(me.id, `c${i}`, NOW - i * 1000);
    expect((await page('c1', me.cookie)).nextCursor).toBeNull();
  });

  it('a comment inserted between pages neither repeats nor skips a row', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    for (let i = 1; i <= 25; i++) put(other.id, `c${i}`, NOW - (26 - i) * 1000);
    const first = await page('c1', me.cookie);
    put(other.id, 'late', NOW);
    const second = await page('c1', me.cookie, first.nextCursor!);
    const seen = [...first.items, ...second.items].map((k) => k.body);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toEqual(Array.from({ length: 25 }, (_, i) => `c${25 - i}`));
  });

  it('comments with the same created_at page by id without repeats', async () => {
    const me = await player('Mat');
    for (let i = 0; i < 25; i++) put(me.id, `s${i}`, NOW - 1000, { id: `id${String(i).padStart(2, '0')}` });
    const first = await page('c1', me.cookie);
    const second = await page('c1', me.cookie, first.nextCursor!);
    expect([...first.items, ...second.items].map((k) => k.id)).toEqual(Array.from({ length: 25 }, (_, i) => `id${String(24 - i).padStart(2, '0')}`));
  });

  it.each(['junk', 'abc:def', ':x', '12', '12:'])('cursor %j is 400 invalid', async (cursor) => {
    const me = await player('Mat');
    const res = await list('c1', me.cookie, cursor);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid' });
  });

  it('other climbs\' comments are not listed', async () => {
    const me = await player('Mat');
    put(me.id, 'here', NOW - 1000);
    put(me.id, 'elsewhere', NOW - 1000, { climb: 'old' });
    expect(await bodies('c1', me.cookie)).toEqual(['here']);
  });

  it('blocking in either direction hides the author and lowers total', async () => {
    const me = await player('Mat');
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    block(me.id, a.id);
    block(b.id, me.id);
    put(a.id, 'from blocked', NOW - 3000);
    put(b.id, 'from blocker', NOW - 2000);
    put(c.id, 'from friend', NOW - 1000);
    const got = await page('c1', me.cookie);
    expect(got.items.map((k) => k.body)).toEqual(['from friend']);
    expect(got.total).toBe(1);
    expect((await page('c1', c.cookie)).total).toBe(3);
  });

  it('a hidden-name author reads "A climber"', async () => {
    const me = await player('Mat');
    const shy = await player('Shy');
    f.db.exec(`update players set show_name = 0 where id = '${shy.id}'`);
    put(shy.id, 'quiet beta', NOW - 1000);
    const got = await page('c1', me.cookie);
    expect(got.items[0]!.author.name).toBe('A climber');
    expect(JSON.stringify(got)).not.toContain('Shy');
  });

  it('a deleted player and a game character are hidden and not counted', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'gone', 'Gone');
    f.db.exec(`update players set deleted_at = ${NOW - DAY} where id = 'gone'`);
    addPlayer(f.db, 'bot', 'Bot');
    f.db.exec(`update players set is_character = 1 where id = 'bot'`);
    put('gone', 'ghost', NOW - 2000);
    put('bot', 'robot', NOW - 1000);
    put(me.id, 'real', NOW - 500);
    const got = await page('c1', me.cookie);
    expect(got.items.map((k) => k.body)).toEqual(['real']);
    expect(got.total).toBe(1);
  });

  it('my own held comment shows to me and not to a third player', async () => {
    const me = await player('Mat');
    const third = await player('Zed');
    const id = put(me.id, 'held words', NOW - 1000);
    hold(id);
    expect(await bodies('c1', me.cookie)).toEqual(['held words']);
    expect(await bodies('c1', third.cookie)).toEqual([]);
    expect((await page('c1', third.cookie)).total).toBe(0);
  });

  it('a resolved hold no longer hides the comment', async () => {
    const me = await player('Mat');
    const third = await player('Zed');
    const id = put(me.id, 'kept', NOW - 1000);
    hold(id);
    f.db.exec(`update moderation_holds set resolved_at = ${NOW} where target_id = '${id}'`);
    expect(await bodies('c1', third.cookie)).toEqual(['kept']);
  });

  it('a comment I reported is gone for me and present for others', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    const id = put(other.id, 'rude', NOW - 1000);
    reportBy(me.id, id);
    expect(await bodies('c1', me.cookie)).toEqual([]);
    expect((await page('c1', me.cookie)).total).toBe(0);
    expect(await bodies('c1', other.cookie)).toEqual(['rude']);
  });

  it('own is true only on my comments', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    put(other.id, 'theirs', NOW - 2000);
    put(me.id, 'mine', NOW - 1000);
    const got = (await page('c1', me.cookie)).items.map((k) => [k.body, k.own]);
    expect(got).toEqual([['mine', true], ['theirs', false]]);
  });

  it('a reply row (parent_id set) is not listed or counted', async () => {
    const me = await player('Mat');
    const top = put(me.id, 'top', NOW - 2000);
    f.db.exec(`insert into climb_comments (id, climb_id, author_id, parent_id, body, created_at) values ('r1', 'c1', '${me.id}', '${top}', 'reply', ${NOW - 1000})`);
    const got = await page('c1', me.cookie);
    expect(got.items.map((k) => k.body)).toEqual(['top']);
    expect(got.total).toBe(1);
  });

  it('GET /api/climbs/:id has no comments key', async () => {
    const me = await player('Mat');
    put(me.id, 'hello', NOW - 1000);
    const res = await app.request(`${ORIGIN}/api/climbs/c1`, { headers: hdr(me.cookie) }, f.env);
    expect(res.status).toBe(200);
    expect(await res.text()).not.toMatch(/comment/i);
  });
});

describe('DELETE /api/climb-comments/:id', () => {
  it('own delete is 204, wipes the body, keeps the row, and drops it from list and total', async () => {
    const me = await player('Mat');
    const keep = put(me.id, 'stays', NOW - 2000);
    const id = put(me.id, 'secret words', NOW - 1000);
    expect((await del(id, me.cookie)).status).toBe(204);
    const row = rows().find((r) => r.id === id)!;
    expect(row.body).toBe('');
    expect(row.deleted_at).toEqual(expect.any(Number));
    const got = await page('c1', me.cookie);
    expect(got.items.map((k) => k.id)).toEqual([keep]);
    expect(got.total).toBe(1);
  });

  it('someone else\'s comment, a missing one, and a second delete are all 404', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    const id = put(other.id, 'theirs', NOW - 1000);
    expect((await del(id, me.cookie)).status).toBe(404);
    expect(rows()[0]!.body).toBe('theirs');
    expect((await del('missing', me.cookie)).status).toBe(404);
    expect((await del(id, other.cookie)).status).toBe(204);
    expect((await del(id, other.cookie)).status).toBe(404);
  });

  it('sends no-store', async () => {
    const me = await player('Mat');
    const id = put(me.id, 'x', NOW - 1000);
    expect((await del(id, me.cookie)).headers.get('cache-control')).toMatch(/no-store/);
  });
});

describe('the comment type', () => {
  it('parses what the route returns', async () => {
    const me = await player('Mat');
    const made: ClimbComment = ClimbCommentSchema.parse(await (await post('c1', { body: 'hi' }, me.cookie)).json());
    expect(made.at).toBeGreaterThan(0);
  });
});
