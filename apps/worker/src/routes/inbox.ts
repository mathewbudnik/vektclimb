// GET /api/me/inbox: the player's notifications, built by inboxItems (../inbox/items). Only the "seen" marker is stored.
// Lost walls, new sets and crew sends span every gym; league weeks follow the selected gym (?gym=, default sst).
// POST /api/me/inbox/seen marks everything read. Last 14 days, 50 items at most, newest first.
import { PUSH_DEFAULTS, SOCIAL_KINDS, SOCIAL_PREF } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { inboxItems, type SourcedItem } from '../inbox/items';
import { liveLayers } from '../inbox/layers';
import { takeBack } from '../inbox/takeBack';
import type { Env } from '../index';
import { gymFromQuery } from './gymParam';
import { urlOf } from '../push/compose';
import { pushPrefsOf } from './push';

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
  // A social switch that is off hides its kind here as well as on the phone (the game switches gate push only).
  const prefs = (await pushPrefsOf(db, player.id)) ?? PUSH_DEFAULTS;
  const social = Object.fromEntries(SOCIAL_KINDS.map((k) => [k, prefs[SOCIAL_PREF[k]]]));
  const sourced = await inboxItems(db, player.id, { since, now, selectedGym: gym.slug, leagueGyms: 'selected', limit: MAX_ITEMS, env: c.env, social });
  // `href`: where a tap opens, the same place its push would. Crew sends have nowhere better than the list.
  const report = await lostReport(c.env, player.id, sourced);
  const items = sourced.map((sourcedItem) => {
    const { gymSlug, wallId: _wall, hasTaker: _taker, tier: _tier, actorId: _actor, url: _url, ...item } = sourcedItem;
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
      const { layers, perSend, step } = await liveLayers(env, slug);
      for (const i of newest.values()) {
        if (i.gymSlug !== slug) continue;
        const now = takeBack(layers.get(i.wallId!), playerId, perSend, step);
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
