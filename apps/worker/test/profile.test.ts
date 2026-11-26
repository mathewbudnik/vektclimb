// GET /api/me/profile: level, style points, titles, banners, FA names, history (spec §5.8).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import { DEFAULT_CONFIG } from '@vekt/engine';
import { HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const styles = { byTag: { Slab: 'SLAB', crimpy: 'CRIMP' }, byWall: { w1: 'OVERHANG', w2: 'SLAB' } };
  f.db.exec(`update gyms set config_json = '${JSON.stringify({ ...DEFAULT_CONFIG, styles })}' where id = 'sst'`);
  f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('w3', 'sst', 'Slot', '[]', '{}', 2)`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 5 * HOUR}), ('s2', 'w2', 'turf', ${NOW - 5 * HOUR}), ('s3', 'w3', 'turf', ${NOW - 5 * HOUR})`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.2.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    f.env,
  );

async function player(name: string) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const climb = (id: string, set: string, over: { tags?: string[]; feature?: number } = {}) =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', '${set}', ${++seq}, 0, 0, 'V3', 3, '#000', '${JSON.stringify(over.tags ?? [])}', ${over.feature ?? 0})`);

function send(user: string, climbId: string, over: { set?: string; wall?: string; counts?: number; hold?: number | null; at?: number } = {}) {
  const id = `a${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until)
    values ('${id}', 'c${id}', '${user}', '${climbId}', '${over.set ?? 's1'}', '${over.wall ?? 'w1'}', 'sst', 'vekt', 'CORE', ${over.at ?? NOW - HOUR}, ${over.at ?? NOW - HOUR}, 'verified', ${over.counts ?? 1}, ${over.hold ?? 'null'})`);
}
const xp = (user: string, n: number) =>
  f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x${++seq}', '${user}', 'sst', ${n}, 'send', 'r${seq}', ${NOW})`);
const get_ = async (cookie: string) => (await call('GET', '/api/me/profile', undefined, cookie)).json() as Promise<any>;

