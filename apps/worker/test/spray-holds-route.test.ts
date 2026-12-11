// S2: GET/PUT /api/spray/photos/:id/holds. Helpers follow spray-route.test.ts (S1); they are copied rather than imported because
// importing a test file would register its tests here too.
import { beforeEach, describe, expect, it } from 'vitest';
import { SPRAY_HOLDS_MAX_BYTES, SprayHoldSetSchema, ringAt, type Pt } from '@vekt/shared';
import { app } from '../src/index';
import { SPRAY_HOLD_SAVES_PER_HOUR } from '../src/spray/holds';
import { addMemorial } from './sets-fixture';
import { ORIGIN, owner, setterFixture, type SetterFixture } from './setter-fixture';
import { jpeg } from './spray-images';

let f: SetterFixture;
let ip = 0;
type P = { cookie: string; id: string; email: string };
type Hold = { id: string; points: Pt[] };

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
const ownerPlayer = async () => {
  const o = await owner(f);
  expect((await f.call('POST', '/api/me/profile', { displayName: 'Owner', birthYear: 1985 }, o.cookie)).status).toBe(200);
  return o;
};

const photoUp = async (p: P, wallId: string, w = 2048, h = 1536) => {
  const res = await app.request(
    `${ORIGIN}/api/spray/walls/${wallId}/photo`,
    { method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'image/jpeg', cookie: p.cookie, 'cf-connecting-ip': `10.9.5.${++ip % 250}` }, body: jpeg({ w, h }) },
    f.env,
  );
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
};
const mkWall = async (p: P, name: string, slug = 'sst') => {
  const r = await f.call('POST', `/api/gyms/${slug}/spray-walls`, { name, angleDeg: 40 }, p.cookie);
  expect(r.status).toBe(201);
  return (await r.json()).id as string;
};
const publish = async (p: P, wallId: string, photoId: string) => expect((await f.call('POST', `/api/spray/walls/${wallId}/publish`, { photoId }, p.cookie)).status).toBe(200);
const retire = async (p: P, wallId: string) => expect((await f.call('POST', `/api/spray/walls/${wallId}/retire`, undefined, p.cookie)).status).toBe(204);

const holdsGet = (p: P | null, photoId: string, env = f.env) =>
  app.request(`${ORIGIN}/api/spray/photos/${photoId}/holds`, { headers: { 'cf-connecting-ip': `10.9.6.${++ip % 250}`, ...(p ? { cookie: p.cookie } : {}) } }, env);
const photoGet = (p: P | null, photoId: string) =>
  app.request(`${ORIGIN}/api/spray/photos/${photoId}`, { headers: { 'cf-connecting-ip': `10.9.7.${++ip % 250}`, ...(p ? { cookie: p.cookie } : {}) } }, f.env);

