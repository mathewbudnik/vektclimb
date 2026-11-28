// GET /api/me/inbox: the player's notifications, derived at read time from tables that already exist
// (lost walls, new sets, finished league weeks, crewmates' counting sends). Only the "seen" marker is stored.
// Lost walls, new sets and crew sends span every gym; league weeks follow the selected gym (?gym=, default sst).
// POST /api/me/inbox/seen marks everything read. Last 14 days, 50 items at most, newest first.
import { DEFAULT_GYM, SCOUT_CAP, TierSchema, divisionMeta, gymInfo, holdName, isGymSlug, type InboxItem } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { namesSeenBy } from '../names';
import { unitNames } from './crew';
import { gymFromQuery } from './gymParam';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 14;
const MAX_ITEMS = 50;

const ordinal = (n: number) => {
  const r = n % 100;
  if (r >= 11 && r <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
};
const cap = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

type LostRow = { id: string; unit: string; tier: string; at: number; prev_user_id: string | null; slug: string };
type SetRow = { id: string; wall: string; at: number; open: number };
type LeagueRow = { week_start: number; floor: number; result: 'up' | 'stay' | 'down'; final_rank: number | null };
type SendRow = { id: string; who_id: string; label: string; color: string; at: number; flash: number; wall: string; slug: string };

/** " at Memorial City" for a gym other than the selected one; nothing for the selected gym. */
const atGym = (slug: string, selected: string) => (slug === selected || !isGymSlug(slug) ? '' : ` at ${gymInfo(slug).name}`);

export const inboxRoutes = new Hono<{ Bindings: Env }>();

inboxRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  const db = c.env.DB;
  const now = Date.now();
  const since = now - WINDOW_DAYS * DAY_MS;
  c.header('Cache-Control', 'private, no-store');

  const gym = await gymFromQuery(c);
  if (gym instanceof Response) return gym;
  const mine = await db.prepare('SELECT inbox_seen_at FROM players WHERE id = ?').bind(player.id).first<{ inbox_seen_at: number | null }>();
  const { results: gymRows } = await db.prepare('SELECT id FROM gyms').all<{ id: string }>();

  const [lost, sets, league, sends, units] = await Promise.all([
    db
      .prepare(
        `SELECT e.id, e.unit, e.tier, e.at, e.prev_user_id, g.slug AS slug
         FROM layer_events e JOIN gyms g ON g.id = e.gym_id
         WHERE e.user_id = ? AND e.type = 'lost' AND e.at > ? ORDER BY e.at DESC LIMIT ?`,
      )
      .bind(player.id, since, MAX_ITEMS)
      .all<LostRow>(),
    db
      .prepare(
        `SELECT s.id, w.name AS wall, s.started_at AS at,
           (SELECT count(*) FROM climbs c
            WHERE c.set_id = s.id AND c.removed_at IS NULL AND c.scout_locked_at IS NULL
              AND (SELECT count(*) FROM climb_scouts cs WHERE cs.climb_id = c.id) < ?
              AND NOT EXISTS (SELECT 1 FROM climb_scouts mine WHERE mine.climb_id = c.id AND mine.user_id = ?)) AS open
         FROM sets s JOIN walls w ON w.id = s.wall_id
         WHERE w.gym_id IN (SELECT gym_id FROM ascents WHERE user_id = ? UNION SELECT id FROM gyms WHERE slug = COALESCE((SELECT home_gym_id FROM players WHERE id = ?), ?)) AND s.ended_at IS NULL AND s.started_at > ? AND s.started_at <= ? ORDER BY s.started_at DESC LIMIT ?`,
      )
      .bind(SCOUT_CAP, player.id, player.id, player.id, DEFAULT_GYM, since, now, MAX_ITEMS)
      .all<SetRow>(),
    // A week row closes 7 days after it starts; only rows closed inside the window count.
    db
      .prepare(
        `SELECT week_start, floor, result, final_rank FROM league_members
         WHERE gym_id = ? AND user_id = ? AND result IS NOT NULL AND week_start + ? > ? ORDER BY week_start DESC LIMIT ?`,
      )
      .bind(gym.id, player.id, 7 * DAY_MS, since, MAX_ITEMS)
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
         WHERE mine.user_id = ?1 AND a.is_repeat = 0 AND a.counts_for_territory = 1
           AND (a.hold_until IS NULL OR a.hold_until <= ?2) AND a.logged_at > ?3 AND a.logged_at <= ?2
           -- A crewmate either one blocked stays in the crew, but their sends leave this inbox.
           AND m.user_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?1 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?1)
         ORDER BY a.logged_at DESC LIMIT ?4`,
      )
      .bind(player.id, now, since, MAX_ITEMS)
      .all<SendRow>(),
    Promise.all(gymRows.map((g) => unitNames(db, g.id))).then((maps) => new Map(maps.flatMap((m) => [...m]))),
  ]);

  // Crewmates' sends and takes read their real name even when private; strangers read as in public.
  const names = await namesSeenBy(db, player.id, [
    ...lost.results.flatMap((r) => (r.prev_user_id ? [r.prev_user_id] : [])),
    ...sends.results.map((r) => r.who_id),
  ]);
  const items: InboxItem[] = [
    ...lost.results.flatMap((r): InboxItem[] => {
      const wall = units.get(r.unit);
      const tier = TierSchema.safeParse(r.tier);
      if (!wall) return [];
      return [{
        id: `lost:${r.id}`,
        kind: 'wall_taken',
        at: r.at,
        title: `${r.prev_user_id ? `${names.get(r.prev_user_id)} took ${wall}` : `You lost ${wall}`}${atGym(r.slug, gym.slug)}`,
        detail: tier.success ? cap(tier.data) : null,
        wall,
      }];
    }),
    ...sets.results.map((r): InboxItem => ({
      id: `set:${r.id}`,
      kind: 'new_set',
      at: r.at,
      title: `New set on ${r.wall}`,
      detail: r.open > 0 ? `${r.open} ${r.open === 1 ? 'climb' : 'climbs'} to scout` : null,
      wall: r.wall,
    })),
    ...league.results.map((r): InboxItem => {
      const to = divisionMeta(r.floor + (r.result === 'up' ? 1 : r.result === 'down' ? -1 : 0)).name;
      return {
        id: `league:${r.week_start}`,
        kind: 'league_week',
        at: r.week_start + 7 * DAY_MS,
        title: r.final_rank ? `Week ended: you finished ${ordinal(r.final_rank)}` : 'Week ended',
        detail: r.result === 'up' ? `Promoted to ${to}` : r.result === 'down' ? `Moved down to ${to}` : `Stayed in ${to}`,
      };
    }),
    ...sends.results.map((r): InboxItem => {
      const what = [r.label, holdName(r.color)].filter(Boolean).join(' ');
      return {
        id: `send:${r.id}`,
        kind: 'crew_send',
        at: r.at,
        title: `${names.get(r.who_id)} ${r.flash ? 'flashed' : 'sent'} ${what} on ${r.wall}${atGym(r.slug, gym.slug)}`,
        detail: null,
        wall: r.wall,
      };
    }),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_ITEMS);

  const seen = mine?.inbox_seen_at ?? 0;
  return c.json({ items, unread: items.filter((i) => i.at > seen).length });
});

inboxRoutes.post('/seen', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  await c.env.DB.prepare('UPDATE players SET inbox_seen_at = ? WHERE id = ?').bind(Date.now(), player.id).run();
  return c.json({ ok: true });
});
