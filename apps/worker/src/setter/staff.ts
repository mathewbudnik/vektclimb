// GET /api/setter/me, and the Users screen: list, add by email, remove (Plastic's Settings → Users).
import { Hono } from 'hono';
import { AddStaffSchema, isPracticeSlug, practiceName, practiceSlug, realGymSql, type SetterMe, type SetterRole, type SetterStaff } from '@vekt/shared';
import { ownerEmails } from '../auth';
import type { Env } from '../index';
import { body, fail, gymOf, requireStaff, sessionEmail } from './access';

export const staffRoutes = new Hono<{ Bindings: Env }>();

staffRoutes.get('/me', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const { email } = await sessionEmail(c);
  const db = c.env.DB;
  // Real gyms only: a practice copy is not picked by its own row but offered beside its real gym (below).
  type Row = { slug: string; name: string; role: SetterRole; walls: number };
  const HAS_WALLS = 'EXISTS (SELECT 1 FROM walls w WHERE w.gym_id = g.id) AS walls';
  const real = ownerEmails(c.env).has(email)
    ? (await db.prepare(`SELECT g.slug, g.name, 'admin' AS role, ${HAS_WALLS} FROM gyms g WHERE ${realGymSql('g.slug')} ORDER BY g.name`).all<Row>()).results
    : (
        await db
          .prepare(
            `SELECT g.slug, g.name, s.role, ${HAS_WALLS} FROM setter_staff s JOIN gyms g ON g.id = s.gym_id
             WHERE s.email = ? AND s.removed_at IS NULL AND ${realGymSql('g.slug')} ORDER BY g.name`,
          )
          .bind(email)
          .all<Row>()
      ).results;
  // Each gym with walls has one shared practice copy, shown as its own card whether or not it has been made yet.
  const rows: SetterMe['gyms'] = real.flatMap((g) => [
    { slug: g.slug, name: g.name, role: g.role },
    ...(g.walls ? [{ slug: practiceSlug(g.slug), name: practiceName(g.name), role: g.role, practice: true }] : []),
  ]);
  return c.json({ email, gyms: rows } satisfies SetterMe);
});

export async function listStaff(db: D1Database, gymId: string): Promise<SetterStaff[]> {
  const { results } = await db
    .prepare('SELECT id, email, name, role, user_id FROM setter_staff WHERE gym_id = ? AND removed_at IS NULL ORDER BY role, name, id')
    .bind(gymId)
    .all<{ id: string; email: string; name: string; role: SetterRole; user_id: string | null }>();
  return results.map((r) => ({ id: r.id, email: r.email, name: r.name, role: r.role, joined: r.user_id != null }));
}

/** A staff member's name, released from the team or not ("Someone" when the row is gone). */
export async function staffName(db: D1Database, staffId: string | null): Promise<string> {
  const r = staffId ? await db.prepare('SELECT name FROM setter_staff WHERE id = ?').bind(staffId).first<{ name: string }>() : null;
  return r?.name ?? 'Someone';
}

staffRoutes.get('/gyms/:slug/staff', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  return c.json(await listStaff(c.env.DB, gym.id));
});

staffRoutes.post('/gyms/:slug/staff', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id, 'admin');
  if (isPracticeSlug(gym.slug)) return fail(c, 409, 'practice_team'); // the copy's team is the real gym's
  const add = await body(c, AddStaffSchema);
  await c.env.DB
    .prepare(
      `INSERT INTO setter_staff (id, gym_id, email, name, role, added_by, added_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (gym_id, email) DO UPDATE SET name = excluded.name, role = excluded.role, removed_at = NULL`,
    )
    .bind(crypto.randomUUID(), gym.id, add.email, add.name, add.role, me.userId, Date.now())
    .run();
  return c.json(await listStaff(c.env.DB, gym.id));
});

staffRoutes.delete('/gyms/:slug/staff/:id', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id, 'admin');
  if (isPracticeSlug(gym.slug)) return fail(c, 409, 'practice_team');
  const id = c.req.param('id');
  if (id === me.staffId) return fail(c, 400, 'self');
  const res = await c.env.DB
    .prepare('UPDATE setter_staff SET removed_at = ? WHERE id = ? AND gym_id = ? AND removed_at IS NULL')
    .bind(Date.now(), id, gym.id)
    .run();
  if (res.meta.changes === 0) return fail(c, 404, 'staff_not_found');
  return c.json(await listStaff(c.env.DB, gym.id));
});
