// Setter sets reaching the climber map: publishing a set through the same lifecycle the Plastic sync uses
// (endSetAndBank, then startNewSet), and putting one climb live on a set that is already up.
import { anchorFraction, gradeLabelOf, isBuiltinKey, pointAlong, publishCheck, type PublishProblem } from '@vekt/shared';
import type { Env } from '../index';
import { endSetAndBank, startNewSet, type NewClimb } from '../sets/lifecycle';
import { notifyRoom } from '../sets/fresh';
import { dropRecaps, putBackStatements } from '../sets/putBack';
import { CLIMB_COLS, type ClimbRow } from './dto';
import { colorHex, HOUSE } from './mirror';
import { labelPoint, wallOf } from './wall';
import { anchorOf, wallRope, type WallRope } from './ropes';

type Pt = [number, number];

/**
 * `n` points spread evenly along a wall's line, for climbs that haven't been given a spot yet. A line that closes on
 * itself is the outline of the wall (out along one face, back along the other), so only its first half is used:
 * spreading over the whole loop would fold the points back onto each other.
 */
export function spread(line: Pt[], n: number): Pt[] {
  if (line.length === 0 || n === 0) return Array.from({ length: n }, () => [0, 0] as Pt);
  if (line.length === 1) return Array.from({ length: n }, () => line[0]!);
  const seg = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i]![0], p[1] - line[i]![1]));
  const loop = seg.reduce((a, b) => a + b, 0) || 1;
  const [first, last] = [line[0]!, line[line.length - 1]!];
  const total = line.length > 3 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 1 ? loop / 2 : loop;
  return Array.from({ length: n }, (_, k) => {
    let d = ((k + 0.5) / n) * total;
    for (let i = 0; i < seg.length; i++) {
      if (d <= seg[i]! || i === seg.length - 1) {
        const t = seg[i] ? Math.min(1, d / seg[i]!) : 0;
        const a = line[i]!;
        const b = line[i + 1]!;
        return [Math.round((a[0] + (b[0] - a[0]) * t) * 10) / 10, Math.round((a[1] + (b[1] - a[1]) * t) * 10) / 10] as Pt;
      }
      d -= seg[i]!;
    }
    return line[line.length - 1]!;
  });
}

/** A line that closes on itself is the wall's outline: only its first half is the face (as `spread` reads it). */
const isLoop = (line: Pt[]) => line.length > 3 && Math.hypot(line[0]![0] - line[line.length - 1]![0], line[0]![1] - line[line.length - 1]![1]) < 1;

/** Where a route on `anchor` goes on the map: anchors spread evenly along the wall's line. Null without anchors. */
export function anchorPin(wall: WallRope | null, line: Pt[], anchor: number | null): Pt | null {
  if (!wall?.layout || anchor == null || line.length === 0) return null;
  const t = anchorFraction(wall.layout, anchor);
  return pointAlong(line, isLoop(line) ? t / 2 : t);
}

/**
 * What a setter climb writes to the game's climbs row for its grade. A route keeps its 5.x label and no numeric grade:
 * the game reads grade_numeric as a V grade (ladders, tiers, placement), and has no rope scale yet (round 3, track R).
 */
export const gameGrade = (grade: number | null, wall: WallRope | null): { label: string; numeric: number | null } =>
  wall?.kind === 'rope' ? { label: gradeLabelOf(grade, 'rope'), numeric: null } : { label: gradeLabelOf(grade, 'boulder'), numeric: grade };

/** Where a climb goes on the map without being spread: the spot it was given, else its anchor's place on a rope wall. */
export const spotOf = (c: Pick<ClimbRow, 'pin_x' | 'pin_y' | 'anchor' | 'stretch' | 'pos'>, rope: WallRope | null, line: Pt[]): Pt | null =>
  c.pin_x != null && c.pin_y != null ? [c.pin_x, c.pin_y] : anchorPin(rope, line, anchorOf(rope, c));

