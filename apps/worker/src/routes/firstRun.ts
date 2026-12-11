// K22: the first-run list and the player's own body size.
//   GET  /api/me/checklist          what is done, and whether to show the list
//   POST /api/me/checklist/hide     hide it, on every device
//   POST /api/me/checklist/invited  the invite link was shared or copied
//   PUT  /api/me/body               height and reach in whole centimetres; null clears
import { BodySizeSchema, type Checklist } from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { SPRAY_ANY_LOG } from '../spray/history';
import { NOT_VOID } from '../voids';

export const firstRunRoutes = new Hono<{ Bindings: Env }>();

const CHECKLIST_DAYS = 30;
const DAY_MS = 86_400_000;

/** Every answer is about one player: never cached, never shared. */
const noStore = (c: Context) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');
};

type Read = { created_at: number; checklist_hidden_at: number | null; invited_at: number | null; notifications: number; follow: number; climb: number };

firstRunRoutes.get('/checklist', async (c) => {
  const u = await requirePlayer(c);
  const db = c.env.DB;
  const now = Date.now();
  // Three steps are read from what already exists; only the invite is stored.
  const r = await db
    .prepare(
      `SELECT p.created_at, p.checklist_hidden_at, p.invited_at,
        (EXISTS (SELECT 1 FROM push_subscriptions WHERE user_id = ?1)
          OR EXISTS (SELECT 1 FROM native_push_tokens WHERE player_id = ?1)) AS notifications,
        EXISTS (SELECT 1 FROM follows f JOIN players q ON q.id = f.followee_id
                WHERE f.follower_id = ?1 AND q.deleted_at IS NULL AND q.is_character = 0
                  AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ?1 AND b.blocked_id = q.id) OR (b.blocker_id = q.id AND b.blocked_id = ?1))) AS follow,
        (EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = ?1 AND ${NOT_VOID}) OR ${SPRAY_ANY_LOG}) AS climb
       FROM players p WHERE p.id = ?1`,
    )
    .bind(u.id)
    .first<Read>();
  const done = { notifications: r?.notifications === 1, follow: r?.follow === 1, climb: r?.climb === 1, invite: r?.invited_at != null };
  let show = r != null && r.checklist_hidden_at == null && r.created_at > now - CHECKLIST_DAYS * DAY_MS;
  // The one read that latches (its UPDATE changes a row) still shows the list with four ticks; a racing read that lost does not.
  if (show && done.notifications && done.follow && done.climb && done.invite) {
    const latched = await db.prepare('UPDATE players SET checklist_hidden_at = ?1 WHERE id = ?2 AND checklist_hidden_at IS NULL').bind(now, u.id).run();
    if (latched.meta.changes === 0) show = false;
  }
  noStore(c);
  return c.json({ show, done } satisfies Checklist);
});

firstRunRoutes.post('/checklist/hide', async (c) => {
  const u = await requirePlayer(c);
  await c.env.DB.prepare('UPDATE players SET checklist_hidden_at = COALESCE(checklist_hidden_at, ?1) WHERE id = ?2').bind(Date.now(), u.id).run();
  noStore(c);
  return c.json({ ok: true });
});

firstRunRoutes.post('/checklist/invited', async (c) => {
  const u = await requirePlayer(c);
  await c.env.DB.prepare('UPDATE players SET invited_at = COALESCE(invited_at, ?1) WHERE id = ?2').bind(Date.now(), u.id).run();
  noStore(c);
  return c.json({ ok: true });
});

// No refuseIfSuspended: suspension only stops naming, and body size is private.
firstRunRoutes.put('/body', async (c) => {
  const u = await requirePlayer(c);
  const parsed = BodySizeSchema.safeParse(await c.req.json().catch(() => null));
  noStore(c);
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? 'body');
    return c.json({ error: 'invalid', field }, 400);
  }
  const { heightCm, reachCm } = parsed.data;
  await c.env.DB.prepare('UPDATE players SET height_cm = ?1, reach_cm = ?2 WHERE id = ?3').bind(heightCm, reachCm, u.id).run();
  return c.json({ heightCm, reachCm });
});
