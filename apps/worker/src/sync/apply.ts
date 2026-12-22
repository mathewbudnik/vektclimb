// Writing half of the Plastic sync: apply a plan to D1 and record the run. Never deletes climb rows.
import type { Env } from '../index';
import { applyFreshProgress, endSetAndBank, startNewSet } from '../sets/lifecycle';
import { parseSnapshot, planSync, type LiveClimb, type SyncPlan, type SyncState, type WallPlan, type WallState } from './plan';
import type { SyncSource } from './source';
import { forgetGymMap } from '../gymMapCache';

export type SyncSummary =
  | { frozen: true; reason: string }
  | {
      frozen: false;
      added: number;
      removed: number;
      resets: number;
      /** Walls whose set ended and banked with no new set yet. */
      strips: number;
      /** Stripped walls that got a new set. */
      opened: number;
      /** Walls seen empty for the first time; banked if the next read agrees. */
      pendingStrips: number;
      ascentChanges: number;
      /** Climbs whose grade, color or place changed. */
      edited: number;
      walls: number;
      unknownWalls: number;
    };

export function summarize(plan: SyncPlan): SyncSummary {
  if (plan.frozen) return { frozen: true, reason: plan.reason };
  const sum = (f: (w: WallPlan) => number) => plan.walls.reduce((n, w) => n + f(w), 0);
  return {
    frozen: false,
    added: sum((w) => (w.reset ? 0 : w.added.length)),
    removed: sum((w) => (w.reset ? 0 : w.removed.length)),
    resets: sum((w) => (w.reset ? 1 : 0)),
    strips: sum((w) => (w.strip ? 1 : 0)),
    opened: sum((w) => (w.open ? 1 : 0)),
    pendingStrips: sum((w) => (w.pendingStrip ? 1 : 0)),
    ascentChanges: sum((w) => w.ascentChanges.length),
    edited: sum((w) => (w.reset ? 0 : w.edited.length)),
    walls: plan.walls.length,
    unknownWalls: plan.unknownWalls,
  };
}

export async function readState(db: D1Database, gymSlug: string): Promise<SyncState> {
  const { results } = await db
    .prepare(
      `SELECT w.id AS wall_id, w.source_id AS wall_source, s.id AS set_id, c.id AS climb_id, c.source_id, c.kaya_ascent_total, c.spatial_index,
              c.grade_label, c.grade_numeric, c.grade_source, c.hold_color, c.hold_color2, c.pin_x, c.pin_y
       FROM walls w JOIN gyms g ON g.id = w.gym_id
       LEFT JOIN sets s ON s.wall_id = w.id AND s.status != 'archived' AND s.ended_at IS NULL
       LEFT JOIN climbs c ON c.set_id = s.id AND c.removed_at IS NULL AND c.source_id IS NOT NULL
       WHERE g.slug = ? AND w.source_id IS NOT NULL`,
    )
    .bind(gymSlug)
    .all<{ wall_id: string; wall_source: string; set_id: string | null; climb_id: string | null; source_id: string | null; kaya_ascent_total: number | null; spatial_index: number | null;
      grade_label: string; grade_numeric: number | null; grade_source: LiveClimb['gradeSource']; hold_color: string; hold_color2: string | null; pin_x: number; pin_y: number }>();
  const walls = new Map<string, WallState>();
  for (const r of results) {
    const w = walls.get(r.wall_id) ?? { wallId: r.wall_id, sourceId: r.wall_source, setId: r.set_id, maxSpatial: -1, climbs: [] as LiveClimb[] };
    walls.set(r.wall_id, w);
    if (r.climb_id && r.source_id) {
      w.climbs.push({
        id: r.climb_id, sourceId: r.source_id, ascentTotal: r.kaya_ascent_total, gradeLabel: r.grade_label, gradeNumeric: r.grade_numeric, gradeSource: r.grade_source,
        holdColor: r.hold_color, holdColor2: r.hold_color2, pinX: r.pin_x, pinY: r.pin_y,
      });
      w.maxSpatial = Math.max(w.maxSpatial, r.spatial_index ?? -1);
    }
  }
  return { gymSlug, walls: [...walls.values()] };
}

/** What a sync answers when the gym was adopted (its setters run it in VEKT) while Plastic was being read. */
export const RUN_IN_VEKT = 'run in VEKT';

/** Counts 1 when the wall's gym is run in VEKT. */
const adoptedSql = 'SELECT count(*) AS n FROM setter_gyms sg JOIN walls w ON w.gym_id = sg.gym_id WHERE w.id = ? AND sg.run_by_vekt = 1';

/**
 * Apply a plan. A frozen plan changes nothing. False when the gym was adopted before a wall was written: the sync stops
 * there, and never writes to walls VEKT now owns.
 */
