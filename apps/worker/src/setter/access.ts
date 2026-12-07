// Who may use the setter app at a gym: its setter_staff rows, plus owners (OWNER_EMAILS), who act as admin everywhere.
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { SetterRole } from '@vekt/shared';
import { getAuth, ownerEmails } from '../auth';
import type { Env } from '../index';

export type C = Context<{ Bindings: Env }>;
export type Staff = { userId: string; email: string; role: SetterRole; staffId: string | null };
export type GymRef = { id: string; slug: string; name: string; timezone: string };

const fail = (c: C, status: 400 | 401 | 403 | 404 | 409, error: string): never => {
  throw new HTTPException(status, { res: c.json({ error }, status) });
};
export { fail };

/** The signed-in account's id and lower-cased email; 401 when signed out. */
export async function sessionEmail(c: C): Promise<{ userId: string; email: string }> {
  const s = await getAuth(c).api.getSession({ headers: c.req.raw.headers });
  if (!s?.user.email) return fail(c, 401, 'unauthorized');
  return { userId: s.user.id, email: s.user.email.trim().toLowerCase() };
}

export async function gymOf(c: C, slug: string): Promise<GymRef> {
  const g = await c.env.DB.prepare('SELECT id, slug, name, timezone FROM gyms WHERE slug = ?').bind(slug).first<GymRef>();
  return g ?? fail(c, 404, 'gym_not_found');
}

/**
 * The caller's role at the gym: 401 signed out, 403 `not_staff` when not on the team, 403 `admin_only` when `need` is
 * 'admin' and they are a setter. The staff row learns its user id on the first request that matches its email.
 */
export async function requireStaff(c: C, gymId: string, need?: 'admin'): Promise<Staff> {
  const { userId, email } = await sessionEmail(c);
  const row = await c.env.DB
    .prepare('SELECT id, role, user_id FROM setter_staff WHERE gym_id = ? AND email = ? AND removed_at IS NULL')
    .bind(gymId, email)
    .first<{ id: string; role: SetterRole; user_id: string | null }>();
  let staff: Staff;
  if (ownerEmails(c.env).has(email)) staff = { userId, email, role: 'admin', staffId: row?.id ?? null };
  else if (row) staff = { userId, email, role: row.role, staffId: row.id };
  else return fail(c, 403, 'not_staff');
  if (row && row.user_id !== userId) await c.env.DB.prepare('UPDATE setter_staff SET user_id = ? WHERE id = ?').bind(userId, row.id).run();
  if (need === 'admin' && staff.role !== 'admin') return fail(c, 403, 'admin_only');
  return staff;
}

/** Parse a JSON body with a zod schema; 400 `{error:'invalid', field}` on failure. */
export async function body<T>(c: C, schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[] }[] } } }): Promise<T> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (parsed.success) return parsed.data;
  throw new HTTPException(400, { res: c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400) });
}