describe('GET /api/me/profile', () => {
  it('requires a signed-in player', async () => {
    expect((await call('GET', '/api/me/profile')).status).toBe(401);
  });

  it.each([[0, 1, 100], [99, 1, 1], [100, 2, 300], [399, 2, 1], [400, 3, 500]])('xp %i is level %i, %i to next', async (n, level, toNext) => {
    const a = await player('Ada');
    if (n) xp(a.id, n);
    const p = await get_(a.cookie);
    expect(p).toMatchObject({ level, xp: n, xpToNext: toNext });
  });

  it('10 SLAB sends earn SLAB I; tag wins over wall; unknown tags and walls are ignored', async () => {
    const a = await player('Ada');
    for (let i = 0; i < 10; i++) { climb(`t${i}`, 's1', { tags: ['slab'] }); send(a.id, `t${i}`); } // tag SLAB beats wall OVERHANG
    climb('u1', 's1', { tags: ['mystery'] }); send(a.id, 'u1'); // unknown tag falls back to wall w1: OVERHANG
    climb('u2', 's3'); send(a.id, 'u2', { set: 's3', wall: 'w3' }); // wall w3 is not in the config: ignored
    const p = await get_(a.cookie);
    expect(p.styles).toEqual({ SLAB: 10, CRIMP: 0, OVERHANG: 1, COMPRESSION: 0, DYNAMIC: 0 });
    expect(p.titles).toEqual(['SLAB I']);
  });

  it('styleSends: lock lights consensus styles, unlocked lights only the own vote, bucket+vote dedupes, non-counting lights nothing', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const vote = (climbId: string, user: string, styles: string[]) =>
      f.db.exec(`insert into climb_scouts (id, climb_id, user_id, ascent_id, grade_offset, styles_json, at)
        values ('cs${++seq}', '${climbId}', '${user}', (select id from ascents where user_id = '${user}' limit 1), 0, '${JSON.stringify(styles)}', ${NOW})`);
    climb('L', 's2'); send(a.id, 'L', { set: 's2', wall: 'w2' }); // wall w2 -> SLAB bucket
    f.db.exec(`update climbs set scout_locked_at = ${NOW}, consensus_styles_json = '["holds-jug","terrain-slab"]' where id = 'L'`);
    vote('L', a.id, ['movement-dyno']); // ignored once locked
    climb('U', 's3'); send(a.id, 'U', { set: 's3', wall: 'w3' });
    send(b.id, 'U', { set: 's3', wall: 'w3' }); vote('U', a.id, ['holds-pinch', 'holds-crimp']); vote('U', b.id, ['movement-mantle']);
    climb('T', 's1', { tags: ['crimpy'] }); send(a.id, 'T'); vote('T', a.id, ['holds-crimp']); // bucket CRIMP + same vote: once
    climb('N', 's3'); send(a.id, 'N', { set: 's3', wall: 'w3', counts: 0 }); vote('N', a.id, ['holds-sloper']);
    const p = await get_(a.cookie);
    expect(p.styleSends).toEqual({ 'terrain-slab': 1, 'holds-jug': 1, 'holds-pinch': 1, 'holds-crimp': 2 });
    expect(p.styles).toEqual({ SLAB: 1, CRIMP: 1, OVERHANG: 0, COMPRESSION: 0, DYNAMIC: 0 });
  });

  it('counts a climb once, and skips held and non-counting sends; titles step at 25 and 50', async () => {
    const a = await player('Ada');
    for (let i = 0; i < 25; i++) { climb(`t${i}`, 's2'); send(a.id, `t${i}`, { set: 's2', wall: 'w2' }); }
    send(a.id, 't0', { set: 's2', wall: 'w2' }); // repeat of the same climb
    climb('h', 's2'); send(a.id, 'h', { set: 's2', wall: 'w2', hold: NOW + HOUR });
    climb('n', 's2'); send(a.id, 'n', { set: 's2', wall: 'w2', counts: 0 });
    let p = await get_(a.cookie);
    expect(p.styles.SLAB).toBe(25);
    expect(p.titles).toEqual(['SLAB II']);
    for (let i = 25; i < 50; i++) { climb(`t${i}`, 's2'); send(a.id, `t${i}`, { set: 's2', wall: 'w2' }); }
    p = await get_(a.cookie);
    expect(p.titles).toEqual(['SLAB III']);
  });

  it("never mixes in another player's sends", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    climb('c1', 's1'); send(b.id, 'c1'); xp(b.id, 500);
    const p = await get_(a.cookie);
    expect(p).toMatchObject({ xp: 0, styles: { OVERHANG: 0 } });
  });

  it('lists banners, history (with recap flag), FA names and FA rights', async () => {
    const a = await player('Ada');
    f.db.exec(`update sets set status = 'archived', ended_at = ${NOW - HOUR} where id = 's2'`);
    f.db.exec(`insert into banners (id, user_id, set_id, tier, is_champion, created_at) values ('b1', '${a.id}', 's2', 'CORE', 1, ${NOW - HOUR})`);
    f.db.exec(`insert into bank_events (id, set_id, tier, user_id, xp, share, created_at) values
      ('e1', 's2', 'CORE', '${a.id}', 70, 'pool70', ${NOW - HOUR}), ('e2', 's2', 'CORE', '${a.id}', 30, 'champ30', ${NOW - HOUR})`);
    f.kv.set(`recap/s2/${a.id}.svg`, '<svg/>');
    climb('f1', 's1', { feature: 1 }); climb('f2', 's1', { feature: 1 }); climb('f3', 's1', { feature: 1 });
    send(a.id, 'f1'); send(a.id, 'f2');
    f.db.exec(`update climbs set fa_user_id = '${a.id}', fa_name = 'Sunday Drive', fa_at = ${NOW - HOUR} where id = 'f2'`);
    const p = await get_(a.cookie);
    expect(p.banners).toEqual([{ setId: 's2', wall: 'Cave', tier: 'CORE', champion: true, at: NOW - HOUR }]);
    expect(p.history).toEqual([{ setId: 's2', wall: 'Cave', tier: 'CORE', xp: 100, champion: true, recap: true, at: NOW - HOUR }]);
    expect(p.faNames).toEqual([{ climbId: 'f2', name: 'Sunday Drive', wall: 'The Arch' }]);
    expect(p.faRights).toEqual([{ climbId: 'f1', grade: 'V3', wall: 'The Arch' }]);
  });

  it('reads the recap flag from D1: 60 history rows make no KV calls', async () => {
    const a = await player('Ada');
    const get = vi.spyOn(f.env.BLOBS, 'get');
    for (let i = 0; i < 60; i++) {
      f.db.exec(`insert into sets (id, wall_id, status, started_at, ended_at) values ('h${i}', 'w1', 'archived', ${NOW - 9 * HOUR}, ${NOW - i * 1000 - HOUR})`);
      f.db.exec(`insert into bank_events (id, set_id, tier, user_id, xp, share, created_at) values ('he${i}', 'h${i}', 'CORE', '${a.id}', 10, 'pool70', ${NOW - i * 1000 - HOUR})`);
      if (i % 2 === 0) f.db.exec(`insert into banners (id, user_id, set_id, tier, is_champion, created_at) values ('hb${i}', '${a.id}', 'h${i}', 'CORE', 0, ${NOW})`);
    }
    const p = await get_(a.cookie);
    expect(p.history).toHaveLength(60);
    expect(p.history.filter((h: any) => h.recap)).toHaveLength(30);
    expect(get).not.toHaveBeenCalled();
  });

  it('reports wallMap false when byWall is empty', async () => {
    const a = await player('Ada');
    expect((await get_(a.cookie)).wallMap).toBe(true);
    f.db.exec(`update gyms set config_json = '${JSON.stringify({ ...DEFAULT_CONFIG, styles: { byTag: {}, byWall: {} } })}' where id = 'sst'`);
    expect((await get_(a.cookie)).wallMap).toBe(false);
  });

  it('is zero for a player with nothing, and keeps /api/me profileComplete', async () => {
    const a = await player('Ada');
    const p = await get_(a.cookie);
    expect(p).toMatchObject({ level: 1, xp: 0, titles: [], banners: [], faNames: [], faRights: [], history: [] });
    expect(((await (await call('GET', '/api/me', undefined, a.cookie)).json()) as any).profileComplete).toBe(true);
  });
});
