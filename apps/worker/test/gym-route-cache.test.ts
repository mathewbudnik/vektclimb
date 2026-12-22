// GET /api/gyms/:slug: the map payload is the same, byte for byte, for every kind of viewer (D37 part a).
// The golden bodies were written from the route before the shared-part cache existed (GOLDEN=write).
/// <reference types="node" />
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { weekOf } from '@vekt/engine';
import { beforeEach, describe, expect, it } from 'vitest';
import { app, type Env } from '../src/index';
import { buildSeedSql, type Snapshot } from '../src/db/snapshot';
import mini from './fixtures/mini-snapshot.json';
import { d1, migratedDb } from './d1';
import { fixture } from './sets-fixture';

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

  it('reads D1 this many times per map open', async () => {
    reads = 0;
    await send('GET', '/api/gyms/sst');
    const signedOut = reads;
    reads = 0;
    await send('GET', '/api/gyms/sst', { authorization: namer.authorization });
    console.log(`D1 statements per map open: signed out ${signedOut}, signed in ${reads}`);
  });
});
