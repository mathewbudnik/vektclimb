// ensureBounties: creates a gym's weekly bounties once and voids ones whose wall or set is gone (territory bounties, Task 3).
import { describe, expect, it, vi } from 'vitest';
import type { LayerStateDTO } from '@vekt/shared';
import { ensureBounties } from '../src/bounties';
import { addPlayer, DAY, fixture, NOW } from './sets-fixture';

const WEEK = Date.UTC(2026, 10, 16, 6); // Mon 16 Nov 00:00 CST, the week holding NOW
const layer = (wall: string, tier: LayerStateDTO['tier'], live: number[] = []): LayerStateDTO => ({
  key: `${wall}:${tier}`, unit: wall, unitKind: 'wall', tier, heldPct: 0, contested: false, fading: false,
  holder: live.length ? { userId: 'u1', displayName: 'Ana' } : null,
  standings: live.map((l, i) => ({ userId: `s${i}`, displayName: `S${i}`, live: l })),
});
const allLayers = () => [layer('w1', 'BASE'), layer('w2', 'BASE'), layer('w1', 'CORE'), layer('w2', 'CORE')];
const deps = (layers: LayerStateDTO[] = allLayers()) => ({ layers: async () => layers });

let seq = 0;
function seed(opts: { climbs?: Array<[string, string, number]>; gymConfig?: string } = {}) {
  const f = fixture();
  if (opts.gymConfig !== undefined) f.db.exec(`update gyms set config_json = '${opts.gymConfig}' where id = 'sst'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 10 * DAY}), ('s2', 'w2', 'turf', ${NOW - 10 * DAY})`);
  // [climb id, wall id, grade]: two BASE (V1) and two CORE (V3) climbs, one pair per wall by default.
  const climbs = opts.climbs ?? [['a1', 'w1', 1], ['a2', 'w2', 1], ['b1', 'w1', 3], ['b2', 'w2', 3]];
  for (const [id, wall, grade] of climbs) {
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color)
      values ('${id}', '${wall === 'w1' ? 's1' : 's2'}', ${++seq}, 0, 0, 'V${grade}', ${grade}, 'red')`);
  }
  addPlayer(f.db, 'u1');
  const send = (climb: string, wall: string, over: { counts?: number; repeat?: number; at?: number; tier?: string; hold?: number } = {}) =>
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_repeat, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until)
      values ('x${++seq}', 'c${seq}', 'u1', '${climb}', '${wall === 'w1' ? 's1' : 's2'}', '${wall}', 'sst', 'vekt', ${over.repeat ?? 0}, '${over.tier ?? 'BASE'}', ${over.at ?? NOW}, ${over.at ?? NOW}, 'none', ${over.counts ?? 1}, ${over.hold ?? 'null'})`);
  const rows = () =>
    f.db.prepare('select id, tier, kind, slot, wall_id, climb_id, week_start, void_at from bounties order by id').all() as Array<{
      id: string; tier: string; kind: string; slot: string; wall_id: string; climb_id: string | null; week_start: number; void_at: number | null;
    }>;
  return { f, db: f.env.DB, send, rows };
}

