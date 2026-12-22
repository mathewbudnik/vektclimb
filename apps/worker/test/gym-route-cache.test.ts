// GET /api/gyms/:slug: the map payload is the same, byte for byte, for every kind of viewer (D37 part a).
// The golden bodies were written from the route before the shared-part cache existed (GOLDEN=write).
/// <reference types="node" />
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { weekOf } from '@vekt/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app, type Env } from '../src/index';
import { buildSeedSql, type Snapshot } from '../src/db/snapshot';
import mini from './fixtures/mini-snapshot.json';
import { d1, migratedDb } from './d1';
import { fixture } from './sets-fixture';
import { installCaches } from './cache-stub';
import { fixtureSource } from '../src/sync/source';
import { runSync } from '../src/sync/apply';

const GOLDEN = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/gym-payload-golden.json');
const NATIVE = 'capacitor://localhost';

let db: DatabaseSync;
let env: Env;
let reads = 0;
let ip = 0;

/** The test D1, counting every statement the routes run. */
function counted(inner: D1Database): D1Database {
  const wrap = (s: D1PreparedStatement): D1PreparedStatement =>
    new Proxy(s, {
      get(t, k) {
        const v = Reflect.get(t, k) as unknown;
        if (k === 'bind') return (...a: unknown[]) => wrap((v as (...a: unknown[]) => D1PreparedStatement)(...a));
        if (k === 'all' || k === 'first' || k === 'run' || k === 'raw')
          return (...a: unknown[]) => {
            reads++;
            return (v as (...a: unknown[]) => unknown)(...a);
          };
        return v;
      },
    });
  return {
    prepare: (sql: string) => wrap(inner.prepare(sql)),
    batch: (stmts: D1PreparedStatement[]) => {
      reads += stmts.length;
      return inner.batch(stmts);
    },
  } as unknown as D1Database;
}

const send = (method: string, path: string, headers: Record<string, string> = {}, body?: unknown) =>
  app.request(
    `http://localhost${path}`,
    {
      method,
      headers: { origin: NATIVE, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.0.${++ip}`, ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  );

type Viewer = { id: string; cookie: string; authorization: string };
async function signIn(name: string): Promise<Viewer> {
  const login = await send('POST', '/api/auth/preview', {}, { key: 'a'.repeat(32), name });
  const authorization = `Bearer ${login.headers.get('set-auth-token')}`;
  expect((await send('POST', '/api/me/profile', { authorization }, { displayName: name, birthYear: 1990 })).status).toBe(200);
  const id = (db.prepare('select id from players where display_name = ?').get(name) as { id: string }).id;
  return { id, authorization, cookie: login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
}

let namer: Viewer;
let other: Viewer;
let climbs: { id: string; set_id: string; wall_id: string }[];

beforeEach(async () => {
  const f = fixture();
  db = migratedDb();
  db.exec(buildSeedSql(mini as unknown as Snapshot));
  const room = { getState: async () => ({ layers: [], asOf: 1, version: 1 }), onSetEvent: async () => {}, rebuild: async () => [], forgetNames: async () => {} };
  env = { ...f.env, DB: counted(d1(db)), GYM_ROOM: { idFromName: (n: string) => n, get: () => room } } as unknown as Env;
  namer = await signIn('Namer');
  other = await signIn('Other');
  climbs = db
    .prepare(`select c.id, c.set_id, s.wall_id from climbs c join sets s on s.id = c.set_id order by s.wall_id, c.spatial_index`)
    .all() as typeof climbs;
  const [held, sent, scouted] = climbs;
  // A held FA name: shown to its namer only.
  db.prepare(`update climbs set is_feature = 1, fa_name = 'Rude Line', fa_user_id = ? where id = ?`).run(namer.id, held!.id);
  db.prepare(`insert into moderation_holds (target_type, target_id, held_at) values ('fa', ?, 1)`).run(held!.id);
  // The namer has a counting send on one climb (can scout it) and has scouted another.
  const ascent = (id: string, c: (typeof climbs)[number]) =>
    db
      .prepare(
        `insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
         values (?, ?, ?, ?, ?, ?, 'sst', 'vekt', 'CORE', 1, 1, 'verified', 1)`,
      )
      .run(id, id, namer.id, c.id, c.set_id, c.wall_id);
  ascent('a-sent', sent!);
  ascent('a-scouted', scouted!);
  db.prepare(`insert into climb_scouts (id, climb_id, user_id, ascent_id, grade_offset, at) values ('cs1', ?, ?, 'a-scouted', 0, 1)`).run(scouted!.id, namer.id);
  // A sealed bounty the namer took in full, and an open one.
  const tz = (db.prepare("select timezone from gyms where id = 'sst'").get() as { timezone: string }).timezone;
  const week = weekOf(Date.now(), tz).start;
  db.prepare(
    `insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, climb_id, sealed, reward_xp, share_xp, created_at) values
     ('b-seal', 'sst', ?, 'CORE', 'climb', 's1', ?, ?, 1, 150, 10, 1), ('b-open', 'sst', ?, 'CORE', 'climb', 's2', ?, null, 0, 50, 10, 1)`,
  ).run(week, sent!.wall_id, sent!.id, week, sent!.wall_id);
  db.prepare(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('bounty:b-seal', ?, 'sst', 150, 'bounty', 'b-seal', 1)`).run(namer.id);
});

