// GymRoom: the per-gym territory cache (spec §5, §7), against in-memory storage, the node:sqlite D1 shim
// and fake sockets.
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, HANDICAP, weekOf } from '@vekt/engine';
import { CREW_MAX_MEMBERS, defaultInk, type LiveMessage } from '@vekt/shared';
import { GymRoom } from '../src/gym-room';
import type { Env } from '../src/index';
import { d1, migratedDb } from './d1';

const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 10, 18, 18, 0, 0);

class FakeStorage {
  data = new Map<string, unknown>();
  /** Yield to the event loop on writes, so overlapping calls really interleave. */
  slow = false;
  alarm: number | null = null;
  async get(k: string) {
    return this.data.get(k);
  }
  async put(k: string | Record<string, unknown>, v?: unknown) {
    if (this.slow) await new Promise((r) => setTimeout(r, 1));
    if (typeof k === 'string') this.data.set(k, v);
    else for (const [key, val] of Object.entries(k)) this.data.set(key, val);
  }
  async delete(keys: string[]) {
    for (const k of keys) this.data.delete(k);
  }
  async list({ prefix }: { prefix: string }) {
    return new Map([...this.data].filter(([k]) => k.startsWith(prefix)));
  }
  async getAlarm() {
    return this.alarm;
  }
  async setAlarm(t: number) {
    this.alarm = t;
  }
}

class FakeSocket {
  sent: LiveMessage[] = [];
  send(m: string) {
    this.sent.push(JSON.parse(m));
  }
}

let db: DatabaseSync;
let storage: FakeStorage;
let sockets: FakeSocket[];

const room = (name: string | null = 'sst') =>
  new GymRoom(
    { id: { name: name ?? undefined }, storage, getWebSockets: () => sockets } as unknown as DurableObjectState,
    { DB: d1(db) } as Env,
  );

const asc = (id: string, user: string, climb: string, set = 's1', wall = 'w1') => ({
  id, userId: user, climbId: climb, wallId: wall, setId: set, tierAtSend: 'BASE' as const,
  isFlash: false, isRepeat: false, effectiveAt: Date.now() - HOUR, countsForTerritory: true,
});

function insertAscent(a: ReturnType<typeof asc>, o: { counts?: number; holdUntil?: number | null } = {}) {
  db.prepare(
    `insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat,
       tier_at_send, logged_at, effective_at, geo_status, hold_until, counts_for_territory)
     values (?, ?, ?, ?, ?, ?, 'sst', 'vekt', 0, 0, 'BASE', ?, ?, 'verified', ?, ?)`,
  ).run(a.id, `c-${a.id}`, a.userId, a.climbId, a.setId, a.wallId, a.effectiveAt, a.effectiveAt, o.holdUntil ?? null, o.counts ?? 1);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  db = migratedDb();
  storage = new FakeStorage();
  sockets = [];
  db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
    ('sst', 'sst', 'SST', 'America/Chicago', 29.77, -95.37, '{}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
  db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values
    ('w1', 'sst', 'Arch', '[]', '{}', 0), ('w2', 'sst', 'Cave', '[]', '{}', 1)`);
  db.exec(`insert into sets (id, wall_id, status, started_at) values
    ('s1', 'w1', 'turf', ${T0 - 20 * 24 * HOUR}), ('s2', 'w2', 'fresh', ${T0 - 24 * HOUR})`);
  const climbs = ['a', 'b', 'c', 'd'].map((n, i) => `('${n}', 's1', ${i}, 0, 0, 'V1', 1, '#000')`);
  climbs.push(`('ung', 's1', 9, 0, 0, 'V?', null, '#000')`, `('f', 's2', 0, 0, 0, 'V1', 1, '#000')`);
  db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values ${climbs.join(', ')}`);
  db.exec(`insert into players (id, display_name) values ('ua', 'Ada'), ('ub', 'Bo')`);
});
afterEach(() => vi.useRealTimers());

const send = async (r: GymRoom, list: ReturnType<typeof asc>[]) => {
  for (const a of list) insertAscent(a);
  return r.applyAscents(list);
};

