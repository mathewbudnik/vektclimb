import { colorOfHex } from '@vekt/shared';
import { tagList } from '../db/snapshot';
import { HOUSE } from './mirror';

// Taking a gym over from Plastic: from now on its setters run it in VEKT and the Plastic sync skips it.
// Copies the live sets and climbs into the setter tables, linked to their climbs rows, so nothing on the map moves.
// A gym can be taken over again after following Plastic for a while. What the setter tables already have is then kept and
// caught up with the map (grade, colour and spot come from Plastic; setters, notes, styles and status stay), and only what
// is new is copied. Planned sets are left as they are.

type LiveClimb = {
  id: string;
  set_id: string;
  wall_id: string;
  grade_numeric: number | null;
  hold_color: string;
  hold_color2: string | null;
  pin_x: number;
  pin_y: number;
  set_at: number | null;
  style_tags_json: string;
};

/** A setter climb that already has one of the live climbs. */
type Had = { id: string; live_climb_id: string; color_id: string | null; hex: string | null; hex2: string | null; grade: number | null; pin_x: number | null; pin_y: number | null; stripped_at: number | null };

const pairKey = (hex: string, hex2: string | null) => `${hex.toLowerCase()}|${hex2 && hex2.toLowerCase() !== hex.toLowerCase() ? hex2.toLowerCase() : ''}`;