/** Why a climb can't go live (empty = it can). Every publish path reads readiness through this one function. */
export const problemsOf = (c: ClimbRow, rope: WallRope | null, line: Pt[]): PublishProblem[] =>
  publishCheck({ status: c.status, grade: c.grade, colorId: c.color_id, pin: spotOf(c, rope, line) });

/** `lost`: another publish on this wall got there first, or the plan was reset: nothing was banked or put up. */
export type PublishOutcome = { published: number; heldBack: { climbId: string; problems: PublishProblem[] }[]; lost?: true };

/**
 * How long a publish may hold its wall. A publish is several writes, so it stamps `published_at` on the set before the
 * first: a second press, a publish of another set on the wall, or a plan reset (resetPlan.ts), that lands meanwhile
 * stands back. Past this it was cut off.
 */
export const PUBLISH_HOLD_MS = 60_000;

/**
 * Put a pending (or fresh) setter set up on its wall: the wall's live set, if any, is banked; a new live set opens
 * with this set's climbs; the setter set that was current becomes past. Climbs without a spot are spread along the
 * wall's line, and the spot is saved on the setter climb too. Climbs go up in wall order (stretch, place, then slots never
 * placed by creation), which is also their order along the line. With `finishedOnly`, only climbs at status 5 and up go
 * up, and the rest are deleted from the set in the same batch that makes it current, so a publish that fails deletes nothing.
 *
 * With `keepUnready` (publishing a day, round 4): only climbs that pass the publish check go up; the rest stay in the
 * set, not deleted and with no live climb, and are returned in `heldBack` so their holders can be told. The climbs that
 * go up have their version bumped, so a save made from before the publish is refused. A set with nothing ready is left
 * exactly as it is: still planned, and whatever is up on the wall stays up.
 */
/**
 * `extra` rides in the last batch, the one that makes the set current: track B's notices that the wall went live.
 * `wasLive` (putting an older set back up) takes only the climbs that were on the climber map before.
 */