export async function applySync(env: Env, plan: SyncPlan, at: number): Promise<boolean> {
  if (plan.frozen) return true;
  const db = env.DB;
  for (const w of plan.walls) {
    if ((w.reset || w.strip || w.open) && (await db.prepare(adoptedSql).bind(w.wallId).first<{ n: number }>())!.n > 0) return false;
    if (w.reset) {
      await endSetAndBank(env, w.wallId, at);
      await startNewSet(env, w.wallId, w.incoming, at);
      continue;
    }
    if (w.strip) {
      await endSetAndBank(env, w.wallId, at);
      continue;
    }
    if (w.open) {
      await startNewSet(env, w.wallId, w.incoming, at);
      continue;
    }
    if (w.pendingStrip || w.setId === null) continue;
    const stmts: D1PreparedStatement[] = [];
    const insert = db.prepare(
      `INSERT INTO climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, grade_source,
         hold_color, hold_color2, set_at, style_tags_json, is_feature, kaya_ascent_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    );
    for (const c of w.added) {
      stmts.push(
        insert.bind(
          crypto.randomUUID(), w.setId, c.sourceId ?? null, c.spatialIndex, c.pinX, c.pinY, c.gradeLabel, c.gradeNumeric,
          c.gradeSource ?? null, c.holdColor, c.holdColor2 ?? null, c.setAt ?? null, JSON.stringify(c.styleTags ?? []), c.kayaAscentTotal ?? null,
        ),
      );
    }
    const remove = db.prepare('UPDATE climbs SET removed_at = ? WHERE id = ? AND removed_at IS NULL');
    for (const c of w.removed) stmts.push(remove.bind(at, c.id));
    const count = db.prepare('UPDATE climbs SET kaya_ascent_total = ? WHERE id = ?');
    for (const a of w.ascentChanges) stmts.push(count.bind(a.to, a.climbId));
    const change = db.prepare('UPDATE climbs SET grade_label = ?, grade_numeric = ?, grade_source = ?, hold_color = ?, hold_color2 = ?, pin_x = ?, pin_y = ? WHERE id = ?');
    for (const e of w.edited) stmts.push(change.bind(e.gradeLabel, e.gradeNumeric, e.gradeSource ?? null, e.holdColor, e.holdColor2, e.pinX, e.pinY, e.climbId));
    // The batch's own guard: an adopt that landed since the check above rolls it back, and the sync stops as above.
    if (stmts.length > 0) {
      try {
        await db.batch([db.prepare(`INSERT INTO setter_guard (n) ${adoptedSql}`).bind(w.wallId), db.prepare('DELETE FROM setter_guard'), ...stmts]);
      } catch (e) {
        if (e instanceof Error && /CHECK constraint failed/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`)) return false;
        throw e;
      }
    }
    const delta = w.ascentChanges.reduce((n, a) => n + Math.max(0, a.to - (a.from ?? 0)), 0);
    if (delta > 0) await applyFreshProgress(env, w.wallId, delta, at);
  }
  return true;
}

export const recordRun = (db: D1Database, source: string, at: number, ok: boolean, summary: unknown) =>
  db
    .prepare('INSERT INTO sync_runs (id, source, started_at, ok, summary_json) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), source, at, ok ? 1 : 0, JSON.stringify(summary))
    .run();

/** Walls the last read of a gym found empty (KV). A strip is banked only when the next read agrees. */
export const PENDING_STRIPS_KEY = (slug: string) => `sync/${slug}/pending-strips`;

/** Read the source, plan against D1, apply, and write one sync_runs row either way. */
export async function runSync(env: Env, source: SyncSource, at: number): Promise<SyncSummary> {
  const record = (ok: boolean, summary: unknown) => recordRun(env.DB, source.name, at, ok, summary);
  try {
    const raw = await source.load();
    const snap = parseSnapshot(raw);
    const pending = snap ? ((JSON.parse((await env.BLOBS.get(PENDING_STRIPS_KEY(snap.gym.slug))) ?? '[]')) as string[]) : [];
    const plan = planSync(snap ? await readState(env.DB, snap.gym.slug) : { gymSlug: '', walls: [] }, raw, pending);
    // Reading Plastic takes seconds: a head setter may have adopted the gym since the turn checked. Nothing is written or recorded.
    const adopted = snap
      ? await env.DB.prepare('SELECT 1 AS x FROM setter_gyms sg JOIN gyms g ON g.id = sg.gym_id WHERE g.slug = ? AND sg.run_by_vekt = 1').bind(snap.gym.slug).first()
      : null;
    if (adopted || !(await applySync(env, plan, at))) return { frozen: true, reason: RUN_IN_VEKT };
    if (snap && !plan.frozen) await forgetGymMap(env, snap.gym.slug);
    if (snap && !plan.frozen) {
      const next = plan.walls.filter((w) => w.pendingStrip).map((w) => w.wallId);
      if (next.length > 0) await env.BLOBS.put(PENDING_STRIPS_KEY(snap.gym.slug), JSON.stringify(next));
      else if (pending.length > 0) await env.BLOBS.delete(PENDING_STRIPS_KEY(snap.gym.slug));
    }
    const summary = summarize(plan);
    await record(!plan.frozen, summary);
    return summary;
  } catch (e) {
    await record(false, { error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}
