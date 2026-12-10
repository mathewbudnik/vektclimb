// /api/sessions/:gym/:day/privacy and /api/me/session-privacy: keep one session day out of the feed.
import { Hono } from 'hono';
import { PrivacyBodySchema, isGymSlug, sessionId } from '@vekt/shared';
import { requirePlayer } from '../auth';
import { privateSessions } from '../feed/audience';
import type { Env } from '../index';
import { localDay } from '../sessionGroups';
import { hasSpraySendOn } from '../spray/history';
import { NOT_VOID } from '../voids';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
const isRealDay = (day: string) => {
  if (!DAY_RE.test(day)) return false;
  const ms = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === day;
};

export const sessionPrivacyRoutes = new Hono<{ Bindings: Env }>();

sessionPrivacyRoutes.put('/:gym/:day/privacy', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'no-store');
  const gymSlug = c.req.param('gym');
  const day = c.req.param('day');
  const parsed = PrivacyBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: 'private' }, 400);
  if (!isGymSlug(gymSlug)) return c.json({ error: 'invalid', field: 'gym' }, 400);
  if (!isRealDay(day)) return c.json({ error: 'invalid', field: 'day' }, 400);
  const db = c.env.DB;
  const gym = await db.prepare('SELECT id, timezone FROM gyms WHERE slug = ?').bind(gymSlug).first<{ id: string; timezone: string }>();
  if (!gym) return c.json({ error: 'invalid', field: 'gym' }, 400);
  // The local day spans at most 25 hours, so a ±1-day window around UTC midnight always holds it.
  const mid = Date.parse(`${day}T00:00:00Z`);
  const { results } = await db
    .prepare(`SELECT effective_at FROM ascents a WHERE a.user_id = ? AND a.gym_id = ? AND ${NOT_VOID} AND a.effective_at >= ? AND effective_at < ?`)
    .bind(player.id, gym.id, mid - DAY_MS, mid + 2 * DAY_MS)
    .all<{ effective_at: number }>();
  const dayOf = localDay(gym.timezone);
  // S5: a day with only a spray send is a session too.
  if (!results.some((r) => dayOf(r.effective_at) === day) && !(await hasSpraySendOn(db, player.id, gym.id, day))) return c.json({ error: 'not_found' }, 404);
  await db
    .prepare(
      `INSERT INTO session_privacy (user_id, gym_slug, day, private, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, gym_slug, day) DO UPDATE SET private = excluded.private, updated_at = excluded.updated_at`,
    )
    .bind(player.id, gymSlug, day, parsed.data.private ? 1 : 0, Date.now())
    .run();
  return c.json({ ok: true });
});

export const sessionPrivacyListRoutes = new Hono<{ Bindings: Env }>();

sessionPrivacyListRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  return c.json({ private: [...(await privateSessions(c.env.DB, [player.id], '0000-00-00'))].sort() });
});
