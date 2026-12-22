// Divisions league storage: the weekly rollover and mid-week joins (spec 2026-11-25).
import { describe, expect, it } from 'vitest';
import { ensureWeek } from '../src/league';
import type { PodiumPayout } from '../src/gym-room';
import { addPlayer, fixture } from './sets-fixture';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const THIS_MON = Date.UTC(2026, 10, 23, 6); // Mon 23 Nov 00:00 CST
const LAST_MON = Date.UTC(2026, 10, 16, 6);
let seq = 0;

function setup(players: string[]) {
  const f = fixture();
  for (const p of players) addPlayer(f.db, p);
  const xp = (user: string, xp: number, at: number) =>
    f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x${++seq}', '${user}', 'sst', ${xp}, 'send', 'r${seq}', ${at})`);
  const row = (user: string, week: number, floor: number, over: { result?: string; veks?: number; group?: number } = {}) =>
    f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no, result, final_rank, final_veks)
      values ('sst', ${week}, '${user}', ${floor}, ${over.group ?? 0}, ${over.result ? `'${over.result}'` : 'null'}, ${over.result ? 1 : 'null'}, ${over.veks ?? 'null'})`);
  const rows = (week: number) =>
    f.db.prepare('select user_id, floor, group_no, result, final_rank, final_veks from league_members where week_start = ? order by user_id').all(week) as {
      user_id: string; floor: number; group_no: number; result: string | null; final_rank: number | null; final_veks: number | null;
    }[];
  return { f, db: f.env.DB, xp, row, rows };
}

describe('ensureWeek', () => {
  it('a first vek this week adds a Bronze row', async () => {
    const t = setup(['u1']);
    t.xp('u1', 10, THIS_MON + 2 * DAY);
    await ensureWeek(t.db, 'sst', THIS_MON + 2 * DAY + HOUR);
    expect(t.rows(THIS_MON)).toEqual([{ user_id: 'u1', floor: 0, group_no: 0, result: null, final_rank: null, final_veks: null }]);
  });

  it('closing a week promotes the top two-thirds of Bronze with veks', async () => {
    const ids = ['u0', 'u1', 'u2', 'u3', 'u4', 'u5'];
    const t = setup(ids);
    [60, 50, 40, 30, 20, 0].forEach((v, i) => {
      t.row(ids[i]!, LAST_MON, 0);
      if (v) t.xp(ids[i]!, v, LAST_MON + DAY + i * HOUR);
    });
    await ensureWeek(t.db, 'sst', THIS_MON + 30 * 60_000);
    expect(t.rows(LAST_MON).map((r) => [r.user_id, r.result, r.final_rank, r.final_veks])).toEqual([
      ['u0', 'up', 1, 60], ['u1', 'up', 2, 50], ['u2', 'up', 3, 40], ['u3', 'up', 4, 30], ['u4', 'stay', 5, 20], ['u5', 'stay', 6, 0],
    ]);
    expect(t.rows(THIS_MON).map((r) => r.floor)).toEqual([1, 1, 1, 1, 0, 0]);
  });

  it('ensureWeek is idempotent when called twice for the same week', async () => {
    const ids = ['a', 'b', 'c', 'd'];
    const t = setup(ids);
    ids.forEach((id, i) => { t.row(id, LAST_MON, 1); t.xp(id, 10 * (i + 1), LAST_MON + DAY); });
    t.xp('a', 10, THIS_MON + HOUR);
    const at = THIS_MON + 2 * HOUR;
    await Promise.all([ensureWeek(t.db, 'sst', at), ensureWeek(t.db, 'sst', at)]);
    const once = [t.rows(LAST_MON), t.rows(THIS_MON)];
    await ensureWeek(t.db, 'sst', at);
    expect([t.rows(LAST_MON), t.rows(THIS_MON)]).toEqual(once);
    expect(once[1]).toHaveLength(4);
    expect(once[0]!.filter((r) => r.result === 'up')).toHaveLength(1);
  });

  it('a returning player rejoins on their last floor', async () => {
    const t = setup(['back', 'p1', 'p2', 'p3']);
    t.row('back', LAST_MON - 2 * 7 * DAY, 2, { result: 'stay', veks: 30 });
    t.row('p1', THIS_MON, 2, { group: 0 });
    t.row('p2', THIS_MON, 2, { group: 0 });
    t.row('p3', THIS_MON, 2, { group: 1 });
    t.xp('back', 10, THIS_MON + DAY);
    await ensureWeek(t.db, 'sst', THIS_MON + DAY + HOUR);
    expect(t.rows(THIS_MON).find((r) => r.user_id === 'back')).toMatchObject({ floor: 2, group_no: 1 });
  });

  it('a player inactive for two weeks gets no row in the new week', async () => {
    const t = setup(['idle', 'busy']);
    t.row('idle', LAST_MON - 7 * DAY, 1, { result: 'stay', veks: 0 });
    t.row('busy', LAST_MON - 7 * DAY, 1, { result: 'stay', veks: 20 });
    t.row('idle', LAST_MON, 1);
    t.row('busy', LAST_MON, 1);
    t.xp('busy', 10, LAST_MON + DAY);
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR);
    expect(t.rows(THIS_MON).map((r) => r.user_id)).toEqual(['busy']);
  });
});

describe('ensureWeek podium payout', () => {
  const pay = (userId: string, xp = 20): PodiumPayout => ({ userId, regionId: 'r1', tier: 'CORE', place: 1, xp });
  const seedWeek = () => {
    const t = setup(['u1', 'u2']);
    for (const u of ['u1', 'u2']) t.row(u, LAST_MON, 0);
    t.xp('u1', 40, LAST_MON + DAY);
    t.xp('u2', 30, LAST_MON + DAY);
    return t;
  };
  const ledger = (t: ReturnType<typeof setup>) =>
    t.f.db.prepare("select id, user_id, gym_id, xp, kind, ref_id, created_at from xp_ledger where kind = 'podium' order by id").all() as Record<string, unknown>[];

  it('a closing week pays podium XP before ranking, and it changes who goes up', async () => {
    const t = seedWeek();
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, async () => [pay('u2')]);
    expect(t.rows(LAST_MON).map((r) => [r.user_id, r.final_rank, r.final_veks])).toEqual([['u1', 2, 40], ['u2', 1, 50]]);
  });

  it('podium rows are dated endsAt - 1 with the deterministic id and ref_id', async () => {
    const t = seedWeek();
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, async () => [pay('u2')]);
    const ref = `podium:sst:${LAST_MON}:r1:1`;
    expect(ledger(t)).toEqual([{ id: ref, user_id: 'u2', gym_id: 'sst', xp: 20, kind: 'podium', ref_id: ref, created_at: THIS_MON - 1 }]);
  });

  it('ensureWeek run twice, or two in parallel, pays each podium once', async () => {
    const t = seedWeek();
    const podiums = async () => [pay('u2')];
    await Promise.all([ensureWeek(t.db, 'sst', THIS_MON + HOUR, podiums), ensureWeek(t.db, 'sst', THIS_MON + HOUR, podiums)]);
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, podiums);
    expect(ledger(t)).toHaveLength(1);
  });

  it('a re-run whose winner reads a different tier pays the podium once (the tier is a label, not part of the id)', async () => {
    const t = seedWeek();
    // The first run pays, then fails before closing; the retry derives a new latest tier for the same winner.
    await expect(
      ensureWeek(t.db, 'sst', THIS_MON + HOUR, async () => [pay('u2')], async () => { throw new Error('boom'); }),
    ).rejects.toThrow('boom');
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, async () => [{ ...pay('u2'), tier: 'PRIME' }]);
    expect(ledger(t)).toHaveLength(1);
  });

  it('a re-run whose first place changed pays the place once, to the first payee', async () => {
    const t = seedWeek();
    await expect(
      ensureWeek(t.db, 'sst', THIS_MON + HOUR, async () => [pay('u2')], async () => { throw new Error('boom'); }),
    ).rejects.toThrow('boom');
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, async () => [pay('u1')]);
    expect(ledger(t).map((r) => r.user_id)).toEqual(['u2']);
  });

  it('a place already paid under the older per-user id is not paid again', async () => {
    const t = seedWeek();
    const ref = `podium:sst:${LAST_MON}:r1:1`;
    t.f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('${ref}:u2', 'u2', 'sst', 20, 'podium', '${ref}', ${THIS_MON - 1})`);
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, async () => [pay('u1')]);
    expect(ledger(t).map((r) => r.user_id)).toEqual(['u2']);
  });

  it('with no podiums function, the close behaves as before', async () => {
    const t = seedWeek();
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR);
    expect(ledger(t)).toHaveLength(0);
    expect(t.rows(LAST_MON).map((r) => [r.user_id, r.final_veks])).toEqual([['u1', 40], ['u2', 30]]);
  });

  it('a podiums call that throws leaves the week open for the next tick', async () => {
    const t = seedWeek();
    await expect(ensureWeek(t.db, 'sst', THIS_MON + HOUR, async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(t.rows(LAST_MON).every((r) => r.result === null)).toBe(true);
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, async () => [pay('u2')]);
    expect(t.rows(LAST_MON).map((r) => r.final_veks)).toEqual([40, 50]);
  });
});

