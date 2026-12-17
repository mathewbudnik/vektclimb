// S4: staff foot-rule presets. GET/POST /api/spray/walls/:id/foot-rules, DELETE /api/spray/foot-rules/:id.
import { beforeEach, describe, expect, it } from 'vitest';
import { SPRAY_FOOT_PRESETS_MAX, SPRAY_FOOT_PRESET_ROWS_MAX, SprayFootPresetsSchema } from '@vekt/shared';
import { app } from '../src/index';
import { addMemorial } from './sets-fixture';
import { ORIGIN, setterFixture, type SetterFixture } from './setter-fixture';
import { jpeg } from './spray-images';

let f: SetterFixture;
let ip = 0;
type P = { cookie: string; id: string; email: string };
const SLUR = 'you are a f a g g o t';
const uuid = () => crypto.randomUUID();

beforeEach(() => {
  f = setterFixture();
  addMemorial(f.db);
});

async function player(name: string): Promise<P> {
  const s = await f.signIn(name);
  expect((await f.call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, s.cookie)).status).toBe(200);
  return s;
}
const staff = async (name: string, gym = 'sst') => {
  const p = await player(name);
  f.addStaff(p.email, 'setter', gym);
  return p;
};
const mkWall = async (p: P, name: string, slug = 'sst', publishIt = true) => {
  const r = await f.call('POST', `/api/gyms/${slug}/spray-walls`, { name, angleDeg: 40 }, p.cookie);
  expect(r.status).toBe(201);
  const id = (await r.json()).id as string;
  if (publishIt) {
    const up = await app.request(
      `${ORIGIN}/api/spray/walls/${id}/photo`,
      { method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'image/jpeg', cookie: p.cookie, 'cf-connecting-ip': `10.9.2.${++ip % 250}` }, body: jpeg({ w: 2048, h: 1536 }) },
      f.env,
    );
    const photoId = ((await up.json()) as { id: string }).id;
    expect((await f.call('POST', `/api/spray/walls/${id}/publish`, { photoId }, p.cookie)).status).toBe(200);
  }
  return id;
};
const count = (where = '') => (f.db.prepare(`select count(*) n from spray_foot_presets ${where}`).get() as { n: number }).n;

