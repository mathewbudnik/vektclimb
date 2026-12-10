// The player's inbox items, derived at read time from tables that already exist (lost walls, new sets,
// finished league weeks, crewmates' counting sends). Shared by GET /api/me/inbox and the push sweep,
// so a push always reads exactly like its inbox row.
// Lost walls, new sets, crew sends and bounty payouts span every gym; league weeks follow `leagueGyms`;
// "bounties are up" is the home gym only.
import { DEFAULT_GYM, SCOUT_CAP, TierSchema, divisionMeta, gymInfo, holdName, isGymSlug, pieceName, theIfNamed, type InboxItem } from '@vekt/shared';
import { weekOf, type Tier } from '@vekt/engine';
import { gameOn } from '../game';
import { namesSeenBy } from '../names';
import { unitNames } from '../routes/crew';
import { NOT_VOID, REPEAT_LIVE } from '../voids';

const DAY_MS = 86_400_000;
/**
 * Bounty items surface at 08:00 gym time (week start, or week close, plus 8 hours), never in the night,
 * so the push sweep doesn't swallow them during quiet hours.
 */
const MORNING_MS = 8 * 3_600_000;

/** An inbox item plus what the push sweep needs: its gym, the lost unit (wall_taken only) and whether someone took it. */
export type SourcedItem = InboxItem & { gymSlug: string; wallId: string | null; hasTaker: boolean; tier?: Tier };

export type InboxOptions = {
  since: number;
  now: number;
  /** Titles name any gym other than this one. */
  selectedGym: string;
  /** 'selected': league weeks at `selectedGym` only (the route); 'all': every gym (the push sweep). */
  leagueGyms: 'selected' | 'all';
  limit: number;
  /** Every gym's wall and region names by id. The sweep loads this once for all players; the route leaves it out. */
  unitNames?: Map<string, string>;
  /** Gyms with the game off get no "bounties are up" item. */
  env?: { GAME_OFF_GYMS?: string };
};

