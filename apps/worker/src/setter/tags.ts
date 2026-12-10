// A gym's climb tags (Plastic's Settings → Tags): list, add, edit, remove. Shapes and the built-in set: shared setterTags.ts.
import { Hono } from 'hono';
import { BUILTIN_TAGS, GymTagBodySchema, type SetterTag, type TagIcon, type TagType } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, gymOf, requireStaff } from './access';

export const tagRoutes = new Hono<{ Bindings: Env }>();

type TagRow = { id: string; key: string; name: string; type: TagType; color: string; icon: TagIcon; builtin: number; retired_at: number | null };

/** Adds any missing built-ins, with the ids and values migration 0056 gives them, so a gym made later has them too. */
async function addBuiltins(db: D1Database, gymId: string): Promise<void> {
  await db.batch(
    BUILTIN_TAGS.map((t) =>
      db
        .prepare('INSERT OR IGNORE INTO setter_tags (id, gym_id, key, name, type, color, icon, builtin, sort, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 0)')
        .bind(`${gymId}:${t.key}`, gymId, t.key, t.name, t.type, t.color, t.icon, t.sort),
    ),
  );
}

const readTags = async (db: D1Database, gymId: string): Promise<TagRow[]> =>
  (
    await db
      .prepare('SELECT id, key, name, type, color, icon, builtin, retired_at FROM setter_tags WHERE gym_id = ? ORDER BY builtin DESC, sort, created_at, name, id')
      .bind(gymId)
      .all<TagRow>()
  ).results;

/** Every tag the gym has had, removed ones flagged: built-ins first in their order, then the gym's own oldest first.
 *  One read; the built-ins are written (and the list read again) only when the read comes back short of them. */
export async function listTags(db: D1Database, gymId: string): Promise<SetterTag[]> {
  let rows = await readTags(db, gymId);
  if (rows.filter((r) => r.builtin === 1).length < BUILTIN_TAGS.length) {
    await addBuiltins(db, gymId);
    rows = await readTags(db, gymId);
  }
  return rows.map((r) => ({ id: r.id, key: r.key, name: r.name, type: r.type, color: r.color, icon: r.icon, builtin: r.builtin === 1, retired: r.retired_at != null }));
}

/** A stored tag key's name, for CSVs: the gym's tag (removed ones too), "Plastic tag 252" for a key from Plastic's
 *  import, else the key itself. (The web's tagName falls back differently: "Gym tag" for an unknown tag- key and the
 *  skill words for a skill id; a CSV keeps the raw key so nothing is lost.) */
export async function tagNamer(db: D1Database, gymId: string): Promise<(key: string) => string> {
  const names = new Map((await listTags(db, gymId)).map((t) => [t.key, t.name]));
  return (key) => names.get(key) ?? (/^\d+$/.test(key) ? `Plastic tag ${key}` : key);
}

/** The unique index on a live tag's name refused the write: another setter saved the name first. */
const nameClash = (e: unknown): boolean => /UNIQUE constraint failed/i.test(String(e));

/** Another live tag at the gym already has this name, in any case. */
async function nameTaken(db: D1Database, gymId: string, name: string, except: string | null): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 AS x FROM setter_tags WHERE gym_id = ? AND retired_at IS NULL AND lower(name) = lower(?) AND id IS NOT ?')
    .bind(gymId, name, except)
    .first();
  return row != null;
}

tagRoutes.get('/gyms/:slug/tags', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  return c.json(await listTags(c.env.DB, gym.id));
});

tagRoutes.post('/gyms/:slug/tags', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const b = await body(c, GymTagBodySchema);
  const db = c.env.DB;
  // The built-ins go in before any gym tag, so a gym tag can't take a built-in's name and keep that built-in out.
  await listTags(db, gym.id);
  if (await nameTaken(db, gym.id, b.name, null)) return fail(c, 409, 'name_taken');
  try {
    await db
      .prepare('INSERT INTO setter_tags (id, gym_id, key, name, type, color, icon, builtin, sort, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?)')
      .bind(crypto.randomUUID(), gym.id, `tag-${crypto.randomUUID()}`, b.name, b.type, b.color, b.icon, Date.now())
      .run();
  } catch (e) {
    if (nameClash(e)) return fail(c, 409, 'name_taken');
    throw e;
  }
  return c.json(await listTags(db, gym.id));
});

tagRoutes.put('/gyms/:slug/tags/:id', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const b = await body(c, GymTagBodySchema);
  const db = c.env.DB;
  const id = c.req.param('id');
  const row = await db
    .prepare('SELECT name, type, builtin FROM setter_tags WHERE id = ? AND gym_id = ? AND retired_at IS NULL')
    .bind(id, gym.id)
    .first<{ name: string; type: TagType; builtin: number }>();
  if (!row) return fail(c, 404, 'tag_not_found');
  // a built-in is one of the 18 skills climbers' DNA reads, so it keeps its name and group
  if (row.builtin === 1 && (b.name !== row.name || b.type !== row.type)) return fail(c, 409, 'builtin_fixed');
  if (await nameTaken(db, gym.id, b.name, id)) return fail(c, 409, 'name_taken');
  try {
    await db.prepare('UPDATE setter_tags SET name = ?, type = ?, color = ?, icon = ? WHERE id = ? AND gym_id = ?').bind(b.name, b.type, b.color, b.icon, id, gym.id).run();
  } catch (e) {
    if (nameClash(e)) return fail(c, 409, 'name_taken');
    throw e;
  }
  return c.json(await listTags(db, gym.id));
});

// Removing a gym tag retires it: pickers leave it out, climbs that have it keep it and still show its name.
tagRoutes.delete('/gyms/:slug/tags/:id', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const db = c.env.DB;
  const id = c.req.param('id');
  const row = await db.prepare('SELECT builtin FROM setter_tags WHERE id = ? AND gym_id = ? AND retired_at IS NULL').bind(id, gym.id).first<{ builtin: number }>();
  if (!row) return fail(c, 404, 'tag_not_found');
  if (row.builtin === 1) return fail(c, 409, 'builtin');
  await db.prepare('UPDATE setter_tags SET retired_at = ? WHERE id = ? AND gym_id = ?').bind(Date.now(), id, gym.id).run();
  return c.json(await listTags(db, gym.id));
});
