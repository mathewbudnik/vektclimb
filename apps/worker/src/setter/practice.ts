// A gym's practice copy (plan row 1.20): real walls and the climbs that are up, safe to delete and rearrange.
// It is a gym row of its own ("sst-practice") with its own walls, sets and climbs, run in VEKT like an adopted gym.
//
// What keeps it apart from the real gym:
// - Every statement here is an INSERT of new rows, except one UPDATE that shelves the old copy's slug. Nothing here
//   deletes, and nothing updates a row of a real gym.
// - The copy carries no Plastic ids, and its slug is not in GYMS, so the Plastic sync neither visits nor matches it.
// - Climbers: the climber gym, climb and log routes answer 404 for it (index.ts, log.ts), the game is off (game.ts),
//   and it sends no pushes (notify.ts) or reports (autoReports.ts).
import { Hono } from 'hono';
import { isPracticeSlug, practiceName, practiceSlug } from '@vekt/shared';
import type { Env } from '../index';
import { fail, gymOf, requireStaff, type GymRef } from './access';
import { adoptGym } from './adopt';

export const practiceRoutes = new Hono<{ Bindings: Env }>();

const practiceOf = (db: D1Database, real: GymRef) =>
  db.prepare('SELECT id FROM gyms WHERE slug = ?').bind(practiceSlug(real.slug)).first<{ id: string }>();

/**
 * A fresh copy of `real` as it is now. Each copied row's id is the real row's id behind a prefix that is new for every
 * copy, so ids inside the copy point at each other the same way the real ones do. With `shelve`, the copy it replaces
 * gives up the practice slug in the same batch, so there is never a moment with two or none.
 */
