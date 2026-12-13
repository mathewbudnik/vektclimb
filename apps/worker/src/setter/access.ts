// Who may use the setter app at a gym: its setter_staff rows, plus owners (OWNER_EMAILS), who act as admin everywhere.
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { isPracticeSlug, isShelvedPracticeSlug, realGymSlug, type SetterRole } from '@vekt/shared';
import { getAuth, ownerEmails } from '../auth';
import type { Env } from '../index';

export type C = Context<{ Bindings: Env }>;
export type Staff = { userId: string; email: string; role: SetterRole; staffId: string };
export type GymRef = { id: string; slug: string; name: string; timezone: string };

const fail = (c: C, status: 400 | 401 | 403 | 404 | 409, error: string): never => {
  throw new HTTPException(status, { res: c.json({ error }, status) });
};
export { fail };

/** The signed-in account's id and lower-cased email; 401 when signed out. */
export async function sessionEmail(c: C): Promise<{ userId: string; email: string; name: string }> {
  const s = await getAuth(c).api.getSession({ headers: c.req.raw.headers });
  if (!s?.user.email) return fail(c, 401, 'unauthorized');
  return { userId: s.user.id, email: s.user.email.trim().toLowerCase(), name: s.user.name?.trim() ?? '' };
}

export async function gymOf(c: C, slug: string): Promise<GymRef> {
  // A practice copy that was replaced keeps its rows but nothing opens it.
  const g = isShelvedPracticeSlug(slug) ? null : await c.env.DB.prepare('SELECT id, slug, name, timezone FROM gyms WHERE slug = ?').bind(slug).first<GymRef>();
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
 * The caller's role at the gym: 401 signed out, 403 `not_staff` when not on the team, 403 `admin_only` when `need` is
 * 'admin' and they are a setter. The staff row learns its user id on the first request that matches its email. An owner
 * with no row at the gym gets one (admin), so claims always key on a setter_staff id.
 */
export async function requireStaff(c: C, gymId: string, need?: 'admin'): Promise<Staff> {
  const { userId, email, name } = await sessionEmail(c);
  const db = c.env.DB;
  const active = (at: string) =>
    db
      .prepare('SELECT id, role, user_id, name FROM setter_staff WHERE gym_id = ? AND email = ? AND removed_at IS NULL')
      .bind(at, email)
      .first<{ id: string; role: SetterRole; user_id: string | null; name: string }>();
  const isOwner = ownerEmails(c.env).has(email);
  let row = await active(gymId);
  let role: SetterRole | null = isOwner ? 'admin' : (row?.role ?? null);
  // A practice copy has no team of its own: whoever is on the real gym's team is on it, with the same role, and
  // their row in the copy (which claims and assignments key on) is made or brought back the first time they come.
  const gym = await db.prepare('SELECT slug FROM gyms WHERE id = ?').bind(gymId).first<{ slug: string }>();
  if (gym && isPracticeSlug(gym.slug)) {
    if (isShelvedPracticeSlug(gym.slug)) return fail(c, 404, 'gym_not_found');
    const real = await db.prepare('SELECT id FROM gyms WHERE slug = ?').bind(realGymSlug(gym.slug)).first<{ id: string }>();
    const theirs = real ? await db.prepare('SELECT role, name FROM setter_staff WHERE gym_id = ? AND email = ? AND removed_at IS NULL').bind(real.id, email).first<{ role: SetterRole; name: string }>() : null;
    role = isOwner ? 'admin' : (theirs?.role ?? null);
    if (role && !isOwner && row?.role !== role) {
      await db
        .prepare(
          `INSERT INTO setter_staff (id, gym_id, email, user_id, name, role, added_at) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (gym_id, email) DO UPDATE SET removed_at = NULL, role = excluded.role`,
        )
        .bind(crypto.randomUUID(), gymId, email, userId, theirs!.name, role, Date.now())
        .run();
      row = await active(gymId);
    }
  }
  if (!role) return fail(c, 403, 'not_staff');
  const staff: Staff = { userId, email, role, staffId: row?.id ?? (await addOwnerRow(c, gymId, email, name, userId)) };
  if (row && row.user_id !== userId) await db.prepare('UPDATE setter_staff SET user_id = ? WHERE id = ?').bind(userId, row.id).run();
  if (need === 'admin' && staff.role !== 'admin') return fail(c, 403, 'admin_only');
  return staff;
}

/** Parse a JSON body with a zod schema; 400 `{error:'invalid', field}` on failure. */
export async function body<T>(c: C, schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[] }[] } } }): Promise<T> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (parsed.success) return parsed.data;
  throw new HTTPException(400, { res: c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400) });
}
