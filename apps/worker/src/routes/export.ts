// GET /api/me/export: everything VEKT stores about the signed-in player, as a JSON download.
// Own rows only. No other player's id or name, no email, no session tokens.
import { isGymSlug, pieceName } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { pushPrefsOf } from './push';
import { NOT_VOID } from '../voids';

export const exportRoutes = new Hono<{ Bindings: Env }>();

exportRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  const db = c.env.DB;
  const now = Date.now();
  const q = (sql: string) => db.prepare(sql).bind(player.id).all();
  // Walls read as climbers name them; the gym id was only selected to do that.
  const named = (rows: unknown[]) =>
    (rows as { wall: string; gymId: string }[]).map(({ gymId, ...r }) => ({ ...r, wall: isGymSlug(gymId) ? pieceName(gymId, r.wall) : r.wall }));

  const [me, ascents, xp, scouts, reactions, league, banners, visits, tags, ratings, tries, projects, follows, sessionPrivacy, comments, pushDevices, betaClips, weeklyGoals, climbComments, lists, listItems] = await Promise.all([
    db
      .prepare('SELECT display_name, birth_year, private_account, created_at, terms_version, terms_accepted_at FROM players WHERE id = ?')
      .bind(player.id)
      .first<{ display_name: string; birth_year: number | null; private_account: number; created_at: number; terms_version: string | null; terms_accepted_at: number | null }>(),
    q(`SELECT a.id, a.climb_id AS climbId, a.logged_at AS loggedAt, a.effective_at AS effectiveAt, a.source, a.is_flash AS isFlash,
              a.is_repeat AS isRepeat, a.tier_at_send AS tierAtSend, a.geo_status AS geoStatus, a.geo_json AS geoJson,
              a.hold_until AS holdUntil, a.counts_for_territory AS countsForTerritory, a.reason, a.note,
              c.grade_label AS gradeLabel, c.hold_color AS holdColor, w.name AS wall, w.gym_id AS gymId
       FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id
       WHERE a.user_id = ? AND ${NOT_VOID} ORDER BY a.logged_at, a.id`),
    q('SELECT id, gym_id AS gymId, xp, kind, ref_id AS refId, created_at AS createdAt FROM xp_ledger WHERE user_id = ? ORDER BY created_at, id'),
    q(`SELECT s.id, s.climb_id AS climbId, s.ascent_id AS ascentId, s.grade_offset AS gradeOffset, s.styles_json AS stylesJson, s."at" AS at,
              c.grade_label AS gradeLabel, c.hold_color AS holdColor, w.name AS wall, w.gym_id AS gymId
       FROM climb_scouts s JOIN climbs c ON c.id = s.climb_id JOIN sets st ON st.id = c.set_id JOIN walls w ON w.id = st.wall_id
       WHERE s.user_id = ? ORDER BY s."at", s.id`),
    q('SELECT id, target_type AS targetType, target_id AS targetId, kind, created_at AS createdAt FROM reactions WHERE user_id = ? ORDER BY created_at, id'),
    q('SELECT gym_id AS gymId, week_start AS weekStart, floor, group_no AS groupNo, result, final_rank AS finalRank, final_veks AS finalVeks FROM league_members WHERE user_id = ? ORDER BY week_start'),
    q(`SELECT b.id, b.set_id AS setId, b.tier, b.is_champion AS isChampion, b.created_at AS createdAt, w.name AS wall, w.gym_id AS gymId
       FROM banners b JOIN sets s ON s.id = b.set_id JOIN walls w ON w.id = s.wall_id
       WHERE b.user_id = ? ORDER BY b.created_at, b.id`),
    q('SELECT gym_id AS gym, local_day AS localDay, first_seen AS firstSeen, last_seen AS lastSeen FROM visits WHERE user_id = ? ORDER BY local_day, gym_id'),
    q('SELECT climb_id AS climbId, terrain, hold, movement, "at" AS at FROM climb_tags WHERE user_id = ? ORDER BY "at", climb_id'),
    q('SELECT climb_id AS climbId, stars, grade_vote AS gradeVote, created_at AS createdAt, updated_at AS updatedAt FROM climb_ratings WHERE user_id = ? ORDER BY updated_at, climb_id'),
    q('SELECT climb_id AS climbId, gym_id AS gymId, day, tries, updated_at AS updatedAt FROM climb_tries WHERE user_id = ? ORDER BY day, climb_id'),
    q('SELECT climb_id AS climbId, created_at AS createdAt FROM projects WHERE user_id = ? ORDER BY created_at, climb_id'),
    q('SELECT created_at AS createdAt FROM follows WHERE follower_id = ? ORDER BY created_at'),
    q('SELECT gym_slug AS gymSlug, day, private, updated_at AS updatedAt FROM session_privacy WHERE user_id = ? ORDER BY day, gym_slug'),
    q('SELECT id, owner_id AS ownerId, gym_slug AS gymSlug, day, body, created_at AS createdAt FROM session_comments WHERE author_id = ? ORDER BY created_at, id'),
    // The app's push devices: which platform and since when. Never the device token itself.
    q('SELECT platform, created_at AS createdAt FROM native_push_tokens WHERE player_id = ? ORDER BY created_at, token'),
    // Beta clips: what they are and where, never the video, its url or its id.
    // Without the bucket the table may not exist yet (main deploys before migration 0033), so it is not read.
    !c.env.BETA ? Promise.resolve({ results: [] as unknown[] }) : q(`SELECT b.climb_id AS climbId, c.grade_label AS gradeLabel, c.hold_color AS holdColor, w.name AS wall, w.gym_id AS gymId,
              b.kind, b.duration_ms AS durationMs, b.bytes, b.created_at AS createdAt
       FROM beta_clips b JOIN climbs c ON c.id = b.climb_id JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
       WHERE b.user_id = ? ORDER BY b.created_at, b.id`),
    q('SELECT week_start AS weekStart, sessions, updated_at AS updatedAt FROM weekly_goals WHERE user_id = ? ORDER BY week_start'),
    q('SELECT id, climb_id AS climbId, body, created_at AS createdAt, deleted_at AS deletedAt FROM climb_comments WHERE author_id = ? ORDER BY created_at, id'),
    q('SELECT id, name, is_public AS isPublic, created_at AS createdAt, updated_at AS updatedAt FROM lists WHERE owner_id = ? AND deleted_at IS NULL ORDER BY created_at, id'),
    q(`SELECT i.list_id AS listId, i.climb_id AS climbId, i.added_at AS addedAt FROM list_items i JOIN lists l ON l.id = i.list_id
       WHERE l.owner_id = ? AND l.deleted_at IS NULL ORDER BY i.added_at, i.climb_id`),
  ]);

  const day = new Date(now).toISOString().slice(0, 10);
  c.header('Content-Type', 'application/json; charset=utf-8');
  c.header('Content-Disposition', `attachment; filename="vekt-export-${day}.json"`);
  c.header('Cache-Control', 'private, no-store');
  return c.body(
    JSON.stringify(
      {
        exportedAt: now,
        player: {
          displayName: me?.display_name ?? player.displayName,
          birthYear: me?.birth_year ?? null,
          privateAccount: me?.private_account === 1,
          createdAt: me?.created_at ?? null,
          termsVersion: me?.terms_version ?? null,
          termsAcceptedAt: me?.terms_accepted_at ?? null,
        },
        ascents: named(ascents.results),
        xp: xp.results,
        scouts: named(scouts.results),
        reactions: reactions.results,
        league: league.results,
        banners: named(banners.results),
        visits: visits.results,
        tags: tags.results,
        ratings: ratings.results,
        tries: tries.results,
        projects: projects.results,
        follows: follows.results,
        sessionPrivacy: sessionPrivacy.results,
        comments: comments.results,
        pushDevices: pushDevices.results,
        notifications: await pushPrefsOf(db, player.id),
        betaClips: named(betaClips.results),
        weeklyGoals: weeklyGoals.results,
        climbComments: climbComments.results,
        lists: (lists.results as { id: string; name: string; isPublic: number; createdAt: number; updatedAt: number }[]).map(({ isPublic, ...l }) => ({
          ...l,
          public: isPublic === 1,
          climbs: (listItems.results as { listId: string; climbId: string; addedAt: number }[])
            .filter((i) => i.listId === l.id)
            .map(({ climbId, addedAt }) => ({ climbId, addedAt })),
        })),
      },
      null,
      2,
    ),
  );
});
