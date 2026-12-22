// S5: comments on a spray problem. GET and POST /api/spray/problems/:id/comments, PATCH and DELETE /api/spray/comments/:id, and reporting one.
import { beforeEach, describe, expect, it } from 'vitest';
import { SprayCommentSchema, SprayCommentsPageSchema } from '@vekt/shared';
import { trustReporter } from './sets-fixture';
import { DAY, beforeBatch, call, count, counted, db, rowsOf, seedActs, setup, uuid, world, type P, type World } from './spray-social-helpers';

let x: World;
beforeEach(async () => {
  setup();
  x = await world();
});

const list = (p: P | null, id: string, cursor?: string) => call('GET', `/api/spray/problems/${id}/comments${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, p);
const post = (p: P | null, id: string, body: unknown) => call('POST', `/api/spray/problems/${id}/comments`, p, body);
const say = (p: P | null, id: string, text: string, cid = uuid()) => post(p, id, { id: cid, body: text });
const edit = (p: P | null, id: string, body: unknown) => call('PATCH', `/api/spray/comments/${id}`, p, body);
const del = (p: P | null, id: string) => call('DELETE', `/api/spray/comments/${id}`, p);
const page = async (p: P, id: string, cursor?: string) => {
  const r = await list(p, id, cursor);
  expect(r.status).toBe(200);
  return SprayCommentsPageSchema.parse(await r.json());
};
/** Comments by throwaway authors, oldest first. */
const seedComments = (problem: string, n: number, o: { author?: string; start?: number; step?: number } = {}) => {
  const ids: string[] = [];
  const authors = [x.Q.id, x.R.id];
  for (let i = 0; i < n; i++) {
    const id = uuid();
    ids.push(id);
    db()
      .prepare('insert into spray_comments (id, problem_id, author_id, body, created_at) values (?, ?, ?, ?, ?)')
      .run(id, problem, o.author ?? authors[i % 2]!, `note ${i}`, (o.start ?? Date.now() - DAY) + i * (o.step ?? 1000));
  }
  return ids;
};

describe('POST', () => {
  it('201 with the comment, then the list and the social total carry it', async () => {
    const cid = uuid();
    const r = await say(x.Q, x.a, 'Heel hook saves it', cid);
    expect(r.status).toBe(201);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    const c = SprayCommentSchema.parse(await r.json());
    expect(c).toMatchObject({ id: cid, body: 'Heel hook saves it', author: { userId: x.Q.id, name: 'Quin' }, editedAt: null, own: true });
    const seen = await page(x.R, x.a);
    expect(seen.total).toBe(1);
    expect(seen.items).toMatchObject([{ id: cid, own: false, author: { userId: x.Q.id, name: 'Quin' } }]);
    const social = (await (await call('GET', `/api/spray/problems/${x.a}/social`, x.R)).json()) as { comments: number };
    expect(social.comments).toBe(1);
  });
  it('moves the problem’s activity forward, never back', async () => {
    const before = Date.now();
    await say(x.Q, x.a, 'hello');
    const at = (db().prepare('select activity_at from spray_problems where id = ?').get(x.a) as { activity_at: number }).activity_at;
    expect(at).toBeGreaterThanOrEqual(before);
    db().prepare('update spray_problems set activity_at = ? where id = ?').run(at + DAY, x.a);
    await say(x.Q, x.a, 'again');
    expect((db().prepare('select activity_at from spray_problems where id = ?').get(x.a) as { activity_at: number }).activity_at).toBe(at + DAY);
  });
  it('replay with the same body is 200 and the same comment; another body or another author is 409 duplicate_id', async () => {
    const cid = uuid();
    const first = SprayCommentSchema.parse(await (await say(x.Q, x.a, 'same', cid)).json());
    const acts = count('spray_acts');
    const again = await say(x.Q, x.a, 'same', cid);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(first);
    expect(count('spray_acts')).toBe(acts);
    expect(count('spray_comments')).toBe(1);
    for (const r of [await say(x.Q, x.a, 'different', cid), await say(x.R, x.a, 'same', cid), await say(x.Q, x.b, 'same', cid)]) {
      expect(r.status).toBe(409);
      expect(await r.json()).toMatchObject({ error: 'duplicate_id' });
    }
  });
  it('a bad body: 400 invalid with no row; a link says reason link; a slur is comment_not_allowed with no echo', async () => {
    for (const body of [null, {}, { id: 'x', body: 'hi' }, { id: uuid(), body: '' }, { id: uuid(), body: 'x'.repeat(501) }, { id: uuid(), body: 'hi', extra: 1 }]) {
      expect((await post(x.Q, x.a, body)).status).toBe(400);
    }
    const link = await say(x.Q, x.a, 'see https://example.com/beta');
    expect(link.status).toBe(400);
    expect(await link.json()).toMatchObject({ error: 'invalid', reason: 'link' });
    const slur = await say(x.Q, x.a, 'you are a f a g g o t');
    expect(slur.status).toBe(400);
    const text = await slur.text();
    expect(JSON.parse(text)).toEqual({ error: 'comment_not_allowed' });
    expect(text).not.toMatch(/g g o t/);
    expect(count('spray_comments')).toBe(0);
    expect(count('spray_acts')).toBe(0);
  });
  it('refuses controls, line separators, implicit bidi marks, mark runs and punctuation-only text, on create and on edit', async () => {
    const [ok] = seedComments(x.a, 1, { author: x.Q.id });
    const bad = ['a\u0000b', 'a\u0007b', 'a\u2028b', 'a\u2029b', 'a\u200eb', 'a\u200fb', 'a\u061cb', 'a\u202eb', 'ab\u0301\u0302\u0303\u0304c', '...', '!!! ???', '\u200b\u200c'];
    for (const body of bad) {
      expect((await post(x.Q, x.a, { id: uuid(), body })).status, JSON.stringify(body)).toBe(400);
      expect((await edit(x.Q, ok!, { body })).status, JSON.stringify(body)).toBe(400);
    }
    expect(count('spray_comments')).toBe(1);
    // Newlines, joiners and emoji stay allowed.
    for (const body of ['line one\nline two', 'a\u200db', 'fam 👨‍👩‍👧', 'می\u200cخواهم']) expect((await say(x.Q, x.a, body)).status, JSON.stringify(body)).toBe(201);
  });
  it('an uppercase UUID id is stored lowercase, so the list, its cursor and the edit all find it', async () => {
    const id = uuid().toUpperCase();
    expect((await say(x.Q, x.a, 'first', id)).status).toBe(201);
    expect(rowsOf('select id from spray_comments')).toEqual([{ id: id.toLowerCase() }]);
    seedComments(x.a, 24, { start: Date.now() + 1000 });
    const p1 = await page(x.Q, x.a);
    expect(p1.nextCursor).not.toBeNull();
    const p2 = await page(x.Q, x.a, p1.nextCursor!);
    expect(p2.items.map((c) => c.id)).toContain(id.toLowerCase());
    expect((await edit(x.Q, id.toLowerCase(), { body: 'changed' })).status).toBe(200);
  });
  it('a suspended player is 403, a signed-out caller 401', async () => {
    expect((await say(x.X, x.a, 'hi')).status).toBe(403);
    expect((await say(null, x.a, 'hi')).status).toBe(401);
    expect(count('spray_comments')).toBe(0);
  });
  it('the 21st comment in an hour is 429', async () => {
    seedActs(x.Q.id, 'comment', 20);
    const r = await say(x.Q, x.a, 'one more');
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: 'rate_limited', limit: 'comment' });
    expect(count('spray_comments')).toBe(0);
  });
  it('hidden problem: 409 problem_hidden for the setter, 404 for Q; a draft is 404 for Q and 409 for the setter', async () => {
    const r = await say(x.P, x.hp, 'hi');
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'problem_hidden' });
    expect((await say(x.Q, x.hp, 'hi')).status).toBe(404);
    expect((await say(x.P, x.dr, 'hi')).status).toBe(409);
    expect((await say(x.Q, x.dr, 'hi')).status).toBe(404);
    expect((await say(x.P, x.mh, 'hi')).status).toBe(409);
    expect(count('spray_comments')).toBe(0);
  });
  it('race: a hide lands after the reads, so nothing is written', async () => {
    beforeBatch(() => void db().prepare('update spray_problems set hidden_at = 1 where id = ?').run(x.a));
    expect((await say(x.Q, x.a, 'hi')).status).toBe(404);
    expect([count('spray_comments'), count('spray_acts')]).toEqual([0, 0]);
  });
});

describe('GET', () => {
  it('newest first in keyset pages of 20 with no repeats over 45, and a total', async () => {
    seedComments(x.a, 45);
    const seen: string[] = [];
    const sizes: number[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < 5; i++) {
      const p = await page(x.P, x.a, cursor);
      expect(p.total).toBe(45);
      sizes.push(p.items.length);
      seen.push(...p.items.map((c) => c.id));
      if (!p.nextCursor) break;
      cursor = p.nextCursor;
    }
    expect(sizes).toEqual([20, 20, 5]);
    expect(new Set(seen).size).toBe(45);
  });
  it('a forged cursor is 400', async () => {
    for (const cursor of ['x', '1:', 'a:b', '9'.repeat(20) + ':id']) expect((await list(x.P, x.a, cursor)).status, cursor).toBe(400);
  });
  it('blocks either way, held (author still sees theirs), the viewer’s own reports, gone and deleted authors', async () => {
    const [q1, r1] = seedComments(x.a, 2);
    const [q2] = seedComments(x.a, 1, { author: x.Q.id, start: Date.now() });
    seedComments(x.a, 1, { author: x.Z.id, start: Date.now() });
    db().prepare("insert into moderation_holds (target_type, target_id, held_at) values ('spray_comment', ?, 1)").run(q2!);
    const ids = async (p: P) => (await page(p, x.a)).items.map((c) => c.id);
    expect((await ids(x.S)).sort()).toEqual([q1, r1].sort());
    expect((await ids(x.Q)).sort()).toEqual([q1, q2, r1].sort());
    db().prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(x.S.id, x.R.id);
    expect(await ids(x.S)).toEqual([q1]);
    db().prepare("insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values (?, ?, 'spray_comment', ?, 'spam', 1)").run(uuid(), x.S.id, q1!);
    expect(await ids(x.S)).toEqual([]);
    expect((await page(x.S, x.a)).total).toBe(0);
  });
  it('a hidden name carries no user id, except on the viewer’s own comment', async () => {
    const [t] = seedComments(x.a, 1, { author: x.T.id });
    const find = async (p: P) => (await page(p, x.a)).items.find((c) => c.id === t)!;
    expect((await find(x.R)).author).toEqual({ userId: null, name: expect.any(String) });
    expect((await find(x.Q)).author.userId).toBeNull(); // crewmate of P, not of T
    expect((await find(x.T)).author).toMatchObject({ userId: x.T.id, name: 'Tess' });
    expect((await find(x.R)).author.name).not.toBe('Tess');
  });
  it('hidden problem: P and S read, Q gets 404; a deleted comment is gone from the list and the total', async () => {
    seedComments(x.hp, 1);
    expect((await page(x.P, x.hp)).total).toBe(1);
    expect((await page(x.S, x.hp)).total).toBe(1);
    expect((await list(x.Q, x.hp)).status).toBe(404);
    const [id] = seedComments(x.a, 1, { author: x.Q.id });
    expect((await del(x.Q, id!)).status).toBe(204);
    expect((await page(x.R, x.a)).total).toBe(0);
  });
  it('carries no email and no staff id', async () => {
    await say(x.Q, x.a, 'hi');
    const text = await (await list(x.R, x.a)).text();
    expect(text).not.toMatch(/@/);
  });
});

describe('PATCH and DELETE', () => {
  it('edit own sets editedAt and the list shows it', async () => {
    const cid = uuid();
    await say(x.Q, x.a, 'first', cid);
    const r = await edit(x.Q, cid, { body: 'second' });
    expect(r.status).toBe(200);
    const c = SprayCommentSchema.parse(await r.json());
    expect(c).toMatchObject({ id: cid, body: 'second', own: true });
    expect(c.editedAt).toBeGreaterThan(0);
    expect((await page(x.R, x.a)).items[0]).toMatchObject({ body: 'second', editedAt: c.editedAt });
    expect(count('spray_acts', "where kind = 'comment_edit'")).toBe(1);
  });
  it('someone else’s, a deleted one and an unknown id are all 404; bad bodies are 400; suspended is 403', async () => {
    const cid = uuid();
    await say(x.Q, x.a, 'mine', cid);
    expect((await edit(x.R, cid, { body: 'x' })).status).toBe(404);
    expect((await edit(x.Q, uuid(), { body: 'x' })).status).toBe(404);
    expect((await edit(x.Q, 'a/b', { body: 'x' })).status).toBe(404);
    for (const body of [{}, { body: '' }, { body: 'y'.repeat(501) }, { body: 'x', id: cid }]) expect((await edit(x.Q, cid, body)).status).toBe(400);
    expect(((await (await edit(x.Q, cid, { body: 'see http://a.com' })).json()) as { reason: string }).reason).toBe('link');
    expect((await edit(x.Q, cid, { body: 'a f a g g o t here' })).status).toBe(400);
    db().prepare('update players set suspended_until = ? where id = ?').run(Date.now() + DAY, x.Q.id);
    expect((await edit(x.Q, cid, { body: 'x' })).status).toBe(403);
    db().prepare('update players set suspended_until = null where id = ?').run(x.Q.id);
    expect((await del(x.Q, cid)).status).toBe(204);
    expect((await edit(x.Q, cid, { body: 'x' })).status).toBe(404);
    expect(rowsOf('select body from spray_comments')).toEqual([{ body: '' }]);
  });
  it('delete own: 204, body wiped, row kept for the count; twice is 204; someone else’s is 404; suspended may delete', async () => {
    const cid = uuid();
    await say(x.Q, x.a, 'to go', cid);
    expect((await del(x.R, cid)).status).toBe(404);
    db().prepare('update players set suspended_until = ? where id = ?').run(Date.now() + DAY, x.Q.id);
    expect((await del(x.Q, cid)).status).toBe(204);
    expect((await del(x.Q, cid)).status).toBe(204);
    expect(db().prepare('select body, deleted_at is not null as gone from spray_comments where id = ?').get(cid)).toEqual({ body: '', gone: 1 });
    expect(count('spray_comments')).toBe(1);
    expect((await del(x.Q, uuid())).status).toBe(404);
    expect((await del(null, cid)).status).toBe(401);
  });
  it('the 31st edit or delete in an hour is 429', async () => {
    const cid = uuid();
    await say(x.Q, x.a, 'busy', cid);
    seedActs(x.Q.id, 'comment_edit', 30);
    const r = await edit(x.Q, cid, { body: 'more' });
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: 'rate_limited', limit: 'comment_edit' });
    expect((await del(x.Q, cid)).status).toBe(429);
    expect(rowsOf('select body from spray_comments')).toEqual([{ body: 'busy' }]);
  });
  it('editing a comment on a hidden problem is refused; deleting your own still works', async () => {
    const [id] = seedComments(x.hp, 1, { author: x.Q.id });
    expect([404, 409]).toContain((await edit(x.Q, id!, { body: 'x' })).status);
    expect((await del(x.Q, id!)).status).toBe(204);
  });
});

describe('reports', () => {
  const report = (p: P, id: string) => call('POST', '/api/reports', p, { targetType: 'spray_comment', targetId: id, reason: 'harassment' });
  it('reports a comment, three hold it, the author can’t report their own, an unseen comment is 404', async () => {
    const [id] = seedComments(x.a, 1, { author: x.Q.id });
    expect((await report(x.Q, id!)).status).toBe(400);
    expect((await report(x.R, id!)).status).toBe(200);
    expect((await report(x.R, uuid())).status).toBe(404);
    const [other] = seedComments(x.a, 1, { author: x.R.id });
    for (const who of [x.T, x.S, x.P]) trustReporter(db(), who.id);
    expect((await report(x.T, other!)).status).toBe(200);
    expect((await report(x.S, other!)).status).toBe(200);
    expect((await report(x.P, other!)).status).toBe(200);
    expect(count('moderation_holds', "where target_type = 'spray_comment' and resolved_at is null")).toBe(1);
    // A comment on a hidden problem is out of reach of anyone who can't read the problem.
    const [onHidden] = seedComments(x.hp, 1);
    expect((await report(x.Q, onHidden!)).status).toBe(404);
  });
  it('gym staff can report a comment on a hidden problem at their gym, a staffer of another gym cannot', async () => {
    const [onHidden] = seedComments(x.hp, 1);
    expect((await report(x.M, onHidden!)).status).toBe(404);
    expect((await report(x.S, onHidden!)).status).toBe(200);
  });
  it('mine lists it', async () => {
    const [id] = seedComments(x.a, 1, { author: x.Q.id });
    await report(x.R, id!);
    const mine = (await (await call('GET', '/api/reports/mine', x.R)).json()) as { items: { targetType: string }[] };
    expect(mine.items).toEqual([{ targetType: 'spray_comment', targetId: id }]);
  });
});

describe('statements', () => {
  it('stay inside the pinned budget', async () => {
    seedComments(x.a, 30);
    const cid = uuid();
    const got = {
      list: (await counted(() => list(x.R, x.a))).n,
      post: (await counted(() => say(x.Q, x.a, 'hi', cid))).n,
      replay: (await counted(() => say(x.Q, x.a, 'hi', cid))).n,
      edit: (await counted(() => edit(x.Q, cid, { body: 'changed' }))).n,
      del: (await counted(() => del(x.Q, cid))).n,
    };
    expect(Object.values(got).every((n) => n <= 30)).toBe(true);
    expect(got).toEqual(PINNED);
  });
});
// Measured: statements prepared in one request, auth and staff lookups included.
const PINNED = { list: 13, post: 15, replay: 5, edit: 14, del: 6 };
