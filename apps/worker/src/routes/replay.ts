// GET /api/replay?since=<ms>&gym=<slug>&wall=<id>: what changed for this player since their last visit (spec §4.4):
// layers they gained or lost, layers that turned CONTESTED with them in the running, FAs they named
// and sets banked for them. Newest first, 50 at most, looking back 90 days at the furthest (longer than a set stays up).
// With `wall`, only when this player gained or lost that one wall, so a busy climber's other news can't push it off the list.
import { TierSchema, isGymSlug, pieceName, type ReplayEvent } from '@vekt/shared';
import { Hono } from 'hono';
import * as z from 'zod';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { namesSeenBy } from '../names';
import { BANK_STANDS_SQL } from '../sets/putBack';
import { unitNames } from './crew';
import { gymFromQuery } from './gymParam';

const DAY_MS = 86_400_000;
const MAX_DAYS = 90;
const MAX_EVENTS = 50;

const Since = z.coerce.number().int().min(0);

type LayerRow = { type: 'held' | 'lost' | 'contested'; unit: string; tier: ReplayEvent['tier']; at: number; user_id: string; prev_user_id: string | null };
type SetRow = { wall: string; tier?: ReplayEvent['tier']; at: number; name?: string };

export const replayRoutes = new Hono<{ Bindings: Env }>();

replayRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  const parsed = Since.safeParse(c.req.query('since'));
  if (!parsed.success) return c.json({ error: 'invalid', field: 'since' }, 400);
  const db = c.env.DB;
  const now = Date.now();
  const since = Math.max(parsed.data, now - MAX_DAYS * DAY_MS);
  c.header('Cache-Control', 'no-store');

  const gym = await gymFromQuery(c);
  if (gym instanceof Response) return gym;
  const wall = c.req.query('wall');
  const none = Promise.resolve({ results: [] as SetRow[] });
  const [layers, fa, banked, units] = await Promise.all([
    db
      .prepare(
        // `+gym_id` keeps SQLite on the player's own index: by gym it reads everybody's rows since then.
        `SELECT type, unit, tier, at, user_id, prev_user_id FROM layer_events
         WHERE +gym_id = ? AND user_id = ? AND at > ?${wall === undefined ? '' : " AND unit = ? AND type IN ('held', 'lost')"} ORDER BY at DESC LIMIT ?`,
      )
      .bind(gym.id, player.id, since, ...(wall === undefined ? [] : [wall]), MAX_EVENTS)
      .all<LayerRow>(),
    wall !== undefined ? none : db
      .prepare(
        `SELECT w.name AS wall, c.fa_name AS name, c.fa_at AS at
         FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
         WHERE w.gym_id = ? AND c.fa_user_id = ? AND c.fa_name IS NOT NULL AND c.fa_at > ?
         ORDER BY c.fa_at DESC LIMIT ?`,
      )
      .bind(gym.id, player.id, since, MAX_EVENTS)
      .all<SetRow>(),
    wall !== undefined ? none : db
      .prepare(
        `SELECT w.name AS wall, e.tier, max(e.created_at) AS at
         FROM bank_events e JOIN sets s ON s.id = e.set_id JOIN walls w ON w.id = s.wall_id
         WHERE w.gym_id = ? AND e.user_id = ? AND e.created_at > ? AND ${BANK_STANDS_SQL}
         GROUP BY e.set_id, e.tier ORDER BY at DESC LIMIT ?`,
      )
      .bind(gym.id, player.id, since, MAX_EVENTS)
      .all<SetRow>(),
    unitNames(db, gym.id),
  ]);

  // `by`: the other player a held/lost event names.
  const others = [...new Set(layers.results.map((r) => r.prev_user_id).filter((x): x is string => x !== null))];
  const names = await namesSeenBy(db, player.id, others); // a private crewmate keeps their name

  // A row with a tier the schema doesn't know is skipped, not a 500 for the whole replay.
  const tierOf = (t: unknown) => {
    const p = TierSchema.safeParse(t);
    return p.success ? p.data : null;
  };
  const shown = (wall: string) => (isGymSlug(gym.id) ? pieceName(gym.id, wall) : wall);
  const events: ReplayEvent[] = [
    ...layers.results.flatMap((r): ReplayEvent[] => {
      const tier = tierOf(r.tier);
      if (!tier) return [];
      const by = r.type === 'contested' ? undefined : r.prev_user_id ? names.get(r.prev_user_id) : undefined;
      // The wall's layer key is its unit: an older row stored per tier (`w1:CORE`) points at the wall layer too.
      return [{ type: r.type, wall: units.get(r.unit) ?? '', layerKey: r.unit, tier, at: r.at, ...(by && { by }) }];
    }),
    ...fa.results.map((r): ReplayEvent => ({ type: 'fa', wall: shown(r.wall), layerKey: null, tier: null, at: r.at, name: r.name })),
    ...banked.results.flatMap((r): ReplayEvent[] => {
      const tier = tierOf(r.tier);
      return tier ? [{ type: 'banked', wall: shown(r.wall), layerKey: null, tier, at: r.at }] : [];
    }),
  ]
    .filter((e) => e.wall) // a layer whose wall or region is gone can't be shown
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_EVENTS);
  return c.json({ events });
});
