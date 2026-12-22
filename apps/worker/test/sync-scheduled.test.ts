// The cron's Plastic sync: whose turn it is, the cheap check, full reads through runSync, failures and alerts.
import { beforeEach, describe, expect, it } from 'vitest';
import { GYMS } from '@vekt/shared';
import worker from '../src/index';
import type { Snapshot } from '../src/db/snapshot';
import { gymOnTurn, SYNC_CRON, syncStateKey, syncTurn, type Notify } from '../src/sync/scheduled';
import { addMemorial, DAY, fixture, NOW, type Fixture } from './sets-fixture';
import { plasticIdOf, rawFromSnapshot, recordedFetch } from './plastic-recorded';

const MIN = 60_000;
const TURN = 30 * MIN;
/** The first turn at or after NOW that belongs to `slug`. */
const turnOf = (slug: string, from = NOW) => {
  let at = Math.ceil(from / TURN) * TURN;
  while (gymOnTurn(at).slug !== slug) at += TURN;
  return at;
};
const ROUND = GYMS.length * TURN;

let f: Fixture;
let alerts: string[];
const notify: Notify = async (_env, body) => void alerts.push(body);

beforeEach(() => {
  f = fixture();
  alerts = [];
  f.env.PLASTIC_REFRESH_TOKEN = 'secret';
  f.db.exec("update walls set source_id = '10' where id = 'w1'; update walls set source_id = '20' where id = 'w2'");
  seed('w1', 's1', ['a', 'b', 'c', 'd']);
  seed('w2', 's2', ['e', 'f']);
});

