// GET /api/gyms/:slug/spray-leaderboard?period=month|all: sends per climber on a gym's spray walls, signed in only.
// Only problems this viewer could see count (`problemVisibleSql`). Left out: private accounts (your own row still shows, and their
// crew and people who followed them before still see them), characters, deleted accounts, blocks either way, and another climber's
// private session days (as the problem's activity list does). `month` is the gym-local calendar month, by log day. Game-free: not
// the league.
import { SPRAY_LEADERBOARD_PERIODS, SPRAY_LEADERBOARD_TOP, GymSlugSchema, SprayLeaderboardSchema } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { accountOpenSql } from '../feed/audience';
import type { Env } from '../index';
import { HIDDEN_NAME, playersSeenBy } from '../names';
import { staffAt } from '../routes/gymPage';
import { localDay } from '../visits';
import { SPRAY_SEND_LIVE } from './history';
import { problemVisibleSql } from './problems';
import { NO_STORE, fail } from './routes';

/**
 * ?1 gym, ?2 viewer, ?3 viewer is staff there, ?4 and ?5 the first and last log day, ?6 gym slug. It walks the gym's walls, their
 * problems, then each problem's live sends (CROSS JOIN keeps that order), so every step is an index seek. The name in the ORDER BY
 * is what `playersSeenBy` will show, so a hidden name doesn't sort by the real one.
 */
const BOARD = `WITH sent AS (
    SELECT s.user_id AS id, count(DISTINCT s.problem_id) AS sends, max(k.grade) AS hardest
    FROM spray_walls w CROSS JOIN spray_problems k ON k.wall_id = w.id CROSS JOIN spray_wall_photos p ON p.id = k.photo_id
      CROSS JOIN spray_logs s ON s.problem_id = k.id
    WHERE w.gym_id = ?1 AND w.status != 'draft' AND ${SPRAY_SEND_LIVE} AND s.day >= ?4 AND s.day <= ?5 AND ${problemVisibleSql('?2', '?3')}
      AND (s.user_id = ?2 OR NOT EXISTS (SELECT 1 FROM session_privacy sp WHERE sp.user_id = s.user_id AND sp.gym_slug = ?6 AND sp.day = s.day AND sp.private = 1))
    GROUP BY s.user_id
  ), ranked AS (
    SELECT t.id, t.sends, t.hardest, row_number() OVER (ORDER BY t.sends DESC, ifnull(t.hardest, -1) DESC,
      CASE WHEN t.id = ?2 OR (NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'player' AND h.target_id = t.id AND h.resolved_at IS NULL)
        AND (pl.show_name = 1 OR t.id IN (SELECT m.user_id FROM crew_members m JOIN crew_members mine ON mine.crew_id = m.crew_id WHERE mine.user_id = ?2)))
        THEN lower(pl.display_name) ELSE '${HIDDEN_NAME.toLowerCase()}' END, t.id) AS rank
    FROM sent t CROSS JOIN players pl ON pl.id = t.id
    WHERE pl.deleted_at IS NULL AND pl.is_character = 0
      AND (t.id = ?2 OR (${accountOpenSql('pl', '?2')} AND t.id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?2 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?2)))
  )
  SELECT id, sends, hardest, rank FROM ranked WHERE rank <= ${SPRAY_LEADERBOARD_TOP} OR id = ?2 ORDER BY rank`;

export const sprayLeaderboardRoutes = new Hono<{ Bindings: Env }>();

sprayLeaderboardRoutes.get('/:slug/spray-leaderboard', async (c) => {
  // Headers first: the 401 and 403 that requirePlayer throws are built from them.
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
  const player = await requirePlayer(c);
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return fail('bad_slug', 400);
  const period = SPRAY_LEADERBOARD_PERIODS.find((p) => p === (c.req.query('period') ?? 'month'));
  if (!period) return fail('invalid', 400, { reason: 'period' });
  const db = c.env.DB;
  const gym = await db.prepare('SELECT id, timezone FROM gyms WHERE slug = ?').bind(slug.data).first<{ id: string; timezone: string }>();
  if (!gym) return fail('gym_not_found', 404);
  const staff = (await staffAt(c, gym.id)) !== null;
  const month = localDay(Date.now(), gym.timezone).slice(0, 7);
  const [from, to] = period === 'month' ? [`${month}-01`, `${month}-31`] : ['', '9999-99-99'];
  const { results } = await db
    .prepare(BOARD)
    .bind(gym.id, player.id, staff ? 1 : 0, from, to, slug.data)
    .all<{ id: string; sends: number; hardest: number | null; rank: number }>();
  const shown = results.length > 0 ? await playersSeenBy(db, player.id, results.map((r) => r.id)) : new Map();
  return c.json(
    SprayLeaderboardSchema.parse({
      rows: results.map((r) => {
        const you = r.id === player.id;
        const name = you ? player.displayName : (shown.get(r.id)?.name ?? HIDDEN_NAME);
        return { rank: r.rank, userId: name === HIDDEN_NAME && !you ? null : r.id, name, ink: shown.get(r.id)?.ink ?? null, sends: r.sends, hardest: r.hardest, you };
      }),
    }),
  );
});
