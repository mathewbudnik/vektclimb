// GET /api/me follows ?gym=; GET /api/me/profile spans every gym (spec multi-gym).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MeSchema } from '@vekt/shared';
import { app } from '../src/index';
import { NOW, addMemorial, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  addMemorial(f.db);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, cookie?: string) =>
  app.request(`${ORIGIN}${path}`, { method, headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.7.0.${++ip}`, ...(cookie ? { cookie } : {}) } }, f.env);

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.7.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.7.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

describe('GET /api/me with ?gym=', () => {
  it('me tier follows ?gym=', async () => {
    const me = await player('Mat');
    f.db.exec(`insert into player_tiers (user_id, gym_id, tier, provisional) values ('${me.id}', 'sst', 'BASE', 0), ('${me.id}', 'memorial', 'CORE', 0)`);
    const at = async (q: string) => MeSchema.parse(await (await call('GET', `/api/me${q}`, me.cookie)).json()).tier.tier;
    expect(await at('')).toBe('BASE');
    expect(await at('?gym=sst')).toBe('BASE');
    expect(await at('?gym=memorial')).toBe('CORE');
  });

  it('an unknown gym is 404, but an unseeded valid gym still answers as the signed-in player', async () => {
    const me = await player('Mat');
    expect((await call('GET', '/api/me?gym=nonsense', me.cookie)).status).toBe(404);
    const res = await call('GET', '/api/me?gym=katy', me.cookie);
    expect(res.status).toBe(200);
    const body = MeSchema.parse(await res.json());
    expect(body).toMatchObject({ id: me.id, profileComplete: true, grade: { consistent: null, hardest: null }, gradeSeen: null });
    expect((await call('GET', '/api/me?gym=katy')).status).toBe(401);
  });

  it('grade seen is stored for the gym in ?gym=', async () => {
    const me = await player('Mat');
    expect((await call('POST', '/api/me/grade/seen?gym=memorial', me.cookie)).status).toBe(200);
    const rows = f.db.prepare('select gym_id from player_grades where user_id = ?').all(me.id) as { gym_id: string }[];
    expect(rows).toEqual([{ gym_id: 'memorial' }]);
    expect((await call('POST', '/api/me/grade/seen?gym=katy', me.cookie)).status).toBe(404);
  });
});

describe('GET /api/me/profile across gyms', () => {
  it('profile xp spans gyms', async () => {
    const me = await player('Mat');
    f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values
      ('x1', '${me.id}', 'sst', 100, 'send', 'r1', ${NOW}), ('x2', '${me.id}', 'memorial', 120, 'send', 'r2', ${NOW})`);
    const res = await call('GET', '/api/me/profile', me.cookie);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { xp: number }).xp).toBe(220);
  });

  it('a send takes its style from its own gym\'s config', async () => {
    const me = await player('Mat');
    // memorial maps its wall to SLAB; sst maps nothing, so only the memorial send counts toward a style.
    const cfg = JSON.stringify({ styles: { byTag: {}, byWall: { 'memorial-w1': 'SLAB' } } });
    f.db.exec(`update gyms set config_json = json_patch(config_json, '${cfg}') where id = 'memorial'`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms1', 'memorial-w1', 'turf', ${NOW - 5 * 86_400_000})`);
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('mc1', 'ms1', 1, 0, 0, 'V3', 3, '#000', '[]', 0)`);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('ma1', 'cm1', '${me.id}', 'mc1', 'ms1', 'memorial-w1', 'memorial', 'vekt', 0, 'CORE', ${NOW - 1000}, ${NOW - 1000}, 'verified', 1)`);
    const body = (await (await call('GET', '/api/me/profile', me.cookie)).json()) as { styles: Record<string, number> };
    expect(body.styles.SLAB).toBe(1);
  });
});

describe('game-off sends still feed You', () => {
  it('a game-off send counts for Hardest and for style counts, though it takes no territory', async () => {
    const me = await player('Mat');
    const cfg = JSON.stringify({ styles: { byTag: {}, byWall: { w1: 'SLAB' } } });
    f.db.exec(`update gyms set config_json = json_patch(config_json, '${cfg}') where id = 'sst'`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('gs1', 'w1', 'turf', ${NOW - 5 * 86_400_000})`);
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('gc1', 'gs1', 1, 0, 0, 'V3', 3, '#000', '[]', 0)`);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason)
      values ('ga1', 'gcl1', '${me.id}', 'gc1', 'gs1', 'w1', 'sst', 'vekt', 0, 'BASE', ${NOW - 1000}, ${NOW - 1000}, 'verified', 0, 'game_off')`);
    expect(MeSchema.parse(await (await call('GET', '/api/me?gym=sst', me.cookie)).json()).grade.hardest).toBe(3);
    const body = (await (await call('GET', '/api/me/profile', me.cookie)).json()) as { styles: Record<string, number> };
    expect(body.styles.SLAB).toBe(1);
  });

  it('a stale send (counts 0, other reason) still does not count', async () => {
    const me = await player('Mat');
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('gs1', 'w1', 'turf', ${NOW - 5 * 86_400_000})`);
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('gc1', 'gs1', 1, 0, 0, 'V3', 3, '#000', '[]', 0)`);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason)
      values ('ga1', 'gcl1', '${me.id}', 'gc1', 'gs1', 'w1', 'sst', 'vekt', 0, 'BASE', ${NOW - 1000}, ${NOW - 1000}, 'verified', 0, 'stale')`);
    expect(MeSchema.parse(await (await call('GET', '/api/me?gym=sst', me.cookie)).json()).grade.hardest).toBeNull();
  });
});

