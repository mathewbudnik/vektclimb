// Tries and projects. POST /api/climbs/:id/tries counts a try, PUT /api/climbs/:id/project marks a project,
// GET /api/me/climbs shows a gym's per-climb state and GET /api/me/projects lists projects open and sent.
import { DEFAULT_GYM, ProjectBodySchema, TriesBodySchema, holdName, isGymSlug, pieceName, type MyClimbs, type ProjectRow, type Projects, type TriesResponse } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { sentOnTry, triesBefore } from '../projects';
import { localDay } from '../visits';
import { NOT_VOID } from '../voids';

export const climbProjectRoutes = new Hono<{ Bindings: Env }>();

climbProjectRoutes.post('/:id/tries', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const player = await requirePlayer(c);
  const parsed = TriesBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400);
  const db = c.env.DB;

  const climbId = c.req.param('id');
  const live = await db
    .prepare(
      `SELECT g.id AS gym_id, g.timezone AS tz, s.started_at
       FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
       WHERE c.id = ? AND s.status != 'archived' AND c.removed_at IS NULL`,
    )
    .bind(climbId)
    .first<{ gym_id: string; tz: string; started_at: number }>();
  if (!live) return c.json({ error: 'climb_not_found' }, 404);
  const sent = await db.prepare(`SELECT 1 AS x FROM ascents a WHERE a.user_id = ? AND a.climb_id = ? AND ${NOT_VOID} LIMIT 1`).bind(player.id, climbId).first();
  if (sent) return c.json({ error: 'sent' }, 409);

  const now = Date.now();
  // A tap whose id was already counted (its answer was lost and the queue sent it again) changes nothing.
  const clientId = parsed.data.clientId ?? null;
  const fresh = 'NOT EXISTS (SELECT 1 FROM try_requests WHERE user_id = ?1 AND client_id = ?6)';
  const write =
    parsed.data.delta === 1
      ? db
          .prepare(
            `INSERT INTO climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) SELECT ?1, ?2, ?3, ?4, 1, ?5 WHERE ${fresh}
             ON CONFLICT (user_id, climb_id, day) DO UPDATE SET tries = tries + 1, updated_at = ?5`,
          )
          // On the day it was tapped (a replay from the offline queue), never later than now nor before the set started.
          .bind(player.id, climbId, live.gym_id, localDay(Math.max(Math.min(parsed.data.at ?? now, now), live.started_at), live.tz), now, clientId)
      : // Take one off the newest day that still has tries: today first, else the latest day.
        db
          .prepare(
            `UPDATE climb_tries SET tries = tries - 1, updated_at = ?5
             WHERE user_id = ?1 AND climb_id = ?2 AND day = (SELECT max(day) FROM climb_tries WHERE user_id = ?1 AND climb_id = ?2 AND tries > 0) AND ${fresh}`,
          )
          .bind(player.id, climbId, null, null, now, clientId);
  await db.batch(
    clientId === null
      ? [write]
      : [write, db.prepare('INSERT INTO try_requests (user_id, client_id, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(player.id, clientId, now)],
  );
  return c.json({ tries: await triesBefore(db, player.id, climbId) } satisfies TriesResponse);
});

climbProjectRoutes.put('/:id/project', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const player = await requirePlayer(c);
  const parsed = ProjectBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400);
  const db = c.env.DB;

  const climbId = c.req.param('id');
  const climb = await db.prepare('SELECT id FROM climbs WHERE id = ?').bind(climbId).first();
  if (!climb) return c.json({ error: 'climb_not_found' }, 404);
  if (parsed.data.on) {
    await db.prepare('INSERT OR IGNORE INTO projects (user_id, climb_id, created_at) VALUES (?, ?, ?)').bind(player.id, climbId, Date.now()).run();
  } else {
    await db.prepare('DELETE FROM projects WHERE user_id = ? AND climb_id = ?').bind(player.id, climbId).run();
  }
  return c.json({ ok: true });
});

export const meProjectRoutes = new Hono<{ Bindings: Env }>();

