// Setter sets reaching the climber map: publishing a set through the same lifecycle the Plastic sync uses
// (endSetAndBank, then startNewSet), and putting one climb live on a set that is already up.
import { gradeLabelOf } from '@vekt/shared';
import type { Env } from '../index';
import { endSetAndBank, startNewSet, type NewClimb } from '../sets/lifecycle';
import { CLIMB_COLS, type ClimbRow } from './dto';
import { colorHex } from './mirror';
import { labelPoint, wallOf } from './wall';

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

/**
 * Put a pending (or fresh) setter set up on its wall: the wall's live set, if any, is banked; a new live set opens
 * with this set's climbs; the setter set that was current becomes past. Climbs without a spot are spread along the
 * wall's line, and the spot is saved on the setter climb too. Climbs go up in wall order (stretch, place, then slots never
 * placed by creation), which is also their order along the line. With `finishedOnly`, only climbs at status 5 and up go
 * up, and the rest are deleted from the set in the same batch that makes it current, so a publish that fails deletes nothing.
 */
export async function publishSet(env: Env, setId: string, at: number, opts: { finishedOnly?: boolean } = {}): Promise<void> {
  const db = env.DB;
  const set = await db.prepare('SELECT id, wall_id, set_date FROM setter_sets WHERE id = ?').bind(setId).first<{ id: string; wall_id: string; set_date: number }>();
  if (!set) throw new Error(`unknown setter set ${setId}`);
  const wall = (await wallOf(db, set.wall_id))!;
  const { results: climbs } = await db
    .prepare(
      `SELECT ${CLIMB_COLS} FROM setter_climbs WHERE set_id = ? AND deleted_at IS NULL AND stripped_at IS NULL${opts.finishedOnly ? ' AND status >= 5' : ''}
       ORDER BY stretch IS NULL, stretch, pos, created_at, id`,
    )
    .bind(setId)
    .all<ClimbRow>();
  const line = JSON.parse(wall.polyline_json) as Pt[];
  const fill = spread(line.length ? line : [labelPoint(wall)], climbs.filter((c) => c.pin_x == null || c.pin_y == null).length);
  let next = 0;
  const placed = climbs.map((c) => ({ ...c, pin: (c.pin_x != null && c.pin_y != null ? [c.pin_x, c.pin_y] : fill[next++]!) as Pt }));

  const news: NewClimb[] = [];
  for (const [i, c] of placed.entries()) {
    const { hex, hex2 } = await colorHex(db, c.color_id);
    news.push({
      sourceId: c.id,
      spatialIndex: i,
      pinX: c.pin[0],
      pinY: c.pin[1],
      gradeLabel: gradeLabelOf(c.grade, 'boulder'),
      gradeNumeric: c.grade,
      gradeSource: 'setter',
      holdColor: hex,
      holdColor2: hex2 ?? hex,
      setAt: c.date_set ?? set.set_date,
      styleTags: JSON.parse(c.tags_json) as string[],
    });
  }

  await endSetAndBank(env, set.wall_id, at);
  const { setId: liveSetId } = await startNewSet(env, set.wall_id, news, at);
  await db.batch([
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
          `UPDATE setter_climbs SET pin_x = ?, pin_y = ?, date_set = coalesce(date_set, ?),
             live_climb_id = (SELECT id FROM climbs WHERE set_id = ? AND source_id = ?) WHERE id = ?`,
        )
        .bind(c.pin[0], c.pin[1], set.set_date, liveSetId, c.id, c.id),
    ),
  ]);
}

/** Put one setter climb of a current set on the live set, after its last climb. Returns false when the set isn't up. */
export async function addLiveClimb(env: Env, setterClimbId: string, at: number): Promise<boolean> {
  const db = env.DB;
  const c = await db
    .prepare(
      `SELECT ${CLIMB_COLS.split(',').map((col) => `sc.${col.trim()}`).join(', ')}, ss.live_set_id
       FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id WHERE sc.id = ? AND ss.status = 'current'`,
    )
    .bind(setterClimbId)
    .first<ClimbRow & { live_set_id: string | null }>();
  if (!c?.live_set_id) return false;
  const live = await db.prepare("SELECT id FROM sets WHERE id = ? AND status != 'archived' AND ended_at IS NULL").bind(c.live_set_id).first();
  if (!live) return false;
  const wall = (await wallOf(db, c.wall_id))!;
  const pin: Pt = c.pin_x != null && c.pin_y != null ? [c.pin_x, c.pin_y] : labelPoint(wall);
  const { hex, hex2 } = await colorHex(db, c.color_id);
  const id = crypto.randomUUID();
  await db.batch([
    db
      .prepare(
        `INSERT INTO climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, grade_source,
           hold_color, hold_color2, set_at, style_tags_json, is_feature)
         VALUES (?, ?, ?, (SELECT coalesce(max(spatial_index), -1) + 1 FROM climbs WHERE set_id = ?), ?, ?, ?, ?, 'setter', ?, ?, ?, ?, 0)`,
      )
      .bind(id, c.live_set_id, c.id, c.live_set_id, pin[0], pin[1], gradeLabelOf(c.grade, 'boulder'), c.grade, hex, hex2 ?? hex, c.date_set ?? at, c.tags_json),
    db.prepare('UPDATE setter_climbs SET live_climb_id = ?, pin_x = ?, pin_y = ?, date_set = coalesce(date_set, ?) WHERE id = ?').bind(id, pin[0], pin[1], at, c.id),
  ]);
  return true;
}