describe('ensureBounties', () => {
  it('creates 2 hold and 2 climb bounties per band on the first call, for the current week', async () => {
    const t = seed();
    await ensureBounties(t.db, 'sst', NOW, deps());
    const rows = t.rows();
    expect(rows).toHaveLength(8);
    for (const tier of ['BASE', 'CORE']) {
      expect(rows.filter((r) => r.tier === tier && r.kind === 'hold').map((r) => r.slot).sort()).toEqual(['h1', 'h2']);
      expect(rows.filter((r) => r.tier === tier && r.kind === 'climb').map((r) => r.slot).sort()).toEqual(['c1', 'c2']);
    }
    expect(new Set(rows.map((r) => r.week_start))).toEqual(new Set([WEEK]));
    expect(rows.every((r) => r.id.startsWith(`sst:${WEEK}:`))).toBe(true);
    expect(rows.every((r) => r.void_at === null)).toBe(true);
  });

  it('a second call creates nothing new', async () => {
    const t = seed();
    await ensureBounties(t.db, 'sst', NOW, deps());
    const before = t.rows();
    await ensureBounties(t.db, 'sst', NOW + DAY, deps());
    expect(t.rows()).toEqual(before);
  });

  it('a gym with no league config still gets bounties', async () => {
    const t = seed({ gymConfig: '{}' });
    await ensureBounties(t.db, 'sst', NOW, deps());
    expect(t.rows().length).toBeGreaterThan(0);
  });

  it('stores a sealed bounty reward and the climb bounty share', async () => {
    const t = seed();
    await ensureBounties(t.db, 'sst', NOW, deps());
    const sealed = t.f.db.prepare('select sealed, reward_xp, share_xp, kind from bounties where tier = ? order by id').all('BASE') as Array<{ sealed: number; reward_xp: number; share_xp: number; kind: string }>;
    expect(sealed.filter((r) => r.sealed === 1)).toHaveLength(1);
    expect(sealed.filter((r) => r.kind === 'hold').every((r) => r.reward_xp === 40 && r.share_xp === 0)).toBe(true);
    expect(sealed.filter((r) => r.kind === 'climb').every((r) => r.share_xp === 10)).toBe(true);
  });

  it('stripping a bounty wall voids its bounties on the next call', async () => {
    const t = seed();
    await ensureBounties(t.db, 'sst', NOW, deps());
    t.f.db.exec(`update sets set status = 'archived', ended_at = ${NOW + 1} where id = 's1'`);
    await ensureBounties(t.db, 'sst', NOW + 2, deps());
    const rows = t.rows();
    expect(rows).toHaveLength(8); // never re-picked
    for (const r of rows) expect(r.void_at).toBe(r.wall_id === 'w1' ? NOW + 2 : null);
  });

  it('a climb bounty is void once its set has ended, even if the wall has a new set', async () => {
    const t = seed();
    await ensureBounties(t.db, 'sst', NOW, deps());
    t.f.db.exec(`update sets set status = 'archived', ended_at = ${NOW + 1} where id = 's1'`);
    t.f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1b', 'w1', 'turf', ${NOW + 1})`);
    await ensureBounties(t.db, 'sst', NOW + 2, deps());
    const rows = t.rows();
    expect(rows.filter((r) => r.wall_id === 'w1' && r.kind === 'climb').every((r) => r.void_at === NOW + 2)).toBe(true);
    expect(rows.filter((r) => r.wall_id === 'w1' && r.kind === 'hold').every((r) => r.void_at === null)).toBe(true);
  });

  it('a void bounty keeps its original void_at on later calls', async () => {
    const t = seed();
    await ensureBounties(t.db, 'sst', NOW, deps());
    t.f.db.exec(`update sets set status = 'archived', ended_at = ${NOW + 1} where id = 's1'`);
    await ensureBounties(t.db, 'sst', NOW + 2, deps());
    await ensureBounties(t.db, 'sst', NOW + 9, deps());
    expect(t.rows().filter((r) => r.wall_id === 'w1').every((r) => r.void_at === NOW + 2)).toBe(true);
  });

  it('never makes a hold bounty on a fresh wall', async () => {
    const t = seed();
    t.f.db.exec(`update sets set status = 'fresh' where id = 's1'`);
    await ensureBounties(t.db, 'sst', NOW, deps());
    expect(t.rows().filter((r) => r.kind === 'hold' && r.wall_id === 'w1')).toEqual([]);
    expect(t.rows().filter((r) => r.kind === 'hold' && r.wall_id === 'w2')).toHaveLength(2);
  });

  it('candidates use counting first sends of this set only', async () => {
    // BASE: a (w1) has 3 sends that do not count, b (w1) has 1 counting send, c (w2) has 2.
    const t = seed({ climbs: [['a', 'w1', 1], ['b', 'w1', 1], ['c', 'w2', 1]] });
    t.send('a', 'w1', { counts: 0 });
    t.send('a', 'w1', { counts: 0 });
    t.send('a', 'w1', { repeat: 1 });
    t.send('b', 'w1');
    t.send('c', 'w2');
    t.send('c', 'w2');
    await ensureBounties(t.db, 'sst', NOW, deps());
    const climbBounties = t.rows().filter((r) => r.kind === 'climb').map((r) => r.climb_id).sort();
    expect(climbBounties).toEqual(['a', 'c']);
  });

  it('a held send does not count until its hold clears', async () => {
    // a (w1) has 2 held sends, b (w1) has 1 clear send, c (w2) has 2 clear sends: a ranks first, so a and c are picked.
    const t = seed({ climbs: [['a', 'w1', 1], ['b', 'w1', 1], ['c', 'w2', 1]] });
    t.send('a', 'w1', { hold: NOW + DAY });
    t.send('a', 'w1', { hold: NOW + DAY });
    t.send('b', 'w1', { hold: NOW - 1 });
    t.send('c', 'w2');
    t.send('c', 'w2');
    await ensureBounties(t.db, 'sst', NOW, deps());
    expect(t.rows().filter((r) => r.kind === 'climb').map((r) => r.climb_id).sort()).toEqual(['a', 'c']);
  });

  it('a held send last week does not rank a hold wall', async () => {
    const t = seed({ climbs: [['a1', 'w1', 1], ['a2', 'w2', 1]] });
    t.send('a1', 'w1', { at: WEEK - DAY });
    t.send('a2', 'w2', { at: WEEK - DAY, hold: NOW + DAY });
    t.send('a2', 'w2', { at: WEEK - DAY, hold: NOW + DAY });
    await ensureBounties(t.db, 'sst', NOW, { layers: async () => [layer('w1', 'BASE'), layer('w2', 'BASE')] });
    expect(t.rows().filter((r) => r.kind === 'hold').map((r) => [r.slot, r.wall_id])).toEqual([['h1', 'w1'], ['h2', 'w2']]);
  });

  it('last week counting sends rank hold walls', async () => {
    const t = seed({ climbs: [['a1', 'w1', 1], ['a2', 'w2', 1]] });
    t.send('a2', 'w2', { at: WEEK - DAY });
    t.send('a2', 'w2', { at: WEEK - DAY });
    t.send('a1', 'w1', { at: WEEK - DAY, counts: 0 });
    const layers = [layer('w1', 'BASE'), layer('w2', 'BASE')];
    await ensureBounties(t.db, 'sst', NOW, { layers: async () => layers });
    const holds = t.rows().filter((r) => r.kind === 'hold');
    expect(holds.map((r) => [r.slot, r.wall_id])).toEqual([['h1', 'w2'], ['h2', 'w1']]);
  });

  it('ignores region layers and layers of walls with no live set', async () => {
    const t = seed({ climbs: [] });
    t.f.db.exec(`update sets set status = 'archived', ended_at = 1 where id = 's2'`);
    const region: LayerStateDTO = { ...layer('r1', 'BASE'), unitKind: 'region' };
    await ensureBounties(t.db, 'sst', NOW, deps([region, layer('w1', 'BASE'), layer('w2', 'BASE')]));
    expect(t.rows().map((r) => [r.kind, r.wall_id])).toEqual([['hold', 'w1']]);
  });

  it('walls scored as part of a region take the region layer when they have none of their own', async () => {
    const t = seed({ climbs: [] });
    t.f.db.exec(`insert into regions (id, gym_id, name, wall_ids_json) values ('r1', 'sst', 'Zones', '["w1","w2"]')`);
    t.f.db.exec(`update walls set region_id = 'r1' where id in ('w1', 'w2')`);
    const region: LayerStateDTO = { ...layer('r1', 'BASE', [100, 10]), unitKind: 'region' };
    await ensureBounties(t.db, 'sst', NOW, deps([region]));
    expect(t.rows().filter((r) => r.kind === 'hold').map((r) => r.wall_id).sort()).toEqual(['w1', 'w2']);
  });

  it("a wall's own layer wins over its region's", async () => {
    const t = seed({ climbs: [] });
    t.f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('w3', 'sst', 'Third', '[]', '{}', 2)`);
    t.f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s3', 'w3', 'turf', ${NOW - 10 * DAY})`);
    t.f.db.exec(`insert into regions (id, gym_id, name, wall_ids_json) values ('r1', 'sst', 'Zones', '["w1","w2"]')`);
    t.f.db.exec(`update walls set region_id = 'r1' where id in ('w1', 'w2')`);
    // The region is uncontested; w1's own layer and w3 are contested, so they rank first.
    const region: LayerStateDTO = { ...layer('r1', 'BASE', [100, 10]), unitKind: 'region' };
    await ensureBounties(t.db, 'sst', NOW, deps([region, layer('w1', 'BASE', [100, 90]), layer('w3', 'BASE', [100, 80])]));
    expect(t.rows().filter((r) => r.kind === 'hold').map((r) => r.wall_id).sort()).toEqual(['w1', 'w3']);
  });

  it('a contested layer is picked first (holder and top two standings reach the engine)', async () => {
    const t = seed({ climbs: [] });
    t.f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('w3', 'sst', 'Third', '[]', '{}', 2)`);
    t.f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s3', 'w3', 'turf', ${NOW - 10 * DAY})`);
    const layers = [layer('w1', 'BASE', [100, 10]), layer('w2', 'BASE', [100, 90]), layer('w3', 'BASE', [100, 80])];
    await ensureBounties(t.db, 'sst', NOW, { layers: async () => layers });
    expect(t.rows().map((r) => r.wall_id).sort()).toEqual(['w2', 'w3']);
  });

  it('a layers() failure is logged, not thrown, and creates nothing', async () => {
    const t = seed();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(ensureBounties(t.db, 'sst', NOW, { layers: async () => { throw new Error('room down'); } })).resolves.toBeUndefined();
    expect(err).toHaveBeenCalled();
    err.mockRestore();
    expect(t.rows()).toEqual([]);
  });

  it('an unknown gym is a no-op', async () => {
    const t = seed();
    await expect(ensureBounties(t.db, 'nope', NOW, deps())).resolves.toBeUndefined();
  });
});