meProjectRoutes.get('/climbs', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const player = await requirePlayer(c);
  const slug = c.req.query('gym') ?? DEFAULT_GYM;
  if (!isGymSlug(slug)) return c.json({ error: 'gym_not_found' }, 404);
  const db = c.env.DB;

  const live = `FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
     WHERE g.slug = ?2 AND s.status != 'archived' AND c.removed_at IS NULL`;
  const unsent = `NOT EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = ?1 AND a.climb_id = c.id AND ${NOT_VOID})`;
  const [tried, projects] = await Promise.all([
    db
      .prepare(`SELECT c.id, (SELECT COALESCE(SUM(t.tries), 0) FROM climb_tries t WHERE t.user_id = ?1 AND t.climb_id = c.id) AS tries ${live} AND ${unsent}`)
      .bind(player.id, slug)
      .all<{ id: string; tries: number }>(),
    db
      .prepare(`SELECT c.id, ${unsent} AS unsent ${live} AND EXISTS (SELECT 1 FROM projects p WHERE p.user_id = ?1 AND p.climb_id = c.id)`)
      .bind(player.id, slug)
      .all<{ id: string; unsent: number }>(),
  ]);

  const climbs: MyClimbs['climbs'] = {};
  for (const r of tried.results) if (r.tries > 0) climbs[r.id] = { tries: r.tries, project: false };
  for (const r of projects.results) {
    const tries = r.unsent ? (climbs[r.id]?.tries ?? 0) : 0;
    climbs[r.id] = { tries, project: true };
  }
  return c.json({ climbs } satisfies MyClimbs);
});

type ProjectDbRow = {
  climb_id: string; created_at: number; slug: string; wall_id: string; wall: string; grade: string | null; color: string;
  set_started_at: number | null; tries: number; sent_at: number | null; tries_before: number | null; flash: number | null;
};

meProjectRoutes.get('/projects', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const player = await requirePlayer(c);
  const { results } = await c.env.DB
    .prepare(
      `SELECT p.climb_id, p.created_at, g.slug, w.id AS wall_id, w.name AS wall, c.grade_label AS grade, c.hold_color AS color,
              s.started_at AS set_started_at,
              (SELECT COALESCE(SUM(t.tries), 0) FROM climb_tries t WHERE t.user_id = p.user_id AND t.climb_id = p.climb_id) AS tries,
              a.effective_at AS sent_at, a.tries_before, a.is_flash AS flash
       FROM projects p
       JOIN climbs c ON c.id = p.climb_id JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
       LEFT JOIN ascents a ON a.id = (SELECT a2.id FROM ascents a2 WHERE a2.user_id = p.user_id AND a2.climb_id = p.climb_id AND NOT EXISTS (SELECT 1 FROM ascent_voids v2 WHERE v2.ascent_id = a2.id) ORDER BY a2.effective_at, a2.id LIMIT 1)
       WHERE p.user_id = ? AND s.status != 'archived' AND c.removed_at IS NULL`,
    )
    .bind(player.id)
    .all<ProjectDbRow>();

  const open: ProjectRow[] = [];
  const sent: ProjectRow[] = [];
  for (const r of results) {
    if (!isGymSlug(r.slug)) continue; // a gym this build doesn't know would fail the response schema
    const isSent = r.sent_at !== null;
    const row = {
      climbId: r.climb_id, gym: r.slug, wallId: r.wall_id, wall: pieceName(r.slug, r.wall), grade: r.grade ?? '',
      hold: holdName(r.color), holdColor: r.color, setStartedAt: r.set_started_at, tries: r.tries,
      sentOnTry: isSent ? sentOnTry(r.tries_before, r.flash === 1) : null,
      sentAt: r.sent_at, createdAt: r.created_at,
    } satisfies ProjectRow;
    (isSent ? sent : open).push(row);
  }
  open.sort((a, b) => b.createdAt - a.createdAt);
  sent.sort((a, b) => (b.sentAt ?? 0) - (a.sentAt ?? 0));
  return c.json({ open, sent, tries: [...open, ...sent].reduce((n, r) => n + r.tries, 0) } satisfies Projects);
});
