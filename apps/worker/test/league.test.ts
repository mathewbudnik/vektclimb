// Divisions league storage: the weekly rollover and mid-week joins (spec 2026-11-25).
import { describe, expect, it } from 'vitest';
import { ensureWeek } from '../src/league';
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
