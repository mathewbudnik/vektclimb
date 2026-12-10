// DELETE and PATCH /api/me/ascents/:id (K6): a climber deletes one of their sends (a void row; the ascents row stays,
// so a replayed log is still a no-op and nothing the game already took is rewound) or changes its day or note.
// Online only. Another player's id, an unknown id and (for PATCH) a deleted send all answer 404 no_send.
import { EditAscentSchema, sessionId } from '@vekt/shared';
import { Hono } from 'hono';
import { refuseIfSuspended, requirePlayer } from '../auth';
import type { Env } from '../index';
import { DELETES_PER_HOUR, dayEditable } from '../voids';
import { backdatedAt, localDay } from '../visits';

const HOUR_MS = 3_600_000;

type SendRow = {
  id: string;
  client_id: string;
  counts_for_territory: number;
  hold_until: number | null;
  effective_at: number;
  note: string | null;
  gym_slug: string;
  timezone: string;
  set_started_at: number;
  ended_at: number | null;
  removed_at: number | null;
  voided: string | null;
};

export const ascentRoutes = new Hono<{ Bindings: Env }>();

const load = (db: D1Database, id: string, userId: string) =>
  db
    .prepare(
      `SELECT a.id, a.client_id, a.counts_for_territory, a.hold_until, a.effective_at, a.note, g.slug AS gym_slug, g.timezone,
              s.started_at AS set_started_at, s.ended_at, c.removed_at, v.ascent_id AS voided
       FROM ascents a JOIN gyms g ON g.id = a.gym_id JOIN climbs c ON c.id = a.climb_id JOIN sets s ON s.id = c.set_id
       LEFT JOIN ascent_voids v ON v.ascent_id = a.id
       WHERE a.id = ? AND a.user_id = ?`,
    )
    .bind(id, userId)
    .first<SendRow>();

ascentRoutes.delete('/ascents/:id', async (c) => {
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  c.header('Cache-Control', 'no-store');
  const db = c.env.DB;
  const send = await load(db, c.req.param('id'), player.id);
  if (!send) return c.json({ error: 'no_send' }, 404);
  if (send.voided) return c.json({ ok: true });

  const now = Date.now();
  const recent = await db
    .prepare('SELECT count(*) AS n FROM ascent_voids WHERE user_id = ? AND voided_at > ?')
    .bind(player.id, now - HOUR_MS)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= DELETES_PER_HOUR) return c.json({ error: 'rate_limited' }, 429);

  await db.batch([
    db
      .prepare('INSERT OR IGNORE INTO ascent_voids (ascent_id, user_id, client_id, voided_at) VALUES (?, ?, ?, ?)')
      .bind(send.id, player.id, send.client_id, now),
    db.prepare('UPDATE ascents SET note = NULL, geo_json = NULL WHERE id = ? AND user_id = ?').bind(send.id, player.id),
  ]);
  return c.json({ ok: true });
});

ascentRoutes.patch('/ascents/:id', async (c) => {
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  const parsed = EditAscentSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400);
  c.header('Cache-Control', 'no-store');
  const { day, note } = parsed.data;
  const db = c.env.DB;
  const send = await load(db, c.req.param('id'), player.id);
  if (!send || send.voided) return c.json({ error: 'no_send' }, 404);

  let effectiveAt = send.effective_at;
  if (day !== undefined) {
    // A send that took territory (or holds) feeds the rebuild and the fresh-set bar: its day stays put.
    if (!dayEditable(send)) return c.json({ error: 'day_locked' }, 409);
    const now = Date.now();
    const today = localDay(now, send.timezone);
    const climb = { set_started_at: send.set_started_at, ended_at: send.ended_at, removed_at: send.removed_at };
    const lastMs = Math.min(send.ended_at ?? Infinity, send.removed_at ?? Infinity) - 1;
    const moved = day === today ? Math.min(now, lastMs) : backdatedAt(day, send.timezone, climb, today);
    if (moved === null || day > today || localDay(moved, send.timezone) !== day) return c.json({ error: 'bad_day' }, 400);
    if (localDay(send.effective_at, send.timezone) !== day) effectiveAt = moved;
  }

  const updated = await db
    .prepare('UPDATE ascents SET effective_at = ?, note = ? WHERE id = ? AND user_id = ? AND NOT EXISTS (SELECT 1 FROM ascent_voids v WHERE v.ascent_id = ascents.id)')
    .bind(effectiveAt, note === undefined ? send.note : note || null, send.id, player.id)
    .run();
  if (updated.meta.changes === 0) return c.json({ error: 'no_send' }, 404);
  return c.json({ ok: true, sessionId: sessionId(player.id, send.gym_slug as Parameters<typeof sessionId>[1], localDay(effectiveAt, send.timezone)) });
});
