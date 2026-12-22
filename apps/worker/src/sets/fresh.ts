// Fresh set (co-op) half of the set lifecycle (spec §5.5, §5.6): a new set opens FRESH SET, its Features
// are picked, a shared bar fills, and the wall flips to turf. Banking lives in lifecycle.ts.
import { DEFAULT_CONFIG, freshTarget, isFreshComplete, pickFeatures, type GymConfig } from '@vekt/engine';
import type { SetEvent } from '@vekt/shared';
import type { Env } from '../index';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const HISTORY_DAYS = 28;

export type NewClimb = {
  sourceId?: string | null;
  spatialIndex: number;
  pinX: number;
  pinY: number;
  gradeLabel: string;
  gradeNumeric: number | null;
  gradeSource?: 'setter' | 'consensus' | null;
  holdColor: string;
  holdColor2?: string | null;
  setAt?: number | null;
  styleTags?: string[];
  kayaAscentTotal?: number | null;
};

export type WallCtx = { wallId: string; gymId: string; slug: string; cfg: GymConfig };

export async function loadWall(db: D1Database, wallId: string): Promise<WallCtx> {
  const row = await db
    .prepare('SELECT w.id, g.id AS gym_id, g.slug, g.config_json FROM walls w JOIN gyms g ON g.id = w.gym_id WHERE w.id = ?')
    .bind(wallId)
    .first<{ id: string; gym_id: string; slug: string; config_json: string }>();
  if (!row) throw new Error(`unknown wall ${wallId}`);
  return {
    wallId,
    gymId: row.gym_id,
    slug: row.slug,
    cfg: { ...DEFAULT_CONFIG, ...(JSON.parse(row.config_json) as Partial<GymConfig>) },
  };
}

/**
 * Tell the gym's GymRoom a set changed so the live map and TV redraw. The D1 rows are already the
 * truth, so a GymRoom hiccup is logged and does not fail the lifecycle call.
 */
export async function notifyRoom(env: Env, slug: string, event: SetEvent): Promise<void> {
  try {
    await env.GYM_ROOM.get(env.GYM_ROOM.idFromName(slug)).onSetEvent(event, slug);
  } catch (e) {
    console.error('GymRoom.onSetEvent failed', e);
  }
}

/** Sends each recent set of this gym got in its first 72 h (VEKT sends; the sync adds Plastic counts through applyFreshProgress). */
async function recentFirst72h(db: D1Database, gymId: string, at: number, cfg: GymConfig): Promise<number[]> {
  const window = cfg.fresh.autoCompleteHours * HOUR_MS;
  const { results } = await db
    .prepare(
      `SELECT s.id, count(a.id) AS n FROM sets s
       JOIN walls w ON w.id = s.wall_id
       LEFT JOIN ascents a ON a.set_id = s.id AND a.counts_for_territory = 1 AND a.effective_at < s.started_at + ?
       WHERE w.gym_id = ? AND s.started_at >= ? AND s.started_at <= ? - ?
       GROUP BY s.id`,
    )
    .bind(window, gymId, at - HISTORY_DAYS * DAY_MS, at, window)
    .all<{ id: string; n: number }>();
  return results.map((r) => r.n);
}

