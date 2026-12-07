import { familyOfName } from '@vekt/shared';

// Taking a gym over from Plastic: from now on its setters run it in VEKT and the Plastic sync skips it.
// Copies the live sets and climbs into the setter tables, linked to their climbs rows, so nothing on the map moves.

/** Names for the hold colours Momentum's gyms use in Plastic; anything else becomes "Colour N". */
const COLOR_NAMES: Record<string, string> = {
  '#7f0f7e': 'Purple',
  '#389867': 'Green',
  '#000000': 'Black',
  '#fd9827': 'Orange',
  '#fc0d1b': 'Red',
  '#fc28fc': 'Pink',
  '#376bfb': 'Blue',
  '#fffd38': 'Yellow',
  '#ffffff': 'White',
  '#888888': 'Grey',
};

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

  const existing = await db.prepare('SELECT id, hex, hex2 FROM setter_colors WHERE gym_id = ?').bind(gymId).all<{ id: string; hex: string; hex2: string | null }>();
  const colorIds = new Map(existing.results.map((r) => [pairKey(r.hex, r.hex2), r.id]));
  const stmts: D1PreparedStatement[] = [];
  let n = colorIds.size;
  for (const climb of climbs) {
    const key = pairKey(climb.hold_color, climb.hold_color2);
    if (colorIds.has(key)) continue;
    const id = crypto.randomUUID();
    colorIds.set(key, id);
    const [hex, hex2] = key.split('|') as [string, string];
    const name = COLOR_NAMES[hex] && !hex2 ? COLOR_NAMES[hex]! : `Colour ${n + 1}`;
    stmts.push(db.prepare('INSERT INTO setter_colors (id, gym_id, name, hex, hex2, sort, family) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, gymId, name, hex, hex2 || null, n++, familyOfName(name)));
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

  const setterSetOf = new Map<string, string>();
  for (const s of sets) {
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
    stmts.push(
      db
        .prepare(
          `INSERT INTO setter_climbs (id, set_id, wall_id, color_id, grade, status, tags_json, pin_x, pin_y, date_set, live_climb_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 5, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          crypto.randomUUID(), setterSetOf.get(climb.set_id)!, climb.wall_id, colorIds.get(pairKey(climb.hold_color, climb.hold_color2))!,
          climb.grade_numeric, climb.style_tags_json, climb.pin_x, climb.pin_y, climb.set_at, climb.id, at + i, at,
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
  await db.batch(stmts);
  return true;
}
