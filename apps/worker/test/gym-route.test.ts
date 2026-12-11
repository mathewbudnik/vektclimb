/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { weekOf } from '@vekt/engine';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { GymPayloadSchema, GymStateSchema, type GymPayload } from '@vekt/shared';
import { app, type Env } from '../src/index';
import { buildSeedSql, type Snapshot } from '../src/db/snapshot';
import { gymBySlug, loadGymPayload } from '../src/routes/gym';
import { buildPadsSql } from '../src/db/pads';
import sstPads from '../data/sst-pads.json';
import mini from './fixtures/mini-snapshot.json';

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '../migrations');

/** The slice of D1's API the routes use, backed by node:sqlite. */
function d1(db: DatabaseSync): D1Database {
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    all: async () => ({ results: db.prepare(sql).all(...(args as [])), success: true, meta: {} }),
    first: async () => db.prepare(sql).get(...(args as [])) ?? null,
  });
  return { prepare: (sql: string) => stmt(sql) } as unknown as D1Database;
}

let env: Env;
let db: DatabaseSync;

beforeAll(() => {
  db = new DatabaseSync(':memory:');
  for (const f of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(join(migrationsDir, f), 'utf8').replaceAll('--> statement-breakpoint', ''));
  }
  db.exec(buildSeedSql(mini as unknown as Snapshot));
  const room = { getState: async () => ({ layers: [], asOf: Date.now(), version: 1 }) };
  env = { DB: d1(db), GYM_ROOM: { idFromName: (n: string) => n, get: () => room } } as unknown as Env;
});