type Put = { res: Response; pulled: () => number; cancelled: () => boolean };
/** PUT a body as a stream that counts how often it is pulled (highWaterMark 0: nothing is read before the route asks). */
function putStream(p: P | null, photoId: string, body: Uint8Array | string | number, o: { length?: number | null } = {}): Put {
  let pulled = 0;
  let cancelled = false;
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
  const total = typeof bytes === 'number' ? bytes : bytes.length;
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(ctl) {
        pulled += 1;
        if (sent >= total) return ctl.close();
        const n = Math.min(64 * 1024, total - sent);
        ctl.enqueue(typeof bytes === 'number' ? new Uint8Array(n).fill(32) : bytes.subarray(sent, sent + n));
        sent += n;
      },
      cancel() {
        cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  const headers: Record<string, string> = { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.8.${++ip % 250}` };
  if (o.length != null) headers['content-length'] = String(o.length);
  if (p) headers.cookie = p.cookie;
  const res = app.request(`${ORIGIN}/api/spray/photos/${photoId}/holds`, { method: 'PUT', headers, body: stream, duplex: 'half' } as RequestInit, f.env);
  return { res: res as unknown as Response, pulled: () => pulled, cancelled: () => cancelled };
}
const putHolds = async (p: P | null, photoId: string, body: Uint8Array | string | number | { baseVersion: number; holds: unknown[] }, o: { length?: number | null } = {}) => {
  const raw = typeof body === 'object' && !(body instanceof Uint8Array) ? JSON.stringify(body) : body;
  const u = putStream(p, photoId, raw as Uint8Array | string | number, o);
  const res = await u.res;
  return { res, status: res.status, pulled: u.pulled(), cancelled: u.cancelled(), json: async () => (await res.clone().json()) as Record<string, unknown> };
};

const PHOTO = { width: 2048, height: 1536 };
/** `n` round holds on a grid, ids fresh unless given. */
const rings = (n: number, ids?: string[], radius = 20): Hold[] =>
  Array.from({ length: n }, (_, i) => ({
    id: ids?.[i] ?? crypto.randomUUID(),
    points: ringAt([(40 + (i % 25) * 75) / PHOTO.width, (40 + Math.floor(i / 25) * 75) / PHOTO.height], radius, PHOTO),
  }));
const save = (baseVersion: number, holds: Hold[]) => ({ baseVersion, holds });
const count = (table: string, where = '') => (f.db.prepare(`select count(*) n from ${table} ${where}`).get() as { n: number }).n;
const version = (photoId: string) => (f.db.prepare('select holds_version v from spray_wall_photos where id = ?').get(photoId) as { v: number }).v;
const live = (photoId: string) => (f.db.prepare('select id from spray_holds where photo_id = ? and removed_at is null order by id').all(photoId) as { id: string }[]).map((r) => r.id);

type World = { w: string; p1: string; p2: string; d: string; S: P; P: P; M: P; O: P };
/** w: a published SST wall, p1 (version 1) then p2 (version 2, current) published, d a draft photo. */
async function world(): Promise<World> {
  const S = await staff('Sam');
  const P = await player('Pat');
  const M = await staff('Mia', 'memorial');
  const O = await ownerPlayer();
  const w = await mkWall(S, 'Spray A');
  const p1 = await photoUp(S, w);
  await publish(S, w, p1);
  const p2 = await photoUp(S, w);
  await publish(S, w, p2);
  const d = await photoUp(S, w);
  return { w, p1, p2, d, S, P, M, O };
}
const nothingWritten = (photoId: string, versionBefore = 0) => {
  expect(count('spray_holds')).toBe(0);
  expect(count('spray_hold_saves')).toBe(0);
  expect(version(photoId)).toBe(versionBefore);
};

describe('a plain flow', () => {
  it('staff save 50 holds and a climber reads the same 50', async () => {
    const x = await world();
    const holds = rings(50);
    const r = await putHolds(x.S, x.p2, save(0, holds));
    expect(r.status).toBe(200);
    expect(r.res.headers.get('cache-control')).toBe('private, no-store');
    const saved = SprayHoldSetSchema.parse(await r.json());
    expect(saved).toMatchObject({ photoId: x.p2, ...PHOTO, version: 1, editable: true });
    expect(saved.holds).toEqual(holds);

    const g = await holdsGet(x.P, x.p2);
    expect(g.status).toBe(200);
    expect(g.headers.get('cache-control')).toBe('private, no-store');
    expect(g.headers.get('vary')).toContain('Cookie');
    const read = SprayHoldSetSchema.parse(await g.json());
    expect(read).toMatchObject({ photoId: x.p2, ...PHOTO, version: 1, editable: false });
    const byId = (a: Hold, b: Hold) => a.id.localeCompare(b.id);
    expect([...read.holds].sort(byId)).toEqual([...holds].sort(byId)); // one save: equal created_at, so the read orders by id
    expect(Object.keys(read).sort()).toEqual(['editable', 'height', 'holds', 'photoId', 'version', 'width']);
  });
});

describe('hostile bodies', () => {
  let x: World;
  beforeEach(async () => {
    x = await world();
  });
  const id = () => crypto.randomUUID();
  const sq = (a: number, b: number, c: number, d: number) => [[a, b], [c, b], [c, d], [a, d]];
  const one = (points: unknown, hid: unknown = id()) => `{"baseVersion":0,"holds":[{"id":${JSON.stringify(hid)},"points":${typeof points === 'string' ? points : JSON.stringify(points)}}]}`;
  const bad = async (body: string, reason: string, index?: number) => {
    const r = await putHolds(x.S, x.p2, body);
    expect(r.status).toBe(400);
    const j = await r.json();
    expect(j).toMatchObject({ error: 'invalid', reason });
    if (index !== undefined) expect(j.index).toBe(index);
    nothingWritten(x.p2);
  };

  it('refuses numbers that are not finite numbers', async () => {
    await bad(one('[[1e999,0.5],[0.2,0.2],[0.3,0.1]]'), 'shape');
    await bad(one('[[NaN,0.5],[0.2,0.2],[0.3,0.1]]'), 'shape');
    await bad(one('[[null,0.5],[0.2,0.2],[0.3,0.1]]'), 'shape');
    await bad(one('[["0.5",0.5],[0.2,0.2],[0.3,0.1]]'), 'shape');
  });
  it('checks the range after rounding and takes 0 and 1', async () => {
    await bad(one(sq(-0.0001, 0.1, 0.05, 0.2)), 'range', 0);
    await bad(one(sq(0.9, 0.1, 1.0001, 0.2)), 'range', 0);
    const r = await putHolds(x.S, x.p2, one(sq(0, 0.1, 0.05, 0.2)));
    expect(r.status).toBe(200);
    const r2 = await putHolds(x.S, x.p2, `{"baseVersion":1,"holds":[{"id":"${id()}","points":${JSON.stringify(sq(0.95, 0.1, 1, 0.2))}}]}`);
    expect(r2.status).toBe(200);
  });
  it('refuses extra keys, bad point counts, 601 holds, repeated ids, a non-uuid id', async () => {
    await bad(`{"baseVersion":0,"holds":[{"id":"${id()}","role":"start","points":${JSON.stringify(sq(0.1, 0.1, 0.2, 0.2))}}]}`, 'shape');
    await bad(`{"baseVersion":0,"extra":1,"holds":[]}`, 'shape');
    await bad(one([[0.1, 0.1], [0.2, 0.2]]), 'shape');
    await bad(one(ringAt([0.5, 0.5], 30, PHOTO, 17)), 'shape');
    await bad(JSON.stringify(save(0, rings(601, undefined, 8))), 'too_many');
    const a = id();
    await bad(JSON.stringify(save(0, [...rings(1, [a]), { ...rings(1)[0]!, id: id() }, ...rings(1, [a])])), 'duplicate_id', 2);
    await bad(one(sq(0.1, 0.1, 0.2, 0.2), 'not-a-uuid'), 'shape');
  });
  it('refuses repeated points, also after rounding', async () => {
    await bad(one([[0.1, 0.1], [0.1, 0.1], [0.2, 0.2], [0.1, 0.3]]), 'repeat', 0);
    await bad(one([[0.1, 0.1], [0.10001, 0.1], [0.2, 0.2], [0.1, 0.3]]), 'repeat', 0);
  });
  it('refuses flat, tiny, huge and crossing outlines', async () => {
    await bad(one([[0.1, 0.1], [0.2, 0.1], [0.3, 0.1]]), 'small');
    await bad(one(sq(0.1, 0.1, 0.1 + 4 / 2048, 0.1 + 4 / 1536)), 'small');
    await bad(one(sq(0.1, 0.1, 0.5, 0.5)), 'large');
    await bad(one([[0.1, 0.1], [0.3, 0.3], [0.3, 0.1], [0.1, 0.4]]), 'crosses');
    await bad(one([[0.1, 0.1], [0.3, 0.1], [0.3, 0.3], [0.2, 0.1], [0.2, 0.4], [0.1, 0.3]]), 'crosses');
  });
  it('judges area in pixels of this photo', async () => {
    const flat = await mkWall(x.S, 'Spray flat');
    const fp = await photoUp(x.S, flat, 2048, 320);
    await publish(x.S, flat, fp);
    const box = sq(0.1, 0.1, 0.102, 0.12); // 0.002 wide, 0.02 tall: 4 x 6.4 px
    const r = await putHolds(x.S, fp, one(box));
    expect(r.status).toBe(400);
    expect((await r.json()).reason).toBe('small');
    const ok = await putHolds(x.S, x.p2, one(box)); // 2048 x 1536: 4 x 30.7 px
    expect(ok.status).toBe(200);
  });
  it('stops a 400 KiB body without a Content-Length at the cap', async () => {
    const r = await putHolds(x.S, x.p2, 400 * 1024);
    expect(r.status).toBe(413);
    expect((await r.json()).error).toBe('too_large');
    expect(r.cancelled).toBe(true);
    nothingWritten(x.p2);
  });
  it('refuses a declared oversized body before reading it', async () => {
    const r = await putHolds(x.S, x.p2, 10, { length: SPRAY_HOLDS_MAX_BYTES + 1 });
    expect(r.status).toBe(413);
    expect(r.pulled).toBe(0);
  });
  it('refuses invalid UTF-8, not-JSON and an empty body', async () => {
    const u = await putHolds(x.S, x.p2, Uint8Array.from([0x7b, 0xff, 0xfe, 0x7d]));
    expect(u.status).toBe(400);
    expect(await u.json()).toMatchObject({ error: 'invalid', reason: 'shape' });
    const j = await putHolds(x.S, x.p2, 'baseVersion=0');
    expect(j.status).toBe(400);
    expect((await j.json()).error).toBe('invalid');
    const e = await putHolds(x.S, x.p2, new Uint8Array(0));
    expect(e.status).toBe(400);
    expect((await e.json()).error).toBe('empty');
    nothingWritten(x.p2);
  });
  it('takes the worst case, 600 holds of 16 points, under the byte cap', async () => {
    const holds = Array.from({ length: 600 }, (_, i) => ({
      id: id(),
      points: ringAt([(24 + (i % 40) * 50) / PHOTO.width, (24 + Math.floor(i / 40) * 90) / PHOTO.height], 12, PHOTO, 16),
    }));
    const text = JSON.stringify(save(0, holds));
    expect(text.length).toBeLessThan(SPRAY_HOLDS_MAX_BYTES);
    const t0 = performance.now();
    const r = await putHolds(x.S, x.p2, text);
    console.log(`worst-case save (600 x 16, ${text.length} bytes) through the route: ${(performance.now() - t0).toFixed(0)} ms`);
    expect(r.status).toBe(200);
    expect(count('spray_holds')).toBe(600);
  });
});

describe('who may write and read', () => {
  let x: World;
  beforeEach(async () => {
    x = await world();
  });

  it('answers non-staff and other-gym staff 403 without pulling the stream', async () => {
    const a = await putHolds(x.P, x.p2, save(0, rings(3)));
    const b = await putHolds(x.M, x.p2, save(0, rings(3)));
    const c = await putHolds(x.P, x.p2, 'garbage');
    for (const r of [a, b, c]) {
      expect(r.status).toBe(403);
      expect(r.pulled).toBe(0);
    }
    const [ta, tb, tc] = [await a.res.text(), await b.res.text(), await c.res.text()];
    expect(ta).toBe(tc);
    expect(tb).toBe(tc);
    nothingWritten(x.p2);
  });
  it('lets an owner with no staff row save, logged with no staff id', async () => {
    const r = await putHolds(x.O, x.p2, save(0, rings(2)));
    expect(r.status).toBe(200);
    expect(f.db.prepare('select created_by_staff c from spray_hold_saves').get()).toEqual({ c: null });
    expect(count('setter_staff')).toBe(2);
  });
  it('logs a staff save with the staff row id', async () => {
    expect((await putHolds(x.S, x.p2, save(0, rings(2)))).status).toBe(200);
    const row = f.db.prepare('select created_by_staff c, hold_count n, version v, gym_id g from spray_hold_saves').get() as { c: string; n: number; v: number; g: string };
    expect(row).toMatchObject({ n: 2, v: 1, g: 'sst' });
    expect(f.db.prepare('select email e from setter_staff where id = ?').get(row.c)).toEqual({ e: x.S.email.toLowerCase() });
  });
  it('refuses a suspended staff member and a removed staff row, stream never pulled', async () => {
    f.db.prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 86_400_000, x.S.id);
    const s = await putHolds(x.S, x.p2, save(0, rings(2)));
    expect(s.status).toBe(403);
    expect((await s.json()).error).toBe('suspended');
    expect(s.pulled).toBe(0);
    f.db.prepare('update players set suspended_until = null where id = ?').run(x.S.id);
    f.db.prepare('update setter_staff set removed_at = 1 where email = ?').run(x.S.email.toLowerCase());
    const r = await putHolds(x.S, x.p2, save(0, rings(2)));
    expect(r.status).toBe(403);
    expect(r.pulled).toBe(0);
    nothingWritten(x.p2);
  });
  it('sends no-store on the 401 and 403 from the sign-in checks, PUT with Vary: Cookie', async () => {
    const raw = await f.signIn('Raw2');
    f.db.prepare('update players set suspended_until = ? where id = ?').run(Date.now() + 86_400_000, x.S.id);
    const cases = [
      await holdsGet(null, x.p2),
      await holdsGet(raw, x.p2),
      (await putHolds(null, x.p2, save(0, []))).res,
      (await putHolds(raw, x.p2, save(0, []))).res,
      (await putHolds(x.S, x.p2, save(0, rings(2)))).res, // suspended
    ];
    expect(cases.map((r) => r.status)).toEqual([401, 403, 401, 403, 403]);
    for (const r of cases) expect(r.headers.get('cache-control')).toBe('private, no-store');
    for (const r of cases.slice(2)) expect(r.headers.get('vary')).toContain('Cookie');
  });
  it('answers signed out 401 and an unfinished profile 403 on both routes', async () => {
    expect((await holdsGet(null, x.p2)).status).toBe(401);
    expect((await putHolds(null, x.p2, save(0, []))).status).toBe(401);
    const raw = await f.signIn('Raw');
    const g = await holdsGet(raw, x.p2);
    expect(g.status).toBe(403);
    expect(((await g.json()) as { error: string }).error).toBe('profile_incomplete');
    expect((await putHolds(raw, x.p2, save(0, []))).status).toBe(403);
  });
  it('reads: any player gets published photos, editable only for staff on the current one', async () => {
    const get = async (who: P, id: string) => SprayHoldSetSchema.parse(await (await holdsGet(who, id)).json());
    expect((await get(x.P, x.p2)).editable).toBe(false);
    expect((await get(x.P, x.p1)).editable).toBe(false);
    expect((await get(x.S, x.p2)).editable).toBe(true);
    expect((await get(x.S, x.p1)).editable).toBe(false);
    expect((await get(x.M, x.p2)).editable).toBe(false);
    expect((await get(x.O, x.p2)).editable).toBe(true);
  });
  it('answers a draft photo 404 for everyone, byte-equal to an unknown id', async () => {
    const unknown = await (await holdsGet(x.P, crypto.randomUUID())).text();
    for (const who of [x.P, x.S, x.O]) {
      const r = await holdsGet(who, x.d);
      expect(r.status).toBe(404);
      expect(await r.text()).toBe(unknown);
    }
  });
  it('answers 404 exactly when the photo route does (except staff on a draft photo)', async () => {
    const w2 = await mkWall(x.S, 'Spray B');
    const draftOnly = await photoUp(x.S, w2); // wall still a draft
    const long = 'a'.repeat(65);
    const ids = [x.p1, x.p2, x.d, draftOnly, crypto.randomUUID(), long, 'a%2Fb'];
    const check = async (retired: boolean) => {
      for (const who of [x.P, x.S, x.M, x.O]) {
        for (const id of ids) {
          const h = (await holdsGet(who, id)).status;
          const ph = (await photoGet(who, id)).status;
          const staffOnDraft = (who === x.S || who === x.O) && ((id === x.d && !retired) || id === draftOnly);
          if (staffOnDraft) expect([ph, h], `${who.id} ${id}`).toEqual([200, 404]);
          else expect(h === 404, `${who.id} ${id}: holds ${h}, photo ${ph}`).toBe(ph === 404);
        }
      }
    };
    await check(false);
    await retire(x.S, x.w);
    await check(true);
    for (const who of [x.P, x.S]) expect((await holdsGet(who, x.p2)).status).toBe(404);
  });
  it('sends no player id, staff id or email in any body', async () => {
    const r = await putHolds(x.S, x.p2, save(0, rings(3)));
    const texts = [await r.res.text(), await (await holdsGet(x.P, x.p2)).text(), await (await holdsGet(x.S, x.p2)).text()];
    const secrets = [x.S.id, x.P.id, x.O.id, x.S.email, x.P.email, ...(f.db.prepare('select id from setter_staff').all() as { id: string }[]).map((s) => s.id)];
    for (const t of texts) for (const s of secrets) expect(t).not.toContain(s);
  });
  it('answers the same read whatever GAME_OFF_GYMS says, with no game words', async () => {
    await putHolds(x.S, x.p2, save(0, rings(3)));
    const a = await (await holdsGet(x.P, x.p2, { ...f.env, GAME_OFF_GYMS: '*' })).text();
    const b = await (await holdsGet(x.P, x.p2, { ...f.env, GAME_OFF_GYMS: '' })).text();
    expect(a).toBe(b);
    expect(a).not.toMatch(/xp|territory|league|ink|crown|bounty|division/i);
  });
});

describe('which photo', () => {
  let x: World;
  beforeEach(async () => {
    x = await world();
  });
  it('refuses an old published photo and a draft photo, writing nothing', async () => {
    const old = await putHolds(x.S, x.p1, save(0, rings(2)));
    expect(old.status).toBe(409);
    expect((await old.json()).error).toBe('not_current');
    const dr = await putHolds(x.S, x.d, save(0, rings(2)));
    expect(dr.status).toBe(409);
    expect((await dr.json()).error).toBe('not_published');
    nothingWritten(x.p1);
    expect(version(x.d)).toBe(0);
  });
  it('answers a retired wall 404', async () => {
    await retire(x.S, x.w);
    expect((await putHolds(x.S, x.p2, save(0, rings(2)))).status).toBe(404);
    nothingWritten(x.p2);
  });
  it('writes nothing when a new photo becomes current while the save is in flight', async () => {
    const real = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async (stmts: Parameters<typeof real>[0]) => {
      f.env.DB.batch = real;
      f.db.prepare('update spray_wall_photos set published_at = 1, version = 3 where id = ?').run(x.d);
      f.db.prepare('update spray_walls set current_photo_id = ? where id = ?').run(x.d, x.w);
      return real(stmts);
    }) as typeof f.env.DB.batch;
    const r = await putHolds(x.S, x.p2, save(0, rings(5)));
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe('not_current');
    nothingWritten(x.p2);
  });
});

describe('ids and soft delete', () => {
  let x: World;
  beforeEach(async () => {
    x = await world();
  });
  it('keeps a removed hold as a row, brings it back with the same id, and an empty set removes all', async () => {
    const [a, b, c] = rings(3);
    expect((await putHolds(x.S, x.p2, save(0, [a!, b!, c!]))).status).toBe(200);
    expect(count('spray_holds', 'where removed_at is null')).toBe(3);
    expect(version(x.p2)).toBe(1);

    const r2 = await putHolds(x.S, x.p2, save(1, [a!, c!]));
    expect(r2.status).toBe(200);
    expect(version(x.p2)).toBe(2);
    expect(count('spray_holds')).toBe(3);
    expect(f.db.prepare('select removed_at r from spray_holds where id = ?').get(b!.id)).not.toEqual({ r: null });
    expect(((await (await holdsGet(x.P, x.p2)).json()) as { holds: Hold[] }).holds.map((h) => h.id).sort()).toEqual([a!.id, c!.id].sort());

    expect((await putHolds(x.S, x.p2, save(2, [a!, b!, c!]))).status).toBe(200);
    expect(f.db.prepare('select removed_at r from spray_holds where id = ?').get(b!.id)).toEqual({ r: null });
    expect(count('spray_holds')).toBe(3);

    const empty = await putHolds(x.S, x.p2, save(3, []));
    expect(empty.status).toBe(200);
    expect(version(x.p2)).toBe(4);
    expect(count('spray_holds', 'where removed_at is null')).toBe(0);
    expect(count('spray_holds')).toBe(3);
    expect(((await (await holdsGet(x.P, x.p2)).json()) as { holds: Hold[] }).holds).toEqual([]);
  });
  it('refuses an id that belongs to another photo and leaves that row alone', async () => {
    const mw = await mkWall(x.M, 'Memorial A', 'memorial');
    const mp = await photoUp(x.M, mw);
    await publish(x.M, mw, mp);
    const [memorialHold] = rings(1);
    expect((await putHolds(x.M, mp, save(0, [memorialHold!]))).status).toBe(200);
    // the same wall's old photo p1 holds one too (written directly: p1 is not editable)
    const oldId = crypto.randomUUID();
    f.db.prepare("insert into spray_holds (id, photo_id, wall_id, points, created_at, updated_at) values (?, ?, ?, '[[0.1,0.1],[0.2,0.1],[0.2,0.2]]', 1, 1)").run(oldId, x.p1, x.w);
    const before = JSON.stringify(f.db.prepare('select * from spray_holds order by id').all());

    for (const foreign of [memorialHold!.id, oldId]) {
      const r = await putHolds(x.S, x.p2, save(0, [{ ...rings(1)[0]!, id: foreign }]));
      expect(r.status).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'invalid', reason: 'foreign_id' });
    }
    expect(JSON.stringify(f.db.prepare('select * from spray_holds order by id').all())).toBe(before);
    expect(version(x.p2)).toBe(0);
    expect(count('spray_hold_saves', "where gym_id = 'sst'")).toBe(0);
  });
  it('aborts the save when a foreign id appears between the check and the batch', async () => {
    const racer = crypto.randomUUID();
    const real = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async (stmts: Parameters<typeof real>[0]) => {
      f.env.DB.batch = real;
      f.db.prepare("insert into spray_holds (id, photo_id, wall_id, points, created_at, updated_at) values (?, ?, ?, '[[0.1,0.1],[0.2,0.1],[0.2,0.2]]', 1, 1)").run(racer, x.p1, x.w);
      return real(stmts);
    }) as typeof f.env.DB.batch;
    const r = await putHolds(x.S, x.p2, save(0, [{ ...rings(1)[0]!, id: racer }, ...rings(2)]));
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: 'invalid', reason: 'foreign_id' });
    expect(count('spray_holds')).toBe(1);
    expect(count('spray_hold_saves')).toBe(0);
    expect(version(x.p2)).toBe(0);
  });
  it('writes one hold row when one of 300 holds changes', async () => {
    const holds = rings(300);
    expect((await putHolds(x.S, x.p2, save(0, holds))).status).toBe(200);
    const changed = holds.map((h, i) => (i === 123 ? { ...h, points: ringAt([0.5, 0.5], 30, PHOTO) } : h));
    const counts: number[] = [];
    const real = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async (stmts: Parameters<typeof real>[0]) => {
      const out = await real(stmts);
      counts.push(...(out as { meta: { changes: number } }[]).map((r) => r.meta.changes));
      return out;
    }) as typeof f.env.DB.batch;
    expect((await putHolds(x.S, x.p2, save(1, changed))).status).toBe(200);
    // log row, version bump, one changed hold, nothing soft-deleted
    expect(counts[0]).toBe(1);
    expect(counts[1]).toBe(1);
    expect(counts.slice(2, -1).reduce((a, b) => a + b, 0)).toBe(1);
    expect(counts.at(-1)).toBe(0);
    expect(count('spray_holds')).toBe(300);
  });
  it('never touches walls, sets, climbs or the spray wall rows', async () => {
    const snap = () => JSON.stringify(['walls', 'sets', 'climbs', 'spray_walls'].map((t) => f.db.prepare(`select * from ${t} order by id`).all()));
    const before = snap();
    await putHolds(x.S, x.p2, save(0, rings(10)));
    await putHolds(x.S, x.p2, save(1, rings(4)));
    expect(snap()).toBe(before);
  });
});

describe('concurrency and rate', () => {
  let x: World;
  beforeEach(async () => {
    x = await world();
  });
  it('lets exactly one of two parallel saves on the same base win', async () => {
    const a = rings(4);
    const b = rings(7);
    const [ra, rb] = await Promise.all([putHolds(x.S, x.p2, save(0, a)), putHolds(x.S, x.p2, save(0, b))]);
    const codes = [ra.status, rb.status].sort();
    expect(codes).toEqual([200, 409]);
    const loser = ra.status === 409 ? ra : rb;
    expect(await loser.json()).toEqual({ error: 'holds_changed', version: 1 });
    const winner = ra.status === 200 ? a : b;
    expect(live(x.p2)).toEqual(winner.map((h) => h.id).sort());
    expect(count('spray_holds')).toBe(winner.length);
    expect(count('spray_hold_saves')).toBe(1);
  });
  it('answers a stale base 409 holds_changed and writes nothing', async () => {
    expect((await putHolds(x.S, x.p2, save(0, rings(2)))).status).toBe(200);
    const r = await putHolds(x.S, x.p2, save(0, rings(5)));
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: 'holds_changed', version: 1 });
    expect(count('spray_holds')).toBe(2);
    expect(count('spray_hold_saves')).toBe(1);
    expect(version(x.p2)).toBe(1);
    // a base newer than the photo is stale too
    expect((await putHolds(x.S, x.p2, save(5, rings(2)))).status).toBe(409);
  });
  it('limits a gym to 60 saves an hour, and another gym is unaffected', async () => {
    const mw = await mkWall(x.M, 'Memorial A', 'memorial');
    const mp = await photoUp(x.M, mw);
    await publish(x.M, mw, mp);
    const ins = f.db.prepare("insert into spray_hold_saves (id, photo_id, gym_id, version, hold_count, created_at) values (?, 'other', 'sst', 1, 0, ?)");
    for (let i = 0; i < SPRAY_HOLD_SAVES_PER_HOUR; i++) ins.run(`s${i}`, Date.now() - 1000);
    const r = await putHolds(x.S, x.p2, save(0, rings(3)));
    expect(r.status).toBe(429);
    expect((await r.json()).error).toBe('rate_limited');
    expect(count('spray_holds')).toBe(0);
    expect(version(x.p2)).toBe(0);
    expect((await putHolds(x.M, mp, save(0, rings(3)))).status).toBe(200);
    // saves older than an hour stop counting
    f.db.prepare('update spray_hold_saves set created_at = ? where id = ?').run(Date.now() - 3_700_000, 's0');
    expect((await putHolds(x.S, x.p2, save(0, rings(3)))).status).toBe(200);
  });
  it('leaves the version and rows unchanged when the batch fails', async () => {
    const real = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async () => {
      f.env.DB.batch = real;
      throw new Error('d1 down');
    }) as typeof f.env.DB.batch;
    const r = await putHolds(x.S, x.p2, save(0, rings(3)));
    expect(r.status).toBe(500);
    nothingWritten(x.p2);
    expect((await putHolds(x.S, x.p2, save(0, rings(3)))).status).toBe(200);
  });
  it('rolls back every statement when one fails midway', async () => {
    f.db.exec('create trigger boom before insert on spray_holds begin select raise(abort, \'boom\'); end');
    const r = await putHolds(x.S, x.p2, save(0, rings(3)));
    expect(r.status).toBe(500);
    nothingWritten(x.p2);
  });
});

describe('statement counts and the id shape', () => {
  it('counts statements for a read, a small save and the worst case', async () => {
    const x = await world();
    const measure = async <T>(run: () => Promise<T> | T) => {
      const real = f.env.DB.prepare.bind(f.env.DB);
      let n = 0;
      f.env.DB.prepare = ((sql: string) => (n++, real(sql))) as typeof f.env.DB.prepare;
      try {
        await run();
      } finally {
        f.env.DB.prepare = real;
      }
      return n;
    };
    const small = await measure(() => putHolds(x.S, x.p2, save(0, rings(3))));
    const read = await measure(() => holdsGet(x.P, x.p2));
    const holds = Array.from({ length: 600 }, (_, i) => ({
      id: crypto.randomUUID(),
      points: ringAt([(24 + (i % 40) * 50) / PHOTO.width, (24 + Math.floor(i / 40) * 90) / PHOTO.height], 12, PHOTO, 16),
    }));
    const worst = await measure(() => putHolds(x.S, x.p2, save(1, holds)));
    console.log(`statements: GET holds ${read}, 3-hold save ${small}, 600 x 16 save ${worst}`);
    expect(worst).toBeLessThanOrEqual(20);
    expect(count('spray_holds', 'where removed_at is null')).toBe(600);
  });
  it('answers a photo id that is too long or has a slash with 404 without a query', async () => {
    const p = await player('Pat');
    const real = f.env.DB.prepare.bind(f.env.DB);
    const seen: string[] = [];
    f.env.DB.prepare = ((sql: string) => (seen.push(sql), real(sql))) as typeof f.env.DB.prepare;
    for (const id of ['a'.repeat(65), 'a%2Fb', 'a.b']) {
      expect((await holdsGet(p, id)).status).toBe(404);
      expect((await putHolds(p, id, 'x')).status).toBe(404);
    }
    f.env.DB.prepare = real;
    expect(seen.filter((s) => /spray_wall_photos/.test(s))).toEqual([]);
  });
});