describe('POST /api/me/home-gym', () => {
  const post = (cookie: string | undefined, body: unknown) =>
    app.request(`${ORIGIN}/api/me/home-gym`, {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.7.3.${++ip}`, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }, f.env);
  const home = (id: string) => (f.db.prepare('select home_gym_id from players where id = ?').get(id) as { home_gym_id: string | null }).home_gym_id;

  it('stores the home gym', async () => {
    const me = await player('Mat');
    expect(home(me.id)).toBeNull();
    expect(MeSchema.parse(await (await call('GET', '/api/me', me.cookie)).json()).homeGym).toBeNull();
    expect((await post(me.cookie, { gym: 'memorial' })).status).toBe(200);
    expect(home(me.id)).toBe('memorial');
    // /api/me hands it back, so a cleared device doesn't ask again.
    expect(MeSchema.parse(await (await call('GET', '/api/me', me.cookie)).json()).homeGym).toBe('memorial');
  });

  it('rejects a bad slug and signed-out calls', async () => {
    const me = await player('Mat');
    expect((await post(me.cookie, { gym: 'nonsense' })).status).toBe(400);
    expect((await post(me.cookie, {})).status).toBe(400);
    expect(home(me.id)).toBeNull();
    expect((await post(undefined, { gym: 'sst' })).status).toBe(401);
  });
});

describe('POST /api/me/profile rename', () => {
  it('tells every live map to re-read the name', async () => {
    const me = await player('Mat');
    const forgot: [string[], string][] = [];
    (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = {
      idFromName: (n: string) => n,
      get: () => ({ forgetNames: async (ids: string[], slug: string) => void forgot.push([ids, slug]) }),
    };
    const res = await app.request(`${ORIGIN}/api/me/profile`, {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie: me.cookie, 'cf-connecting-ip': `10.7.3.${++ip}` },
      body: JSON.stringify({ displayName: 'Matty', birthYear: 1990 }),
    }, f.env);
    expect(res.status).toBe(200);
    expect(forgot.map(([ids, slug]) => [ids, slug]).sort()).toEqual([[[me.id], 'memorial'], [[me.id], 'sst']]);
  });
});

describe('personal ink', () => {
  const postInk = (cookie: string, ink: unknown) =>
    app.request(`${ORIGIN}/api/me/ink`, {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.7.3.${++ip}` },
      body: JSON.stringify({ ink }),
    }, f.env);

  it('/me has ink null before a pick', async () => {
    const me = await player('Mat');
    expect(MeSchema.parse(await (await call('GET', '/api/me', me.cookie)).json()).ink).toBeNull();
  });

  it('POST /ink saves a palette ink and /me returns it', async () => {
    const me = await player('Mat');
    expect((await postInk(me.cookie, 'teal')).status).toBe(200);
    expect(MeSchema.parse(await (await call('GET', '/api/me', me.cookie)).json()).ink).toBe('teal');
  });

  it('POST /ink refuses indigo', async () => {
    const me = await player('Mat');
    const res = await postInk(me.cookie, 'indigo');
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'invalid', field: 'ink' });
  });
});

describe('GET /api/me body (K22)', () => {
  it('is nulls for a fresh player and matches what PUT /api/me/body stored', async () => {
    const me = await player('Mat');
    expect(MeSchema.parse(await (await call('GET', '/api/me', me.cookie)).json()).body).toEqual({ heightCm: null, reachCm: null });
    const put = await app.request(`${ORIGIN}/api/me/body`, {
      method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie: me.cookie, 'cf-connecting-ip': `10.7.9.${++ip}` },
      body: JSON.stringify({ heightCm: 187, reachCm: 239 }),
    }, f.env);
    expect(put.status).toBe(200);
    expect(MeSchema.parse(await (await call('GET', '/api/me', me.cookie)).json()).body).toEqual({ heightCm: 187, reachCm: 239 });
  });
});
