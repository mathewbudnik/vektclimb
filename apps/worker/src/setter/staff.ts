// GET /api/setter/me, and the Users screen: list, add by email, remove (Plastic's Settings → Users).
import { Hono } from 'hono';
import { AddStaffSchema, type SetterMe, type SetterRole, type SetterStaff } from '@vekt/shared';
import { ownerEmails } from '../auth';
import type { Env } from '../index';
import { NEXT_MARK, body, fail, gymOf, requireStaff, sessionEmail } from './access';

export const staffRoutes = new Hono<{ Bindings: Env }>();

staffRoutes.get('/me', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const { email } = await sessionEmail(c);
  const db = c.env.DB;
  const rows = ownerEmails(c.env).has(email)
    ? (await db.prepare("SELECT slug, name, 'admin' AS role FROM gyms ORDER BY name").all<SetterMe['gyms'][number]>()).results
    : (
        await db
          .prepare(
            `SELECT g.slug, g.name, s.role FROM setter_staff s JOIN gyms g ON g.id = s.gym_id
             WHERE s.email = ? AND s.removed_at IS NULL ORDER BY g.name`,
          )
          .bind(email)
          .all<SetterMe['gyms'][number]>()
      ).results;
  return c.json({ email, gyms: rows } satisfies SetterMe);
});

export async function listStaff(db: D1Database, gymId: string): Promise<SetterStaff[]> {
  const { results } = await db
    .prepare('SELECT id, email, name, role, user_id, mark FROM setter_staff WHERE gym_id = ? AND removed_at IS NULL ORDER BY role, name, id')
    .bind(gymId)
    .all<{ id: string; email: string; name: string; role: SetterRole; user_id: string | null; mark: number | null }>();
  return results.map((r) => ({ id: r.id, email: r.email, name: r.name, role: r.role, joined: r.user_id != null, mark: r.mark }));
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
  const add = await body(c, AddStaffSchema);
  await c.env.DB
    .prepare(
      `INSERT INTO setter_staff (id, gym_id, email, name, role, added_by, added_at, mark) VALUES (?, ?, ?, ?, ?, ?, ?, ${NEXT_MARK})
       ON CONFLICT (gym_id, email) DO UPDATE SET name = excluded.name, role = excluded.role, removed_at = NULL`,
    )
    .bind(crypto.randomUUID(), gym.id, add.email, add.name, add.role, me.userId, Date.now(), gym.id)
    .run();
  return c.json(await listStaff(c.env.DB, gym.id));
});

staffRoutes.delete('/gyms/:slug/staff/:id', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id, 'admin');
  const id = c.req.param('id');
  if (id === me.staffId) return fail(c, 400, 'self');
  const res = await c.env.DB
    .prepare('UPDATE setter_staff SET removed_at = ? WHERE id = ? AND gym_id = ? AND removed_at IS NULL')
    .bind(Date.now(), id, gym.id)
    .run();
  if (res.meta.changes === 0) return fail(c, 404, 'staff_not_found');
  return c.json(await listStaff(c.env.DB, gym.id));
});
