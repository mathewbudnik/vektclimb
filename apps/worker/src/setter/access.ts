// Who may use the setter app at a gym: its setter_staff rows, plus owners (OWNER_EMAILS), who act as admin everywhere.
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { SetterRole } from '@vekt/shared';
import { getAuth, ownerEmails } from '../auth';
import type { Env } from '../index';

export type C = Context<{ Bindings: Env }>;
export type Staff = { userId: string; email: string; role: SetterRole; staffId: string };
export type GymRef = { id: string; slug: string; name: string; timezone: string };

const fail = (c: C, status: 400 | 401 | 403 | 404 | 409, error: string): never => {
  throw new HTTPException(status, { res: c.json({ error }, status) });
};
export { fail };

async function signedIn(c: C): Promise<{ userId: string; email: string; name: string }> {
  const s = await getAuth(c).api.getSession({ headers: c.req.raw.headers });
  if (!s?.user.email) return fail(c, 401, 'unauthorized');
  return { userId: s.user.id, email: s.user.email.trim().toLowerCase(), name: s.user.name?.trim() ?? '' };
}

/** The signed-in account's id and lower-cased email, and whether it is deleted (waiting out its 30 days); 401 when signed out. */
export async function sessionAccount(c: C): Promise<{ userId: string; email: string; name: string; deleted: boolean }> {
  const me = await signedIn(c);
  const deleted = await c.env.DB.prepare('SELECT 1 AS x FROM players WHERE id = ? AND deleted_at IS NOT NULL').bind(me.userId).first();
  return { ...me, deleted: deleted !== null };
}

/** The signed-in account's id and lower-cased email; 401 when signed out, 403 `deleted` while the account is deleted (no staff access until it restores). */
export async function sessionEmail(c: C): Promise<{ userId: string; email: string; name: string }> {
  const { deleted, ...me } = await sessionAccount(c);
  if (deleted) return fail(c, 403, 'deleted');
  return me;
}

export async function gymOf(c: C, slug: string): Promise<GymRef> {
  const g = await c.env.DB.prepare('SELECT id, slug, name, timezone FROM gyms WHERE slug = ?').bind(slug).first<GymRef>();
  return g ?? fail(c, 404, 'gym_not_found');
}

/** An owner's own staff row at a gym; one that was removed comes back as admin. Safe when two first requests race. */
async function addOwnerRow(c: C, gymId: string, email: string, name: string, userId: string): Promise<string> {
  const db = c.env.DB;
  await db
    .prepare(
      `INSERT INTO setter_staff (id, gym_id, email, user_id, name, role, added_at) VALUES (?, ?, ?, ?, ?, 'admin', ?)
       ON CONFLICT (gym_id, email) DO UPDATE SET removed_at = NULL, role = 'admin'`,
    )
    .bind(crypto.randomUUID(), gymId, email, userId, name || email.split('@')[0]!, Date.now())
    .run();
  const row = await db.prepare('SELECT id FROM setter_staff WHERE gym_id = ? AND email = ?').bind(gymId, email).first<{ id: string }>();
  return row!.id;
}

/**
 * The caller's role at the gym: 401 signed out, 403 `deleted` while the account is deleted, 403 `not_staff` when not on the
 * team, 403 `admin_only` when `need` is 'admin' and they are a setter. The staff row learns its user id on the first request
 * that matches its email. An owner with no row at the gym gets one (admin), so claims always key on a setter_staff id.
 */
export async function requireStaff(c: C, gymId: string, need?: 'admin'): Promise<Staff> {
  const { userId, email, name } = await signedIn(c);
  // the staff row and whether the account is deleted in one statement (the board poll counts its round trips)
  const found = await c.env.DB
    .prepare(
      `SELECT s.id, s.role, s.user_id, EXISTS (SELECT 1 FROM players WHERE id = ?3 AND deleted_at IS NOT NULL) AS deleted
       FROM (SELECT 1) LEFT JOIN setter_staff s ON s.gym_id = ?1 AND s.email = ?2 AND s.removed_at IS NULL`,
    )
    .bind(gymId, email, userId)
    .first<{ id: string | null; role: SetterRole; user_id: string | null; deleted: number }>();
  if (found!.deleted) return fail(c, 403, 'deleted');
  const row = found!.id === null ? null : { id: found!.id, role: found!.role, user_id: found!.user_id };
  let staff: Staff;
  if (ownerEmails(c.env).has(email)) staff = { userId, email, role: 'admin', staffId: row?.id ?? (await addOwnerRow(c, gymId, email, name, userId)) };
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