async function bodies() {
  const read = async (headers: Record<string, string>) => {
    const res = await send('GET', '/api/gyms/sst', headers);
    expect(res.status).toBe(200);
    return res.text();
  };
  return {
    signedOut: await read({}),
    namerCookie: await read({ cookie: namer.cookie }),
    namerBearer: await read({ authorization: namer.authorization }),
    otherBearer: await read({ authorization: other.authorization }),
  };
}

describe('GET /api/gyms/:slug payload', () => {
  it('is the golden body for a signed-out viewer, the namer by cookie and by bearer, and another climber', async () => {
    const got = await bodies();
    if (process.env.GOLDEN === 'write' || !existsSync(GOLDEN)) {
      if (process.env.GOLDEN !== 'write') throw new Error(`missing ${GOLDEN}; run once with GOLDEN=write on the route before the change`);
      writeFileSync(GOLDEN, `${JSON.stringify(got, null, 1)}\n`);
    }
    const want = JSON.parse(readFileSync(GOLDEN, 'utf8')) as typeof got;
    expect(got.signedOut).toBe(want.signedOut);
    expect(got.namerCookie).toBe(want.namerCookie);
    expect(got.namerBearer).toBe(want.namerBearer);
    expect(got.otherBearer).toBe(want.otherBearer);
    // The fixture shows what it should: the namer sees the held name, can scout one climb, has scouted another, sees the sealed amount.
    expect(want.namerBearer).toBe(want.namerCookie);
    expect(want.namerCookie).toContain('Rude Line');
    expect(want.signedOut).not.toContain('Rude Line');
    expect(want.otherBearer).not.toContain('Rude Line');
    expect(want.namerCookie).toContain('"canScout":true');
    expect(want.namerCookie).toContain('"youScouted":true');
    expect(want.namerCookie).toContain('"youClaimed":"full"');
    expect(want.signedOut).not.toContain('150');
  });

  it('reads D1 this many times per map open with no cache: 8 signed out, 13 signed in (was 12 and 17 before D37a)', async () => {
    reads = 0;
    await send('GET', '/api/gyms/sst');
    expect(reads).toBe(8);
    reads = 0;
    await send('GET', '/api/gyms/sst', { authorization: namer.authorization });
    expect(reads).toBe(13);
  });
});

