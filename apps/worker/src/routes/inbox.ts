// GET /api/me/inbox: the player's notifications, built by inboxItems (../inbox/items). Only the "seen" marker is stored.
// Lost walls, new sets and crew sends span every gym; league weeks follow the selected gym (?gym=, default sst).
// POST /api/me/inbox/seen marks everything read. Last 14 days, 50 items at most, newest first.
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { inboxItems } from '../inbox/items';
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
  const items = sourced.map((sourcedItem) => {
    const { gymSlug, wallId: _wall, hasTaker: _taker, ...item } = sourcedItem;
    const href = urlOf(item.kind, gymSlug, [sourcedItem]);
    return href === '/inbox' ? item : { ...item, href };
  });

  const seen = mine?.inbox_seen_at ?? 0;
  return c.json({ items, unread: items.filter((i) => i.at > seen).length });
});

inboxRoutes.post('/seen', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  await c.env.DB.prepare('UPDATE players SET inbox_seen_at = ? WHERE id = ?').bind(Date.now(), player.id).run();
  return c.json({ ok: true });
});
