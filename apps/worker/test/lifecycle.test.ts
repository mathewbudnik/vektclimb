// Fresh set, turf flip, NEW SET banking (spec §5.5–5.7).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyFreshProgress, endSetAndBank, startNewSet } from '../src/sets/lifecycle';
import { putBackStatements } from '../src/sets/putBack';
import { DAY, HOUR, NOW, addPlayer, fixture, type Fixture } from './sets-fixture';

let f: Fixture;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
});
afterEach(() => vi.useRealTimers());

const nc = (i: number, grade: number | null) => ({
  spatialIndex: i,
  pinX: i,
  pinY: 0,
  gradeLabel: grade === null ? 'V?' : `V${grade}`,
  gradeNumeric: grade,
  holdColor: '#000',
});
const one = <T>(sql: string, ...a: (string | number)[]) => f.db.prepare(sql).get(...a) as T;
const n = (sql: string) => one<{ n: number }>(`select count(*) as n from ${sql}`).n;

let seq = 0;
/** A set with one climb per grade given, plus its ascents: [user, climbIndex, effectiveAt]. */
function seedSet(id: string, wall: string, status: 'fresh' | 'turf' | 'archived', startedAt: number, grades: number[], extra = '') {
  f.db.exec(`insert into sets (id, wall_id, status, started_at, fresh_target, ${extra ? extra.split('=')[0] + ',' : ''} ended_at)
    values ('${id}', '${wall}', '${status}', ${startedAt}, 10, ${extra ? extra.split('=')[1] + ',' : ''} ${status === 'archived' ? startedAt + 20 * DAY : 'null'})`);
  grades.forEach((g, i) =>
    f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color)
      values ('${id}-c${i}', '${id}', ${i}, 0, 0, 'V${g}', ${g}, '#000')`),
  );
}
function ascent(setId: string, wall: string, user: string, climb: number, at: number, tier = 'CORE') {
  const id = `a${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('${id}', 'cl${id}', '${user}', '${setId}-c${climb}', '${setId}', '${wall}', 'sst', 'vekt', '${tier}', ${at}, ${at}, 'verified', 1)`);
}

describe('startNewSet', () => {
  it('starts fresh with the minimum target and marks a Feature only on tiers with 3+ climbs', async () => {
    const climbs = [nc(0, 3), nc(1, 3), nc(2, 4), nc(3, 3), nc(4, 4), nc(5, 3), nc(6, 1), nc(7, 2)];
    const { setId } = await startNewSet(f.env, 'w1', climbs, NOW);
    expect(one('select * from sets where id = ?', setId)).toMatchObject({
      status: 'fresh', fresh_target: 10, fresh_progress: 0, started_at: NOW, turf_started_at: null,
    });
    const feats = f.db.prepare('select spatial_index, grade_numeric from climbs where set_id = ? and is_feature = 1').all(setId);
    expect(feats).toEqual([{ spatial_index: 2, grade_numeric: 4 }]); // CORE (6 climbs) only; BASE has 2
    expect(f.events).toEqual([{ type: 'new_set', wallId: 'w1', setId, at: NOW }]);
  });

  it('scales the target to 0.6 x the median first-72h sends of recent sets at the gym', async () => {
    addPlayer(f.db, 'u1');
    for (const [i, count] of [40, 50, 60].entries()) {
      const start = NOW - (10 + i * 5) * DAY;
      seedSet(`h${i}`, 'w2', 'archived', start, [3]);
      for (let k = 0; k < count; k++) ascent(`h${i}`, 'w2', 'u1', 0, start + k * 60_000);
      ascent(`h${i}`, 'w2', 'u1', 0, start + 5 * DAY); // after 72 h: not counted
    }
    const { setId } = await startNewSet(f.env, 'w1', [nc(0, 3)], NOW);
    expect(one<{ fresh_target: number }>('select fresh_target from sets where id = ?', setId).fresh_target).toBe(30);
  });

  it('refuses a wall that still has a live set', async () => {
    seedSet('s1', 'w1', 'turf', NOW - DAY, [3]);
    await expect(startNewSet(f.env, 'w1', [nc(0, 3)], NOW)).rejects.toThrow(/active set/);
    expect(n('sets')).toBe(1);
  });

  it('two new sets on one wall at once leave one live set: the second is refused', async () => {
    // Both callers finish their reads before either writes: each batch waits until the other has reached it.
    const db = f.env.DB;
    let reached = 0;
    let go!: () => void;
    const both = new Promise<void>((resolve) => (go = resolve));
    const racing = Object.assign({}, db, {
      batch: async (s: D1PreparedStatement[]) => {
        if (++reached === 2) go();
        await both;
        return db.batch(s);
      },
    }) as D1Database;
    const env = { ...f.env, DB: racing };
    const done = await Promise.allSettled([startNewSet(env, 'w1', [nc(0, 3)], NOW), startNewSet(env, 'w1', [nc(0, 4)], NOW)]);
    expect(done.map((d) => d.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((done.find((d) => d.status === 'rejected') as PromiseRejectedResult).reason.message).toMatch(/active set/);
    expect(n("sets where wall_id = 'w1' and ended_at is null")).toBe(1);
    expect(n('climbs')).toBe(1);
  });
});

describe('applyFreshProgress', () => {
  it('flips to turf when the bar reaches the target and stamps turf_started_at', async () => {
    seedSet('s1', 'w1', 'fresh', NOW - 5 * HOUR, [3]);
    expect(await applyFreshProgress(f.env, 'w1', 4, NOW - 4 * HOUR)).toEqual({ flipped: false });
    expect(one<{ fresh_progress: number; status: string }>('select * from sets').fresh_progress).toBe(4);
    expect(await applyFreshProgress(f.env, 'w1', 6, NOW - HOUR)).toEqual({ flipped: true });
    expect(one('select * from sets')).toMatchObject({ status: 'turf', turf_started_at: NOW - HOUR, fresh_progress: 10 });
    expect(f.events).toEqual([{ type: 'flip', wallId: 'w1', setId: 's1', at: NOW - HOUR }]);
    expect(await applyFreshProgress(f.env, 'w1', 3, NOW)).toEqual({ flipped: false }); // nothing fresh left
  });

  it('flips after 72 h with no progress', async () => {
    seedSet('s1', 'w1', 'fresh', NOW - 72 * HOUR, [3]);
    expect(await applyFreshProgress(f.env, 'w1', 0, NOW)).toEqual({ flipped: true });
    expect(one('select * from sets')).toMatchObject({ status: 'turf', turf_started_at: NOW });
  });

  it('does not flip at 71 h', async () => {
    seedSet('s1', 'w1', 'fresh', NOW - 71 * HOUR, [3]);
    expect(await applyFreshProgress(f.env, 'w1', 0, NOW)).toEqual({ flipped: false });
  });
});

describe('endSetAndBank', () => {
  // 4 CORE climbs. A and B send all four (eligible), C one. A holds more of the set.
  function seedTurf() {
    for (const p of ['A', 'B', 'C']) addPlayer(f.db, p);
    const start = NOW - 10 * DAY;
    seedSet('s1', 'w1', 'turf', start, [3, 3, 4, 4], `turf_started_at=${start + DAY}`);
    for (let c = 0; c < 4; c++) ascent('s1', 'w1', 'A', c, start + 2 * DAY + c * HOUR);
    for (let c = 0; c < 4; c++) ascent('s1', 'w1', 'B', c, start + 8 * DAY + c * HOUR);
    ascent('s1', 'w1', 'C', 0, start + 9 * DAY);
  }

  it('banks the pool, writes ledger rows, banners and recaps, and strips the wall', async () => {
    seedTurf();
    const events = await endSetAndBank(f.env, 'w1', NOW);
    const pool = events.filter((e) => e.share === 'pool70');
    expect(pool.map((e) => [e.userId, e.xp]).sort()).toEqual([['A', 140], ['B', 140]]); // 400 x 0.7 / 2
    const champ = events.filter((e) => e.share === 'champ30');
    expect(champ).toHaveLength(1);
    expect(champ[0]!.xp).toBe(120);
    expect(champ[0]!.userId).toBe('A'); // held the layer far longer than B

    expect(one('select * from sets')).toMatchObject({ status: 'archived', ended_at: NOW });
    expect(n('bank_events')).toBe(events.length);
    expect(one<{ s: number }>("select sum(xp) as s from xp_ledger where kind = 'bank'").s).toBe(400);
    expect(n("xp_ledger where kind = 'bank' and gym_id = 'sst'")).toBe(events.length);
    expect(n('banners where is_champion = 1')).toBe(1);
    expect(n('banners')).toBe(2);
    expect([...f.kv.keys()].sort()).toEqual(['recap/s1/A.svg', 'recap/s1/B.svg']);
    expect(f.kv.get('recap/s1/A.svg')).toContain('THE ARCH');
    expect(f.events).toEqual([{ type: 'reset', wallId: 'w1', setId: 's1', at: NOW }]);
    // The wall now has no live set: STRIPPED.
    expect(n("sets where wall_id = 'w1' and status != 'archived'")).toBe(0);
  });

  it('a wall banked by climbers of two tiers gets one champion row, and recaps read the wall layer', async () => {
    for (const p of ['A', 'D']) addPlayer(f.db, p);
    const start = NOW - 10 * DAY;
    // Two BASE (V1) and four CORE (V3, V4) climbs. A sends the CORE ones early, D the BASE ones late.
    seedSet('s1', 'w1', 'turf', start, [1, 1, 3, 3, 4, 4], `turf_started_at=${start + DAY}`);
    for (let c = 2; c < 6; c++) ascent('s1', 'w1', 'A', c, start + 2 * DAY + c * HOUR, 'CORE');
    for (let c = 0; c < 2; c++) ascent('s1', 'w1', 'D', c, start + 8 * DAY + c * HOUR, 'BASE');
    const events = await endSetAndBank(f.env, 'w1', NOW);
    expect(new Set(events.map((e) => e.tier))).toEqual(new Set(['BASE', 'CORE']));
    expect(n("bank_events where share = 'champ30'")).toBe(1);
    expect(n('banners where is_champion = 1')).toBe(1);
    // A held the wall's one layer longest: their card shows a share of it, not 0%.
    expect(f.kv.get('recap/s1/A.svg')).not.toMatch(/>0%</);
  });

  it("a held or private player's own recap card carries their real name", async () => {
    seedTurf();
    f.db.exec(`update players set display_name = 'Ada' where id = 'A'`);
    f.db.exec(`update players set display_name = 'Bo', show_name = 0 where id = 'B'`);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('player', 'A', ${NOW - HOUR})`);
    await endSetAndBank(f.env, 'w1', NOW);
    expect(f.kv.get('recap/s1/A.svg')).toContain('>ADA<');
    expect(f.kv.get('recap/s1/B.svg')).toContain('>BO<');
    expect(f.kv.get('recap/s1/A.svg')).not.toContain('A CLIMBER');
  });

  it('banks a set with zero eligible players: archives, writes nothing else', async () => {
    addPlayer(f.db, 'A');
    seedSet('s1', 'w1', 'turf', NOW - DAY, [3, 3, 3, 3]);
    ascent('s1', 'w1', 'A', 0, NOW - HOUR);
    const events = await endSetAndBank(f.env, 'w1', NOW);
    expect(events.filter((e) => e.share === 'pool70')).toEqual([]);
    expect(one('select * from sets')).toMatchObject({ status: 'archived' });
  });

  it('is all-or-nothing: a forced failure in the 2nd statement leaves no partial rows', async () => {
    seedTurf();
    f.db.exec(`create trigger boom before insert on bank_events begin select raise(abort, 'forced'); end`);
    await expect(endSetAndBank(f.env, 'w1', NOW)).rejects.toThrow(/forced/);
    expect(one('select status, ended_at from sets')).toEqual({ status: 'turf', ended_at: null });
    expect(n('bank_events')).toBe(0);
    expect(n('xp_ledger')).toBe(0);
    expect(n('banners')).toBe(0);
    expect(f.kv.size).toBe(0);
    expect(f.events).toEqual([]);
  });

  it('banks once when several requests end the set together', async () => {
    seedTurf();
    const all = await Promise.all([NOW, NOW, NOW + 5].map((at) => endSetAndBank(f.env, 'w1', at)));
    expect(all.filter((events) => events.length > 0)).toHaveLength(1);
    expect(one<{ s: number }>('select sum(xp) as s from bank_events').s).toBe(400);
    expect(one<{ s: number }>("select sum(xp) as s from xp_ledger where kind = 'bank'").s).toBe(400);
    expect(n('banners')).toBe(2);
    expect(f.events).toHaveLength(1);
  });

  it('banks again when a set that was put back up ends a second time', async () => {
    seedTurf();
    await endSetAndBank(f.env, 'w1', NOW);
    await f.env.DB.batch(putBackStatements(f.env.DB, 's1', NOW));
    expect((await endSetAndBank(f.env, 'w1', NOW + HOUR)).length).toBeGreaterThan(0);
    expect(one<{ s: number }>('select sum(xp) as s from bank_events').s).toBe(400);
    expect(n('banners')).toBe(2);
  });

  it('given a set, leaves a newer one on the wall alone', async () => {
    seedSet('s2', 'w1', 'fresh', NOW, [3]);
    expect(await endSetAndBank(f.env, 'w1', NOW, 's1')).toEqual([]);
    expect(one("select status from sets where id = 's2'")).toEqual({ status: 'fresh' });
  });

  it('does nothing for a wall with no live set', async () => {
    expect(await endSetAndBank(f.env, 'w1', NOW)).toEqual([]);
    expect(f.events).toEqual([]);
  });
});
