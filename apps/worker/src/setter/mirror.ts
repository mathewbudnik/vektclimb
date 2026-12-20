// Keeps a live climb (the climbs row the climber map reads) in step with its setter climb.
import { isBuiltinKey } from '@vekt/shared';
import { gameGrade } from './publish';
import { wallRope } from './ropes';

export const HOUSE = '#888888';

export async function colorHex(db: D1Database, colorId: string | null): Promise<{ hex: string; hex2: string | null }> {
  if (!colorId) return { hex: HOUSE, hex2: null };
  const c = await db.prepare('SELECT hex, hex2 FROM setter_colors WHERE id = ?').bind(colorId).first<{ hex: string; hex2: string | null }>();
  return c ?? { hex: HOUSE, hex2: null };
}

/**
 * The UPDATE for a live climb, or null when the setter climb isn't live. With `onlyAt`, it runs only if that setter
 * climb is at that version, so in one batch after a versioned save it does nothing when the save was stale.
 */
export async function mirrorStatement(
  db: D1Database,
  c: { live_climb_id: string | null; color_id: string | null; grade: number | null; pin_x: number | null; pin_y: number | null; tags_json: string },
  onlyAt?: { id: string; version: number },
): Promise<D1PreparedStatement | null> {
  if (!c.live_climb_id) return null;
  const { hex, hex2 } = await colorHex(db, c.color_id);
  // A route on a rope wall keeps its 5.x label and no numeric grade, as publishing wrote it.
  const live = await db.prepare('SELECT s.wall_id FROM climbs c JOIN sets s ON s.id = c.set_id WHERE c.id = ?').bind(c.live_climb_id).first<{ wall_id: string }>();
  const grade = gameGrade(c.grade, live ? await wallRope(db, live.wall_id) : null);
  // A climb with no placed spot keeps the spot it already has on the map.
  return db
    .prepare(
      `UPDATE climbs SET grade_label = ?, grade_numeric = ?, grade_source = 'setter', hold_color = ?, hold_color2 = ?,
         pin_x = coalesce(?, pin_x), pin_y = coalesce(?, pin_y), style_tags_json = ?
       WHERE id = ?${onlyAt ? ' AND EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ?)' : ''}`,
    )
    .bind(grade.label, grade.numeric, hex, hex2 ?? hex, c.pin_x, c.pin_y, JSON.stringify((JSON.parse(c.tags_json) as string[]).filter(isBuiltinKey)), c.live_climb_id, ...(onlyAt ? [onlyAt.id, onlyAt.version] : []));
}