/** Open a new set on a wall: status fresh, target from the gym's recent history, Features marked. */
export async function startNewSet(env: Env, wallId: string, climbs: NewClimb[], at: number): Promise<{ setId: string }> {
  const db = env.DB;
  const x = await loadWall(db, wallId);
  const live = await db
    .prepare("SELECT id FROM sets WHERE wall_id = ? AND status != 'archived' AND ended_at IS NULL LIMIT 1")
    .bind(wallId)
    .first<{ id: string }>();
  if (live) throw new Error(`wall ${wallId} already has an active set (${live.id})`);

  const target = freshTarget(await recentFirst72h(db, x.gymId, at, x.cfg), x.cfg);
  const setId = crypto.randomUUID();
  const rows = climbs.map((c) => ({ ...c, id: crypto.randomUUID() }));
  const features = new Set(
    Object.values(
      pickFeatures(
        rows
          .filter((c) => c.gradeNumeric !== null)
          .map((c) => ({
            id: c.id,
            wallId,
            setId,
            grade: c.gradeNumeric!,
            spatialIndex: c.spatialIndex,
            holdColor: c.holdColor,
            styleTags: c.styleTags ?? [],
          })),
        x.cfg,
      ),
    ),
  );

  const insertClimb = db.prepare(
    `INSERT INTO climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, grade_source,
       hold_color, hold_color2, set_at, style_tags_json, is_feature, kaya_ascent_total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  // The batch's own guard (setter_guard): a set started on this wall since the read above (a set publish and a job
  // publish at once) rolls this one back, so a wall never has two live sets.
  const guarded = (e: unknown) => e instanceof Error && /CHECK constraint failed/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`);
  await db.batch([
    db
      .prepare("INSERT INTO setter_guard (n) SELECT count(*) FROM sets WHERE wall_id = ? AND status != 'archived' AND ended_at IS NULL")
      .bind(wallId),
    db.prepare('DELETE FROM setter_guard'),
    db
      .prepare(
        `INSERT INTO sets (id, wall_id, source_set_date, status, fresh_target, fresh_progress, started_at)
         VALUES (?, ?, ?, 'fresh', ?, 0, ?)`,
      )
      .bind(setId, wallId, at, target, at),
    ...rows.map((c) =>
      insertClimb.bind(
        c.id, setId, c.sourceId ?? null, c.spatialIndex, c.pinX, c.pinY, c.gradeLabel, c.gradeNumeric, c.gradeSource ?? null,
        c.holdColor, c.holdColor2 ?? null, c.setAt ?? null, JSON.stringify(c.styleTags ?? []), features.has(c.id) ? 1 : 0,
        c.kayaAscentTotal ?? null,
      ),
    ),
  ]).catch((e: unknown) => {
    throw guarded(e) ? new Error(`wall ${wallId} already has an active set`) : e;
  });
  await notifyRoom(env, x.slug, { type: 'new_set', wallId, setId, at });
  return { setId };
}

/**
 * Add `delta` sends (VEKT sends and Plastic ascent-count deltas) to the wall's fresh set and flip it to
 * turf when the bar is full or 72 h have passed (delta 0 just checks the clock).
 */
export async function applyFreshProgress(env: Env, wallId: string, delta: number, at: number): Promise<{ flipped: boolean }> {
  const db = env.DB;
  const set = await db
    .prepare("SELECT id FROM sets WHERE wall_id = ? AND status = 'fresh' AND ended_at IS NULL LIMIT 1")
    .bind(wallId)
    .first<{ id: string }>();
  if (!set) return { flipped: false };
  const x = await loadWall(db, wallId);
  if (delta > 0) {
    await db
      .prepare("UPDATE sets SET fresh_progress = fresh_progress + ? WHERE id = ? AND status = 'fresh'")
      .bind(Math.floor(delta), set.id)
      .run();
  }
  const s = (await db
    .prepare('SELECT fresh_progress, fresh_target, started_at FROM sets WHERE id = ?')
    .bind(set.id)
    .first<{ fresh_progress: number; fresh_target: number | null; started_at: number }>())!;
  if (!isFreshComplete(s.fresh_progress, s.fresh_target ?? x.cfg.fresh.minTarget, s.started_at, at, x.cfg)) return { flipped: false };
  // Only one caller wins the flip.
  const res = await db
    .prepare("UPDATE sets SET status = 'turf', turf_started_at = ? WHERE id = ? AND status = 'fresh'")
    .bind(at, set.id)
    .run();
  if (res.meta.changes !== 1) return { flipped: false };
  await notifyRoom(env, x.slug, { type: 'flip', wallId, setId: set.id, at });
  return { flipped: true };
}