const ordinal = (n: number) => {
  const r = n % 100;
  if (r >= 11 && r <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
};

export type LostRow = { id: string; unit: string; tier: string; at: number; prev_user_id: string | null; slug: string };
type SetRow = { id: string; wall: string; at: number; open: number; slug: string };
type LeagueRow = { week_start: number; floor: number; result: 'up' | 'stay' | 'down'; final_rank: number | null; slug: string; tz: string };
type SendRow = { id: string; who_id: string; label: string; color: string; at: number; flash: number; wall: string; slug: string };
type PaidRow = { week_start: number; slug: string; xp: number; n: number; wall_id: string; at: number };
type UpRow = { week_start: number; slug: string; n: number };

/** The pieces this player lost, newest first. `takerOnly`: only losses someone took (the feed's raids). */
export async function lostRows(db: D1Database, playerId: string, since: number, limit: number, takerOnly = false): Promise<{ results: LostRow[] }> {
  return db
    .prepare(
      `SELECT e.id, e.unit, e.tier, e.at, e.prev_user_id, g.slug AS slug
       FROM layer_events e JOIN gyms g ON g.id = e.gym_id
       WHERE e.user_id = ? AND e.type = 'lost' AND e.at > ? ${takerOnly ? 'AND e.prev_user_id IS NOT NULL' : ''} ORDER BY e.at DESC LIMIT ?`,
    )
    .bind(playerId, since, limit)
    .all<LostRow>();
}

/** " at Memorial City" for a gym other than the selected one; nothing for the selected gym. */
const atGym = (slug: string, selected: string) => (slug === selected || !isGymSlug(slug) ? '' : ` at ${gymInfo(slug).name}`);

/** Every gym's wall and region names by id. */
export async function allUnitNames(db: D1Database): Promise<Map<string, string>> {
  const { results: gymRows } = await db.prepare('SELECT id FROM gyms').all<{ id: string }>();
  const maps = await Promise.all(gymRows.map((g) => unitNames(db, g.id)));
  return new Map(maps.flatMap((m) => [...m]));
}

/** Newest first, at most `limit`. */
export async function inboxItems(db: D1Database, playerId: string, opts: InboxOptions): Promise<SourcedItem[]> {
  const { since, now, selectedGym, leagueGyms, limit } = opts;

  const [lost, sets, league, sends, paid, up, units] = await Promise.all([
    lostRows(db, playerId, since, limit),
    db
      .prepare(
        `SELECT s.id, w.name AS wall, s.started_at AS at, g.slug AS slug,
           (SELECT count(*) FROM climbs c
            WHERE c.set_id = s.id AND c.removed_at IS NULL AND c.scout_locked_at IS NULL
              AND (SELECT count(*) FROM climb_scouts cs WHERE cs.climb_id = c.id) < ?
              AND NOT EXISTS (SELECT 1 FROM climb_scouts mine WHERE mine.climb_id = c.id AND mine.user_id = ?)) AS open
         FROM sets s JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
         WHERE w.gym_id IN (SELECT gym_id FROM ascents WHERE user_id = ? UNION SELECT id FROM gyms WHERE slug = COALESCE((SELECT home_gym_id FROM players WHERE id = ?), ?)) AND s.ended_at IS NULL AND s.started_at > ? AND s.started_at <= ? ORDER BY s.started_at DESC LIMIT ?`,
      )
      .bind(SCOUT_CAP, playerId, playerId, playerId, DEFAULT_GYM, since, now, limit)
      .all<SetRow>(),
    // A week row closes 7 days after it starts; only rows closed inside the window count.
    db
      .prepare(
        `SELECT lm.week_start, lm.floor, lm.result, lm.final_rank, g.slug AS slug, g.timezone AS tz
         FROM league_members lm JOIN gyms g ON g.id = lm.gym_id
         WHERE (?1 = 'all' OR g.slug = ?2) AND lm.user_id = ?3 AND lm.result IS NOT NULL AND lm.week_start + ?4 > ?5
         ORDER BY lm.week_start DESC LIMIT ?6`,
      )
      .bind(leagueGyms, selectedGym, playerId, 7 * DAY_MS, since, limit)
      .all<LeagueRow>(),
    db
      .prepare(
        `SELECT a.id, m.user_id AS who_id, c.grade_label AS label, c.hold_color AS color, a.logged_at AS at,
                a.is_flash AS flash, w.name AS wall, g.slug AS slug
         FROM crew_members mine
         JOIN crew_members m ON m.crew_id = mine.crew_id AND m.user_id != mine.user_id
         JOIN players p ON p.id = m.user_id
         JOIN ascents a ON a.user_id = m.user_id
         JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id JOIN gyms g ON g.id = a.gym_id
         WHERE mine.user_id = ?1 AND (a.is_repeat = 0 OR ${REPEAT_LIVE}) AND (a.counts_for_territory = 1 OR a.reason = 'game_off') AND ${NOT_VOID}
           AND (a.hold_until IS NULL OR a.hold_until <= ?2) AND a.logged_at > ?3 AND a.logged_at <= ?2
           -- A crewmate either one blocked stays in the crew, but their sends leave this inbox.
           AND m.user_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?1 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?1)
         ORDER BY a.logged_at DESC LIMIT ?4`,
      )
      .bind(playerId, now, since, limit)
      .all<SendRow>(),
    // Hold bounties paid at a week's close (ledger id bounty:<bounty>:<player>), one row per gym and week.
    // Climb claims are left out: the tick moment already showed them.
    db
      .prepare(
        `SELECT b.week_start, g.slug AS slug, sum(x.xp) AS xp, count(*) AS n, max(b.wall_id) AS wall_id, max(x.created_at) + 1 + ?1 AS at
         FROM xp_ledger x JOIN bounties b ON b.id = x.ref_id JOIN gyms g ON g.id = b.gym_id
         WHERE x.user_id = ?2 AND x.kind = 'bounty' AND b.kind = 'hold' AND x.id = 'bounty:' || b.id || ':' || x.user_id
         GROUP BY b.gym_id, b.week_start HAVING at > ?3 AND at <= ?4 ORDER BY at DESC LIMIT ?5`,
      )
      .bind(MORNING_MS, playerId, since, now, limit)
      .all<PaidRow>(),
    // This week's live bounties in the player's own band at their home gym: a count, never an amount.
    db
      .prepare(
        `SELECT b.week_start, g.slug AS slug, count(*) AS n
         FROM bounties b JOIN gyms g ON g.id = b.gym_id
         JOIN player_tiers t ON t.gym_id = b.gym_id AND t.user_id = ?1 AND t.tier = b.tier
         WHERE g.slug = COALESCE((SELECT home_gym_id FROM players WHERE id = ?1), ?2) AND b.void_at IS NULL
           AND b.week_start + ?3 > ?4 AND b.week_start + ?3 <= ?5
         GROUP BY b.gym_id, b.week_start`,
      )
      .bind(playerId, DEFAULT_GYM, MORNING_MS, Math.max(since, now - 7 * DAY_MS), now)
      .all<UpRow>(),
    opts.unitNames ?? allUnitNames(db),
  ]);

  // Crewmates' sends and takes read their real name even when private; strangers read as in public.
  const names = await namesSeenBy(db, playerId, [
    ...lost.results.flatMap((r) => (r.prev_user_id ? [r.prev_user_id] : [])),
    ...sends.results.map((r) => r.who_id),
  ]);
  const plain = { wallId: null, hasTaker: false };
  // Sets and sends carry the stored wall name; climbers read Plastic's "Zone 15" as "Comp Wall 15".
  for (const r of [...sets.results, ...sends.results]) if (isGymSlug(r.slug)) r.wall = pieceName(r.slug, r.wall);
  const items: SourcedItem[] = [
    ...lost.results.flatMap((r): SourcedItem[] => {
      const wall = units.get(r.unit);
      const tier = TierSchema.safeParse(r.tier);
      if (!wall) return [];
      return [{
        id: `lost:${r.id}`,
        kind: 'wall_taken',
        at: r.at,
        title: `${r.prev_user_id ? `${names.get(r.prev_user_id)} took ${theIfNamed(wall)}` : `You lost ${theIfNamed(wall)}`}${atGym(r.slug, selectedGym)}`,
        detail: null,
        wall,
        gymSlug: r.slug,
        wallId: r.unit,
        hasTaker: r.prev_user_id != null,
        ...(tier.success ? { tier: tier.data } : {}),
      }];
    }),
    ...sets.results.map((r): SourcedItem => ({
      id: `set:${r.id}`,
      kind: 'new_set',
      at: r.at,
      title: `New set on ${theIfNamed(r.wall)}`,
      detail: r.open > 0 ? `${r.open} ${r.open === 1 ? 'climb' : 'climbs'} to scout` : null,
      wall: r.wall,
      gymSlug: r.slug,
      ...plain,
    })),
    ...league.results.map((r): SourcedItem => {
      const to = divisionMeta(r.floor + (r.result === 'up' ? 1 : r.result === 'down' ? -1 : 0)).name;
      return {
        id: `league:${r.week_start}`,
        kind: 'league_week',
        at: weekOf(r.week_start, r.tz).endsAt, // not always 7 days on: clock changes, and the one bridge week
        title: `${r.final_rank ? `Week ended: you finished ${ordinal(r.final_rank)}` : 'Week ended'}${atGym(r.slug, selectedGym)}`,
        detail: r.result === 'up' ? `Promoted to ${to}` : r.result === 'down' ? `Moved down to ${to}` : `Stayed in ${to}`,
        gymSlug: r.slug,
        ...plain,
      };
    }),
    ...sends.results.map((r): SourcedItem => {
      const what = [r.label, holdName(r.color)].filter(Boolean).join(' ');
      return {
        id: `send:${r.id}`,
        kind: 'crew_send',
        at: r.at,
        title: `${names.get(r.who_id)} ${r.flash ? 'flashed' : 'sent'} ${what} on ${theIfNamed(r.wall)}${atGym(r.slug, selectedGym)}`,
        detail: null,
        wall: r.wall,
        gymSlug: r.slug,
        ...plain,
      };
    }),
    ...paid.results.map((r): SourcedItem => {
      const wall = r.n === 1 ? units.get(r.wall_id) : undefined;
      return {
        id: `bountypaid:${r.slug}:${r.week_start}`,
        kind: 'bounty_paid',
        at: r.at,
        title: `You held ${wall ? theIfNamed(wall) : `${r.n} bounty ${r.n === 1 ? 'wall' : 'walls'}`} to the week's end${atGym(r.slug, selectedGym)}`,
        detail: `Bounties +${r.xp}`,
        ...(wall ? { wall } : {}),
        gymSlug: r.slug,
        ...plain,
      };
    }),
    ...up.results.filter((r) => gameOn(opts.env ?? {}, r.slug)).map((r): SourcedItem => ({
      id: `bounties:${r.slug}:${r.week_start}`,
      kind: 'bounties_up',
      at: r.week_start + MORNING_MS,
      title: `${r.n} ${r.n === 1 ? 'bounty' : 'bounties'} on the map this week${atGym(r.slug, selectedGym)}`,
      detail: null,
      gymSlug: r.slug,
      ...plain,
    })),
  ];
  return items.sort((a, b) => b.at - a.at).slice(0, limit);
}