function seed(wall: string, set: string, sources: string[]) {
  f.db.exec(`insert into sets (id, wall_id, status, started_at, turf_started_at) values ('${set}', '${wall}', 'turf', ${NOW - 5 * DAY}, ${NOW - 4 * DAY})`);
  sources.forEach((s, i) =>
    f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color)
      values ('c-${s}', '${set}', '${s}', ${i}, ${i * 10}, 0, 'V3', 3, '#000')`),
  );
}

const climb = (sourceId: string, wallSourceId: string, i: number): Snapshot['climbs'][number] => ({
  sourceId, wallSourceId, wallName: wallSourceId, grade: 'V3', gradeId: 'V3', consensus: null, holdColor: '#000', holdColor2: null,
  setDate: '2026-11-18T10:00:00.000Z', pin: [i * 10, 0], ascentCount: null, wallSetId: `ws-${wallSourceId}`, tagIds: [], stripped: false,
});
/** Plastic as it would answer for Silver Street with these climbs on walls 10 and 20. */
const plastic = (w1: string[], w2: string[], w2set = 'ws-20') => {
  const snap = {
    gym: { slug: 'sst', sourceSlug: 'x', name: 'SST', capturedAt: '', frame: [1000, 600] },
    walls: [
      { sourceId: '10', name: 'Arch', setDate: '2026-11-18', labelAt: [0, 0], polyline: [[0, 0], [300, 0]] },
      { sourceId: '20', name: 'Cave', setDate: '2026-11-18', labelAt: [0, 0], polyline: [[0, 0], [300, 0]] },
    ],
    climbs: [...w1.map((id, i) => climb(id, '10', i)), ...w2.map((id, i) => ({ ...climb(id, '20', i), wallSetId: w2set }))],
  } as unknown as Snapshot;
  return { [plasticIdOf('sst')]: rawFromSnapshot(snap) };
};
const turn = (at: number, r: ReturnType<typeof recordedFetch>) => syncTurn(f.env, at, { fetch: r.fetch, gapMs: 0, notify });
const runs = () => f.db.prepare('select source, ok, summary_json from sync_runs order by started_at').all() as { source: string; ok: number; summary_json: string }[];
const state = (slug = 'sst') => JSON.parse(f.kv.get(syncStateKey(slug)) ?? '{}');

const targetsOf = () => f.db.prepare("select grade_targets_json as j from setter_gyms where gym_id = (select id from gyms where slug = 'sst')").get() as { j: string | null } | undefined;
const withTargets = (rows: unknown, r = plastic(['a', 'b', 'c', 'd'], ['e', 'f'])) => {
  const gradeIds = Object.values(r)[0]!;
  gradeIds.grades = [{ id: '501', name: 'V3' }, { id: '504', name: 'V4' }, { id: '99', name: 'Warmup' }];
  return recordedFetch(r, (call) => (call === 'gradeTargets' ? new Response(JSON.stringify({ data: { gradeTargets: rows } })) : undefined));
};

describe('scheduled Plastic sync', () => {
  it('takes the three gyms in turn, one per run', () => {
    const at = turnOf('sst');
    expect([0, 1, 2, 3].map((k) => gymOnTurn(at + k * TURN).slug)).toEqual(['sst', 'memorial', 'katy', 'sst']);
  });

  it('does nothing without the secret', async () => {
    delete f.env.PLASTIC_REFRESH_TOKEN;
    const r = recordedFetch(plastic(['a', 'b', 'c', 'd'], ['e', 'f']));
    expect(await turn(turnOf('sst'), r)).toEqual({ slug: 'sst', outcome: 'off' });
    expect(r.calls).toEqual([]);
  });

  it('skips a gym with no walls in the database (Katy) without calling Plastic', async () => {
    const r = recordedFetch(plastic([], []));
    expect(await turn(turnOf('katy'), r)).toEqual({ slug: 'katy', outcome: 'not-seeded' });
    expect(r.calls).toEqual([]);
    expect(runs()).toEqual([]);
  });

  it('reads Memorial with Memorial\'s Plastic id once it has walls', async () => {
    addMemorial(f.db);
    f.db.exec("update walls set source_id = '30' where id = 'memorial-w1'");
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('sm', 'memorial-w1', 'turf', ${NOW - DAY})`);
    const r = recordedFetch(plastic(['a', 'b', 'c', 'd'], ['e', 'f']));
    await turn(turnOf('memorial'), r);
    expect(r.documents[0]).toContain(`gym_id: "${plasticIdOf('memorial')}"`);
    expect(runs()[0]!.source).toBe('plastic:memorial');
  });

  it('a first turn does a full read and writes a sync_runs row; an unchanged wall list costs one request', async () => {
    const at = turnOf('sst');
    const r = recordedFetch(plastic(['a', 'b', 'c', 'd'], ['e', 'f']));
    expect(await turn(at, r)).toEqual({ slug: 'sst', outcome: 'synced' });
    expect(r.calls).toContain('gymMap');
    expect(runs()).toHaveLength(1);
    expect(runs()[0]).toMatchObject({ source: 'plastic:sst', ok: 1 });

    const again = recordedFetch(plastic(['a', 'b', 'c', 'd'], ['e', 'f']));
    expect(await turn(at + ROUND, again)).toEqual({ slug: 'sst', outcome: 'unchanged' });
    // a gym's turns are 90 minutes apart and the bearer lasts an hour: a sign-in and one query
    expect(again.calls).toEqual(['refresh', 'wallsForGym']);
    expect(runs()).toHaveLength(1);
    expect(state().checkedAt).toBe(at + ROUND);
  });

  it('forces a full read every 6 hours even when the wall list looks the same', async () => {
    const at = turnOf('sst');
    await turn(at, recordedFetch(plastic(['a', 'b', 'c', 'd'], ['e', 'f'])));
    const later = recordedFetch(plastic(['a', 'b', 'c', 'd'], ['e', 'f']));
    expect(await turn(at + 4 * ROUND, later)).toMatchObject({ outcome: 'synced' }); // 6 h later
    expect(later.calls).toContain('gymMap');
  });

  it('a wall reset in Plastic is applied on that gym\'s next turn', async () => {
    const at = turnOf('sst');
    await turn(at, recordedFetch(plastic(['a', 'b', 'c', 'd'], ['e', 'f'])));
    await turn(at + ROUND, recordedFetch(plastic(['a', 'b', 'c', 'd'], ['x', 'y', 'z'], 'ws-20b')));
    expect(JSON.parse(runs()[1]!.summary_json)).toMatchObject({ resets: 1 });
    expect(f.db.prepare("select status from sets where id = 's2'").get()).toEqual({ status: 'archived' });
    expect(f.db.prepare("select count(*) as n from sets where wall_id = 'w2' and status = 'fresh'").get()).toEqual({ n: 1 });
  });

  it('a strip seen on one turn is banked on the next, even though the wall list did not change again', async () => {
    const at = turnOf('sst');
    await turn(at, recordedFetch(plastic(['a', 'b', 'c', 'd'], ['e', 'f'])));
    await turn(at + ROUND, recordedFetch(plastic(['a', 'b', 'c', 'd'], [])));
    expect(f.db.prepare("select status from sets where id = 's2'").get()).toEqual({ status: 'turf' });
    const second = recordedFetch(plastic(['a', 'b', 'c', 'd'], []));
    await turn(at + 2 * ROUND, second);
    expect(second.calls).toContain('gymMap');
    expect(f.db.prepare("select status from sets where id = 's2'").get()).toEqual({ status: 'archived' });
    // the next turn has nothing pending and the list is unchanged: one request
    const third = recordedFetch(plastic(['a', 'b', 'c', 'd'], []));
    expect(await turn(at + 3 * ROUND, third)).toMatchObject({ outcome: 'unchanged' });
  });

  it('a Plastic failure changes nothing, records a failed run and is retried on the next turn', async () => {
    const at = turnOf('sst');
    const broken = recordedFetch(plastic(['a', 'b', 'c', 'd'], ['x', 'y', 'z'], 'ws-20b'), (call) =>
      call === 'wallset ws-20b' ? new Response('', { status: 500 }) : undefined,
    );
    expect(await turn(at, broken)).toEqual({ slug: 'sst', outcome: 'failed' });
    expect(runs()[0]).toMatchObject({ ok: 0 });
    expect(JSON.parse(runs()[0]!.summary_json)).toEqual({ error: 'wallset ws-20b failed: HTTP 500' });
    expect(f.db.prepare("select status from sets where id = 's2'").get()).toEqual({ status: 'turf' });

    await turn(at + ROUND, recordedFetch(plastic(['a', 'b', 'c', 'd'], ['x', 'y', 'z'], 'ws-20b')));
    expect(f.db.prepare("select status from sets where id = 's2'").get()).toEqual({ status: 'archived' });
  });

  it('a failed wall-list request is recorded too, and nothing the token says reaches the row', async () => {
    const r = recordedFetch(plastic([], []), (call) => (call === 'wallsForGym' ? new Response('', { status: 503 }) : undefined));
    await turn(turnOf('sst'), r);
    expect(runs()[0]).toMatchObject({ ok: 0 });
    expect(runs()[0]!.summary_json).not.toContain('secret');
    expect(runs()[0]!.summary_json).not.toContain('recorded-bearer');
  });

  it('a frozen read changes nothing and records why', async () => {
    const r = recordedFetch(plastic(['a'], []));
    expect(await turn(turnOf('sst'), r)).toMatchObject({ outcome: 'frozen' });
    expect(JSON.parse(runs()[0]!.summary_json)).toMatchObject({ frozen: true });
    expect(f.db.prepare("select count(*) as n from climbs where removed_at is not null").get()).toEqual({ n: 0 });
  });

  it('a gym adopted while Plastic is read ends the turn as run in VEKT and writes nothing', async () => {
    const adopt = () => void f.db.exec("insert into setter_gyms (gym_id, run_by_vekt, adopted_at) select id, 1, 0 from gyms where slug = 'sst'");
    const r = recordedFetch(plastic(['a', 'b', 'c', 'd'], ['x', 'y', 'z'], 'ws-20b'), (call) => (call === 'gymMap' ? adopt() : undefined));
    expect(await turn(turnOf('sst'), r)).toEqual({ slug: 'sst', outcome: 'vekt' });
    expect(f.db.prepare("select status from sets where id = 's2'").get()).toEqual({ status: 'turf' });
    expect(f.db.prepare('select count(*) as n from climbs where removed_at is not null').get()).toEqual({ n: 0 });
    expect(runs()).toEqual([]);
    expect(state().failingSince).toBeUndefined();
  });

  it('alerts the owner once after two failed turns, and once when it works again', async () => {
    const at = turnOf('sst');
    const down = () => recordedFetch(plastic([], []), (c) => (c === 'wallsForGym' ? new Response('', { status: 502 }) : undefined));
    await turn(at, down());
    expect(alerts).toEqual([]);
    await turn(at + ROUND, down());
    expect(alerts).toEqual(['Silver Street: set sync is failing. wallsForGym failed: HTTP 502']);
    await turn(at + 2 * ROUND, down());
    expect(alerts).toHaveLength(1);
    await turn(at + 3 * ROUND, recordedFetch(plastic(['a', 'b', 'c', 'd'], ['e', 'f'])));
    expect(alerts).toEqual(['Silver Street: set sync is failing. wallsForGym failed: HTTP 502', 'Silver Street: set sync is working again.']);
    expect(state().failingSince).toBeUndefined();
  });

  it('a dead token signs in once, then waits out the block without calling Plastic', async () => {
    const at = turnOf('sst');
    const dead = recordedFetch(plastic([], []), (c) => (c === 'refresh' ? new Response('', { status: 401 }) : undefined));
    await turn(at, dead);
    await turn(at + ROUND, dead);
    expect(dead.calls).toEqual(['refresh']);
    expect(runs()).toHaveLength(1);
  });

  it('the worker runs a sync turn on the sync cron only', async () => {
    const at = turnOf('katy'); // not seeded, so the turn ends before any network call
    await worker.scheduled!({ cron: SYNC_CRON, scheduledTime: at } as ScheduledController, f.env, {} as ExecutionContext);
    expect(runs()).toEqual([]);
    delete f.env.PLASTIC_REFRESH_TOKEN;
    await worker.scheduled!({ cron: SYNC_CRON, scheduledTime: turnOf('sst') } as ScheduledController, f.env, {} as ExecutionContext);
    expect(runs()).toEqual([]);
  });
});

