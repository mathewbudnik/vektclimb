// Plastic sync core on recorded fixtures: plan, apply, freeze rule, sync_runs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tagList, type Snapshot } from '../src/db/snapshot';
import { runSync } from '../src/sync/apply';
import { isEmptyPlan, planSync } from '../src/sync/plan';
import { fixtureSource } from '../src/sync/source';
import { DAY, NOW, fixture, type Fixture } from './sets-fixture';

let f: Fixture;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec("update walls set source_id = '10' where id = 'w1'; update walls set source_id = '20' where id = 'w2'");
  seedWall('w1', 's1', ['a', 'b', 'c', 'd']);
  seedWall('w2', 's2', ['e', 'f']);
});
afterEach(() => vi.useRealTimers());

const all = <T>(sql: string) => f.db.prepare(sql).all() as T[];
const n = (table: string) => (f.db.prepare(`select count(*) as n from ${table}`).get() as { n: number }).n;

function seedWall(wall: string, set: string, sources: string[]) {
  f.db.exec(`insert into sets (id, wall_id, status, started_at, turf_started_at) values ('${set}', '${wall}', 'turf', ${NOW - 5 * DAY}, ${NOW - 4 * DAY})`);
  sources.forEach((s, i) =>
    f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, kaya_ascent_total)
      values ('c-${s}', '${set}', '${s}', ${i}, ${i * 10}, 0, 'V3', 3, '#000', 5)`),
  );
}

/** Where seedWall puts each climb. */
const PIN: Record<string, number> = { a: 0, b: 10, c: 20, d: 30, e: 0, f: 10 };
const climb = (sourceId: string, wallSourceId: string, extra: Partial<Snapshot['climbs'][number]> = {}): Snapshot['climbs'][number] => ({
  sourceId, wallSourceId, wallName: wallSourceId, grade: 'V3', gradeId: '3', consensus: null, holdColor: '#000', holdColor2: null,
  setDate: '2026-11-18T10:00:00.000Z', pin: [PIN[sourceId] ?? sourceId.charCodeAt(0), 0], ascentCount: 5, wallSetId: '1', tagIds: [], stripped: false, ...extra,
});
const snap = (w1: string[], w2: string[], tweak?: (s: Snapshot) => void): Snapshot => {
  const s = {
    gym: { slug: 'sst', sourceSlug: 'x', name: 'SST', capturedAt: '2026-11-18T00:00:00.000Z', frame: [1000, 1000] },
    walls: [
      { sourceId: '10', name: 'Arch', setDate: '2026-11-18', labelAt: [0, 0], polyline: [[0, 0], [300, 0]] },
      { sourceId: '20', name: 'Cave', setDate: '2026-11-18', labelAt: [0, 0], polyline: [[0, 0], [300, 0]] },
    ],
    climbs: [...w1.map((id) => climb(id, '10')), ...w2.map((id) => climb(id, '20'))],
  } as unknown as Snapshot;
  tweak?.(s);
  return s;
};
const run = (s: unknown) => runSync(f.env, fixtureSource(s as Snapshot), NOW);
const runs = () => all<{ source: string; ok: number; summary_json: string }>('select * from sync_runs');

describe('sync', () => {
  it('no change gives an empty plan and changes nothing', async () => {
    const same = snap(['a', 'b', 'c', 'd'], ['e', 'f']);
    const plan = planSync({ gymSlug: 'sst', walls: [] }, same);
    expect(isEmptyPlan(plan)).toBe(true);
    const sum = await run(same);
    expect(sum).toMatchObject({ frozen: false, added: 0, removed: 0, resets: 0, ascentChanges: 0, edited: 0 });
    expect(n('climbs')).toBe(6);
    expect(f.events).toEqual([]);
  });

  it('adds a new climb to the live set', async () => {
    await run(snap(['a', 'b', 'c', 'd', 'x'], ['e', 'f']));
    const row = f.db.prepare("select set_id, spatial_index, grade_numeric from climbs where source_id = 'x'").get();
    expect(row).toEqual({ set_id: 's1', spatial_index: 4, grade_numeric: 3 });
    expect(n('sets')).toBe(2);
  });

  it('marks a removed climb with removed_at and keeps the row', async () => {
    await run(snap(['a', 'b', 'c'], ['e', 'f']));
    expect(f.db.prepare("select removed_at from climbs where source_id = 'd'").get()).toEqual({ removed_at: NOW });
    expect(f.db.prepare("select removed_at from climbs where source_id = 'a'").get()).toEqual({ removed_at: null });
    expect(n('climbs')).toBe(6);
  });

  it('a stripped incoming climb counts as removed', async () => {
    await run(snap(['a', 'b', 'c', 'd'], ['e', 'f'], (s) => (s.climbs[3]!.stripped = true)));
    expect(f.db.prepare("select removed_at from climbs where source_id = 'd'").get()).toEqual({ removed_at: NOW });
  });

  it('resets a wall when half its climbs vanish and new ones arrive: bank, then a new set', async () => {
    const sum = await run(snap(['a', 'x', 'y', 'z'], ['e', 'f']));
    expect(sum).toMatchObject({ frozen: false, resets: 1, added: 0, removed: 0 });
    expect(f.db.prepare("select status, ended_at from sets where id = 's1'").get()).toEqual({ status: 'archived', ended_at: NOW });
    const fresh = all<{ id: string; status: string }>("select id, status from sets where wall_id = 'w1' and status = 'fresh'");
    expect(fresh).toHaveLength(1);
    const srcs = all<{ source_id: string }>(`select source_id from climbs where set_id = '${fresh[0]!.id}' order by source_id`);
    expect(srcs.map((r) => r.source_id)).toEqual(['a', 'x', 'y', 'z']);
    expect(f.events.map((e) => e.type)).toEqual(['reset', 'new_set']);
    expect(f.db.prepare("select status from sets where id = 's2'").get()).toEqual({ status: 'turf' });
  });

  describe('strip, then a new set on a later read', () => {
    const sets = (wall: string) => all<{ id: string; status: string }>(`select id, status from sets where wall_id = '${wall}' order by started_at, id`);

    it('an emptied wall changes nothing on the first read and banks on the second', async () => {
      const first = await run(snap(['a', 'b', 'c', 'd'], []));
      expect(first).toMatchObject({ frozen: false, pendingStrips: 1, strips: 0, removed: 0 });
      expect(sets('w2')).toEqual([{ id: 's2', status: 'turf' }]);
      expect(all("select id from climbs where set_id = 's2' and removed_at is not null")).toEqual([]);
      expect(f.events).toEqual([]);

      const second = await run(snap(['a', 'b', 'c', 'd'], []));
      expect(second).toMatchObject({ frozen: false, pendingStrips: 0, strips: 1 });
      expect(f.db.prepare("select status, ended_at from sets where id = 's2'").get()).toEqual({ status: 'archived', ended_at: NOW });
      expect(f.events.map((e) => e.type)).toEqual(['reset']);
      expect(n('climbs')).toBe(6); // nothing deleted
    });

    it('a wall that is empty once and back on the next read is left alone', async () => {
      await run(snap(['a', 'b', 'c', 'd'], []));
      const back = await run(snap(['a', 'b', 'c', 'd'], ['e', 'f']));
      expect(back).toMatchObject({ pendingStrips: 0, strips: 0 });
      await run(snap(['a', 'b', 'c', 'd'], [])); // empty again: the count starts over
      expect(sets('w2')).toEqual([{ id: 's2', status: 'turf' }]);
    });

    it('new climbs on a stripped wall open a new set and never join the old one', async () => {
      await run(snap(['a', 'b', 'c', 'd'], []));
      await run(snap(['a', 'b', 'c', 'd'], []));
      f.events.length = 0;
      const opened = await run(snap(['a', 'b', 'c', 'd'], ['x', 'y']));
      expect(opened).toMatchObject({ opened: 1, resets: 0, added: 0 });
      const w2 = sets('w2');
      expect(w2.map((s) => s.status).sort()).toEqual(['archived', 'fresh']);
      const fresh = w2.find((s) => s.status === 'fresh')!;
      expect(all<{ source_id: string }>(`select source_id from climbs where set_id = '${fresh.id}' order by source_id`).map((r) => r.source_id)).toEqual(['x', 'y']);
      expect(all("select id from climbs where set_id = 's2' and source_id in ('x', 'y')")).toEqual([]);
      expect(f.events.map((e) => e.type)).toEqual(['new_set']);
      // later climbs join the new set
      await run(snap(['a', 'b', 'c', 'd'], ['x', 'y', 'z']));
      expect(f.db.prepare("select set_id from climbs where source_id = 'z'").get()).toEqual({ set_id: fresh.id });
    });

    it('a wall emptied on one read and re-set by the next is one reset', async () => {
      await run(snap(['a', 'b', 'c', 'd'], []));
      const sum = await run(snap(['a', 'b', 'c', 'd'], ['x', 'y']));
      expect(sum).toMatchObject({ resets: 1, strips: 0, pendingStrips: 0 });
      expect(sets('w2').map((s) => s.status).sort()).toEqual(['archived', 'fresh']);
    });

    it('a live set whose climbs were all removed earlier is banked when new climbs arrive', async () => {
      f.db.exec(`update climbs set removed_at = ${NOW - DAY} where set_id = 's2'`);
      const sum = await run(snap(['a', 'b', 'c', 'd'], ['x', 'y']));
      expect(sum).toMatchObject({ resets: 1, added: 0 });
      expect(f.db.prepare("select status from sets where id = 's2'").get()).toEqual({ status: 'archived' });
    });

    it('counts Plastic walls VEKT has no row for', async () => {
      const sum = await run(snap(['a', 'b', 'c', 'd'], ['e', 'f'], (s) => s.walls.push({ ...s.walls[0]!, sourceId: '99', name: 'New' })));
      expect(sum).toMatchObject({ unknownWalls: 1 });
    });
  });

  it('records an ascent-count change', async () => {
    await run(snap(['a', 'b', 'c', 'd'], ['e', 'f'], (s) => (s.climbs[0]!.ascentCount = 9)));
    expect(f.db.prepare("select kaya_ascent_total from climbs where source_id = 'a'").get()).toEqual({ kaya_ascent_total: 9 });
  });

  describe('a climb changed in Plastic', () => {
    const row = (id: string) => f.db.prepare(`select grade_label, grade_numeric, grade_source, hold_color, hold_color2, pin_x, pin_y, set_id, removed_at from climbs where source_id = '${id}'`).get();

    it('takes the new grade, color and place, on the same climb', async () => {
      const sum = await run(snap(['a', 'b', 'c', 'd'], ['e', 'f'], (s) => Object.assign(s.climbs[0]!, { grade: 'V6', holdColor: '#f00', holdColor2: '#0f0', pin: [42, 7] })));
      expect(sum).toMatchObject({ edited: 1, added: 0, removed: 0, resets: 0 });
      expect(row('a')).toEqual({ grade_label: 'V6', grade_numeric: 6, grade_source: 'setter', hold_color: '#f00', hold_color2: '#0f0', pin_x: 42, pin_y: 7, set_id: 's1', removed_at: null });
      expect(n('climbs')).toBe(6);
      expect(f.events).toEqual([]);
    });

    it('keeps the grade VEKT has when Plastic has none', async () => {
      await run(snap(['a', 'b', 'c', 'd'], ['e', 'f'], (s) => Object.assign(s.climbs[0]!, { grade: '?' })));
      expect(row('a')).toMatchObject({ grade_label: 'V3', grade_numeric: 3 });
    });

    it('is settled after one read', async () => {
      const changed = () => snap(['a', 'b', 'c', 'd'], ['e', 'f'], (s) => Object.assign(s.climbs[0]!, { grade: 'V6' }));
      await run(changed());
      expect(await run(changed())).toMatchObject({ edited: 0 });
    });
  });

  describe('freeze', () => {
    const before = () => JSON.stringify([all('select * from climbs'), all('select * from sets')]);
    const frozen = async (incoming: unknown, reason: RegExp) => {
      const snapshotBefore = before();
      const sum = await run(incoming);
      expect(sum).toMatchObject({ frozen: true });
      expect((sum as { reason: string }).reason).toMatch(reason);
      expect(before()).toBe(snapshotBefore);
      expect(f.events).toEqual([]);
    };

    it('malformed', () => frozen({ gym: { slug: 'sst' }, walls: 'nope' }, /malformed/));
    it('empty', async () => {
      await frozen(snap([], [], (s) => (s.walls = [])), /no walls or no climbs/);
      await frozen(snap([], []), /no walls or no climbs/);
    });
    it('more than 50% of the gym gone with no replacements', () => frozen(snap(['a'], []), /vanished/));
    it('a source that throws is recorded as a failed run', async () => {
      await expect(runSync(f.env, { name: 'plastic-fixture', load: async () => { throw new Error('boom'); } }, NOW)).rejects.toThrow('boom');
      expect(runs()[0]).toMatchObject({ ok: 0 });
    });
  });

  it('accepts a bare-number tag id (real Plastic data) instead of freezing', () => {
    const s = snap(['a', 'b', 'c', 'd'], ['e', 'f']);
    (s.climbs[0] as unknown as { tagIds: unknown }).tagIds = 254;
    const plan = planSync({ gymSlug: 'sst', walls: [] }, s);
    expect(plan.frozen).toBe(false);
    expect(tagList(254)).toEqual(['254']);
    expect(tagList(['a', 7])).toEqual(['a', '7']);
  });

  it('every run writes one sync_runs row', async () => {
    await run(snap(['a', 'b', 'c', 'd', 'x'], ['e', 'f']));
    await run({ nope: true });
    const rows = runs();
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.source)).toEqual(['plastic-fixture', 'plastic-fixture']);
    expect(rows.map((r) => r.ok)).toEqual([1, 0]);
    expect(JSON.parse(rows[0]!.summary_json)).toMatchObject({ added: 1 });
    expect(JSON.parse(rows[1]!.summary_json)).toEqual({ frozen: true, reason: 'malformed snapshot' });
  });
});

describe('a gym adopted while the sync reads Plastic', () => {
  const adopt = () => f.db.exec("insert into setter_gyms (gym_id, run_by_vekt, adopted_at) select id, 1, 0 from gyms where slug = 'sst'");
  /** A source whose read is slow enough for a head setter to adopt the gym in the middle of it. */
  const adoptedDuring = (s: Snapshot) => ({ name: 'plastic-fixture', load: async () => (adopt(), s) });
  const untouched = () => {
    expect(all('select id from climbs where removed_at is not null')).toEqual([]);
    expect(n('climbs')).toBe(6);
    expect(f.db.prepare("select status from sets where id = 's1'").get()).toEqual({ status: 'turf' });
  };

  it('writes no adds, removes or reset', async () => {
    const sum = await runSync(f.env, adoptedDuring(snap(['a', 'x', 'y', 'z'], ['e', 'f', 'g'])), NOW);
    expect(sum).toEqual({ frozen: true, reason: 'run in VEKT' });
    untouched();
    expect(runs()).toEqual([]);
  });

  it('an adopt that lands just before a wall’s batch rolls the batch back and answers run in VEKT', async () => {
    const batch = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async (list: D1PreparedStatement[]) => (adopt(), batch(list))) as typeof f.env.DB.batch;
    expect(await runSync(f.env, fixtureSource(snap(['a', 'b', 'c'], ['e', 'f'])), NOW)).toEqual({ frozen: true, reason: 'run in VEKT' });
    untouched();
    expect(runs()).toEqual([]);
  });
});
