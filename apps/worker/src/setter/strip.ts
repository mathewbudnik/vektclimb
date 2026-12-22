// Stripping and deleting climbs (Plastic's strip selected / strip by colour / strip by tag, and delete). A stripped
// climb stays on its setter set, marked stripped; on the climber map it is removed. When a wall's live set has no
// climbs left, the set ends and is banked, and the map shows the wall stripped.
import { Hono } from 'hono';
import { StripSchema } from '@vekt/shared';
import type { Env } from '../index';
import { endSetAndBank } from '../sets/lifecycle';
import { body, fail, requireStaff, sessionEmail, type Staff } from './access';
import { dropDeletedClimbMedia } from './media';
import { requireVektRun } from './sets';
import { staffName } from './staff';

export const stripRoutes = new Hono<{ Bindings: Env }>();

export type Target = {
  id: string; set_id: string; wall_id: string; gym_id: string; live_climb_id: string | null; tags_json: string; color_id: string | null;
  claimed_by: string | null; set_status: string;
};

export const TARGET_COLS = `sc.id, sc.set_id, sc.wall_id, ss.gym_id, sc.live_climb_id, sc.tags_json, sc.color_id, sc.claimed_by, ss.status AS set_status`;

/** In a pending set a taken slot is its holder's (or an admin's) to strip or delete; current sets keep round 1's rules. */
const takenByAnother = (rows: Target[], me: Staff) => rows.find((r) => r.set_status === 'pending' && r.claimed_by && r.claimed_by !== me.staffId && me.role !== 'admin');

/**
 * Take climbs off the map; then end and bank every touched wall whose live set is now empty. Returns how many setter climbs
 * changed and the walls stripped bare.
 */
export async function takeDown(env: Env, targets: Target[], column: 'stripped_at' | 'deleted_at', at: number, me: Staff): Promise<{ changed: number; bare: string[] }> {
  const db = env.DB;
  // A pending slot someone else took after the read is left alone (an admin may still take it down): the guard is in the UPDATE.
  const guard = (t: Target) => (t.set_status === 'pending' && me.role !== 'admin' ? ' AND (claimed_by IS NULL OR claimed_by = ?)' : '');
  const done = await db.batch([
    // a slot stripped from a pending set frees its place; claimed_by and setter_ids_json stay as the record of who had it
    ...targets.map((t) =>
      db
        .prepare(`UPDATE setter_climbs SET ${column} = ?, updated_at = ?${column === 'stripped_at' && t.set_status === 'pending' ? ', stretch = NULL, pos = NULL' : ''} WHERE id = ?${guard(t)}`)
        .bind(at, at, t.id, ...(guard(t) ? [me.staffId] : [])),
    ),
    // the link is read here, not from the targets: a publish may have put the climb up since
    ...targets.map((t) =>
      db.prepare(`UPDATE climbs SET removed_at = ? WHERE removed_at IS NULL AND id = (SELECT live_climb_id FROM setter_climbs WHERE id = ? AND ${column} IS NOT NULL)`).bind(at, t.id),
    ),
  ]);
  const changed = done.slice(0, targets.length).filter((r) => r.meta.changes > 0).length;
  const bare: string[] = [];
  const touched = targets.filter((t, i) => t.live_climb_id || done[targets.length + i]!.meta.changes > 0);
  for (const wallId of new Set(touched.map((t) => t.wall_id))) {
    const open = await db
      .prepare(
        `SELECT s.id, (SELECT count(*) FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL) AS up
         FROM sets s WHERE s.wall_id = ? AND s.status != 'archived' AND s.ended_at IS NULL`,
      )
      .bind(wallId)
      .first<{ id: string; up: number }>();
    // Only the set seen empty is ended: a publish may have put a new one up since.
    if (open && open.up === 0) {
      await endSetAndBank(env, wallId, at, open.id);
      await db.prepare("UPDATE setter_sets SET status = 'past', ended_at = ? WHERE wall_id = ? AND status = 'current' AND live_set_id = ?").bind(at, wallId, open.id).run();
      bare.push(wallId);
    }
  }
  return { changed, bare };
}

stripRoutes.post('/climbs/strip', async (c) => {
  const db = c.env.DB;
  await sessionEmail(c); // signed out is 401 before anything is said about the ids
  const b = await body(c, StripSchema);
  let rows: Target[];
  if ('ids' in b) {
    ({ results: rows } = await db
      .prepare(
        `SELECT ${TARGET_COLS} FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
         WHERE sc.id IN (${b.ids.map(() => '?').join(',')}) AND sc.stripped_at IS NULL AND sc.deleted_at IS NULL`,
      )
      .bind(...b.ids)
      .all<Target>());
  } else {
    const { results } = await db
      .prepare(
        `SELECT ${TARGET_COLS} FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
         WHERE sc.set_id = ? AND sc.stripped_at IS NULL AND sc.deleted_at IS NULL`,
      )
      .bind(b.setId)
      .all<Target>();
    rows =
      'colorIds' in b
        ? results.filter((r) => r.color_id != null && b.colorIds.includes(r.color_id))
        : results.filter((r) => (JSON.parse(r.tags_json) as string[]).some((t) => b.tags.includes(t)));
  }
  const gyms = [...new Set(rows.map((r) => r.gym_id))];
  if (gyms.length > 1) return fail(c, 400, 'mixed_gyms');
  if (gyms.length === 0) return c.json({ stripped: 0, wallStripped: false });
  const me = await requireStaff(c, gyms[0]!);
  await requireVektRun(c, gyms[0]!);
  if (rows.some((r) => r.set_status === 'past')) return fail(c, 409, 'not_editable');
  const another = takenByAnother(rows, me);
  if (another) return c.json({ error: 'not_yours', holder: await staffName(db, another.claimed_by) }, 403);
  const { changed, bare } = await takeDown(c.env, rows, 'stripped_at', Date.now(), me);
  return c.json({ stripped: changed, wallStripped: bare.length > 0 });
});

stripRoutes.delete('/climbs/:id', async (c) => {
  const db = c.env.DB;
  await sessionEmail(c);
  const row = await db
    .prepare(`SELECT ${TARGET_COLS} FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id WHERE sc.id = ? AND sc.deleted_at IS NULL`)
    .bind(c.req.param('id'))
    .first<Target & { stripped_at?: number }>();
  if (!row) return fail(c, 404, 'climb_not_found');
  const me = await requireStaff(c, row.gym_id);
  await requireVektRun(c, row.gym_id);
  if (row.set_status === 'past') return fail(c, 409, 'not_editable');
  if (takenByAnother([row], me)) return c.json({ error: 'not_yours', holder: await staffName(db, row.claimed_by) }, 403);
  const { changed, bare } = await takeDown(c.env, [row], 'deleted_at', Date.now(), me);
  if (changed === 0) {
    // taken by someone else since the read: say who
    const now = await db.prepare('SELECT claimed_by FROM setter_climbs WHERE id = ?').bind(row.id).first<{ claimed_by: string | null }>();
    return c.json({ error: 'not_yours', holder: await staffName(db, now?.claimed_by ?? null) }, 403);
  }
  await dropDeletedClimbMedia(c.env, { climbIds: [row.id] }, Date.now());
  return c.json({ deleted: true, wallStripped: bare.length > 0 });
});
