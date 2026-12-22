// Divisions league storage (spec 2026-11-25): floors live in league_members, scores are summed live
// from xp_ledger. ensureWeek closes finished weeks, opens the current one and adds mid-week joins.
// Every write is INSERT OR IGNORE or `WHERE result IS NULL`, so parallel or repeated calls agree.
import type { HeldPiece, PodiumPayout } from './gym-room';
import { isCharacterId } from '@vekt/shared';
import { DEFAULT_CONFIG, closeGroup, dealGroups, leagueOf, weekOf, type GymConfig, type LeagueConfig } from '@vekt/engine';

export type Score = { veks: number; sends: number; reachedAt: number };
export type PodiumsFn = (weekStart: number, endsAt: number) => Promise<PodiumPayout[]>;
/** Who held each wall piece when the week closed (GymRoom.heldAt). */
export type HeldFn = (endsAt: number) => Promise<HeldPiece[]>;
type Row = { user_id: string; week_start: number; floor: number; group_no: number; result: 'up' | 'stay' | 'down' | null; final_veks: number | null };

export async function gymLeague(db: D1Database, gymId: string) {
  const g = await db.prepare('SELECT timezone, config_json FROM gyms WHERE id = ?').bind(gymId).first<{ timezone: string; config_json: string }>();
  if (!g) return null;
  const cfg: GymConfig = { ...DEFAULT_CONFIG, ...(JSON.parse(g.config_json) as Partial<GymConfig>) };
  return { tz: g.timezone, cfg, L: leagueOf(cfg) };
}

/** Veks, first sends and when the total was reached, per player, in [start, end). */
export async function standings(db: D1Database, gymId: string, start: number, end: number, userIds: string[]): Promise<Map<string, Score>> {
  const out = new Map<string, Score>();
  if (!userIds.length) return out;
  const { results } = await db
    .prepare(
      `SELECT user_id, SUM(xp) AS veks, SUM(kind = 'send') AS sends, MAX(created_at) AS reached
       FROM xp_ledger WHERE gym_id = ? AND created_at >= ? AND created_at < ? AND user_id IN (SELECT value FROM json_each(?))
       GROUP BY user_id`,
    )
    .bind(gymId, start, end, JSON.stringify(userIds))
    .all<{ user_id: string; veks: number; sends: number; reached: number }>();
  for (const r of results) out.set(r.user_id, { veks: r.veks, sends: r.sends, reachedAt: r.reached });
  return out;
}

const after = (r: Pick<Row, 'floor' | 'result'>) => r.floor + (r.result === 'up' ? 1 : r.result === 'down' ? -1 : 0);

