// K21: PUT / DELETE /api/gyms/:slug/follow.
import { beforeEach, describe, expect, it } from 'vitest';
import { addMemorial } from './sets-fixture';
import { setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
type P = { cookie: string; id: string };

beforeEach(() => {
  f = setterFixture();
  addMemorial(f.db);
});

async function player(name: string): Promise<P> {
  const s = await f.signIn(name);
  expect((await f.call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, s.cookie)).status).toBe(200);
  return s;
}
const put = (p: P | null, slug = 'memorial') => f.call('PUT', `/api/gyms/${slug}/follow`, undefined, p?.cookie);
const del = (p: P | null, slug = 'memorial') => f.call('DELETE', `/api/gyms/${slug}/follow`, undefined, p?.cookie);
const rows = (id: string) => f.db.prepare('select gym_slug from gym_follows where user_id = ? order by gym_slug').all(id) as { gym_slug: string }[];

describe('follow routes', () => {
  it('signed out is 401', async () => {
    expect((await put(null)).status).toBe(401);
    expect((await del(null)).status).toBe(401);
  });

  it('an unknown gym is 404', async () => {
    const p = await player('Mat');
    expect((await put(p, 'nowhere')).status).toBe(404);
    expect((await del(p, 'nowhere')).status).toBe(404);
  });

  it('PUT twice leaves one row and answers 200 both times', async () => {
    const p = await player('Mat');
    for (let n = 0; n < 2; n++) {
      const r = await put(p);
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ following: true });
    }
    expect(rows(p.id)).toEqual([{ gym_slug: 'memorial' }]);
  });

  it('DELETE removes the row, and is 200 when there was none', async () => {
    const p = await player('Mat');
    await put(p);
    const r = await del(p);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ following: false });
    expect(rows(p.id)).toEqual([]);
    expect((await del(p)).status).toBe(200);
  });

  it('the 21st follow is 409 too_many, but re-following one already followed at the cap is 200', async () => {
    const p = await player('Mat');
    const ins = f.db.prepare('insert into gym_follows (user_id, gym_slug, created_at) values (?, ?, 1)');
    for (let n = 0; n < 19; n++) ins.run(p.id, `made-up-${n}`);
    ins.run(p.id, 'sst');
    const r = await put(p);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: 'too_many' });
    expect(rows(p.id)).toHaveLength(20);
    expect((await put(p, 'sst')).status).toBe(200);
  });

  it('every response is private, no-store', async () => {
    const p = await player('Mat');
    for (const r of [await put(null), await put(p, 'nowhere'), await put(p), await del(p)]) expect(r.headers.get('cache-control')).toBe('private, no-store');
  });
});
