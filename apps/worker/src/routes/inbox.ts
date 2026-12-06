// GET /api/me/inbox: the player's notifications, built by inboxItems (../inbox/items). Only the "seen" marker is stored.
// Lost walls, new sets and crew sends span every gym; league weeks follow the selected gym (?gym=, default sst).
// POST /api/me/inbox/seen marks everything read. Last 14 days, 50 items at most, newest first.
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { DEFAULT_CONFIG, type GymConfig } from '@vekt/engine';
import type { LayerStateDTO } from '@vekt/shared';
import { inboxItems, type SourcedItem } from '../inbox/items';
import { takeBack } from '../inbox/takeBack';
import type { Env } from '../index';
import { gymFromQuery } from './gymParam';
import { urlOf } from '../push/compose';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 14;
const MAX_ITEMS = 50;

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
  const sourced = await inboxItems(db, player.id, { since, now, selectedGym: gym.slug, leagueGyms: 'selected', limit: MAX_ITEMS });
  // `href`: where a tap opens, the same place its push would. Crew sends have nowhere better than the list.
  const report = await lostReport(c.env, player.id, sourced);
  const items = sourced.map((sourcedItem) => {
    const { gymSlug, wallId: _wall, hasTaker: _taker, tier: _tier, ...item } = sourcedItem;
    const href = urlOf(item.kind, gymSlug, [sourcedItem]);
    const now = report.get(item.id);
    const withNow = now ? { ...item, detail: now.note || item.detail, ...(now.cta ? { cta: now.cta } : {}) } : item;
    return href === '/inbox' ? withNow : { ...withNow, href };
  });

  const seen = mine?.inbox_seen_at ?? 0;
  return c.json({ items, unread: items.filter((i) => i.at > seen).length });
});

/**
 * The lost-wall report: for the newest loss of each piece, what it needs today (takeBack). Older losses of the
 * same piece stay plain rows. A gym whose room cannot answer leaves its rows as they were.
 */
async function lostReport(env: Env, playerId: string, sourced: SourcedItem[]) {
  const out = new Map<string, NonNullable<ReturnType<typeof takeBack>>>();
  const newest = new Map<string, SourcedItem>(); // sourced is newest first
  for (const i of sourced) {
    if (i.kind !== 'wall_taken' || !i.wallId) continue;
    const key = `${i.gymSlug}|${i.wallId}`;
    if (!newest.has(key)) newest.set(key, i);
  }
  for (const slug of new Set([...newest.values()].map((i) => i.gymSlug))) {
    try {
      const [gym, state] = await Promise.all([
        env.DB.prepare('SELECT config_json FROM gyms WHERE slug = ?').bind(slug).first<{ config_json: string }>(),
        env.GYM_ROOM.get(env.GYM_ROOM.idFromName(slug)).getState(slug),
      ]);
      const cfg: GymConfig = { ...DEFAULT_CONFIG, ...(JSON.parse(gym?.config_json ?? '{}') as Partial<GymConfig>) };
      // By wall: one layer per wall, so an older loss stored per tier (`w1:CORE`) reads the wall's layer too.
      const layers = new Map<string, LayerStateDTO>(state.layers.map((l) => [l.unit, l]));
      for (const i of newest.values()) {
        if (i.gymSlug !== slug) continue;
        const now = takeBack(layers.get(i.wallId!), playerId, cfg.points.atTier);
        if (now) out.set(i.id, now);
      }
    } catch (err) {
      console.error(`lost-wall report failed for gym ${slug}`, err);
    }
  }
  return out;
}

inboxRoutes.post('/seen', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  await c.env.DB.prepare('UPDATE players SET inbox_seen_at = ? WHERE id = ?').bind(Date.now(), player.id).run();
  return c.json({ ok: true });
});