/** Write results for every group of a finished week that still has open rows. */
async function closeWeek(db: D1Database, gymId: string, weekStart: number, tz: string, cfg: GymConfig, podiums?: PodiumsFn, held?: HeldFn) {
  const L = leagueOf(cfg);
  const { endsAt } = weekOf(weekStart, tz);
  const { results: rows } = await db
    .prepare('SELECT user_id, floor, group_no FROM league_members WHERE gym_id = ? AND week_start = ? AND result IS NULL')
    .bind(gymId, weekStart)
    .all<{ user_id: string; floor: number; group_no: number }>();
  if (!rows.length) return;
  // Zone-podium XP lands in the closing week first, so it counts when the groups are ranked. A throw here
  // leaves the week open and the next tick retries; the ids make a repeat or a parallel run a no-op.
  if (podiums) {
    // A game character is never paid, whatever the room hands over.
    const paid = (await podiums(weekStart, endsAt)).filter((p) => !isCharacterId(p.userId));
    if (paid.length) {
      await db.batch(
        paid.map((p) => {
          // No tier and no user in the id: both come from data that can change between re-runs of a close, and a place must not pay twice.
          // The ref_id test also catches a place paid under the older `${ref}:${userId}` id.
          const ref = `podium:${gymId}:${weekStart}:${p.regionId}:${p.place}`;
          return db
            .prepare(
              `INSERT OR IGNORE INTO xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at)
               SELECT ?1, ?2, ?3, ?4, 'podium', ?5, ?6 WHERE NOT EXISTS (SELECT 1 FROM xp_ledger WHERE kind = 'podium' AND ref_id = ?5)`,
            )
            .bind(ref, p.userId, gymId, p.xp, ref, endsAt - 1);
        }),
      );
    }
  }
  // Hold pay (owner, 2026-12-02): each piece held at the close pays its holder, in the closing week like the podiums.
  if (held) {
    const pieces = (await held(endsAt)).filter((p) => !isCharacterId(p.userId));
    if (pieces.length) {
      await db.batch(
        pieces.map((p) => {
          const ref = `hold:${gymId}:${weekStart}:${p.wallId}`; // one holder per wall; no tier or user in the id, as for the podium
          return db
            .prepare(
              `INSERT OR IGNORE INTO xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at)
               SELECT ?1, ?2, ?3, ?4, 'hold', ?5, ?6 WHERE NOT EXISTS (SELECT 1 FROM xp_ledger WHERE kind = 'hold' AND ref_id = ?5)`,
            )
            .bind(ref, p.userId, gymId, cfg.xpPerHeldPiece, ref, endsAt - 1);
        }),
      );
    }
  }
  const groups = new Map<string, { floor: number; group: number }>();
  for (const r of rows) groups.set(`${r.floor}:${r.group_no}`, { floor: r.floor, group: r.group_no });
  const writes: D1PreparedStatement[] = [];
  for (const { floor, group } of groups.values()) {
    // Close the whole group, not just its open rows, so ranks are right even after a partial close.
    const { results: members } = await db
      .prepare('SELECT user_id FROM league_members WHERE gym_id = ? AND week_start = ? AND floor = ? AND group_no = ?')
      .bind(gymId, weekStart, floor, group)
      .all<{ user_id: string }>();
    const ids = members.map((m) => m.user_id);
    const scores = await standings(db, gymId, weekStart, endsAt, ids);
    const closed = closeGroup(ids.map((id) => ({ userId: id, veks: scores.get(id)?.veks ?? 0, reachedAt: scores.get(id)?.reachedAt ?? Infinity })), floor, L);
    for (const c of closed) {
      writes.push(
        db
          .prepare('UPDATE league_members SET result = ?, final_rank = ?, final_veks = ? WHERE gym_id = ? AND week_start = ? AND user_id = ? AND result IS NULL')
          .bind(c.result, c.rank, c.veks, gymId, weekStart, c.userId),
      );
    }
  }
  await db.batch(writes);
}

/** The floor a player comes back on: their latest row, moved by its result. Null if never in the league. */
async function lastFloor(db: D1Database, gymId: string, userId: string, before: number): Promise<number | null> {
  const r = await db
    .prepare('SELECT floor, result FROM league_members WHERE gym_id = ? AND user_id = ? AND week_start < ? ORDER BY week_start DESC LIMIT 1')
    .bind(gymId, userId, before)
    .first<Pick<Row, 'floor' | 'result'>>();
  return r ? after(r) : null;
}