/** Returns false when the gym was already taken over. */
export async function adoptGym(db: D1Database, gymId: string, by: string, at: number): Promise<boolean> {
  const done = await db.prepare('SELECT run_by_vekt FROM setter_gyms WHERE gym_id = ?').bind(gymId).first<{ run_by_vekt: number }>();
  if (done?.run_by_vekt) return false;

  const { results: sets } = await db
    .prepare(
      `SELECT s.id, s.wall_id, s.started_at, w.name FROM sets s JOIN walls w ON w.id = s.wall_id
       WHERE w.gym_id = ? AND s.status != 'archived' AND s.ended_at IS NULL`,
    )
    .bind(gymId)
    .all<{ id: string; wall_id: string; started_at: number; name: string }>();
  const { results: climbs } = await db
    .prepare(
      `SELECT c.id, c.set_id, s.wall_id, c.grade_numeric, c.hold_color, c.hold_color2, c.pin_x, c.pin_y, c.set_at, c.style_tags_json
       FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
       WHERE w.gym_id = ? AND s.status != 'archived' AND s.ended_at IS NULL AND c.removed_at IS NULL
       ORDER BY s.wall_id, c.spatial_index`,
    )
    .bind(gymId)
    .all<LiveClimb>();

  // The setter set each live set already has; the current one, then the newest, when there are several.
  const { results: hadSets } = await db
    .prepare(
      `SELECT ss.id, ss.live_set_id FROM setter_sets ss WHERE ss.gym_id = ? AND ss.deleted_at IS NULL AND ss.live_set_id IN (SELECT value FROM json_each(?))
       ORDER BY ss.status != 'current', ss.created_at DESC`,
    )
    .bind(gymId, JSON.stringify(sets.map((s) => s.id)))
    .all<{ id: string; live_set_id: string }>();
  const setterSetOf = new Map<string, string>();
  for (const s of hadSets) if (!setterSetOf.has(s.live_set_id)) setterSetOf.set(s.live_set_id, s.id);
  const kept = JSON.stringify([...setterSetOf.values()]);
  const { results: hadClimbs } = await db
    .prepare(
      `SELECT sc.id, sc.live_climb_id, sc.color_id, k.hex, k.hex2, sc.grade, sc.pin_x, sc.pin_y, sc.stripped_at
       FROM setter_climbs sc LEFT JOIN setter_colors k ON k.id = sc.color_id
       WHERE sc.set_id IN (SELECT value FROM json_each(?)) AND sc.deleted_at IS NULL AND sc.live_climb_id IS NOT NULL`,
    )
    .bind(kept)
    .all<Had>();
  const hadOf = new Map(hadClimbs.map((h) => [h.live_climb_id, h]));
  // A climb published with no colour reads as this grey on the map: that isn't a colour Plastic gave it.
  const uncoloured = (climb: LiveClimb) => hadOf.get(climb.id)?.color_id === null && climb.hold_color.toLowerCase() === HOUSE;

  const existing = await db.prepare('SELECT id, hex, hex2, name FROM setter_colors WHERE gym_id = ?').bind(gymId).all<{ id: string; hex: string; hex2: string | null; name: string }>();
  const taken = new Set(existing.results.map((r) => r.name));
  const colorIds = new Map(existing.results.map((r) => [pairKey(r.hex, r.hex2), r.id]));
  // The batch's own guard: an adopt that landed since the read above (two presses at once) rolls this one back.
  const stmts: D1PreparedStatement[] = [
    db.prepare('INSERT INTO setter_guard (n) SELECT count(*) FROM setter_gyms WHERE gym_id = ? AND run_by_vekt = 1').bind(gymId),
    db.prepare('DELETE FROM setter_guard'),
  ];
  let n = colorIds.size;
  for (const climb of climbs) {
    if (uncoloured(climb)) continue;
    const key = pairKey(climb.hold_color, climb.hold_color2);
    if (colorIds.has(key)) continue;
    const id = crypto.randomUUID();
    colorIds.set(key, id);
    const [hex, hex2] = key.split('|') as [string, string];
    const { name: base, family } = colorOfHex(hex);
    let name = `Color ${n + 1}`;
    if (!hex2) {
      name = base;
      for (let k = 2; taken.has(name); k++) name = `${base} ${k}`;
    }
    taken.add(name);
    stmts.push(db.prepare('INSERT INTO setter_colors (id, gym_id, name, hex, hex2, sort, family) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, gymId, name, hex, hex2 || null, n++, family));
  }
  // Red and green are the pair climbers most often mix up.
  stmts.push(
    db
      .prepare(
        `INSERT OR IGNORE INTO setter_color_clashes (gym_id, color_a, color_b, reason)
         SELECT r.gym_id, CASE WHEN r.id < g.id THEN r.id ELSE g.id END, CASE WHEN r.id < g.id THEN g.id ELSE r.id END, 'red-green'
         FROM setter_colors r JOIN setter_colors g ON g.gym_id = r.gym_id
         WHERE r.gym_id = ? AND r.id <> g.id AND lower(r.name) LIKE '%red%' AND lower(g.name) LIKE '%green%' AND r.retired_at IS NULL AND g.retired_at IS NULL`,
      )
      .bind(gymId),
  );

  // Sets that came down while the gym followed Plastic, and any second one for a set that is up.
  stmts.push(
    db
      .prepare(
        `UPDATE setter_sets SET status = 'past', ended_at = coalesce((SELECT s.ended_at FROM sets s WHERE s.id = setter_sets.live_set_id), ?)
         WHERE gym_id = ? AND status = 'current' AND id NOT IN (SELECT value FROM json_each(?))`,
      )
      .bind(at, gymId, kept),
    db.prepare("UPDATE setter_sets SET status = 'current', ended_at = NULL WHERE status != 'current' AND id IN (SELECT value FROM json_each(?))").bind(kept),
    db
      .prepare(
        `UPDATE setter_climbs SET stripped_at = (SELECT c.removed_at FROM climbs c WHERE c.id = live_climb_id), version = version + 1, updated_at = ?
         WHERE set_id IN (SELECT value FROM json_each(?)) AND stripped_at IS NULL AND deleted_at IS NULL
           AND EXISTS (SELECT 1 FROM climbs c WHERE c.id = live_climb_id AND c.removed_at IS NOT NULL)`,
      )
      .bind(at, kept),
  );
  for (const s of sets) {
    if (setterSetOf.has(s.id)) continue;
    const id = crypto.randomUUID();
    setterSetOf.set(s.id, id);
    stmts.push(
      db
        .prepare(
          `INSERT INTO setter_sets (id, gym_id, wall_id, name, set_date, status, live_set_id, created_by, created_at, published_at)
           VALUES (?, ?, ?, ?, ?, 'current', ?, ?, ?, ?)`,
        )
        .bind(id, gymId, s.wall_id, s.name, s.started_at, s.id, by, at, s.started_at),
    );
  }
  // created_at steps by one per climb so the setter lists keep the wall's order (they sort by created_at).
  for (const [i, climb] of climbs.entries()) {
    const had = hadOf.get(climb.id);
    if (had) {
      const sameColor = uncoloured(climb) || (had.hex !== null && pairKey(had.hex, had.hex2) === pairKey(climb.hold_color, climb.hold_color2));
      const colorId = sameColor ? had.color_id : colorIds.get(pairKey(climb.hold_color, climb.hold_color2))!;
      const grade = climb.grade_numeric ?? had.grade; // the map has no number for a route's grade
      if (sameColor && grade === had.grade && climb.pin_x === had.pin_x && climb.pin_y === had.pin_y && had.stripped_at === null) continue;
      stmts.push(
        db
          .prepare('UPDATE setter_climbs SET color_id = ?, grade = ?, pin_x = ?, pin_y = ?, stripped_at = NULL, version = version + 1, updated_at = ? WHERE id = ?')
          .bind(colorId, grade, climb.pin_x, climb.pin_y, at, had.id),
      );
      continue;
    }
    stmts.push(
      db
        .prepare(
          `INSERT INTO setter_climbs (id, set_id, wall_id, color_id, grade, status, tags_json, pin_x, pin_y, date_set, live_climb_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 5, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          crypto.randomUUID(), setterSetOf.get(climb.set_id)!, climb.wall_id, colorIds.get(pairKey(climb.hold_color, climb.hold_color2))!,
          climb.grade_numeric, JSON.stringify(tagList(JSON.parse(climb.style_tags_json))), climb.pin_x, climb.pin_y, climb.set_at, climb.id, at + i, at,
        ),
    );
  }
  stmts.push(
    db
      .prepare(
        `INSERT INTO setter_gyms (gym_id, run_by_vekt, adopted_at) VALUES (?, 1, ?)
         ON CONFLICT (gym_id) DO UPDATE SET run_by_vekt = 1, adopted_at = excluded.adopted_at`,
      )
      .bind(gymId, at),
  );
  try {
    await db.batch(stmts);
  } catch (e) {
    if (e instanceof Error && /CHECK constraint failed/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`)) return false;
    throw e;
  }
  return true;
}