type Sent = { status: number; pulled: number; json: () => Promise<Record<string, any>>; text: () => Promise<string> };
/** A request whose body is a stream that counts how often it is pulled (highWaterMark 0: nothing is read before the route asks). */
async function send(method: string, path: string, p: P | null, body?: object | string): Promise<Sent> {
  let pulled = 0;
  const bytes = body === undefined ? new Uint8Array() : new TextEncoder().encode(typeof body === 'string' ? body : JSON.stringify(body));
  let sent = false;
  const rs = new ReadableStream<Uint8Array>(
    {
      pull(ctl) {
        pulled += 1;
        if (sent) return ctl.close();
        sent = true;
        ctl.enqueue(bytes);
      },
    },
    { highWaterMark: 0 },
  );
  const headers: Record<string, string> = { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.3.${++ip % 250}` };
  if (p) headers.cookie = p.cookie;
  const res = await app.request(`${ORIGIN}${path}`, { method, headers, ...(body === undefined ? {} : { body: rs, duplex: 'half' }) } as RequestInit, f.env);
  return { status: res.status, pulled, json: async () => (await res.clone().json()) as Record<string, any>, text: async () => await res.clone().text() };
}
const add = (p: P | null, wall: string, label: unknown) => send('POST', `/api/spray/walls/${wall}/foot-rules`, p, { label });
const list = (p: P | null, wall: string) => f.call('GET', `/api/spray/walls/${wall}/foot-rules`, undefined, p?.cookie);
const remove = (p: P | null, id: string) => send('DELETE', `/api/spray/foot-rules/${id}`, p);

describe('adding', () => {
  it('lets staff add, trims, and refuses a live duplicate in any case', async () => {
    const S = await staff('Sam');
    const w = await mkWall(S, 'Spray A');
    const r = await add(S, w, ' Red feet ');
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ id: expect.any(String), label: 'Red feet' });
    const again = await add(S, w, 'red FEET');
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ error: 'name_taken' });
    expect(count()).toBe(1);
  });
  it('stores no player id, only the staff row (or none)', async () => {
    const S = await staff('Sam');
    const w = await mkWall(S, 'Spray A');
    await add(S, w, 'Red feet');
    const row = f.db.prepare('select * from spray_foot_presets').get() as Record<string, unknown>;
    expect(Object.keys(row).sort()).toEqual(['created_at', 'created_by_staff', 'gym_id', 'id', 'label', 'removed_at']);
    expect(row.gym_id).toBe('sst');
    expect(row.created_by_staff).toBe((f.db.prepare('select id from setter_staff').get() as { id: string }).id);
  });
  it('refuses a non-staff, other-gym staff and a suspended staff member before the body is read', async () => {
    const S = await staff('Sam');
    const Pl = await player('Pat');
    const M = await staff('Mia', 'memorial');
    const X = await staff('Xena');
    f.db.prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 86_400_000, X.id);
    const w = await mkWall(S, 'Spray A');
    for (const who of [Pl, M]) {
      const r = await add(who, w, 'Red feet');
      expect(r.status).toBe(403);
      expect(await r.json()).toEqual({ error: 'not_staff' });
      expect(r.pulled).toBe(0);
    }
    const s = await add(X, w, 'Red feet');
    expect(s.status).toBe(403);
    expect(await s.json()).toEqual({ error: 'suspended' });
    expect(s.pulled).toBe(0);
    expect((await add(null, w, 'x')).status).toBe(401);
    expect(count()).toBe(0);
  });
  it('refuses bad labels', async () => {
    const S = await staff('Sam');
    const w = await mkWall(S, 'Spray A');
    for (const label of ['', 'x'.repeat(31), '‮x', 5, null]) {
      const r = await add(S, w, label);
      expect(r.status, String(label)).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'invalid', reason: 'shape' });
    }
    const link = await add(S, w, 'see www.x');
    expect(link.status).toBe(400);
    expect(await link.json()).toMatchObject({ reason: 'link' });
    const slur = await add(S, w, SLUR);
    expect(slur.status).toBe(400);
    const text = await slur.text();
    expect(JSON.parse(text)).toMatchObject({ error: 'text_not_allowed' });
    expect(text).not.toContain('g g o t');
    expect((await send('POST', `/api/spray/walls/${w}/foot-rules`, S, '{nope')).status).toBe(400);
    expect((await send('POST', `/api/spray/walls/${w}/foot-rules`, S, 'x'.repeat(2048))).status).toBe(413);
    expect(count()).toBe(0);
  });
  it('stops at 8 live presets and at 50 rows ever', async () => {
    const S = await staff('Sam');
    const w = await mkWall(S, 'Spray A');
    for (let i = 0; i < SPRAY_FOOT_PRESETS_MAX; i++) expect((await add(S, w, `Rule ${i}`)).status).toBe(201);
    const ninth = await add(S, w, 'Rule nine');
    expect(ninth.status).toBe(409);
    expect(await ninth.json()).toMatchObject({ error: 'preset_limit' });
    f.db.prepare('delete from spray_foot_presets').run();
    for (let i = 0; i < SPRAY_FOOT_PRESET_ROWS_MAX - 8; i++) {
      f.db.prepare('insert into spray_foot_presets (id, gym_id, label, created_at, removed_at) values (?, ?, ?, 1, 2)').run(uuid(), 'sst', `Old ${i}`);
    }
    for (let i = 0; i < 8; i++) expect((await add(S, w, `New ${i}`)).status).toBe(201);
    f.db.prepare("update spray_foot_presets set removed_at = 3 where label = 'New 0'").run();
    const over = await add(S, w, 'One more');
    expect(over.status).toBe(429);
    expect(await over.json()).toMatchObject({ error: 'rate_limited', limit: 'presets' });
  });
  it('lets a removed label be added again', async () => {
    const S = await staff('Sam');
    const w = await mkWall(S, 'Spray A');
    const id = (await (await add(S, w, 'Red feet')).json()).id as string;
    expect((await remove(S, id)).status).toBe(204);
    expect((await add(S, w, 'Red feet')).status).toBe(201);
  });
  it('is one list for both walls of a gym and none across gyms', async () => {
    const S = await staff('Sam');
    const w = await mkWall(S, 'Spray A');
    const v = await mkWall(S, 'Spray B');
    await add(S, w, 'Red feet');
    expect((await add(S, v, 'red feet')).status).toBe(409);
    const M = await staff('Mia', 'memorial');
    const mw = await mkWall(M, 'Mem wall', 'memorial');
    expect((await add(M, mw, 'Red feet')).status).toBe(201);
    expect(count()).toBe(2);
  });
});

describe('reading', () => {
  it('shows presets to any player, canEdit to staff, the same list from both walls', async () => {
    const S = await staff('Sam');
    const Pl = await player('Pat');
    const w = await mkWall(S, 'Spray A');
    const v = await mkWall(S, 'Spray B');
    await add(S, w, 'Red feet');
    await add(S, w, 'Blue feet');
    const read = async (p: P | null, wall: string) => {
      const r = await list(p, wall);
      expect(r.status).toBe(200);
      expect(r.headers.get('cache-control')).toBe('private, no-store');
      return SprayFootPresetsSchema.parse(await r.json());
    };
    const forP = await read(Pl, w);
    expect(forP.canEdit).toBe(false);
    expect(forP.presets.map((x) => x.label)).toEqual(['Red feet', 'Blue feet']);
    expect((await read(S, v)).canEdit).toBe(true);
    expect((await read(Pl, v)).presets).toEqual(forP.presets);
    expect((await list(null, w)).status).toBe(401);
  });
  it('keeps the order added when two presets share a millisecond', async () => {
    const S = await staff('Sam');
    const w = await mkWall(S, 'Spray A');
    // Ids that sort against the order added, so a tie broken on id would flip them.
    const put = f.db.prepare('insert into spray_foot_presets (id, gym_id, label, created_at) values (?, ?, ?, 5)');
    put.run('ffffffff-0000-4000-8000-000000000000', 'sst', 'Red feet');
    put.run('00000000-0000-4000-8000-000000000000', 'sst', 'Blue feet');
    expect((await (await list(S, w)).json()).presets.map((x: { label: string }) => x.label)).toEqual(['Red feet', 'Blue feet']);
  });
  it('leaves removed presets out and 404s a draft, retired, unknown or long wall id', async () => {
    const S = await staff('Sam');
    const Pl = await player('Pat');
    const w = await mkWall(S, 'Spray A');
    const id = (await (await add(S, w, 'Red feet')).json()).id as string;
    await remove(S, id);
    expect((await (await list(Pl, w)).json()).presets).toEqual([]);
    const draft = await mkWall(S, 'Draft wall', 'sst', false);
    expect((await list(Pl, draft)).status).toBe(404);
    expect((await list(S, draft)).status).toBe(200);
    expect((await list(Pl, uuid())).status).toBe(404);
    expect((await list(Pl, 'x'.repeat(65))).status).toBe(404);
    f.db.prepare("update spray_walls set status = 'retired' where id = ?").run(w);
    expect((await list(Pl, w)).status).toBe(404);
  });
});

describe('removing', () => {
  it('soft-removes for staff, then 404s', async () => {
    const S = await staff('Sam');
    const w = await mkWall(S, 'Spray A');
    const id = (await (await add(S, w, 'Red feet')).json()).id as string;
    expect((await remove(S, id)).status).toBe(204);
    expect(count('where removed_at is not null')).toBe(1);
    expect((await remove(S, id)).status).toBe(404);
    expect((await remove(S, uuid())).status).toBe(404);
  });
  it('refuses a non-staff, other-gym staff and signed-out caller', async () => {
    const S = await staff('Sam');
    const Pl = await player('Pat');
    const M = await staff('Mia', 'memorial');
    const w = await mkWall(S, 'Spray A');
    const id = (await (await add(S, w, 'Red feet')).json()).id as string;
    for (const who of [Pl, M]) expect((await remove(who, id)).status).toBe(403);
    expect((await remove(null, id)).status).toBe(401);
    expect(count('where removed_at is not null')).toBe(0);
  });
  it('refuses a suspended staff member', async () => {
    const S = await staff('Sam');
    const w = await mkWall(S, 'Spray A');
    const id = (await (await add(S, w, 'Red feet')).json()).id as string;
    f.db.prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 86_400_000, S.id);
    const r = await remove(S, id);
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: 'suspended' });
  });
});

describe('statements', () => {
  it('stays inside the budget', async () => {
    const S = await staff('Sam');
    const w = await mkWall(S, 'Spray A');
    const real = f.env.DB;
    let n = 0;
    f.env.DB = { ...real, prepare: (sql: string) => (n++, real.prepare(sql)), batch: real.batch.bind(real) } as unknown as D1Database;
    const measure = async (run: () => Promise<unknown>) => {
      n = 0;
      await run();
      return n;
    };
    let id = '';
    const counts = {
      post: await measure(async () => (id = ((await (await add(S, w, 'Red feet')).json()) as { id: string }).id)),
      get: await measure(() => list(S, w)),
      del: await measure(() => remove(S, id)),
    };
    f.env.DB = real;
    console.info('foot-rule statements', JSON.stringify(counts));
    expect(counts.post).toBeLessThanOrEqual(8);
    expect(counts.get).toBeLessThanOrEqual(8);
    expect(counts.del).toBeLessThanOrEqual(8);
  });
});