describe('gym targets from Plastic', () => {
  it('fills null targets once, by grade name, capped at 99', async () => {
    const rows = [{ id: '1', grade_id: '504', target: 38 }, { id: '2', grade_id: '501', target: 250 }, { id: '3', grade_id: '99', target: 5 }];
    const r = withTargets(rows);
    expect(await turn(turnOf('sst'), r)).toEqual({ slug: 'sst', outcome: 'synced' });
    expect(JSON.parse(targetsOf()!.j!)).toEqual({ '3': 99, '4': 38 });
    expect(r.documents.every((d) => !/mutation/i.test(d))).toBe(true);
  });

  it('takes the largest count when rows repeat a V grade, and keys without leading zeros', async () => {
    const r = plastic(['a', 'b', 'c', 'd'], ['e', 'f']);
    const rec = withTargets([{ id: '1', grade_id: '504', target: 20 }, { id: '2', grade_id: '600', target: 38 }, { id: '3', grade_id: '601', target: 7 }], r);
    Object.values(r)[0]!.grades = [{ id: '504', name: 'V4' }, { id: '600', name: 'V04' }, { id: '601', name: 'V4' }];
    await turn(turnOf('sst'), rec);
    expect(targetsOf()!.j).toBe('{"4":38}');
  });

  it('never overwrites targets VEKT already has', async () => {
    f.db.exec("insert into setter_gyms (gym_id, grade_targets_json) select id, '{\"2\":10}' from gyms where slug = 'sst'");
    await turn(turnOf('sst'), withTargets([{ id: '1', grade_id: '504', target: 38 }]));
    expect(targetsOf()!.j).toBe('{"2":10}');
  });

  it('fills targets that are all zero', async () => {
    f.db.exec("insert into setter_gyms (gym_id, grade_targets_json) select id, '{\"2\":0}' from gyms where slug = 'sst'");
    await turn(turnOf('sst'), withTargets([{ id: '1', grade_id: '504', target: 38 }]));
    expect(JSON.parse(targetsOf()!.j!)).toEqual({ '4': 38 });
  });

  it('a failed targets read leaves the sync result unchanged and writes nothing', async () => {
    const r = recordedFetch(plastic(['a', 'b', 'c', 'd'], ['e', 'f']), (call) => (call === 'gradeTargets' ? new Response('', { status: 500 }) : undefined));
    expect(await turn(turnOf('sst'), r)).toEqual({ slug: 'sst', outcome: 'synced' });
    expect(r.calls).toContain('gradeTargets');
    expect(targetsOf()?.j ?? null).toBeNull();
  });
});