describe('GymRoom layer_events (the replay history)', () => {
  const events = () => db.prepare('select type, user_id, prev_user_id, layer_key, tier from layer_events order by rowid').all();

  it('writes held when a layer gets its first holder, but nothing for the warm-up build', async () => {
    await send(room(), [asc('1', 'ua', 'a')]);
    expect(events()).toEqual([{ type: 'held', user_id: 'ua', prev_user_id: null, layer_key: 'w1', tier: 'BASE' }]);
  });

  it('an overtake writes held for the new holder and lost for the old one', async () => {
    const r = room();
    await send(r, [asc('1', 'ua', 'a')]);
    await send(r, [asc('2', 'ub', 'a'), asc('3', 'ub', 'b'), asc('4', 'ub', 'c')]);
    expect(events().slice(1)).toEqual([
      { type: 'held', user_id: 'ub', prev_user_id: 'ua', layer_key: 'w1', tier: 'BASE' },
      { type: 'lost', user_id: 'ua', prev_user_id: 'ub', layer_key: 'w1', tier: 'BASE' },
    ]);
  });

  it('a send that keeps the holder writes nothing', async () => {
    const r = room();
    await send(r, [asc('1', 'ua', 'a'), asc('2', 'ua', 'b')]);
    const n = events().length;
    await send(r, [asc('3', 'ua', 'c')]);
    expect(events()).toHaveLength(n);
  });

  it('a failed persist does not leave events behind: the retry records each one once', async () => {
    const r = room();
    await send(r, [asc('1', 'ua', 'a')]);
    const n = events().length;
    const persist = vi.spyOn(r as unknown as { persist: () => Promise<void> }, 'persist').mockRejectedValueOnce(new Error('storage down'));
    const overtake = [asc('2', 'ub', 'a'), asc('3', 'ub', 'b'), asc('4', 'ub', 'c')];
    for (const a of overtake) insertAscent(a);
    await expect(r.applyAscents(overtake)).rejects.toThrow('storage down');
    vi.setSystemTime(T0 + 60_000); // the retry happens later, so its events carry a later time
    await r.rebuild();
    persist.mockRestore();
    expect(events().slice(n)).toEqual([
      { type: 'held', user_id: 'ub', prev_user_id: 'ua', layer_key: 'w1', tier: 'BASE' },
      { type: 'lost', user_id: 'ua', prev_user_id: 'ub', layer_key: 'w1', tier: 'BASE' },
    ]);
  });

  it('the rebuild after a purge writes no event that names the purged player', async () => {
    const r = room();
    await send(r, [asc('1', 'ua', 'a'), asc('2', 'ua', 'b')]);
    await send(r, [asc('3', 'ub', 'c')]);
    const n = events().length;
    // What purgeDeleted does to ua's rows (deleted_at first, so the ledger guard lets them go).
    db.exec(`update players set deleted_at = ${T0 - 31 * 24 * HOUR} where id = 'ua'`);
    db.exec(`delete from ascents where user_id = 'ua'`);
    db.exec(`update layer_events set user_id = null where user_id = 'ua'`);
    db.exec(`update layer_events set prev_user_id = null where prev_user_id = 'ua'`);
    db.exec(`delete from players where id = 'ua'`);
    await r.rebuild();
    expect(events().slice(n)).toEqual([{ type: 'held', user_id: 'ub', prev_user_id: null, layer_key: 'w1', tier: 'BASE' }]);
  });

  it('switching the handicap on moves holders without saying anybody took a wall, and what comes after counts again', async () => {
    const r = room();
    // Four sends against three flashes: 400 to 360 as before, and the best three put Bo ahead with the handicap.
    await send(r, [asc('1', 'ua', 'a'), asc('2', 'ua', 'b'), asc('3', 'ua', 'c'), asc('4', 'ua', 'd')]);
    const flashes = [asc('5', 'ub', 'a'), asc('6', 'ub', 'b'), asc('7', 'ub', 'c')].map((a) => ({ ...a, isFlash: true }));
    await send(r, flashes);
    db.exec(`update ascents set is_flash = 1 where user_id = 'ub'`);
    const holder = async () => (await r.getState()).layers.find((l) => l.unit === 'w1')?.holder?.userId;
    expect(await holder()).toBe('ua');
    const n = events().length;
    db.exec(`update gyms set config_json = '${JSON.stringify({ ...DEFAULT_CONFIG, handicap: HANDICAP })}'`);
    const diffs = await r.rebuild();
    expect([await holder(), events().length, diffs.map((d) => d.flipped)]).toEqual(['ub', n, [false]]);
    // Bo's sends go: a real change, and it is written down.
    db.exec(`update ascents set counts_for_territory = 0 where user_id = 'ub'`);
    await r.rebuild();
    expect(events().slice(n).map((e) => (e as { type: string }).type)).toEqual(['held', 'lost']);
  });

  it('a wall taken by the first log after the handicap went on, into a room that was asleep, is still a capture', async () => {
    await send(room(), [asc('1', 'ua', 'a')]);
    db.exec(`update gyms set config_json = '${JSON.stringify({ ...DEFAULT_CONFIG, handicap: HANDICAP })}'`);
    const n = events().length;
    const diffs = await send(room(), [asc('2', 'ub', 'a'), asc('3', 'ub', 'b')]);
    expect(diffs.map((d) => [d.before?.holder?.userId, d.after.holder?.userId, d.flipped])).toEqual([['ua', 'ub', true]]);
    expect(events().slice(n).map((e) => (e as { type: string }).type)).toEqual(['held', 'lost']);
  });

  it('a failed write is logged and does not fail the recompute', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    db.exec('drop table layer_events');
    const diffs = await send(room(), [asc('1', 'ua', 'a')]);
    expect(diffs).toHaveLength(1);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});

describe('GymRoom.applyAscents', () => {
  it('two sends from A create the layer with holder A', async () => {
    const diffs = await send(room(), [asc('1', 'ua', 'a'), asc('2', 'ua', 'b')]);
    expect(diffs).toHaveLength(1);
    expect(diffs[0]).toMatchObject({ key: 'w1', before: null, flipped: true });
    expect(diffs[0]!.after).toMatchObject({
      unit: 'w1', unitKind: 'wall', holder: { userId: 'ua', displayName: 'Ada' }, heldPct: 1,
    });
  });

  it("B's larger total flips the holder", async () => {
    const r = room();
    await send(r, [asc('1', 'ua', 'a')]);
    const diffs = await send(r, [asc('2', 'ub', 'a'), asc('3', 'ub', 'b'), asc('4', 'ub', 'c')]);
    expect(diffs[0]).toMatchObject({ flipped: true });
    expect(diffs[0]!.before!.holder!.userId).toBe('ua');
    expect(diffs[0]!.after.holder!.userId).toBe('ub');
    expect(diffs[0]!.after.standings.map((s) => s.displayName)).toEqual(['Bo', 'Ada']);
  });

  it('a send that keeps the same holder is a diff but not a flip', async () => {
    const r = room();
    await send(r, [asc('1', 'ua', 'a'), asc('2', 'ua', 'b')]);
    const diffs = await send(r, [asc('3', 'ua', 'c')]);
    expect(diffs[0]).toMatchObject({ flipped: false });
  });

  it('getState after a restart equals the state before, with the same names', async () => {
    const before = await (async () => {
      const r = room();
      await send(r, [asc('1', 'ua', 'a'), asc('2', 'ub', 'b')]);
      return r.getState();
    })();
    const noDb = new GymRoom(
      { id: { name: 'sst' }, storage, getWebSockets: () => sockets } as unknown as DurableObjectState,
      { DB: d1(db) } as Env,
    );
    expect(await noDb.getState()).toEqual(before);
    expect(before.version).toBeGreaterThan(0);
  });

  it('a WebSocket client receives a diff after applyAscents', async () => {
    const ws = new FakeSocket();
    sockets = [ws];
    await send(room(), [asc('1', 'ua', 'a')]);
    // The diff, then the area and gym summary it moved.
    expect(ws.sent.map((m) => m.type)).toEqual(['diff', 'territory']);
    expect(ws.sent[0]).toMatchObject({ type: 'diff', diffs: [{ key: 'w1', flipped: true }] });
  });

  it('a send that changes nothing broadcasts nothing', async () => {
    const r = room();
    await send(r, [asc('1', 'ua', 'a')]);
    const ws = new FakeSocket();
    sockets = [ws];
    await r.applyAscents([asc('1', 'ua', 'a')]);
    expect(ws.sent).toEqual([]);
  });

  it('onSetEvent rebuilds and broadcasts the set event', async () => {
    const r = room();
    await send(r, [asc('1', 'ua', 'a')]);
    const ws = new FakeSocket();
    sockets = [ws];
    db.exec(`update sets set status = 'archived', ended_at = ${T0} where id = 's1'`);
    const event = { type: 'reset' as const, wallId: 'w1', setId: 's1', at: T0 };
    await r.onSetEvent(event);
    expect(ws.sent[0]).toEqual({ type: 'set', event });
    expect((await r.getState()).layers).toEqual([]);
  });

  it('a set put back up (Reset plan) has its holder again, with no replay event and no "took the wall"', async () => {
    const r = room();
    await send(r, [asc('1', 'ua', 'a')]);
    const took = () => (db.prepare('select count(*) as n from layer_events').get() as { n: number }).n;
    db.exec(`update sets set status = 'archived', ended_at = ${T0} where id = 's1'`);
    await r.onSetEvent({ type: 'reset', wallId: 'w1', setId: 's1', at: T0 });
    const before = took();
    const ws = new FakeSocket();
    sockets = [ws];
    db.exec("update sets set status = 'turf', ended_at = null where id = 's1'");
    await r.onSetEvent({ type: 'restored', wallId: 'w1', setId: 's1', at: T0 });
    expect((await r.getState()).layers).toMatchObject([{ key: 'w1', holder: { userId: 'ua' } }]);
    expect(took()).toBe(before);
    expect(ws.sent.map((m) => m.type)).not.toContain('diff');
  });
});

describe('GymRoom: one holder per wall', () => {
  const events = () => db.prepare('select type, user_id, layer_key, unit, tier from layer_events order by rowid').all();
  /** Sends inserted at a tier of their own (insertAscent writes BASE), then applied. */
  const sendAt = async (r: GymRoom, tier: string, list: ReturnType<typeof asc>[]) => {
    for (const a of list) {
      insertAscent(a);
      db.prepare('update ascents set tier_at_send = ? where id = ?').run(tier, a.id);
    }
    return r.applyAscents(list.map((a) => ({ ...a, tierAtSend: tier as 'BASE' })));
  };

  it('a BASE and a PRIME climber on one wall share one layer, and the territory has one entry', async () => {
    const r = room();
    await sendAt(r, 'BASE', [asc('1', 'ua', 'a')]);
    await sendAt(r, 'PRIME', [asc('2', 'ub', 'b')]);
    const state = await r.getState();
    expect(state.layers).toHaveLength(1);
    const [l] = state.layers;
    expect(l).toMatchObject({ key: 'w1', unit: 'w1', holder: { userId: 'ua' } });
    expect(l).not.toHaveProperty('tier');
    expect(l!.standings.map((s) => s.userId).sort()).toEqual(['ua', 'ub']);
    expect(state.territory).toHaveLength(1);
    expect(state.territory![0]).not.toHaveProperty('tier');
  });

  it('layer_events are keyed by the wall and carry each climber\'s latest tier on it', async () => {
    const r = room();
    await sendAt(r, 'PRIME', [asc('1', 'ua', 'a')]); // the wall has no PRIME climbs: scored at-tier, 100
    await sendAt(r, 'BASE', [asc('2', 'ub', 'b'), asc('3', 'ub', 'c'), asc('4', 'ub', 'd')]); // 300 at BASE takes it, uncontested
    expect(events()).toEqual([
      { type: 'held', user_id: 'ua', layer_key: 'w1', unit: 'w1', tier: 'PRIME' },
      { type: 'held', user_id: 'ub', layer_key: 'w1', unit: 'w1', tier: 'BASE' },
      { type: 'lost', user_id: 'ua', layer_key: 'w1', unit: 'w1', tier: 'PRIME' },
    ]);
  });

  it('heldAt returns one row per wall, with the holder\'s latest tier there', async () => {
    const r = room();
    await sendAt(r, 'CORE', [asc('1', 'ua', 'a')]);
    await sendAt(r, 'BASE', [asc('2', 'ub', 'b')]);
    expect(await r.heldAt(T0 + 1)).toEqual([{ userId: 'ua', wallId: 'w1', tier: 'CORE' }]);
  });

  it('a loss by a player with no counted send left on the wall stores their placed tier', async () => {
    const r = room();
    await send(r, [asc('1', 'ua', 'a'), asc('2', 'ua', 'b')]);
    await send(r, [asc('3', 'ub', 'c')]);
    db.exec(`insert into player_tiers (user_id, gym_id, tier, provisional, promoted_at) values ('ua', 'sst', 'APEX', 0, ${T0})`);
    // Ada's sends stop counting: she loses the wall with no send of hers left to read a tier from.
    db.exec(`update ascents set counts_for_territory = 0 where user_id = 'ua'`);
    await r.rebuild();
    expect(events().filter((e) => (e as { type: string }).type === 'lost')).toEqual([
      { type: 'lost', user_id: 'ua', layer_key: 'w1', unit: 'w1', tier: 'APEX' },
    ]);
  });

  it('a room saved with per-tier layers rebuilds to wall layers on load, writing no replay events', async () => {
    await send(room(), [asc('1', 'ua', 'a')]);
    const n = events().length;
    // What a room saved before one holder per wall looks like: `w1:BASE` layers with a tier, four territories, tf 3.
    const saved = storage.data.get('l:w1') as Record<string, unknown>;
    storage.data.delete('l:w1');
    storage.data.set('l:w1:BASE', { ...saved, key: 'w1:BASE', tier: 'BASE' });
    const meta = storage.data.get('meta') as { version: number; keys: string[] };
    storage.data.set('meta', { ...meta, keys: ['w1:BASE'] });
    const t = storage.data.get('t') as { territory: object[] };
    storage.data.set('t', { ...t, territory: ['BASE', 'CORE', 'PRIME', 'APEX'].map((tier) => ({ ...t.territory[0], tier })) });
    storage.data.set('tf', 3);

    const state = await room().getState();
    expect(state.layers.map((l) => l.key)).toEqual(['w1']);
    expect(state.layers[0]!.holder?.userId).toBe('ua');
    expect(state.territory).toHaveLength(1);
    expect(state.version).toBeGreaterThan(meta.version);
    expect(storage.data.has('l:w1:BASE')).toBe(false);
    expect(events()).toHaveLength(n);
  });
});

describe('GymRoom slug', () => {
  it('works without ctx.id.name once the route has passed the slug, and remembers it across restarts', async () => {
    insertAscent(asc('1', 'ua', 'a'));
    const first = await room(null).getState('sst');
    expect(first.layers.map((l) => l.key)).toEqual(['w1']);
    // New instance, no name, no slug argument: read back from storage (the alarm path).
    const again = room(null);
    await expect(again.rebuild()).resolves.toEqual([]);
    expect((await again.getState()).layers).toEqual(first.layers);
  });

  it('fails clearly when no slug is known anywhere', async () => {
    await expect(room(null).getState()).rejects.toThrow(/slug/);
  });
});

describe('GymRoom serialization', () => {
  it('overlapping applyAscents persist the newest state and broadcast one flip', async () => {
    storage.slow = true;
    const ws = new FakeSocket();
    sockets = [ws];
    insertAscent(asc('3', 'ub', 'c')); // B already on the board when the room wakes
    const r = room();
    const mine = [asc('1', 'ua', 'a'), asc('2', 'ua', 'b')];
    for (const a of mine) insertAscent(a);
    const theirs = [asc('3', 'ub', 'c')];
    await Promise.all([r.applyAscents(mine), r.applyAscents(theirs), r.applyAscents([])]);

    const state = await r.getState();
    const meta = storage.data.get('meta') as { version: number };
    expect(meta.version).toBe(state.version);
    const persisted = [...storage.data].filter(([k]) => k.startsWith('l:')).map(([, v]) => v);
    expect(persisted).toEqual(state.layers);
    expect(state.layers[0]!.holder!.userId).toBe('ua');
    const flips = ws.sent.flatMap((m) => (m.type === 'diff' ? m.diffs.filter((d) => d.flipped) : []));
    expect(flips).toHaveLength(1);
    expect(flips[0]!.before!.holder!.userId).toBe('ub');
  });
});

describe('GymRoom loader', () => {
  it('leaves out held, non-counting, fresh-set and ungraded rows', async () => {
    insertAscent(asc('ok', 'ua', 'a'));
    insertAscent(asc('held', 'ub', 'b'), { holdUntil: T0 + HOUR });
    insertAscent(asc('nocount', 'ub', 'c'), { counts: 0 });
    insertAscent(asc('fresh', 'ub', 'f', 's2', 'w2'));
    insertAscent(asc('ungraded', 'ub', 'ung'));
    const { layers } = await room().getState();
    expect(layers.map((l) => l.key)).toEqual(['w1']);
    expect(layers[0]!.standings.map((s) => s.userId)).toEqual(['ua']);
  });
});

describe('GymRoom alarm', () => {
  it('counts a held send once its hold has passed, recomputes placement and re-arms', async () => {
    const r = room();
    insertAscent(asc('1', 'ua', 'a'));
    insertAscent(asc('held', 'ub', 'b'), { holdUntil: T0 + HOUR });
    expect((await r.getState()).layers[0]!.standings.map((s) => s.userId)).toEqual(['ua']);
    expect(db.prepare('select * from player_tiers where user_id = ?').get('ub')).toBeUndefined();

    vi.setSystemTime(T0 + 2 * HOUR);
    const ws = new FakeSocket();
    sockets = [ws];
    await r.alarm();

    const standings = (await r.getState()).layers[0]!.standings.map((s) => s.userId);
    expect(standings).toContain('ub');
    expect(db.prepare('select tier from player_tiers where user_id = ?').get('ub')).toMatchObject({ tier: 'BASE' });
    expect(ws.sent[0]).toMatchObject({ type: 'diff' });
    expect(storage.alarm).toBe(T0 + 2 * HOUR + 15 * 60_000);
  });

  it('a gym with the game off does not keep a 15-minute alarm or reread D1 on it (be-perf-8)', async () => {
    const off = new GymRoom(
      { id: { name: 'sst' }, storage, getWebSockets: () => sockets } as unknown as DurableObjectState,
      { DB: d1(db), GAME_OFF_GYMS: 'sst' } as Env,
    );
    await off.getState();
    expect(storage.alarm).toBeNull();
    storage.alarm = T0; // armed before the game was turned off
    const loads = vi.spyOn(off as unknown as { loadContext: () => Promise<unknown> }, 'loadContext');
    vi.setSystemTime(T0 + HOUR);
    await off.alarm();
    expect(loads).not.toHaveBeenCalled();
    expect(storage.alarm).toBe(T0); // not re-armed (the runtime clears a fired alarm)
  });

  it('keeps no weekly previous-holder snapshots nothing reads (be-data-11)', async () => {
    const r = room();
    insertAscent(asc('1', 'ua', 'a'));
    await r.alarm();
    vi.setSystemTime(T0 + 8 * 24 * HOUR);
    await r.alarm();
    expect([...storage.data.keys()].filter((k) => k.startsWith('prevAt:') || k === 'snapWeek')).toEqual([]);
  });

  it('a room woken from storage by the alarm reads the gym from D1 once, not twice (be-data-5)', async () => {
    insertAscent(asc('1', 'ua', 'a'));
    await room().getState(); // saves the room
    const cold = room();
    const loads = vi.spyOn(cold as unknown as { loadContext: () => Promise<unknown> }, 'loadContext');
    vi.setSystemTime(T0 + HOUR);
    await cold.alarm();
    expect(loads).toHaveBeenCalledTimes(1);
    expect((await cold.getState()).layers[0]!.standings.map((s) => s.userId)).toEqual(['ua']);
  });
});

describe('GymRoom alarm: climb bounties for released holds', () => {
  const WEEK = Date.UTC(2026, 10, 16, 6); // Mon 16 Nov 00:00 CST, the week holding T0
  const bounty = `sst:${WEEK}:BASE:c1`;
  const rows = () => db.prepare(`select id, user_id, xp, created_at from xp_ledger where kind = 'bounty'`).all();
  beforeEach(() => {
    db.exec(`insert into bounties (id, gym_id, week_start, tier, kind, slot, wall_id, climb_id, reward_xp, share_xp, created_at)
      values ('${bounty}', 'sst', ${WEEK}, 'BASE', 'climb', 'c1', 'w1', 'b', 50, 10, 1)`);
  });

  it('pays nothing while held, then the full once the hold passes, stamped at the send time', async () => {
    const r = room();
    const held = asc('held', 'ub', 'b');
    insertAscent(held, { holdUntil: T0 + HOUR });
    await r.alarm();
    expect(rows()).toEqual([]);

    vi.setSystemTime(T0 + 2 * HOUR);
    await r.alarm();
    expect(rows()).toEqual([{ id: `bounty:${bounty}`, user_id: 'ub', xp: 50, created_at: held.effectiveAt }]);

    vi.setSystemTime(T0 + 3 * HOUR);
    await r.alarm();
    expect(rows()).toHaveLength(1);
  });

  it('gives the share when someone else already took the full, and skips repeats', async () => {
    const r = room();
    db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('bounty:${bounty}', 'ua', 'sst', 50, 'bounty', '${bounty}', 1)`);
    insertAscent(asc('held', 'ub', 'b'), { holdUntil: T0 + HOUR });
    insertAscent(asc('rep', 'ub', 'b'), { holdUntil: T0 + HOUR });
    db.exec(`update ascents set is_repeat = 1 where id = 'rep'`);
    await r.alarm(); // first tick sets lastTick = T0
    vi.setSystemTime(T0 + 2 * HOUR);
    await r.alarm();
    expect(rows().map((x) => (x as { id: string }).id).sort()).toEqual([`bounty:${bounty}`, `bounty:${bounty}:ub`]);
  });

  it('a send whose league week closed while it was held is paid in the current week, not the closed one (be-data-10)', async () => {
    const { endsAt } = weekOf(T0, 'America/Chicago');
    vi.setSystemTime(endsAt - HOUR);
    const r = room();
    await r.alarm(); // first tick sets lastTick
    insertAscent({ ...asc('held', 'ub', 'b'), effectiveAt: endsAt - 2 * HOUR }, { holdUntil: endsAt + HOUR });
    vi.setSystemTime(endsAt + 2 * HOUR);
    await r.alarm();
    expect(rows()).toEqual([{ id: `bounty:${bounty}`, user_id: 'ub', xp: 50, created_at: endsAt + 2 * HOUR }]);
  });
});

describe('GymRoom territory', () => {
  /** Two walls in one area, each on its own turf set, so each can be held by a different player. */
  function twoWallArea() {
    db.exec(`insert into regions (id, gym_id, name, wall_ids_json, override) values ('r1', 'sst', 'Middle island', '["w1","w3"]', 0)`);
    db.exec(`update walls set region_id = 'r1' where id = 'w1'`);
    db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order, region_id) values ('w3', 'sst', 'Zone 3', '[]', '{}', 2, 'r1')`);
    db.exec(`insert into sets (id, wall_id, status, started_at) values ('s3', 'w3', 'turf', ${T0 - 20 * 24 * HOUR})`);
    db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values
      ('x', 's3', 0, 0, 0, 'V1', 1, '#000'), ('y', 's3', 1, 0, 0, 'V1', 1, '#000')`);
  }
  const at = (n: number) => T0 - n * HOUR;
  const area = (t: { areas: { regionId: string }[] }) => t.areas.find((a) => a.regionId === 'r1')! as never as { holder: string | null; counts: Record<string, number>; open: number; name: string };
  const base = async (r: GymRoom) => (await r.getState()).territory![0]!;

  it('live snapshot carries territory and keeps a tied area with its previous holder across recomputes', async () => {
    twoWallArea();
    const r = room();
    // Bo reaches his wall first, Ada hers an hour later: one wall each, so the area and the gym tie.
    await send(r, [{ ...asc('1', 'ub', 'x', 's3', 'w3'), effectiveAt: at(3) }]);
    await send(r, [{ ...asc('2', 'ua', 'a'), effectiveAt: at(2) }]);
    let t = await base(r);
    expect(area(t)).toMatchObject({ name: 'Middle island', holder: 'ub', counts: { ua: 1, ub: 1 }, open: 0 });
    expect(t.gym.holder).toBe('ub');

    // Bo adds a send on his wall. His wall is now "reached" later than Ada's, so a fresh tie-break would
    // hand the area to Ada. The tie stays with the previous holder instead.
    await send(r, [{ ...asc('3', 'ub', 'y', 's3', 'w3'), effectiveAt: at(1) }]);
    t = await base(r);
    expect(area(t).holder).toBe('ub');
    expect(t.gym.holder).toBe('ub');

    // A rebuild from D1 (no cached context) still keeps it: the previous holders are in storage.
    await r.rebuild();
    expect(area(await base(r)).holder).toBe('ub');

    const state = await r.getState();
    expect(state.sides).toMatchObject({ ua: { name: 'Ada', crew: false }, ub: { name: 'Bo', crew: false } });
    expect(state.timeZone).toBe('America/Chicago');
    expect(state.territory).toHaveLength(1);
  });

  it('a new room reads the same territory back from storage', async () => {
    twoWallArea();
    const r = room();
    await send(r, [asc('1', 'ub', 'x', 's3', 'w3'), asc('2', 'ua', 'a')]);
    const before = await r.getState();
    const noDb = new GymRoom({ id: { name: 'sst' }, storage, getWebSockets: () => sockets } as unknown as DurableObjectState, { DB: d1(db) } as Env);
    expect(await noDb.getState()).toEqual(before);
  });

  it('a territory saved in an older format (no ranked) is rebuilt on load', async () => {
    twoWallArea();
    const first = room();
    await send(first, [asc('1', 'ub', 'x', 's3', 'w3'), asc('2', 'ua', 'a')]);
    const want = (area(await base(first)) as unknown as { ranked: string[] }).ranked;
    expect(want).toHaveLength(2);
    // What a room saved before `ranked` existed looks like: no format marker, no ranked.
    const old = structuredClone(storage.data.get('t')) as { territory: { areas: { ranked?: string[] }[] }[] };
    for (const t of old.territory) for (const a of t.areas) delete a.ranked;
    storage.data.set('t', old);
    storage.data.delete('tf');
    const a = area(await base(room()));
    expect((a as unknown as { ranked: string[] }).ranked).toEqual(want);
  });

  it('a saved territory with tf 2 is rebuilt on load', async () => {
    twoWallArea();
    const first = room();
    await send(first, [asc('1', 'ub', 'x', 's3', 'w3'), asc('2', 'ua', 'a')]);
    // What a room saved while layers were still pooled by region looks like.
    storage.data.set('tf', 2);
    await base(room());
    expect(storage.data.get('tf')).toBe(4);
  });

  it('counts a crew as one side, named by the crew', async () => {
    twoWallArea();
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('c1', 'sst', 'Low Tide', 'ABC234', 'ua', ${T0})`);
    db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('c1', 'ua', ${T0}), ('c1', 'ub', ${T0})`);
    const r = room();
    await send(r, [asc('1', 'ub', 'x', 's3', 'w3'), asc('2', 'ua', 'a')]);
    const t = await base(r);
    expect(area(t)).toMatchObject({ holder: 'c1', counts: { c1: 2 } });
    expect((await r.getState()).sides!.c1).toEqual({ name: 'Low Tide', crew: true, ink: null });
  });

  it('state carries a crewMap: a section held by a crew, with its name and the crew\'s ink in sides', async () => {
    twoWallArea();
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at, ink) values ('c1', 'sst', 'Low Tide', 'ABC234', 'ua', ${T0}, 'teal')`);
    db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('c1', 'ua', ${T0}), ('c1', 'ub', ${T0})`);
    const r = room();
    await send(r, [asc('1', 'ub', 'x', 's3', 'w3'), asc('2', 'ua', 'a')]);
    const state = await r.getState();
    const sec = state.crewMap!.sections.find((s) => s.regionId === 'r1')!;
    expect(sec).toMatchObject({ name: 'Middle island', holder: 'c1', contested: false });
    expect(sec.standings[0]).toMatchObject({ side: 'c1', held: 1 });
    expect(sec.contributions.map((c) => c.displayName).sort()).toEqual(['Ada', 'Bo']);
    expect(sec.contributions.every((c) => c.side === 'c1' && c.points > 0)).toBe(true);
    expect(state.crewMap!.gym.holder).toBe('c1');
    expect(state.sides!.c1).toEqual({ name: 'Low Tide', crew: true, ink: 'teal' });
  });

  it('a crew ink picked while the room is live reaches the territory through forgetNames', async () => {
    twoWallArea();
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('c1', 'sst', 'Low Tide', 'ABC234', 'ua', ${T0})`);
    db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('c1', 'ua', ${T0}), ('c1', 'ub', ${T0})`);
    const r = room();
    await send(r, [asc('2', 'ua', 'a')]);
    expect((await r.getState()).sides!.c1!.ink).toBeNull();
    db.exec(`update crews set ink = 'orange' where id = 'c1'`);
    await r.forgetNames(['ua'], 'sst');
    expect((await r.getState()).sides!.c1!.ink).toBe('orange');
  });

  it('a section with more sides than STANDINGS_SHOWN sends only the top rows, holder first', async () => {
    twoWallArea();
    const ids = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7'];
    for (const id of ids) db.exec(`insert into players (id, display_name) values ('${id}', '${id}')`);
    const r = room();
    // u1 sends one climb, u2 two, ... u7 seven distinct sends on the same wall: more sides than rows shown.
    const climbs = ['a', 'b', 'c', 'd'];
    let n = 0;
    const list = ids.flatMap((id, i) => Array.from({ length: Math.min(i + 1, 4) }, (_, k) => asc(`m${++n}`, id, climbs[k]!)));
    await send(r, list);
    const sec = (await r.getState()).crewMap!.sections.find((s) => s.regionId === 'r1')!;
    expect(sec.standings).toHaveLength(5);
    expect(sec.holder).toBe(sec.standings[0]!.side);
    const adj = sec.standings.map((s) => s.adjusted);
    expect(adj).toEqual([...adj].sort((a, b) => b - a));
    expect(Object.keys((await r.getState()).crewMap!.gym.counts).length).toBeGreaterThan(0);
  });

  it('sides holds only the sides the capped standings show', async () => {
    twoWallArea();
    const ids = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7'];
    for (const id of ids) db.exec(`insert into players (id, display_name) values ('${id}', '${id}')`);
    const r = room();
    const climbs = ['a', 'b', 'c', 'd'];
    let n = 0;
    await send(r, ids.flatMap((id, i) => Array.from({ length: Math.min(i + 1, 4) }, (_, k) => asc(`m${++n}`, id, climbs[k]!))));
    const state = await r.getState();
    const sec = state.crewMap!.sections.find((s) => s.regionId === 'r1')!;
    const shown = new Set(sec.standings.map((s) => s.side));
    expect(shown.size).toBe(5);
    expect(['u1', 'u2'].filter((u) => state.sides![u] !== undefined && !shown.has(u))).toEqual([]);
    for (const u of ids.filter((u) => !shown.has(u))) expect(state.sides![u]).toBeUndefined();
  });

  it('contributions are capped per crew: a crew behind the leader still lists its members', async () => {
    twoWallArea();
    const mem = (c: string, n: number) => Array.from({ length: n }, (_, i) => `${c}${i}`);
    const lead = mem('L', CREW_MAX_MEMBERS + 2);
    const back = mem('B', 2);
    for (const id of [...lead, ...back]) db.exec(`insert into players (id, display_name) values ('${id}', '${id}')`);
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cL', 'sst', 'Lead', 'LLL234', 'L0', ${T0}), ('cB', 'sst', 'Back', 'BBB234', 'B0', ${T0})`);
    for (const id of lead) db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cL', '${id}', ${T0})`);
    for (const id of back) db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('cB', '${id}', ${T0})`);
    const r = room();
    const climbs = ['a', 'b', 'c', 'd'];
    let n = 0;
    // Everyone sends all four climbs on the same wall; the lead crew's members each send more first-send points via spread over wall w3 too.
    const list = [...lead.flatMap((id) => climbs.map((c) => asc(`m${++n}`, id, c))), ...back.map((id) => asc(`m${++n}`, id, 'a'))];
    await send(r, list);
    const sec = (await r.getState()).crewMap!.sections.find((s) => s.regionId === 'r1')!;
    expect(sec.contributions.filter((c) => c.side === 'cL')).toHaveLength(CREW_MAX_MEMBERS);
    expect(sec.contributions.filter((c) => c.side === 'cB').length).toBeGreaterThan(0);
  });

  it('logging only a repeat updates the crew map\'s repeat score', async () => {
    twoWallArea();
    const r = room();
    await send(r, [asc('1', 'ua', 'a')]);
    const before = (await r.getState()).crewMap!.sections.find((s) => s.regionId === 'r1')!.standings.find((s) => s.side === 'ua')!;
    expect(before.repeat).toBe(0);
    const rep = { ...asc('2', 'ua', 'a'), isRepeat: true, effectiveAt: Date.now() - HOUR / 2 };
    insertAscent(rep);
    db.exec(`update ascents set is_repeat = 1 where id = '2'`);
    await r.applyAscents([rep]);
    const after = (await r.getState()).crewMap!.sections.find((s) => s.regionId === 'r1')!.standings.find((s) => s.side === 'ua')!;
    expect(after.repeat).toBeGreaterThan(0);
  });

  it('a crewless climber\'s side carries their own ink', async () => {
    twoWallArea();
    db.exec(`update players set ink = 'pink' where id = 'ua'`);
    const r = room();
    await send(r, [asc('2', 'ua', 'a')]);
    expect((await r.getState()).sides!.ua).toMatchObject({ name: 'Ada', crew: false, ink: 'pink' });
  });

  it('counts a crew founded at another gym as one side here', async () => {
    twoWallArea();
    db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
      ('memorial', 'memorial', 'Memorial', 'America/Chicago', 29.78, -95.55, '{}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('c1', 'memorial', 'Low Tide', 'ABC234', 'ua', ${T0})`);
    db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('c1', 'ua', ${T0}), ('c1', 'ub', ${T0})`);
    const r = room();
    await send(r, [asc('1', 'ub', 'x', 's3', 'w3'), asc('2', 'ua', 'a')]);
    expect(area(await base(r))).toMatchObject({ holder: 'c1', counts: { c1: 2 } });
  });

  it('broadcasts the new summary when a send changes it', async () => {
    twoWallArea();
    const ws = new FakeSocket();
    sockets = [ws];
    await send(room(), [asc('1', 'ub', 'x', 's3', 'w3')]);
    expect(ws.sent.map((m) => m.type)).toEqual(['diff', 'territory']);
  });

  it('reads the month zone from gyms.timezone, and says nothing of a config zone', async () => {
    const r = room();
    expect((await r.getState()).timeZone).toBe('America/Chicago');
    db.exec(`update gyms set timezone = 'Asia/Tokyo', config_json = '${JSON.stringify({ ...DEFAULT_CONFIG, timeZone: 'Europe/London' })}'`);
    await room().rebuild();
    expect((await room().getState()).timeZone).toBe('Asia/Tokyo');
  });

  it('keeps crew membership cached until crewChanged, then recounts', async () => {
    twoWallArea();
    const r = room();
    await send(r, [asc('1', 'ub', 'x', 's3', 'w3'), asc('2', 'ua', 'a')]);
    expect(area(await base(r)).counts).toEqual({ ua: 1, ub: 1 });
    // A membership change nobody announced is not read: the cache holds.
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('c1', 'sst', 'Low Tide', 'ABC234', 'ua', ${T0})`);
    db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('c1', 'ua', ${T0}), ('c1', 'ub', ${T0})`);
    await send(r, [asc('9', 'ua', 'b')]);
    expect(area(await base(r)).counts).toEqual({ ua: 1, ub: 1 });
    await r.crewChanged();
    expect(area(await base(r))).toMatchObject({ holder: 'c1', counts: { c1: 2 } });
  });

  it('a missed crewChanged is picked up once the cache is a minute old', async () => {
    twoWallArea();
    const r = room();
    await send(r, [asc('1', 'ub', 'x', 's3', 'w3'), asc('2', 'ua', 'a')]);
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('c1', 'sst', 'Low Tide', 'ABC234', 'ua', ${T0})`);
    db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('c1', 'ua', ${T0}), ('c1', 'ub', ${T0})`);
    vi.setSystemTime(T0 + 59_000);
    await send(r, [asc('3', 'ua', 'b')]);
    expect(area(await base(r)).counts).toEqual({ ua: 1, ub: 1 }); // still cached
    vi.setSystemTime(T0 + 61_000);
    await send(r, [asc('4', 'ua', 'c')]);
    expect(area(await base(r))).toMatchObject({ holder: 'c1', counts: { c1: 2 } });
  });

  it('a wall added with no ascents changes the area\'s wall count on the next reload', async () => {
    twoWallArea();
    const r = room();
    await send(r, [asc('1', 'ub', 'x', 's3', 'w3')]);
    // The region is pooled, so the new wall is held by the region's holder and counts for it (it would be `open` otherwise).
    const walls = async () => { const a = area(await base(r)); return a.open + Object.values(a.counts).reduce((n, c) => n + c, 0); };
    const before = await walls();
    db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order, region_id) values ('w4', 'sst', 'Zone 4', '[]', '{}', 3, 'r1')`);
    db.exec(`update regions set wall_ids_json = '["w1","w3","w4"]' where id = 'r1'`);
    await r.onSetEvent({ type: 'started' } as never);
    expect(await walls()).toBe(before + 1);
  });

  it('a tie held by a player who then joins a crew stays with that crew', async () => {
    twoWallArea();
    const r = room();
    // Bo reaches first and holds the tie. He then joins a crew: the crew keeps it.
    await send(r, [{ ...asc('1', 'ub', 'x', 's3', 'w3'), effectiveAt: at(3) }, { ...asc('2', 'ua', 'a'), effectiveAt: at(2) }]);
    expect(area(await base(r)).holder).toBe('ub');
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('c1', 'sst', 'Low Tide', 'ABC234', 'ub', ${T0})`);
    db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('c1', 'ub', ${T0})`);
    await r.crewChanged();
    expect(area(await base(r)).holder).toBe('c1');
  });
});

