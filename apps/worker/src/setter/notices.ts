// The setter inbox and setter push (round 3, track B): list and mark notices, and the devices and kinds a setter gets
// pushes for. Push is keyed by account, since setters have no player; the climber push tables are not touched.
import { Hono } from 'hono';
import { MarkReadSchema, SetterNativeTokenSchema, SetterPushOffSchema, SetterPushPrefsSchema, SetterPushSubscribeSchema, type NoticeKind, type SetterNotice } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, gymOf, requireStaff, sessionEmail, type C } from './access';
import { ownerEmails } from '../auth';

export const noticeRoutes = new Hono<{ Bindings: Env }>();

const LIST_LIMIT = 50;

type NoticeRow = { id: string; kind: NoticeKind; text: string; link: string; created_at: number; read_at: number | null };

export const unreadOf = async (db: D1Database, staffId: string): Promise<number> =>
  (await db.prepare('SELECT count(*) AS n FROM setter_notices WHERE staff_id = ? AND read_at IS NULL').bind(staffId).first<{ n: number }>())?.n ?? 0;

noticeRoutes.get('/gyms/:slug/notices', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  const { results } = await c.env.DB
    .prepare('SELECT id, kind, text, link, created_at, read_at FROM setter_notices WHERE staff_id = ? ORDER BY created_at DESC, id LIMIT ?')
    .bind(me.staffId, LIST_LIMIT)
    .all<NoticeRow>();
  const notices: SetterNotice[] = results.map((r) => ({ id: r.id, kind: r.kind, text: r.text, link: r.link, createdAt: r.created_at, read: r.read_at != null }));
  return c.json({ notices, unread: await unreadOf(c.env.DB, me.staffId) });
});

noticeRoutes.get('/gyms/:slug/notices/unread', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  return c.json({ unread: await unreadOf(c.env.DB, me.staffId) });
});

noticeRoutes.post('/gyms/:slug/notices/read', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  const { ids } = await body(c, MarkReadSchema);
  const at = Date.now();
  if (ids) await c.env.DB.prepare('UPDATE setter_notices SET read_at = ? WHERE staff_id = ? AND read_at IS NULL AND id IN (SELECT value FROM json_each(?))').bind(at, me.staffId, JSON.stringify(ids)).run();
  else await c.env.DB.prepare('UPDATE setter_notices SET read_at = ? WHERE staff_id = ? AND read_at IS NULL').bind(at, me.staffId).run();
  return c.json({ unread: await unreadOf(c.env.DB, me.staffId) });
});

/** The signed-in account, if it is on some gym's setter team (or an owner): 403 otherwise. */
async function setterAccount(c: C): Promise<string> {
  const { userId, email } = await sessionEmail(c);
  if (ownerEmails(c.env).has(email)) return userId;
  const row = await c.env.DB.prepare('SELECT 1 AS ok FROM setter_staff WHERE email = ? AND removed_at IS NULL').bind(email).first();
  if (!row) return fail(c, 403, 'not_staff');
  // pushes find a setter by the account on their staff rows: a row not yet used from this account learns it here
  await c.env.DB.prepare('UPDATE setter_staff SET user_id = ? WHERE email = ? AND (user_id IS NULL OR user_id != ?)').bind(userId, email, userId).run();
  return userId;
}

const offOf = async (db: D1Database, userId: string): Promise<NoticeKind[]> =>
  JSON.parse((await db.prepare('SELECT off_json FROM setter_push_prefs WHERE user_id = ?').bind(userId).first<{ off_json: string }>())?.off_json ?? '[]') as NoticeKind[];

async function settingsOf(c: C, userId: string) {
  const devices = (await c.env.DB.prepare('SELECT count(*) AS n FROM setter_push_subs WHERE user_id = ?').bind(userId).first<{ n: number }>())?.n ?? 0;
  return { off: await offOf(c.env.DB, userId), devices, webKey: c.env.VAPID_PUBLIC_KEY ?? null };
}

noticeRoutes.get('/push/settings', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  return c.json(await settingsOf(c, await setterAccount(c)));
});

noticeRoutes.put('/push/settings', async (c) => {
  const userId = await setterAccount(c);
  const { off } = await body(c, SetterPushPrefsSchema);
  await c.env.DB
    .prepare('INSERT INTO setter_push_prefs (user_id, off_json) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET off_json = excluded.off_json')
    .bind(userId, JSON.stringify([...new Set(off)]))
    .run();
  return c.json(await settingsOf(c, userId));
});

/** Saves this browser's subscription for the signed-in setter; a subscription another account held moves to this one. */
noticeRoutes.post('/push/subscribe', async (c) => {
  const userId = await setterAccount(c);
  const { endpoint, keys } = await body(c, SetterPushSubscribeSchema);
  if (!/^https:\/\//.test(endpoint)) return fail(c, 400, 'invalid');
  await c.env.DB
    .prepare(
      `INSERT INTO setter_push_subs (id, user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
    )
    .bind(crypto.randomUUID(), userId, endpoint, keys.p256dh, keys.auth, Date.now())
    .run();
  return c.json(await settingsOf(c, userId));
});

/** The iOS app's APNs token for the signed-in setter. */
noticeRoutes.post('/push/native', async (c) => {
  const userId = await setterAccount(c);
  const { token } = await body(c, SetterNativeTokenSchema);
  await c.env.DB
    .prepare('INSERT INTO setter_push_subs (id, user_id, apns_token, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (apns_token) DO UPDATE SET user_id = excluded.user_id')
    .bind(crypto.randomUUID(), userId, token.toLowerCase(), Date.now())
    .run();
  return c.json(await settingsOf(c, userId));
});

noticeRoutes.post('/push/unsubscribe', async (c) => {
  const userId = await setterAccount(c);
  const { endpoint, token } = await body(c, SetterPushOffSchema);
  if (endpoint) await c.env.DB.prepare('DELETE FROM setter_push_subs WHERE user_id = ? AND endpoint = ?').bind(userId, endpoint).run();
  if (token) await c.env.DB.prepare('DELETE FROM setter_push_subs WHERE user_id = ? AND apns_token = ?').bind(userId, token.toLowerCase()).run();
  return c.json(await settingsOf(c, userId));
});