describe('GET /api/gyms/:slug', () => {
  it('returns the seeded gym: 2 walls, climbs sorted by wallId then spatialIndex', async () => {
    const res = await app.request('/api/gyms/sst', {}, env);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=60');
    const body = GymPayloadSchema.parse(await res.json()) as GymPayload;

    expect(body.gym).toMatchObject({ slug: 'sst', name: (mini as unknown as Snapshot).gym.name });
    expect(body.gym.config.tierBands).toHaveLength(4);
    expect(body.walls.map((w) => w.name)).toEqual(['Zone 13', 'Zone 14']);
    for (const w of body.walls) {
      expect(w.setStatus).toBe('turf');
      expect(w.prism.faces.length).toBeGreaterThan(0);
      expect(w.iso.pins).toHaveLength(body.climbs.filter((c) => c.wallId === w.id).length);
    }

    expect(body.climbs).toHaveLength(22);
    const keys = body.climbs.map((c) => [c.wallId, c.spatialIndex] as const);
    const sorted = [...keys].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
    expect(keys).toEqual(sorted);
    expect(body.climbs.find((c) => c.id === 'sst-c2234295')).toMatchObject({ grade: 'V?', gradeNumeric: null });
  });

  it('carries each climb\'s scouting state: unscouted and not scoutable when signed out', async () => {
    const body = (await (await app.request('/api/gyms/sst', {}, env)).json()) as GymPayload;
    for (const c of body.climbs) {
      expect(c.scout).toEqual({ scouts: 0, cap: 5, lockedAt: null, consensusGrade: null, consensusStyles: [], youScouted: false, canScout: false });
    }
  });

  describe('set date and tags', () => {
    const id = 'sst-c2234295';
    const climb = async () =>
      GymPayloadSchema.parse(await (await app.request('/api/gyms/sst', {}, env)).json()).climbs.find((c) => c.id === id)!;
    const reset = () => db.exec(`update climbs set set_at = null, style_tags_json = '[]', consensus_styles_json = '[]', scout_locked_at = null where id = '${id}'`);

    it('setAt is the climb\'s own set date, else its set\'s start', async () => {
      try {
        db.exec(`update climbs set set_at = 1700000000000 where id = '${id}'`);
        expect((await climb()).setAt).toBe(1700000000000);
        db.exec(`update climbs set set_at = null where id = '${id}'`);
        const started = db.prepare(`select s.started_at as t from sets s join climbs c on c.set_id = s.id where c.id = ?`).get(id) as { t: number };
        expect((await climb()).setAt).toBe(started.t);
      } finally {
        reset();
      }
    });

    it('tags are the setter\'s tags then the crowd\'s styles, without repeats', async () => {
      try {
        db.exec(
          `update climbs set style_tags_json = '["holds-crimp","movement-dyno"]', consensus_styles_json = '["movement-dyno","terrain-slab"]', scout_locked_at = 1 where id = '${id}'`,
        );
        expect((await climb()).tags).toEqual(['holds-crimp', 'movement-dyno', 'terrain-slab']);
      } finally {
        reset();
      }
    });

    it('the crowd\'s styles stay out of tags until the scout locks', async () => {
      try {
        db.exec(`update climbs set style_tags_json = '["holds-crimp"]', consensus_styles_json = '["terrain-slab"]', scout_locked_at = null where id = '${id}'`);
        expect((await climb()).tags).toEqual(['holds-crimp']);
      } finally {
        reset();
      }
    });

    it('unreadable JSON in either column leaves that part empty, not a 500', async () => {
      try {
        db.exec(`update climbs set style_tags_json = 'not json', consensus_styles_json = '["terrain-slab"]', scout_locked_at = 1 where id = '${id}'`);
        expect((await climb()).tags).toEqual(['terrain-slab']);
        db.exec(`update climbs set style_tags_json = '["holds-crimp"]', consensus_styles_json = '{oops' where id = '${id}'`);
        expect((await climb()).tags).toEqual(['holds-crimp']);
      } finally {
        reset();
      }
    });
  });

  it('says whether the territory game is on: yes by default, no when GAME_OFF_GYMS lists the gym', async () => {
    const on = (await (await app.request('/api/gyms/sst', {}, env)).json()) as GymPayload;
    expect(on.gym.game).toBe(true);
    const off = (await (await app.request('/api/gyms/sst', {}, { ...env, GAME_OFF_GYMS: 'sst' })).json()) as GymPayload;
    expect(off.gym.game).toBe(false);
  });

  it('sends only the config the client needs (no anti-abuse thresholds)', async () => {
    const body = (await (await app.request('/api/gyms/sst', {}, env)).json()) as GymPayload;
    expect(Object.keys(body.gym.config)).toEqual(['tierBands', 'atTierPoints']);
    expect(body.gym.config.atTierPoints).toBe(100);
  });

  it('skips a wall with a degenerate polyline instead of failing the whole gym', async () => {
    db.exec(`insert into walls (id, gym_id, source_id, name, polyline_json, iso_geometry_json, display_order)
      values ('sst-wbad', 'sst', 'bad', 'Broken', '[[1,2]]', '{"footprint":"","face":"","cap":"","pins":[],"labelAnchor":[0,0],"bbox":[0,0,0,0]}', 99)`);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const res = await app.request('/api/gyms/sst', {}, env);
      expect(res.status).toBe(200);
      const body = GymPayloadSchema.parse(await res.json());
      expect(body.walls.map((w) => w.name)).toEqual(['Zone 13', 'Zone 14']);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('sst-wbad'));
    } finally {
      warn.mockRestore();
      db.exec(`delete from walls where id = 'sst-wbad'`);
    }
  });

  it('serves zone per wall, null when absent or invalid', async () => {
    db.exec(`update walls set zone_json = '[[0,0],[10,0],[10,10]]' where id = 'sst-w4500'`);
    db.exec(`update walls set zone_json = '[[0,0]]' where id = 'sst-w4501'`);
    try {
      const body = GymPayloadSchema.parse(await (await app.request('/api/gyms/sst', {}, env)).json());
      expect(body.walls.find((w) => w.id === 'sst-w4500')!.zone).toEqual([[0, 0], [10, 0], [10, 10]]);
      expect(body.walls.find((w) => w.id === 'sst-w4501')!.zone).toBeNull();
    } finally {
      db.exec(`update walls set zone_json = null`);
    }
  });

  it('gym payload serves floorLines and parts', async () => {
    const parts = [
      { kind: 'block', poly: [[0, 0], [10, 0], [10, 10]] },
      { kind: 'rib', line: [[0, 0], [5, 5]] },
    ];
    const lines = [[[0, 0], [5, 5], [9, 1]]];
    db.exec(`update gyms set floor_lines_json = '${JSON.stringify(lines)}'`);
    db.exec(`update walls set parts_json = '${JSON.stringify(parts)}' where id = 'sst-w4500'`);
    try {
      const body = GymPayloadSchema.parse(await (await app.request('/api/gyms/sst', {}, env)).json());
      expect(body.gym.floorLines).toEqual(lines);
      expect(body.walls.find((w) => w.id === 'sst-w4500')!.parts).toEqual(parts);
      expect(body.walls.find((w) => w.id === 'sst-w4501')!.parts).toBeNull();
    } finally {
      db.exec(`update gyms set floor_lines_json = null`);
      db.exec(`update walls set parts_json = null`);
    }
  });

  it('gym payload serves the seeded pads, and ignores unreadable ones', async () => {
    db.exec(buildPadsSql('sst', sstPads as never));
    try {
      const body = GymPayloadSchema.parse(await (await app.request('/api/gyms/sst', {}, env)).json());
      expect(Object.keys(body.gym.pads!).sort()).toEqual(Object.keys(sstPads).sort());
      expect(Object.keys(body.gym.pads!)).toHaveLength(6);
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      db.exec(`update gyms set pads_json = '{"sst-r1":{"outline":[[0,0]]}}'`);
      const bad = GymPayloadSchema.parse(await (await app.request('/api/gyms/sst', {}, env)).json());
      expect(bad.gym.pads).toBeUndefined();
      warn.mockRestore();
    } finally {
      db.exec(`update gyms set pads_json = null`);
    }
  });

  // Plastic's spot for each climb, encoded at half wall height: x' = (x - y) cos30, y' = (x + y) / 2 - 20.
  const c30 = Math.cos(Math.PI / 6);
  const expectedPin = (x: number, y: number): [number, number] => [(x - y) * c30, (x + y) * 0.5 - 20];
  const pinRows = (wallId: string) =>
    db.prepare(`select c.id, c.pin_x x, c.pin_y y from climbs c join sets s on s.id = c.set_id
      where s.wall_id = ? and c.removed_at is null order by c.spatial_index`).all(wallId) as { id: string; x: number; y: number }[];

  it('puts each pin at its climb\'s Plastic spot, unsnapped, even on a wall with parts', async () => {
    const row = pinRows('sst-w4500');
    // Ribs far from every climb: a pin snapped to a part would land 1000 units away.
    const parts = [
      { kind: 'rib', line: [[0, -1000], [1000, -1000]] },
      { kind: 'rib', line: [[0, 2000], [1000, 2000]] },
    ];
    db.exec(`update walls set parts_json = '${JSON.stringify(parts)}' where id = 'sst-w4500'`);
    try {
      const body = GymPayloadSchema.parse(await (await app.request('/api/gyms/sst', {}, env)).json());
      const pins = body.walls.find((w) => w.id === 'sst-w4500')!.iso.pins;
      expect(pins).toHaveLength(row.length);
      row.forEach((r, i) => {
        const [sx, sy] = expectedPin(r.x, r.y);
        expect(pins[i]![0]).toBeCloseTo(sx, 0);
        expect(pins[i]![1]).toBeCloseTo(sy, 0);
      });
      // The pins pair with the payload's climbs for the wall in spatial order.
      expect(body.climbs.filter((c) => c.wallId === 'sst-w4500').map((c) => c.id)).toEqual(row.map((r) => r.id));
    } finally {
      db.exec(`update walls set parts_json = null`);
    }
  });

  it('gives a climb added after the import its pin at once (a Plastic sync adds climbs, not iso geometry)', async () => {
    const set = db.prepare(`select c.set_id s, max(c.spatial_index) m from climbs c join sets s on s.id = c.set_id where s.wall_id = 'sst-w4501'`).get() as { s: string; m: number };
    db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
      values ('synced-1', '${set.s}', 'p-new', ${set.m + 1}, 123.4, 56.7, 'V3', 3, '#ff0000', '[]', 0)`);
    try {
      const body = GymPayloadSchema.parse(await (await app.request('/api/gyms/sst', {}, env)).json());
      const wall = body.walls.find((w) => w.id === 'sst-w4501')!;
      const mine = body.climbs.filter((c) => c.wallId === 'sst-w4501');
      expect(wall.iso.pins).toHaveLength(mine.length);
      const i = mine.findIndex((c) => c.id === 'synced-1');
      expect(i).toBe(mine.length - 1);
      const [sx, sy] = expectedPin(123.4, 56.7);
      expect(wall.iso.pins[i]![0]).toBeCloseTo(sx, 0);
      expect(wall.iso.pins[i]![1]).toBeCloseTo(sy, 0);
    } finally {
      db.exec(`delete from climbs where id = 'synced-1'`);
    }
  });

  it('route serves null parts when parts_json is malformed', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    db.exec(`update gyms set floor_lines_json = '{nope'`);
    db.exec(`update walls set parts_json = '{nope' where id = 'sst-w4500'`);
    db.exec(`update walls set parts_json = '[{"kind":"block","poly":[[0,0]]}]' where id = 'sst-w4501'`);
    try {
      const res = await app.request('/api/gyms/sst', {}, env);
      expect(res.status).toBe(200);
      const body = GymPayloadSchema.parse(await res.json());
      expect(body.walls.find((w) => w.id === 'sst-w4500')!.parts).toBeNull();
      expect(body.walls.find((w) => w.id === 'sst-w4501')!.parts).toBeNull();
      expect(body.gym.floorLines).toEqual([]);
    } finally {
      warn.mockRestore();
      db.exec(`update gyms set floor_lines_json = null`);
      db.exec(`update walls set parts_json = null`);
    }
  });

  it('a held FA name reads as no name until the hold is resolved', async () => {
    db.exec(`update climbs set fa_name = 'Rude Line' where id = 'sst-c2234295'`);
    db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('fa', 'sst-c2234295', 1)`);
    try {
      const faName = async () =>
        GymPayloadSchema.parse(await (await app.request('/api/gyms/sst', {}, env)).json()).climbs.find((c) => c.id === 'sst-c2234295')!.faName;
      expect(await faName()).toBeNull();
      db.exec(`update moderation_holds set resolved_at = 2, resolution = 'keep'`);
      expect(await faName()).toBe('Rude Line');
    } finally {
      db.exec(`delete from moderation_holds`);
      db.exec(`update climbs set fa_name = null where id = 'sst-c2234295'`);
    }
  });

  it('a held FA name still shows to its namer, and to no one else', async () => {
    db.exec(`insert into players (id, display_name, birth_year) values ('u-namer', 'Namer', 1990)`);
    db.exec(`update climbs set fa_name = 'Rude Line', fa_user_id = 'u-namer' where id = 'sst-c2234295'`);
    db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('fa', 'sst-c2234295', 1)`);
    try {
      const gym = (await gymBySlug(env.DB, 'sst'))!;
      const faName = async (viewer: string | null) =>
        (await loadGymPayload(env.DB, gym, viewer)).climbs.find((c) => c.id === 'sst-c2234295')!.faName;
      expect(await faName('u-namer')).toBe('Rude Line');
      expect(await faName('u-stranger')).toBeNull();
      expect(await faName(null)).toBeNull();
    } finally {
      db.exec(`delete from moderation_holds`);
      db.exec(`update climbs set fa_name = null, fa_user_id = null where id = 'sst-c2234295'`);
      db.exec(`delete from players where id = 'u-namer'`);
    }
  });

  it('returns 404 JSON for an unknown slug', async () => {
    const res = await app.request('/api/gyms/nope', {}, env);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'gym_not_found' });
  });

  it('rejects a malformed slug with 400', async () => {
    const res = await app.request('/api/gyms/BAD_SLUG!', {}, env);
    expect(res.status).toBe(400);
  });
});

describe('GET /api/gyms/:slug/state', () => {
  it('returns the room state, uncached, with an asOf timestamp', async () => {
    const res = await app.request('/api/gyms/sst/state', {}, env);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = GymStateSchema.parse(await res.json());
    expect(body.layers).toEqual([]);
    expect(body.asOf).toBeGreaterThan(0);
  });

  it('carries the room\'s crewMap through', async () => {
    const crewMap = { sections: [{ regionId: 'r1', name: 'Arch', holder: 'c1', contested: false, challenger: null, standings: [], contributions: [] }], gym: { holder: 'c1', counts: { c1: 1 }, endsAt: 1 } };
    const room = { getState: async () => ({ layers: [], asOf: 5, version: 1, crewMap }) };
    const withCrewMap = { ...env, GYM_ROOM: { idFromName: (n: string) => n, get: () => room } } as unknown as Env;
    const body = GymStateSchema.parse(await (await app.request('/api/gyms/sst/state', {}, withCrewMap)).json());
    expect(body.crewMap).toEqual(crewMap);
  });

  it('returns 404 for an unknown slug', async () => {
    expect((await app.request('/api/gyms/nope/state', {}, env)).status).toBe(404);
  });
});

describe('this week\'s bounties in the gym payload', () => {
  let week = 0;
  const bounty = (id: string, over: { kind?: string; tier?: string; sealed?: number; reward?: number; share?: number; void?: boolean; week?: number } = {}) =>
    db.exec(`insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, climb_id, sealed, reward_xp, share_xp, void_at, created_at)
      values ('${id}', 'sst', ${over.week ?? week}, '${over.tier ?? 'CORE'}', '${over.kind ?? 'climb'}', '${id}', 'sst-w1', null, ${over.sealed ?? 0}, ${over.reward ?? 50}, ${over.share ?? 10}, ${over.void ? 1 : 'null'}, ${week})`);
  const ledger = (id: string, user: string, bountyId: string, xp: number) =>
    db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('${id}', '${user}', 'sst', ${xp}, 'bounty', '${bountyId}', ${Date.now()})`);
  const payload = async (viewer: string | null) => loadGymPayload(d1(db), (await gymBySlug(d1(db), 'sst'))!, viewer);
  const find = async (viewer: string | null, id: string) => (await payload(viewer)).bounties!.find((b) => b.id === id);

  beforeAll(async () => {
    const tz = (db.prepare("select timezone from gyms where id = 'sst'").get() as { timezone: string }).timezone;
    week = weekOf(Date.now(), tz).start;
    for (const u of ['b-ana', 'b-bo', 'b-cy']) db.exec(`insert into players (id, display_name, birth_year) values ('${u}', '${u}', 1990)`);
  });

  it('lists this week\'s bounties, never void ones or other weeks\'', async () => {
    bounty('open1');
    bounty('gone1', { void: true });
    bounty('old1', { week: week - 7 * 86_400_000 });
    const ids = (await payload(null)).bounties!.map((b) => b.id);
    expect(ids).toContain('open1');
    expect(ids).not.toContain('gone1');
    expect(ids).not.toContain('old1');
    expect(await find(null, 'open1')).toEqual({
      id: 'open1', tier: 'CORE', kind: 'climb', wallId: 'sst-w1', climbId: null, sealed: false, rewardXp: 50, shareXp: 10, fullTaken: false, youClaimed: null,
    });
  });

  it('a sealed amount is null signed out and for a viewer who has not claimed it, before and after someone else claims', async () => {
    bounty('seal1', { sealed: 1, reward: 150 });
    expect((await find(null, 'seal1'))?.rewardXp).toBeNull();
    expect((await find('b-bo', 'seal1'))?.rewardXp).toBeNull();
    ledger('bounty:seal1', 'b-ana', 'seal1', 150); // Ana wins the full reward
    expect(await find(null, 'seal1')).toMatchObject({ rewardXp: null, fullTaken: true, youClaimed: null });
    expect(await find('b-bo', 'seal1')).toMatchObject({ rewardXp: null, fullTaken: true, youClaimed: null });
    expect(await find('b-ana', 'seal1')).toMatchObject({ rewardXp: 150, fullTaken: true, youClaimed: 'full' });
    expect(JSON.stringify(await payload(null))).not.toContain('150');
  });

  it('a late sender who took the share sees the sealed amount and youClaimed share', async () => {
    bounty('seal2', { sealed: 1, reward: 100 });
    ledger('bounty:seal2', 'b-ana', 'seal2', 100);
    ledger('bounty:seal2:b-bo', 'b-bo', 'seal2', 10);
    expect(await find('b-bo', 'seal2')).toMatchObject({ rewardXp: 100, fullTaken: true, youClaimed: 'share' });
    expect(await find('b-cy', 'seal2')).toMatchObject({ rewardXp: null, youClaimed: null });
  });

  it('a hold bounty paid under the per-user id reads as full for its holder', async () => {
    bounty('hold1', { kind: 'hold', reward: 40, share: 0 });
    ledger('bounty:hold1:b-ana', 'b-ana', 'hold1', 40);
    expect(await find('b-ana', 'hold1')).toMatchObject({ fullTaken: false, youClaimed: 'full' });
    expect(await find('b-bo', 'hold1')).toMatchObject({ fullTaken: false, youClaimed: null });
  });

  it('serves a signed-out payload publicly (no viewer data in it) and keeps signed-in ones off shared caches', async () => {
    const res = await app.request('/api/gyms/sst', {}, env);
    expect(res.headers.get('cache-control')).toBe('public, max-age=60');
    expect(res.headers.get('vary')).toContain('Cookie');
    const body = GymPayloadSchema.parse(await res.json());
    expect(body.bounties!.every((b) => b.youClaimed === null && (!b.sealed || b.rewardXp === null))).toBe(true);
  });
});

describe('deploy before migration 0018 (no bounties table)', () => {
  it('the gym payload still serves, with no bounties', async () => {
    db.exec('drop table bounties');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await app.request('/api/gyms/sst', {}, env);
    err.mockRestore();
    expect(res.status).toBe(200);
    const body = GymPayloadSchema.parse(await res.json()) as GymPayload;
    expect(body.bounties ?? []).toEqual([]);
    expect(body.walls.length).toBeGreaterThan(0);
  });
});
