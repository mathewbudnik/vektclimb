// Raid cards: someone took a piece from the viewer and the viewer does not hold it again yet.
import { isGymSlug, type RaidCard } from '@vekt/shared';
import { allUnitNames, lostRows } from '../inbox/items';
import { liveLayers } from '../inbox/layers';
import { takeBack } from '../inbox/takeBack';
import type { Env } from '../index';
import { feedPeople } from './person';
import type { FeedWindow } from './sessions';
import { feedContext, visibleTo, type FeedCtx } from './visible';

const MAX_LOSSES = 200;

/** One card per lost piece (the newest loss with a taker), with the note from takeBack on the piece's live layer. */
export async function raidCards(db: D1Database, env: Env, viewerId: string, window: FeedWindow, ctx?: FeedCtx): Promise<RaidCard[]> {
  const c = ctx ?? (await feedContext(db, viewerId, 'following'));
  const { results } = await lostRows(db, viewerId, window.since, MAX_LOSSES, true);
  const newest = new Map<string, (typeof results)[number]>(); // newest first
  for (const r of results) {
    const key = `${r.slug}|${r.unit}`; // one layer per wall (crown the gym)
    if (r.at <= window.now && r.prev_user_id && isGymSlug(r.slug) && !newest.has(key)) newest.set(key, r);
  }
  if (newest.size === 0) return [];

  const losses = [...newest.values()];
  const [{ people, hidden, closed, gone }, units] = await Promise.all([feedPeople(db, c, losses.map((r) => r.prev_user_id!)), allUnitNames(db)]);
  for (const id of hidden) c.hidden.add(id);
  for (const id of closed) c.closed.add(id);
  for (const id of gone) c.gone.add(id);

  const cards: RaidCard[] = [];
  for (const slug of new Set(losses.map((r) => r.slug))) {
    let live: Awaited<ReturnType<typeof liveLayers>>;
    try {
      live = await liveLayers(env, slug);
    } catch (err) {
      console.error(`raid cards: no live layers for gym ${slug}`, err);
      continue;
    }
    for (const r of losses) {
      if (r.slug !== slug || !isGymSlug(slug)) continue;
      const now = takeBack(live.layers.get(r.unit), viewerId, live.perSend, live.step);
      const piece = units.get(r.unit);
      if (!now || !piece || !now.cta) continue; // no layer any more, or held again ("You took it back")
      cards.push({
        id: `raid:${slug}:${r.unit}:${r.id}`,
        type: 'raid',
        at: r.at,
        gym: slug,
        wallId: r.unit,
        pieceName: piece,
        taker: people.get(r.prev_user_id!)!,
        note: now.note,
        cta: now.cta,
      });
    }
  }
  return cards.filter((card) => visibleTo(viewerId, card, c));
}