/** Roll the league forward to the week holding `now`. Safe to call on every read. */
export async function ensureWeek(db: D1Database, gymId: string, now: number, podiums?: PodiumsFn, held?: HeldFn): Promise<void> {
  const g = await gymLeague(db, gymId);
  if (!g) return;
  const { tz, L } = g;
  const cur = weekOf(now, tz);

  // 1. Close every finished week that still has open rows (more than one if the cron missed weeks).
  const { results: open } = await db
    .prepare('SELECT DISTINCT week_start FROM league_members WHERE gym_id = ? AND week_start < ? AND result IS NULL ORDER BY week_start')
    .bind(gymId, cur.start)
    .all<{ week_start: number }>();
  for (const w of open) await closeWeek(db, gymId, w.week_start, tz, g.cfg, podiums, held);

  // 2. Open this week from last week's rows, leaving out anyone with 0 veks in each of their last
  //    `inactiveWeeks` weeks (they keep their floor and come back on their next vek).
  const has = await db.prepare('SELECT 1 FROM league_members WHERE gym_id = ? AND week_start = ? LIMIT 1').bind(gymId, cur.start).first();
  if (!has) {
    const weeks: number[] = [];
    for (let s = cur.start, i = 0; i < L.inactiveWeeks; i++) {
      s = weekOf(s - 1, tz).start;
      weeks.push(s);
    }
    const { results: past } = await db
      .prepare(`SELECT user_id, week_start, floor, group_no, result, final_veks FROM league_members
                WHERE gym_id = ? AND week_start IN (SELECT value FROM json_each(?))
                  AND user_id IN (SELECT id FROM players)`) // a purged player's finished week stays, but they don't move on
      .bind(gymId, JSON.stringify(weeks))
      .all<Row>();
    const byUser = new Map<string, Row[]>();
    for (const r of past) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r]);
    const floors = new Map<number, string[]>();
    for (const [userId, rs] of byUser) {
      if (isCharacterId(userId)) continue; // never enrolled
      const last = rs.find((r) => r.week_start === weeks[0]);
      if (!last) continue; // left the board already
      const idle = rs.length === L.inactiveWeeks && rs.every((r) => (r.final_veks ?? 0) === 0);
      if (idle) continue;
      const floor = Math.max(0, Math.min(L.floors.length - 1, after(last)));
      floors.set(floor, [...(floors.get(floor) ?? []), userId]);
    }
    const inserts: D1PreparedStatement[] = [];
    for (const [floor, ids] of floors) {
      dealGroups(ids, L.groupSize, `${gymId}:${cur.start}:${floor}`).forEach((group, groupNo) => {
        for (const userId of group) {
          inserts.push(
            db
              .prepare('INSERT OR IGNORE INTO league_members (gym_id, week_start, user_id, floor, group_no) VALUES (?, ?, ?, ?, ?)')
              .bind(gymId, cur.start, userId, floor, groupNo),
          );
        }
      });
    }
    if (inserts.length) await db.batch(inserts);
  }

  // 3. Mid-week joins: anyone with veks this week and no row, on their last floor, in its smallest group.
  const { results: joiners } = await db
    .prepare(`SELECT DISTINCT x.user_id FROM xp_ledger x WHERE x.gym_id = ? AND x.created_at >= ? AND x.created_at < ? AND x.user_id NOT LIKE 'char-%'
              AND NOT EXISTS (SELECT 1 FROM league_members m WHERE m.gym_id = x.gym_id AND m.week_start = ? AND m.user_id = x.user_id)
              ORDER BY x.user_id`)
    .bind(gymId, cur.start, cur.endsAt, cur.start)
    .all<{ user_id: string }>();
  for (const { user_id } of joiners) {
    const floor = Math.max(0, Math.min(L.floors.length - 1, (await lastFloor(db, gymId, user_id, cur.start)) ?? 0));
    const { results: sizes } = await db
      .prepare('SELECT group_no, COUNT(*) AS n FROM league_members WHERE gym_id = ? AND week_start = ? AND floor = ? GROUP BY group_no ORDER BY n, group_no')
      .bind(gymId, cur.start, floor)
      .all<{ group_no: number; n: number }>();
    const smallest = sizes[0];
    const groupNo = !smallest ? 0 : smallest.n < L.groupSize ? smallest.group_no : Math.max(...sizes.map((s) => s.group_no)) + 1;
    await db
      .prepare('INSERT OR IGNORE INTO league_members (gym_id, week_start, user_id, floor, group_no) VALUES (?, ?, ?, ?, ?)')
      .bind(gymId, cur.start, user_id, floor, groupNo)
      .run();
  }
}