export async function publishSet(
  env: Env,
  setId: string,
  at: number,
  opts: { finishedOnly?: boolean; keepUnready?: boolean; wasLive?: boolean; extra?: D1PreparedStatement[] } = {},
): Promise<PublishOutcome> {
  const db = env.DB;
  const set = await db
    .prepare('SELECT id, wall_id, set_date, status, published_at FROM setter_sets WHERE id = ?')
    .bind(setId)
    .first<{ id: string; wall_id: string; set_date: number; status: string; published_at: number | null }>();
  if (!set) throw new Error(`unknown setter set ${setId}`);
  if (set.status === 'current') return { published: 0, heldBack: [], lost: true };
  const wall = (await wallOf(db, set.wall_id))!;
  const { results: all } = await db
    .prepare(
      `SELECT ${CLIMB_COLS} FROM setter_climbs WHERE set_id = ? AND deleted_at IS NULL AND stripped_at IS NULL${opts.finishedOnly ? ' AND status >= 5' : ''}${opts.wasLive ? ' AND live_climb_id IS NOT NULL' : ''}
       ORDER BY stretch IS NULL, stretch, pos, created_at, id`,
    )
    .bind(setId)
    .all<ClimbRow>();
  const line = JSON.parse(wall.polyline_json) as Pt[];
  // On a rope wall a route's spot is its anchor's place along the line; only a route with no anchor is spread.
  const rope = await wallRope(db, set.wall_id);
  const heldBack = opts.keepUnready ? all.map((c) => ({ climbId: c.id, problems: problemsOf(c, rope, line) })).filter((h) => h.problems.length > 0) : [];
  const held = new Set(heldBack.map((h) => h.climbId));
  const climbs = all.filter((c) => !held.has(c.id));
  if (opts.keepUnready && climbs.length === 0) return { published: 0, heldBack };
  const withAnchor = climbs.map((c) => ({ ...c, anchor: anchorOf(rope, c) }));
  const fill = spread(line.length ? line : [labelPoint(wall)], withAnchor.filter((c) => !spotOf(c, rope, line)).length);
  let next = 0;
  const placed = withAnchor.map((c) => ({ ...c, pin: spotOf(c, rope, line) ?? fill[next++]! }));

  // One read for every colour of the set, not one per climb.
  const { results: colorRows } = await db
    .prepare('SELECT id, hex, hex2 FROM setter_colors WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify([...new Set(placed.flatMap((c) => (c.color_id ? [c.color_id] : [])))]))
    .all<{ id: string; hex: string; hex2: string | null }>();
  const colorOf = new Map(colorRows.map((r) => [r.id, r]));
  const news: NewClimb[] = [];
  for (const [i, c] of placed.entries()) {
    const { hex, hex2 } = (c.color_id ? colorOf.get(c.color_id) : undefined) ?? { hex: HOUSE, hex2: null };
    news.push({
      sourceId: c.id,
      spatialIndex: i,
      pinX: c.pin[0],
      pinY: c.pin[1],
      gradeLabel: gameGrade(c.grade, rope).label,
      gradeNumeric: gameGrade(c.grade, rope).numeric,
      gradeSource: 'setter',
      holdColor: hex,
      holdColor2: hex2 ?? hex,
      setAt: c.date_set ?? set.set_date,
      styleTags: (JSON.parse(c.tags_json) as string[]).filter(isBuiltinKey),
    });
  }

  // A press cut off after its new live set went up (the last batch below failed) left that set on the wall, started at
  // this set's stamp: the next press finishes onto it, rather than ending a set climbers may already be logging on.
  const begun = set.published_at === null
    ? null
    : await db.prepare("SELECT id FROM sets WHERE wall_id = ? AND started_at = ? AND status != 'archived' AND ended_at IS NULL").bind(set.wall_id, set.published_at).first<{ id: string }>();

  // Another set of the wall is going up while it is stamped and not yet current. A past set that has been up since has an end after its stamp.
  const claim = await db
    .prepare(
      `UPDATE setter_sets SET published_at = ?1 WHERE id = ?2 AND status = ?3 AND published_at IS ?4 AND (status != 'pending' OR published_at IS NULL OR published_at <= ?1 - ?5)
         AND NOT EXISTS (SELECT 1 FROM setter_sets o WHERE o.wall_id = ?6 AND o.id != ?2 AND o.published_at > ?1 - ?5
           AND (o.status = 'pending' OR (o.status = 'past' AND o.published_at > coalesce(o.ended_at, 0))))`,
    )
    .bind(at, setId, set.status, set.published_at, PUBLISH_HOLD_MS, set.wall_id)
    .run();
  if (claim.meta.changes === 0) return { published: 0, heldBack: [], lost: true };
  let liveSetId: string;
  if (begun) liveSetId = begun.id;
  else {
    const up = await db.prepare("SELECT id FROM sets WHERE wall_id = ? AND status != 'archived' AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1").bind(set.wall_id).first<{ id: string }>();
    try {
      await endSetAndBank(env, set.wall_id, at);
      ({ setId: liveSetId } = await startNewSet(env, set.wall_id, news, at));
    } catch (e) {
      await db.prepare('UPDATE setter_sets SET published_at = ? WHERE id = ? AND published_at = ?').bind(set.published_at, setId, at).run();
      if (up) await putOldBack(env, set.wall_id, up.id, at);
      throw e;
    }
  }
  // Onto a set a cut-off press started: the climbs as they are now, as a fresh start would have them.
  const sync = begun
    ? [
        ...news.flatMap((n) => [
          db
            .prepare('UPDATE climbs SET removed_at = NULL, spatial_index = ?, pin_x = ?, pin_y = ?, grade_label = ?, grade_numeric = ?, hold_color = ?, hold_color2 = ?, set_at = ?, style_tags_json = ? WHERE set_id = ? AND source_id = ?')
            .bind(n.spatialIndex, n.pinX, n.pinY, n.gradeLabel, n.gradeNumeric, n.holdColor, n.holdColor2 ?? null, n.setAt ?? null, JSON.stringify(n.styleTags ?? []), liveSetId, n.sourceId ?? null),
          db
            .prepare(
              `INSERT INTO climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, grade_source, hold_color, hold_color2, set_at, style_tags_json, is_feature)
               SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'setter', ?9, ?10, ?11, ?12, 0 WHERE NOT EXISTS (SELECT 1 FROM climbs WHERE set_id = ?2 AND source_id = ?3)`,
            )
            .bind(crypto.randomUUID(), liveSetId, n.sourceId ?? null, n.spatialIndex, n.pinX, n.pinY, n.gradeLabel, n.gradeNumeric, n.holdColor, n.holdColor2 ?? null, n.setAt ?? null, JSON.stringify(n.styleTags ?? [])),
        ]),
        db
          .prepare('UPDATE climbs SET removed_at = ? WHERE set_id = ? AND removed_at IS NULL AND source_id NOT IN (SELECT value FROM json_each(?))')
          .bind(at, liveSetId, JSON.stringify(news.map((n) => n.sourceId))),
      ]
    : [];
  await db.batch([
    ...sync,
    // everything in the set that didn't go up just now, whatever its status is by now: a slot finished since the read is not left behind
    ...(opts.finishedOnly
      ? [
          db
            .prepare('UPDATE setter_climbs SET deleted_at = ? WHERE set_id = ? AND deleted_at IS NULL AND stripped_at IS NULL AND id NOT IN (SELECT value FROM json_each(?))')
            .bind(at, setId, JSON.stringify(placed.map((c) => c.id))),
        ]
      : []),
    db.prepare("UPDATE setter_sets SET status = 'past', ended_at = ? WHERE wall_id = ? AND status = 'current'").bind(at, set.wall_id),
    db.prepare("UPDATE setter_sets SET status = 'current', published_at = ?, live_set_id = ? WHERE id = ?").bind(at, liveSetId, setId),
    ...placed.map((c) =>
      db
        .prepare(
          `UPDATE setter_climbs SET pin_x = ?, pin_y = ?, date_set = coalesce(date_set, ?), anchor = ?,
             live_climb_id = (SELECT id FROM climbs WHERE set_id = ? AND source_id = ?),
             version = version + ?, updated_at = coalesce(?, updated_at) WHERE id = ?`,
        )
        .bind(c.pin[0], c.pin[1], set.set_date, c.anchor, liveSetId, c.id, opts.keepUnready ? 1 : 0, opts.keepUnready ? at : null, c.id),
    ),
    // A climb stripped or deleted while this publish was running had no live climb to take down yet: it comes off here.
    db
      .prepare(
        `UPDATE climbs SET removed_at = ? WHERE set_id = ? AND removed_at IS NULL
           AND EXISTS (SELECT 1 FROM setter_climbs sc WHERE sc.id = climbs.source_id AND (sc.stripped_at IS NOT NULL OR sc.deleted_at IS NOT NULL))`,
      )
      .bind(at, liveSetId),
    ...(opts.extra ?? []),
  ]);
  return { published: placed.length, heldBack };
}

/**
 * The wall's old set came down and the new one never started: it goes back up as it was, bank taken back (as a job put
 * back does), so the wall isn't bare until the next press. Best effort; a set that went up meanwhile is left alone.
 */
async function putOldBack(env: Env, wallId: string, setId: string, at: number): Promise<void> {
  const db = env.DB;
  try {
    const [, , reopened] = await db.batch([
      db.prepare("INSERT INTO setter_guard (n) SELECT count(*) FROM sets WHERE wall_id = ? AND status != 'archived' AND ended_at IS NULL").bind(wallId),
      db.prepare('DELETE FROM setter_guard'),
      ...putBackStatements(db, setId, at),
    ]);
    if (!reopened!.meta.changes) return;
    await dropRecaps(env, setId);
    const gym = await db.prepare('SELECT g.slug FROM walls w JOIN gyms g ON g.id = w.gym_id WHERE w.id = ?').bind(wallId).first<{ slug: string }>();
    if (gym) await notifyRoom(env, gym.slug, { type: 'restored', wallId, setId, at });
  } catch (e) {
    console.error(`publish: the old set of ${wallId} was not put back`, e);
  }
}

/** Put one setter climb of a current set on the live set, after its last climb. Returns false when the set isn't up, or the climb has no grade or no colour yet. */
export async function addLiveClimb(env: Env, setterClimbId: string, at: number): Promise<boolean> {
  const db = env.DB;
  const c = await db
    .prepare(
      `SELECT ${CLIMB_COLS.split(',').map((col) => `sc.${col.trim()}`).join(', ')}, ss.live_set_id
       FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id WHERE sc.id = ? AND ss.status = 'current'`,
    )
    .bind(setterClimbId)
    .first<ClimbRow & { live_set_id: string | null }>();
  if (!c?.live_set_id || c.grade === null || c.color_id === null) return false;
  const live = await db.prepare("SELECT id FROM sets WHERE id = ? AND status != 'archived' AND ended_at IS NULL").bind(c.live_set_id).first();
  if (!live) return false;
  const wall = (await wallOf(db, c.wall_id))!;
  const rope = await wallRope(db, c.wall_id);
  const anchor = anchorOf(rope, c);
  const pin: Pt = c.pin_x != null && c.pin_y != null ? [c.pin_x, c.pin_y] : (anchorPin(rope, JSON.parse(wall.polyline_json) as Pt[], anchor) ?? labelPoint(wall));
  const grade = gameGrade(c.grade, rope);
  const { hex, hex2 } = await colorHex(db, c.color_id);
  const id = crypto.randomUUID();
  // Two requests putting one climb up together add it once.
  const [added] = await db.batch([
    db
      .prepare(
        `INSERT INTO climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, grade_source,
           hold_color, hold_color2, set_at, style_tags_json, is_feature)
         SELECT ?, ?, ?, (SELECT coalesce(max(spatial_index), -1) + 1 FROM climbs WHERE set_id = ?), ?, ?, ?, ?, 'setter', ?, ?, ?, ?, 0
         WHERE EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND live_climb_id IS NULL AND stripped_at IS NULL AND deleted_at IS NULL)`,
      )
      .bind(id, c.live_set_id, c.id, c.live_set_id, pin[0], pin[1], grade.label, grade.numeric, hex, hex2 ?? hex, c.date_set ?? at, JSON.stringify((JSON.parse(c.tags_json) as string[]).filter(isBuiltinKey)), c.id),
    db.prepare('UPDATE setter_climbs SET live_climb_id = ?, pin_x = ?, pin_y = ?, date_set = coalesce(date_set, ?), anchor = ? WHERE id = ? AND live_climb_id IS NULL AND stripped_at IS NULL AND deleted_at IS NULL').bind(id, pin[0], pin[1], at, anchor, c.id),
  ]);
  return added!.meta.changes > 0;
}

/**
 * A climb added to the set that is up waits off the map until it has a grade and a colour (addLiveClimb): the edit that
 * gives it the last of the two puts it up. One someone claimed was held back by a publish, and is published by its holder.
 */
export async function addFinishedClimb(env: Env, was: ClimbRow & { gym_id: string; set_status: string }, now: { grade: number | null; color_id: string | null }, at: number): Promise<void> {
  if (was.set_status !== 'current' || was.live_climb_id || was.claimed_by || was.stripped_at != null) return;
  if (was.grade !== null && was.color_id !== null) return;
  if (now.grade === null || now.color_id === null) return;
  const gym = await env.DB.prepare('SELECT run_by_vekt FROM setter_gyms WHERE gym_id = ?').bind(was.gym_id).first<{ run_by_vekt: number }>();
  if (gym?.run_by_vekt) await addLiveClimb(env, was.id, at);
}
