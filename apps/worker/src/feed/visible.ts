// Every audience and name rule of the Feed, in one place. Each card type adds its own case to visibleTo.
import type { FeedCard, FeedView } from '@vekt/shared';
import { crewOrFollower, relationsOf, type Relations } from './person';

/**
 * Relations plus what is known about the authors read so far: their private session ids,
 * hidden names (name off or held), private accounts (closed) and gone accounts (deleted, missing or game characters).
 */
export type FeedCtx = Relations & { view: FeedView; private: Set<string>; hidden: Set<string>; closed: Set<string>; gone: Set<string> };

export async function feedContext(db: D1Database, viewerId: string, view: FeedView): Promise<FeedCtx> {
  return { ...(await relationsOf(db, viewerId)), view, private: new Set(), hidden: new Set(), closed: new Set(), gone: new Set() };
}

/**
 * Whether a climber's posts reach the viewer at all: never across a block or from a gone account;
 * a hidden name only to its crew and to people who followed before (they see "A climber");
 * a private account likewise only to its crew and to people who followed before it went private.
 */
export function personVisible(viewerId: string, authorId: string, ctx: FeedCtx): boolean {
  if (authorId === viewerId) return true;
  if (ctx.gone.has(authorId) || ctx.blocked.has(authorId)) return false;
  if (ctx.hidden.has(authorId) && !crewOrFollower(ctx, authorId)) return false;
  if (ctx.closed.has(authorId)) return crewOrFollower(ctx, authorId);
  return true;
}

/** Fails closed: a card type without a rule here is shown to nobody. */
export function visibleTo(viewerId: string, card: FeedCard, ctx: FeedCtx): boolean {
  switch (card.type) {
    case 'session': {
      const author = card.person.userId;
      if (!personVisible(viewerId, author, ctx)) return false;
      if (!ctx.private.has(card.id)) return true;
      // A private session shows to its owner only, in Following and Crew.
      return author === viewerId && ctx.view !== 'gym';
    }
    case 'together':
      // The merge takes only visible, non-private sessions; every person in it must still be visible.
      return card.people.every((p) => personVisible(viewerId, p.person.userId, ctx) && !ctx.private.has(p.sessionId));
    // A milestone reaches whoever its author's posts reach; milestoneCards already dropped those from a private day.
    case 'milestone':
      return personVisible(viewerId, card.person.userId, ctx);
    // Raids and your week are built for the viewer alone and only in their own (Following) feed.
    // A raid also needs its taker to be a present, unblocked climber.
    case 'raid':
      return ctx.view === 'following' && !ctx.blocked.has(card.taker.userId) && !ctx.gone.has(card.taker.userId);
    case 'week':
      return ctx.view === 'following';
    // A new set is the home gym's: everyone with that home gym sees it in the gym and following views, never in crew.
    // The gym's night likewise; its sentence is already cut down to the takers this viewer may see named (nightCards).
    case 'newSet':
    case 'night':
      return ctx.view !== 'crew';
    default:
      return false;
  }
}
