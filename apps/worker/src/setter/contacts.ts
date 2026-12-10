// Contacts: the people who would receive a gym's automated reports. They hold personal data, so every route is admin-only.
import { Hono } from 'hono';
import { NewContactSchema, type Contact } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, gymOf, requireStaff, type C } from './access';

export const contactsRoutes = new Hono<{ Bindings: Env }>();

type Row = { id: string; gym_id: string; first_name: string; last_name: string; email: string; role: string };
const out = (r: Row): Contact => ({ id: r.id, firstName: r.first_name, lastName: r.last_name, email: r.email, role: r.role });

/** The contact, 404 when missing, and the caller must be an admin at its gym. */
async function ownContact(c: C, id: string): Promise<Row> {
  const row = await c.env.DB.prepare('SELECT id, gym_id, first_name, last_name, email, role FROM setter_contacts WHERE id = ?').bind(id).first<Row>();
  if (!row) return fail(c, 404, 'contact_not_found');
  await requireStaff(c, row.gym_id, 'admin');
  return row;
}

const isTaken = (e: unknown) => e instanceof Error && /UNIQUE/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`);

contactsRoutes.get('/gyms/:slug/contacts', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const { results } = await c.env.DB
    .prepare('SELECT id, gym_id, first_name, last_name, email, role FROM setter_contacts WHERE gym_id = ? ORDER BY lower(first_name), lower(last_name), id')
    .bind(gym.id)
    .all<Row>();
  return c.json({ contacts: results.map(out) });
});

contactsRoutes.post('/gyms/:slug/contacts', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const n = await body(c, NewContactSchema);
  const id = crypto.randomUUID();
  try {
    await c.env.DB
      .prepare('INSERT INTO setter_contacts (id, gym_id, first_name, last_name, email, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, gym.id, n.firstName, n.lastName, n.email, n.role, Date.now())
      .run();
  } catch (e) {
    if (isTaken(e)) return fail(c, 409, 'email_taken');
    throw e;
  }
  return c.json({ id, ...n });
});

contactsRoutes.put('/contacts/:id', async (c) => {
  const row = await ownContact(c, c.req.param('id'));
  const n = await body(c, NewContactSchema);
  try {
    await c.env.DB
      .prepare('UPDATE setter_contacts SET first_name = ?, last_name = ?, email = ?, role = ? WHERE id = ?')
      .bind(n.firstName, n.lastName, n.email, n.role, row.id)
      .run();
  } catch (e) {
    if (isTaken(e)) return fail(c, 409, 'email_taken');
    throw e;
  }
  return c.json({ id: row.id, ...n });
});

/** A hard delete: a contact is personal data. It also leaves every report config it was on, in the same batch. */
contactsRoutes.delete('/contacts/:id', async (c) => {
  const row = await ownContact(c, c.req.param('id'));
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM setter_report_config_contacts WHERE contact_id = ?').bind(row.id),
    db.prepare('DELETE FROM setter_contacts WHERE id = ?').bind(row.id),
  ]);
  return c.json({ ok: true });
});