describe('ensureWeek hold pay (owner, 2026-12-02: holding pays weekly points)', () => {
  const seedWeek = () => {
    const t = setup(['u1', 'u2']);
    for (const u of ['u1', 'u2']) t.row(u, LAST_MON, 0);
    t.xp('u1', 40, LAST_MON + DAY);
    t.xp('u2', 30, LAST_MON + DAY);
    return t;
  };
  const piece = (userId: string, wallId: string) => ({ userId, wallId, tier: 'CORE' as const });
  const ledger = (t: ReturnType<typeof setup>) =>
    t.f.db.prepare("select id, user_id, xp, kind, ref_id, created_at from xp_ledger where kind = 'hold' order by id").all() as Record<string, unknown>[];

  it('each piece held at the close pays 10 XP in the closing week, before ranking', async () => {
    const t = seedWeek();
    const seen: number[] = [];
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, undefined, async (endsAt) => (seen.push(endsAt), [piece('u2', 'w1'), piece('u2', 'w2')]));
    expect(seen).toEqual([THIS_MON]);
    const ref = `hold:sst:${LAST_MON}:w1`;
    expect(ledger(t)[0]).toEqual({ id: ref, user_id: 'u2', xp: 10, kind: 'hold', ref_id: ref, created_at: THIS_MON - 1 });
    expect(t.rows(LAST_MON).map((r) => [r.user_id, r.final_rank, r.final_veks])).toEqual([['u1', 2, 40], ['u2', 1, 50]]);
  });

  it('run twice or in parallel, a piece is paid once; a game character is never paid', async () => {
    const t = seedWeek();
    const held = async () => [piece('u1', 'w1'), piece('char-sst-base-1', 'w2')];
    await Promise.all([ensureWeek(t.db, 'sst', THIS_MON + HOUR, undefined, held), ensureWeek(t.db, 'sst', THIS_MON + HOUR, undefined, held)]);
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, undefined, held);
    expect(ledger(t).map((r) => r.user_id)).toEqual(['u1']);
  });

  it('a re-run whose holder changed pays the wall once, to the first payee', async () => {
    const t = seedWeek();
    await expect(
      ensureWeek(t.db, 'sst', THIS_MON + HOUR, undefined, async () => { throw new Error('boom'); }),
    ).rejects.toThrow('boom');
    t.f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('hold:sst:${LAST_MON}:w1:u2', 'u2', 'sst', 10, 'hold', 'hold:sst:${LAST_MON}:w1', ${THIS_MON - 1})`);
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, undefined, async () => [piece('u1', 'w1')]);
    expect(ledger(t).map((r) => r.user_id)).toEqual(['u2']);
  });

  it('a re-run whose holder reads a different tier pays the wall once (the tier is a label, not part of the id)', async () => {
    const t = seedWeek();
    // The first run pays the hold, then fails before closing; the retry derives a new latest tier for the same holder.
    const batch = t.db.batch.bind(t.db);
    let calls = 0;
    (t.db as { batch: typeof batch }).batch = async (s) => {
      if (++calls === 2) throw new Error('boom'); // the ranking batch, after the hold pay
      return batch(s);
    };
    await expect(ensureWeek(t.db, 'sst', THIS_MON + HOUR, undefined, async () => [piece('u2', 'w1')])).rejects.toThrow('boom');
    (t.db as { batch: typeof batch }).batch = batch;
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, undefined, async () => [{ ...piece('u2', 'w1'), tier: 'PRIME' as const }]);
    expect(ledger(t)).toHaveLength(1);
    expect(t.rows(LAST_MON).every((r) => r.result !== null)).toBe(true);
  });

  it('a throw leaves the week open, and the next tick pays and closes it', async () => {
    const t = seedWeek();
    await expect(ensureWeek(t.db, 'sst', THIS_MON + HOUR, undefined, async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(t.rows(LAST_MON).every((r) => r.result === null)).toBe(true);
    await ensureWeek(t.db, 'sst', THIS_MON + HOUR, undefined, async () => [piece('u1', 'w1')]);
    expect(t.rows(LAST_MON).map((r) => r.final_veks)).toEqual([50, 30]);
  });
});

describe('ensureWeek across the change to a Wednesday-night close', () => {
  const BRIDGE = Date.UTC(2026, 10, 30, 6); // Mon 30 Nov 00:00 CST: the last Monday start
  const THU_10 = Date.UTC(2026, 11, 10, 6); // Thu 10 Dec 00:00 CST: the bridge week ends, Thursday weeks begin

  it('the week that opened Monday 30 November stays open through Wednesday 9 December, then closes once', async () => {
    const t = setup(['u1']);
    t.row('u1', BRIDGE, 0);
    t.xp('u1', 40, BRIDGE + DAY);
    t.xp('u1', 10, BRIDGE + 8 * DAY); // Tuesday 8 December still counts in it
    await ensureWeek(t.db, 'sst', THU_10 - HOUR);
    expect(t.rows(BRIDGE)).toMatchObject([{ user_id: 'u1', result: null }]);
    const seen: number[] = [];
    await ensureWeek(t.db, 'sst', THU_10 + HOUR, undefined, async (endsAt) => (seen.push(endsAt), []));
    expect(seen).toEqual([THU_10]);
    expect(t.rows(BRIDGE)).toMatchObject([{ user_id: 'u1', final_veks: 50 }]);
    expect(t.rows(THU_10).map((r) => r.user_id)).toEqual(['u1']); // carried into the first Thursday week
  });
});