async function copyGym(db: D1Database, real: GymRef, by: string, at: number, shelve: string | null): Promise<string> {
  const p = `p${crypto.randomUUID().slice(0, 8)}-`;
  const gymId = `${p}${real.id}`;
  const slug = practiceSlug(real.slug);
  await db.batch([
    ...(shelve ? [db.prepare('UPDATE gyms SET slug = ? WHERE id = ? AND slug = ?').bind(`${slug}-old-${at}`, shelve, slug)] : []),
    db
      .prepare(
        `INSERT INTO gyms (id, slug, name, source_slug, address, timezone, lat, lng, open_hours_json, config_json, floor_lines_json, pads_json)
         SELECT ?1, ?2, ?3, NULL, address, timezone, lat, lng, open_hours_json, config_json, floor_lines_json,
                CASE WHEN pads_json IS NULL THEN NULL ELSE (SELECT json_group_object(?4 || key, json(value)) FROM json_each(gyms.pads_json)) END
         FROM gyms WHERE id = ?5`,
      )
      .bind(gymId, slug, practiceName(real.name), p, real.id),
    db
      .prepare(
        `INSERT INTO regions (id, gym_id, name, wall_ids_json, override)
         SELECT ?1 || r.id, ?2, r.name, (SELECT json_group_array(?1 || value) FROM json_each(r.wall_ids_json)), r.override
         FROM regions r WHERE r.gym_id = ?3`,
      )
      .bind(p, gymId, real.id),
    db
      .prepare(
        `INSERT INTO walls (id, gym_id, source_id, name, kind, polyline_json, label_at_json, zone_json, parts_json, iso_geometry_json, region_id, display_order)
         SELECT ?1 || w.id, ?2, NULL, w.name, w.kind, w.polyline_json, w.label_at_json, w.zone_json, w.parts_json, w.iso_geometry_json,
                CASE WHEN w.region_id IS NULL THEN NULL ELSE ?1 || w.region_id END, w.display_order
         FROM walls w WHERE w.gym_id = ?3`,
      )
      .bind(p, gymId, real.id),
    db
      .prepare(
        `INSERT INTO setter_walls (wall_id, rotation_weeks, stretch_size, grade_targets_json, label, retired_at, kind, anchor_start, anchor_end, anchor_places_json)
         SELECT ?1 || sw.wall_id, sw.rotation_weeks, sw.stretch_size, sw.grade_targets_json, sw.label, sw.retired_at, sw.kind, sw.anchor_start, sw.anchor_end, sw.anchor_places_json
         FROM setter_walls sw JOIN walls w ON w.id = sw.wall_id WHERE w.gym_id = ?2`,
      )
      .bind(p, real.id),
    // The sets that are up and their climbs, as the climber map has them: no Plastic ids, no first ascents, no Kaya counts.
    // Older Plastic imports stored a single tag as a bare number; the setter screens read a list, so it becomes one.
    db
      .prepare(
        `INSERT INTO sets (id, wall_id, source_set_date, status, fresh_target, fresh_progress, started_at, turf_started_at)
         SELECT ?1 || s.id, ?1 || s.wall_id, s.source_set_date, s.status, s.fresh_target, 0, s.started_at, s.turf_started_at
         FROM sets s JOIN walls w ON w.id = s.wall_id WHERE w.gym_id = ?2 AND s.status != 'archived' AND s.ended_at IS NULL`,
      )
      .bind(p, real.id),
    db
      .prepare(
        `INSERT INTO climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, grade_source, hold_color, hold_color2, set_at, style_tags_json, is_feature)
         SELECT ?1 || c.id, ?1 || c.set_id, c.spatial_index, c.pin_x, c.pin_y, c.grade_label, c.grade_numeric, c.grade_source, c.hold_color, c.hold_color2, c.set_at,
                CASE json_type(c.style_tags_json) WHEN 'array' THEN c.style_tags_json WHEN 'null' THEN '[]' ELSE json_array(json_extract(c.style_tags_json, '$') || '') END,
                c.is_feature
         FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
         WHERE w.gym_id = ?2 AND s.status != 'archived' AND s.ended_at IS NULL AND c.removed_at IS NULL`,
      )
      .bind(p, real.id),
    // The real gym's setter settings, colours, tags and team. Contacts and report set-ups stay behind: the copy emails nobody.
    db
      .prepare(
        `INSERT INTO setter_gyms (gym_id, run_by_vekt, stale_weeks, grade_targets_json, address, stale_weeks_rope, limit_weeks_rope, hide_grades_days, hide_setters, tag_fields_json, hide_grades_days_rope, gym_menu_json)
         SELECT ?1, 0, stale_weeks, grade_targets_json, address, stale_weeks_rope, limit_weeks_rope, hide_grades_days, hide_setters, tag_fields_json, hide_grades_days_rope, gym_menu_json
         FROM setter_gyms WHERE gym_id = ?2`,
      )
      .bind(gymId, real.id),
    db
      .prepare(
        `INSERT INTO setter_colors (id, gym_id, name, hex, hex2, grade_start, grade_end, sort, retired_at, family)
         SELECT ?1 || id, ?2, name, hex, hex2, grade_start, grade_end, sort, retired_at, family FROM setter_colors WHERE gym_id = ?3`,
      )
      .bind(p, gymId, real.id),
    db
      .prepare('INSERT INTO setter_color_clashes (gym_id, color_a, color_b, reason) SELECT ?2, ?1 || color_a, ?1 || color_b, reason FROM setter_color_clashes WHERE gym_id = ?3')
      .bind(p, gymId, real.id),
    db.prepare('INSERT INTO setter_color_groups (gym_id, name, color_id) SELECT ?2, name, ?1 || color_id FROM setter_color_groups WHERE gym_id = ?3').bind(p, gymId, real.id),
    db
      .prepare(
        `INSERT INTO setter_tags (id, gym_id, key, name, type, color, icon, builtin, sort, created_at, retired_at)
         SELECT ?1 || id, ?2, key, name, type, color, icon, builtin, sort, created_at, retired_at FROM setter_tags WHERE gym_id = ?3`,
      )
      .bind(p, gymId, real.id),
    db
      .prepare(
        `INSERT INTO setter_staff (id, gym_id, email, user_id, name, role, added_by, added_at)
         SELECT ?1 || id, ?2, email, user_id, name, role, added_by, added_at FROM setter_staff WHERE gym_id = ?3 AND removed_at IS NULL`,
      )
      .bind(p, gymId, real.id),
  ]);
  // From here the copy is an adopted gym: its sets and climbs get their setter rows, linked to the copied map rows.
  await adoptGym(db, gymId, by, at);
  return gymId;
}

/** The real gym a practice route is called on, and the caller, who must be on its team. */
async function realGym(c: Parameters<typeof gymOf>[0]): Promise<{ real: GymRef; userId: string }> {
  const slug = c.req.param('slug')!;
  if (isPracticeSlug(slug)) return fail(c, 404, 'gym_not_found'); // no practice copy of a practice copy
  const real = await gymOf(c, slug);
  const me = await requireStaff(c, real.id);
  return { real, userId: me.userId };
}

// Open the practice copy: made on the first call, the same copy on every later one.
practiceRoutes.post('/gyms/:slug/practice', async (c) => {
  const { real, userId } = await realGym(c);
  const db = c.env.DB;
  const have = await practiceOf(db, real);
  if (!have) {
    try {
      await copyGym(db, real, userId, Date.now(), null);
    } catch (e) {
      if (!(await practiceOf(db, real))) throw e; // two first opens at once: the other one made it
    }
  } else {
    await adoptGym(db, have.id, userId, Date.now()); // does nothing unless an earlier open stopped half way
  }
  return c.json({ slug: practiceSlug(real.slug) });
});

// "Copy the real gym again": a fresh copy takes the practice slug and the old one is shelved, not deleted.
practiceRoutes.post('/gyms/:slug/practice/reset', async (c) => {
  const { real, userId } = await realGym(c);
  const db = c.env.DB;
  const have = await practiceOf(db, real);
  await copyGym(db, real, userId, Date.now(), have?.id ?? null);
  return c.json({ slug: practiceSlug(real.slug) });
});