describe('GymRoom podiumAt (who is paid for the week)', () => {
  const WEEK_START = T0 - 48 * HOUR;
  const at = (n: number) => T0 - n * HOUR;
  /** One area of three walls (w1, w3, w5), each on its own turf set, and three players. */
  function threeWallArea() {
    db.exec(`insert into regions (id, gym_id, name, wall_ids_json, override) values ('r1', 'sst', 'Middle island', '["w1","w3","w5"]', 0)`);
    db.exec(`update walls set region_id = 'r1' where id = 'w1'`);
    db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order, region_id) values
      ('w3', 'sst', 'Zone 3', '[]', '{}', 2, 'r1'), ('w5', 'sst', 'Zone 5', '[]', '{}', 3, 'r1')`);
    db.exec(`insert into sets (id, wall_id, status, started_at) values
      ('s3', 'w3', 'turf', ${T0 - 20 * 24 * HOUR}), ('s5', 'w5', 'turf', ${T0 - 20 * 24 * HOUR})`);
    db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values
      ('x', 's3', 0, 0, 0, 'V1', 1, '#000'), ('z', 's5', 0, 0, 0, 'V1', 1, '#000'),
      ${[1, 2, 3].map((i) => `('x${i}', 's3', ${i}, 0, 0, 'V1', 1, '#000'), ('z${i}', 's5', ${i}, 0, 0, 'V1', 1, '#000')`).join(', ')}`); // four climbs each: a wall of its own, not pooled
    db.exec(`insert into players (id, display_name) values ('uc', 'Cy'), ('ud', 'Di')`);
  }
  /** Ada holds w1, Bo w3, Cy w5: one wall each, so Ada reached first, then Bo, then Cy. */
  const threeSends = (cy = at(3)) => [
    { ...asc('1', 'ua', 'a'), effectiveAt: at(5) },
    { ...asc('2', 'ub', 'x', 's3', 'w3'), effectiveAt: at(4) },
    { ...asc('3', 'uc', 'z', 's5', 'w5'), effectiveAt: cy },
  ];
  const pay = (p: Array<{ userId: string; place: number; xp: number }>) => p.map(({ userId, place, xp }) => ({ userId, place, xp }));

  it('pays 30/20/10 to the three climbers with the most points that week in a section', async () => {
    threeWallArea();
    const r = room();
    await send(r, threeSends());
    const sentBefore = sockets.length;
    const stored = JSON.stringify([...storage.data]);
    const got = await r.podiumAt(WEEK_START, T0);
    expect(pay(got.filter((p) => p.tier === 'BASE'))).toEqual([
      { userId: 'ua', place: 1, xp: 30 },
      { userId: 'ub', place: 2, xp: 20 },
      { userId: 'uc', place: 3, xp: 10 },
    ]);
    expect(got.every((p) => p.regionId === 'r1')).toBe(true);
    expect(JSON.stringify([...storage.data])).toBe(stored); // reads only
    expect(sockets.length).toBe(sentBefore);
  });

  it('a send with effective_at at or after endsAt changes nothing', async () => {
    threeWallArea();
    const r = room();
    await send(r, threeSends());
    const before = await r.podiumAt(WEEK_START, T0);
    // Cy piles three sends onto Ada's wall at endsAt: counted, she would take it from Ada.
    for (const [i, c] of ['a', 'b', 'c'].entries()) insertAscent({ ...asc(`late${i}`, 'uc', c), effectiveAt: T0 });
    expect(await r.podiumAt(WEEK_START, T0)).toEqual(before);
  });

  it('a climber whose only send in the section was before the week does not place, and the rest move up', async () => {
    threeWallArea();
    const r = room();
    await send(r, threeSends(T0 - 72 * HOUR)); // Cy's only send is before the week: no points that week
    const got = await r.podiumAt(WEEK_START, T0);
    expect(pay(got.filter((p) => p.tier === 'BASE'))).toEqual([
      { userId: 'ua', place: 1, xp: 30 },
      { userId: 'ub', place: 2, xp: 20 },
    ]);
  });

  it('crews are irrelevant: each climber places on their own points, and a member who did not send is not paid', async () => {
    threeWallArea();
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('c1', 'sst', 'Low Tide', 'ABC234', 'ua', ${T0})`);
    db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('c1', 'ua', ${T0}), ('c1', 'ud', ${T0}), ('c1', 'ub', ${T0})`);
    const r = room();
    await send(r, threeSends()); // Di is in the crew but never sent
    const got = await r.podiumAt(WEEK_START, T0);
    expect(pay(got.filter((p) => p.tier === 'BASE'))).toEqual([
      { userId: 'ua', place: 1, xp: 30 },
      { userId: 'ub', place: 2, xp: 20 },
      { userId: 'uc', place: 3, xp: 10 },
    ]);
  });

  it('a repeat never places a climber', async () => {
    threeWallArea();
    const r = room();
    await send(r, [{ ...asc('1', 'ua', 'a'), effectiveAt: WEEK_START - HOUR }, { ...asc('2', 'ua', 'a'), effectiveAt: at(5), isRepeat: true }]);
    expect(await r.podiumAt(WEEK_START, T0)).toEqual([]);
  });

  it('standings use fade at endsAt, not at call time', async () => {
    threeWallArea();
    const r = room();
    // On Ada's wall: Ada's four sends are 5 days old at endsAt (past the 96h shield, so she is already faded
    // to 0.9 but leads on points), Bo's one send is recent. Ten days later Ada has faded to nothing and Bo leads.
    await send(r, [
      ...['a', 'b', 'c', 'd'].map((c, i) => ({ ...asc(`o${i}`, 'ua', c), effectiveAt: T0 - 120 * HOUR })),
      { ...asc('n1', 'ub', 'a'), effectiveAt: at(10) },
    ]);
    const week = T0 - 7 * 24 * HOUR;
    const atEnd = await r.podiumAt(week, T0);
    expect(pay(atEnd.filter((p) => p.tier === 'BASE'))).toEqual([{ userId: 'ua', place: 1, xp: 30 }, { userId: 'ub', place: 2, xp: 20 }]);
    vi.setSystemTime(T0 + 10 * 24 * HOUR);
    expect(await r.podiumAt(week, T0)).toEqual(atEnd);
  });

  it('a crew member who sent only in another area is not paid for this one', async () => {
    db.exec(`insert into regions (id, gym_id, name, wall_ids_json, override) values ('r1', 'sst', 'Arch zone', '["w1"]', 0), ('r2', 'sst', 'Cave zone', '["w2"]', 0)`);
    db.exec(`update walls set region_id = 'r1' where id = 'w1'`);
    db.exec(`update walls set region_id = 'r2' where id = 'w2'`);
    db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values
      ${[1, 2, 3].map((i) => `('f${i}', 's2', ${i}, 0, 0, 'V1', 1, '#000')`).join(', ')}`);
    db.exec(`update sets set status = 'turf', turf_started_at = ${T0 - 20 * 24 * HOUR} where id = 's2'`);
    db.exec(`insert into players (id, display_name) values ('ud', 'Di')`);
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('c1', 'sst', 'Low Tide', 'ABC234', 'ua', ${T0})`);
    db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('c1', 'ua', ${T0}), ('c1', 'ud', ${T0})`);
    const r = room();
    // Ada sends only in r1, Di only in r2: the crew places 1st in both, and each is paid only where they sent.
    await send(r, [asc('1', 'ua', 'a'), asc('2', 'ud', 'f', 's2', 'w2')]);
    const got = (await r.podiumAt(WEEK_START, T0)).filter((p) => p.tier === 'BASE');
    expect(got.map(({ userId, regionId, place }) => ({ userId, regionId, place }))).toEqual([
      { userId: 'ua', regionId: 'r1', place: 1 },
      { userId: 'ud', regionId: 'r2', place: 1 },
    ]);
  });

  it('one podium per section ranks every tier together; each payout carries the winner\'s latest tier', async () => {
    threeWallArea();
    const r = room();
    // Ada sends at BASE, Di at CORE on the same wall: same points (the wall has no CORE climbs, so Di's
    // scores at-tier), Ada's send is earlier, so she places 1st and Di 2nd on the one podium.
    insertAscent({ ...asc('1', 'ua', 'a'), effectiveAt: at(5) });
    insertAscent({ ...asc('2', 'ud', 'b'), effectiveAt: at(4) });
    db.exec(`update ascents set tier_at_send = 'CORE' where id = '2'`);
    await r.rebuild();
    const got = await r.podiumAt(WEEK_START, T0);
    expect(got.map(({ userId, regionId, tier, place }) => ({ userId, regionId, tier, place }))).toEqual([
      { userId: 'ua', regionId: 'r1', tier: 'BASE', place: 1 },
      { userId: 'ud', regionId: 'r1', tier: 'CORE', place: 2 },
    ]);
  });
});

describe('GymRoom holdBountiesAt (who is paid for the wall hold bounties)', () => {
  const WEEK_START = T0 - 48 * HOUR;
  const at = (n: number) => T0 - n * HOUR;
  const hold = [{ bountyId: 'b1', wallId: 'w1', tier: 'BASE' as const }];
  const crew = () => {
    db.exec(`insert into players (id, display_name) values ('ud', 'Di')`);
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('c1', 'sst', 'Low Tide', 'ABC234', 'ua', ${T0})`);
    db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('c1', 'ua', ${T0}), ('c1', 'ub', ${T0}), ('c1', 'ud', ${T0})`);
  };

  it('pays a solo holder who sent on the wall that week, and nobody else', async () => {
    const r = room();
    await send(r, [
      { ...asc('1', 'ua', 'a'), effectiveAt: at(5) },
      { ...asc('2', 'ua', 'b'), effectiveAt: at(4) },
      { ...asc('3', 'ub', 'a'), effectiveAt: at(3) },
    ]);
    const stored = JSON.stringify([...storage.data]);
    expect(await r.holdBountiesAt(WEEK_START, T0, hold)).toEqual([{ bountyId: 'b1', userId: 'ua' }]);
    expect(JSON.stringify([...storage.data])).toBe(stored); // reads only
  });

  it('a crew holder pays each member who sent on the wall, not the member who did not', async () => {
    crew();
    const r = room();
    await send(r, [
      { ...asc('1', 'ua', 'a'), effectiveAt: at(5) },
      { ...asc('2', 'ua', 'b'), effectiveAt: at(4) },
      { ...asc('3', 'ub', 'a'), effectiveAt: at(3) }, // Bo is in the crew and sent; Di never did
    ]);
    expect(await r.holdBountiesAt(WEEK_START, T0, hold)).toEqual([
      { bountyId: 'b1', userId: 'ua' },
      { bountyId: 'b1', userId: 'ub' },
    ]);
  });

  it('the wall holder is paid for a sent week at any tier, whatever tier the bounty is', async () => {
    const r = room();
    await send(r, [
      { ...asc('1', 'ua', 'a'), effectiveAt: at(5) },
      { ...asc('2', 'ua', 'b'), effectiveAt: at(4) },
    ]);
    db.exec(`update ascents set tier_at_send = 'PRIME' where user_id = 'ua'`);
    await r.rebuild();
    expect(await r.holdBountiesAt(WEEK_START, T0, hold)).toEqual([{ bountyId: 'b1', userId: 'ua' }]);
  });

  it('a holder whose only sends on the wall were before the week is not paid', async () => {
    const r = room();
    await send(r, [
      { ...asc('1', 'ua', 'a'), effectiveAt: WEEK_START - HOUR },
      { ...asc('2', 'ua', 'b'), effectiveAt: WEEK_START - 2 * HOUR },
      { ...asc('3', 'ub', 'a'), effectiveAt: at(3) },
    ]);
    expect(await r.holdBountiesAt(WEEK_START, T0, hold)).toEqual([]);
  });

  it('a take at or after endsAt changes nothing: the holder as at endsAt is paid', async () => {
    const r = room();
    await send(r, [{ ...asc('1', 'ua', 'a'), effectiveAt: at(5) }]);
    for (const [i, c] of ['a', 'b', 'c', 'd'].entries()) insertAscent({ ...asc(`late${i}`, 'ub', c), effectiveAt: T0 + i });
    await r.rebuild();
    vi.setSystemTime(T0 + 3 * HOUR);
    expect(await r.holdBountiesAt(WEEK_START, T0, hold)).toEqual([{ bountyId: 'b1', userId: 'ua' }]);
  });

  it('a wall nobody holds pays nothing', async () => {
    expect(await room().holdBountiesAt(WEEK_START, T0, hold)).toEqual([]);
  });
});

describe('GymRoom podiumAt, late close (standings as at endsAt)', () => {
  it('a late close counts only the week: sends after endsAt do not move anyone on the podium', async () => {
    db.exec(`insert into regions (id, gym_id, name, wall_ids_json, override) values ('r1', 'sst', 'Middle island', '["w1","w3"]', 0)`);
    db.exec(`update walls set region_id = 'r1' where id = 'w1'`);
    db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order, region_id) values ('w3', 'sst', 'Zone 3', '[]', '{}', 2, 'r1')`);
    db.exec(`insert into sets (id, wall_id, status, started_at) values ('s3', 'w3', 'turf', ${T0 - 20 * 24 * HOUR})`);
    db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values
      ('x', 's3', 0, 0, 0, 'V1', 1, '#000'), ('y', 's3', 1, 0, 0, 'V1', 1, '#000')`);
    const weekStart = Date.UTC(2026, 10, 16, 6); // Monday 00:00 in Chicago
    const endsAt = weekStart + 7 * 24 * HOUR;
    const r = room();
    // In the week: Bo one send, Ada one send. Whoever scores more places 1st.
    await send(r, [{ ...asc('1', 'ub', 'x', 's3', 'w3'), effectiveAt: T0 - 3 * HOUR }]);
    await send(r, [{ ...asc('2', 'ua', 'a'), effectiveAt: T0 - 2 * HOUR }]);
    const inWeek = (await r.podiumAt(weekStart, endsAt)).filter((p) => p.tier === 'BASE').map(({ userId, place }) => ({ userId, place }));
    expect(inWeek).toHaveLength(2);
    // Late close: hours after endsAt Ada piles on two more sends.
    vi.setSystemTime(endsAt + 5 * HOUR);
    await send(r, [
      { ...asc('3', 'ua', 'x', 's3', 'w3'), effectiveAt: endsAt + HOUR },
      { ...asc('4', 'ua', 'y', 's3', 'w3'), effectiveAt: endsAt + 2 * HOUR },
    ]);
    expect((await r.podiumAt(weekStart, endsAt)).filter((p) => p.tier === 'BASE').map(({ userId, place }) => ({ userId, place }))).toEqual(inWeek);
  });
});

describe('GymRoom names follow privacy', () => {
  it('forgetNames rebroadcasts a holder as A climber after they go private', async () => {
    db.exec(`update players set ink = 'pink' where id = 'ua'`);
    const r = room();
    await send(r, [asc('1', 'ua', 'a')]);
    expect((await r.getState()).layers.find((l) => l.key === 'w1')?.holder?.displayName).toBe('Ada');
    sockets = [new FakeSocket()];
    db.exec(`update players set show_name = 0 where id = 'ua'`);
    await r.forgetNames(['ua']);
    const diff = sockets[0]!.sent.find((m) => m.type === 'diff') as Extract<LiveMessage, { type: 'diff' }>;
    expect(diff.diffs.find((d) => d.key === 'w1')?.after.holder).toMatchObject({ displayName: 'A climber', ink: null });
    expect((await r.getState()).layers.find((l) => l.key === 'w1')?.holder).toMatchObject({ displayName: 'A climber', ink: null });
    const t = sockets[0]!.sent.find((m) => m.type === 'territory') as Extract<LiveMessage, { type: 'territory' }>;
    expect(Object.values(t.sides).map((s) => s.name)).not.toContain('Ada');
  });

  it('a saved real name does not survive a restart', async () => {
    db.exec(`update players set ink = 'pink' where id = 'ua'`);
    await send(room(), [asc('1', 'ua', 'a')]);
    db.exec(`update players set show_name = 0 where id = 'ua'`);
    const state = await room().getState();
    expect(state.layers.find((l) => l.key === 'w1')?.holder).toMatchObject({ displayName: 'A climber', ink: null });
  });

  it.each([
    ['null DB', null],
    ['throwing DB', { prepare: () => { throw new Error('d1 down'); } }],
  ])('a restart with a %s still serves saved scores, names hidden', async (_n, DB) => {
    db.exec(`update players set ink = 'pink' where id = 'ua'`);
    const r = room();
    await send(r, [asc('1', 'ua', 'a'), asc('2', 'ub', 'b')]);
    const before = await r.getState();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const cold = new GymRoom(
      { id: { name: 'sst' }, storage, getWebSockets: () => sockets } as unknown as DurableObjectState,
      { DB } as unknown as Env,
    );
    const state = await cold.getState();
    const l = state.layers.find((x) => x.key === 'w1')!;
    expect(l.holder).toMatchObject({ userId: 'ua', displayName: 'A climber', ink: null });
    expect(l.standings.map((s) => s.ink)).toEqual(l.standings.map(() => null));
    expect(l.heldPct).toBe(before.layers.find((x) => x.key === 'w1')!.heldPct);
    expect(Object.values(state.sides ?? {}).map((s) => s.name)).not.toContain('Ada');
    expect((storage.data.get('l:w1') as { holder: { displayName: string } }).holder.displayName).toBe('Ada');
  });
});

describe('GymRoom inks follow names', () => {
  const w1 = (layers: { key: string }[]) => layers.find((l) => l.key === 'w1') as Extract<LiveMessage, { type: 'diff' }>['diffs'][number]['after'];

  it("layers carry each shown climber's ink", async () => {
    db.exec(`update players set ink = 'pink' where id = 'ua'`);
    const r = room();
    await send(r, [asc('1', 'ua', 'a'), asc('2', 'ua', 'b'), asc('3', 'ub', 'c')]);
    const l = w1((await r.getState()).layers);
    expect(l.holder).toMatchObject({ userId: 'ua', ink: 'pink' });
    expect(l.standings.find((s) => s.userId === 'ua')?.ink).toBe('pink');
    expect(l.standings.find((s) => s.userId === 'ub')?.ink).toBe(defaultInk('ub'));
  });

  it('ink change reaches the room', async () => {
    db.exec(`update players set ink = 'pink' where id = 'ua'`);
    const r = room();
    await send(r, [asc('1', 'ua', 'a')]);
    sockets = [new FakeSocket()];
    db.exec(`update players set ink = 'green' where id = 'ua'`);
    await r.forgetNames(['ua']);
    const diff = sockets[0]!.sent.find((m) => m.type === 'diff') as Extract<LiveMessage, { type: 'diff' }>;
    expect(w1(diff.diffs.map((d) => d.after)).holder?.ink).toBe('green');
    expect(w1((await r.getState()).layers).holder?.ink).toBe('green');
  });

  it('layers saved before inks get them on the next load', async () => {
    db.exec(`update players set ink = 'pink' where id = 'ua'`);
    await send(room(), [asc('1', 'ua', 'a'), asc('2', 'ub', 'b')]);
    for (const [k, v] of storage.data) {
      if (!k.startsWith('l:')) continue;
      const l = v as { holder: { ink?: unknown } | null; standings: { ink?: unknown }[] };
      storage.data.set(k, {
        ...l,
        holder: l.holder ? (({ ink: _i, ...h }) => h)(l.holder) : null,
        standings: l.standings.map(({ ink: _i, ...s }) => s),
      });
    }
    const l = w1((await room().getState()).layers);
    expect(l.holder?.ink).toBe('pink');
    expect(l.standings.find((s) => s.userId === 'ub')?.ink).toBe(defaultInk('ub'));
    expect((storage.data.get('l:w1') as { holder: { ink: string } }).holder.ink).toBe('pink');
  });
});

describe('GymRoom live sockets: per-address cap (sec-routes-5)', () => {
  const upgrade = (ip?: string) =>
    new Request('http://room/live', { headers: { Upgrade: 'websocket', 'x-gym-slug': 'sst', ...(ip ? { 'x-client-ip': ip } : {}) } });
  const tagged = (byTag: Record<string, unknown[]>) =>
    new GymRoom(
      { id: { name: 'sst' }, storage, getWebSockets: (tag?: string) => (tag ? (byTag[tag] ?? []) : sockets) } as unknown as DurableObjectState,
      { DB: d1(db) } as Env,
    );

  it('one address holding 100 sockets is refused another, so it cannot fill the room', async () => {
    const r = tagged({ 'ip:203.0.113.9': Array.from({ length: 100 }, () => new FakeSocket()) });
    const res = await r.fetch(upgrade('203.0.113.9'));
    expect(res.status).toBe(503);
  });

  it('upgrades that arrive together while the room loads cannot pass the cap together', async () => {
    const mine = Array.from({ length: 99 }, () => new FakeSocket());
    const acceptWebSocket = vi.fn((ws: unknown, tags: string[]) => {
      sockets.push(ws as FakeSocket);
      if (tags[0] === 'ip:203.0.113.9') mine.push(ws as FakeSocket);
    });
    const r = new GymRoom(
      {
        id: { name: 'sst' }, storage, acceptWebSocket, setWebSocketAutoResponse: () => {},
        getWebSockets: (tag?: string) => (tag === 'ip:203.0.113.9' ? mine : sockets),
      } as unknown as DurableObjectState,
      { DB: d1(db) } as Env,
    );
    const slow = r as unknown as { loadContext: () => Promise<unknown> };
    const loadContext = slow.loadContext.bind(r);
    vi.spyOn(slow, 'loadContext').mockImplementation(async () => {
      await new Promise((ok) => setTimeout(ok, 5));
      return loadContext();
    });
    vi.stubGlobal('WebSocketPair', class { 0 = new FakeSocket(); 1 = new FakeSocket(); });
    vi.stubGlobal('WebSocketRequestResponsePair', class {});
    try {
      // Node's Response refuses status 101, so an accepted upgrade rejects here; the accept count is what matters.
      const results = await Promise.allSettled([r.fetch(upgrade('203.0.113.9')), r.fetch(upgrade('203.0.113.9'))]);
      expect(acceptWebSocket).toHaveBeenCalledTimes(1);
      expect(results.filter((x) => x.status === 'fulfilled' && x.value.status === 503)).toHaveLength(1);
      expect(mine).toHaveLength(100);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