describe('GET /api/gyms/:slug with the shared part cached 30 s', () => {
  let store: ReturnType<typeof installCaches>;
  beforeEach(() => {
    store = installCaches();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const want = () => JSON.parse(readFileSync(GOLDEN, 'utf8')) as Awaited<ReturnType<typeof bodies>>;
  const read = async (headers: Record<string, string> = {}) => (await send('GET', '/api/gyms/sst', headers)).text();

  it('every viewer still gets the golden body, whoever filled the cache: the namer first', async () => {
    expect(await read({ authorization: namer.authorization })).toBe(want().namerBearer);
    expect(store.size).toBe(1);
    // What is stored is the signed-out view, none of the namer's own part (only the server-side held-name table names them).
    const kept = [...store.values()][0]!.body;
    for (const own of ['"youScouted":true', '"canScout":true', '"youClaimed"', 'bounties']) expect(kept).not.toContain(own);
    expect(await bodies()).toEqual(want());
  });

  it('every viewer still gets the golden body, whoever filled the cache: a signed-out viewer first', async () => {
    expect(await read()).toBe(want().signedOut);
    expect(await read({ cookie: namer.cookie })).toBe(want().namerCookie);
    expect(await bodies()).toEqual(want());
  });

  it('no body carries the held-name side table or anyone\'s id', async () => {
    for (const body of Object.values(await bodies())) {
      for (const leak of ['fa_user_id', 'fa_held', '"held"', 'userId', namer.id, other.id]) expect(body).not.toContain(leak);
    }
  });

  it('a cached open reads D1 3 times signed out (was 12) and 8 signed in (was 17)', async () => {
    await read();
    reads = 0;
    await read();
    expect(reads).toBe(3);
    reads = 0;
    await read({ authorization: namer.authorization });
    expect(reads).toBe(8);
  });

  it('the shared part is at most 30 s old; the viewer\'s own part is never cached', async () => {
    const t0 = Date.now();
    await read();
    const [, sent, scouted] = climbs;
    db.prepare('update sets set fresh_progress = 7 where id = ?').run(sent!.set_id);
    // The namer's scout and bounty claim show at once.
    db.prepare(`insert into climb_scouts (id, climb_id, user_id, ascent_id, grade_offset, at) values ('cs2', ?, ?, 'a-sent', 0, 2)`).run(sent!.id, namer.id);
    db.prepare(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('bounty:b-open', ?, 'sst', 50, 'bounty', 'b-open', 2)`).run(namer.id);
    const mine = JSON.parse(await read({ authorization: namer.authorization })) as { climbs: { id: string; scout: { youScouted: boolean; canScout: boolean } }[]; bounties: { id: string; youClaimed: string | null }[] };
    expect(mine.climbs.find((c) => c.id === sent!.id)!.scout).toMatchObject({ youScouted: true, canScout: false });
    expect(mine.climbs.find((c) => c.id === scouted!.id)!.scout.youScouted).toBe(true);
    expect(mine.bounties.find((b) => b.id === 'b-open')!.youClaimed).toBe('full');
    // Another viewer within 30 s gets the cached walls; after it, the fresh ones.
    const progress = async () => (JSON.parse(await read()) as { walls: { setId: string; freshProgress: number }[] }).walls.find((w) => w.setId === sent!.set_id)!.freshProgress;
    vi.spyOn(Date, 'now').mockReturnValue(t0 + 29_000);
    expect(await progress()).not.toBe(7);
    vi.spyOn(Date, 'now').mockReturnValue(t0 + 31_000);
    expect(await progress()).toBe(7);
  });

  it('naming an FA drops this data centre\'s copy: the namer and everyone here see the name at once', async () => {
    const [, sent] = climbs;
    db.prepare('update climbs set is_feature = 1 where id = ?').run(sent!.id);
    await read();
    const res = await send('POST', '/api/fa-name', { authorization: namer.authorization }, { climbId: sent!.id, name: 'Sky Line' });
    expect(res.status).toBe(200);
    expect(await read()).toContain('Sky Line');
  });

  it('a sync that changes the gym drops this data centre\'s copy', async () => {
    await read();
    const snap = structuredClone(mini) as unknown as Snapshot;
    snap.climbs[0]!.holdColor = '#123456';
    expect(await read()).not.toContain('#123456');
    await runSync(env, fixtureSource(snap), Date.now());
    expect(await read()).toContain('"holdColor":"#123456"');
  });
});
