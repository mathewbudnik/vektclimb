// GET /api/feed?view=following|crew|gym&before={at}:{id}: the Feed, worked out on read from climbing. Nothing here is stored.
import { DEFAULT_GYM, FEED_VIEWS, type FeedCard, type FeedPerson, type FeedResponse, type FeedView, type SessionCard } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { milestoneCards } from '../feed/milestones';
import { nightCards } from '../feed/night';
import { raidCards } from '../feed/raids';
import { fillGrades, quietFor } from '../feed/person';
import { commentCounts, emptyTally, reactionTallies } from '../feed/reactions';
import { sessionCards, type FeedWindow } from '../feed/sessions';
import { newSetCards, type HomeGym } from '../feed/sets';
import { suggestions } from '../feed/suggest';
import { mergeTogether } from '../feed/together';
import { feedContext, visibleTo, type FeedCtx } from '../feed/visible';
import { weekCards } from '../feed/week';
import type { Env } from '../index';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 28;
const PAGE = 20;

type Cursor = { at: number; id: string };

/** `{at}:{id}`, split at the first colon (ids hold colons). Null when absent, undefined when malformed. */
function parseCursor(raw: string | undefined): Cursor | null | undefined {
  if (raw === undefined) return null;
  const m = /^(\d+):(.+)$/.exec(raw);
  return m ? { at: Number(m[1]), id: m[2]! } : undefined;
}

/** Newest first; a tie on `at` breaks by id, descending. The same order decides what lies past a cursor. */
const newestFirst = (a: Cursor, b: Cursor) => b.at - a.at || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
const after = (card: Cursor, cursor: Cursor) => newestFirst(card, cursor) > 0;

/** A card from someone other than the viewer: their session, a together card, or their milestone. Gym and own cards are not. */
const fromOthers = (card: FeedCard, viewerId: string) =>
  card.type === 'together' || ((card.type === 'session' || card.type === 'milestone') && card.person.userId !== viewerId);

/** Every card of one view in the window that the viewer may see, unordered. */
async function viewCards(db: D1Database, env: Env, viewerId: string, home: HomeGym | null, window: FeedWindow, ctx: FeedCtx): Promise<FeedCard[]> {
  const view = ctx.view;
  // The cards that are not session posts: milestones (with the session posts' authors), the home gym's new sets and nights
  // (gym, following), and the viewer's own raids and week (following).
  const extras: FeedCard[] = [];
  let cards: SessionCard[];
  if (view === 'gym') {
    if (!home) return [];
    cards = await sessionCards(db, viewerId, { gymId: home.id }, window, ctx);
    extras.push(...(await milestoneCards(db, viewerId, { gymId: home.id, slug: home.slug }, window, ctx)));
  } else {
    if (view === 'crew' && ctx.crew.size === 0) return [];
    const authors = [...new Set([viewerId, ...ctx.crew, ...(view === 'following' ? ctx.follows : [])])];
    cards = await sessionCards(db, viewerId, authors, window, ctx);
    extras.push(...(await milestoneCards(db, viewerId, authors, window, ctx)));
  }
  if (home && view !== 'crew') {
    extras.push(...(await newSetCards(db, home, window)));
    extras.push(...(await nightCards(db, viewerId, home, window, ctx)));
  }
  if (view === 'following') {
    extras.push(...(await raidCards(db, env, viewerId, window, ctx)));
    if (home) extras.push(...(await weekCards(db, viewerId, home, window)));
  }
  return [...mergeTogether(cards, viewerId), ...extras.filter((card) => visibleTo(viewerId, card, ctx))];
}

const peopleOn = (card: FeedCard): FeedPerson[] => {
  switch (card.type) {
    case 'session':
    case 'milestone':
      return [card.person];
    case 'together':
      return card.people.map((p) => p.person);
    case 'raid':
      return [card.taker];
    default:
      return [];
  }
};

export const feedRoutes = new Hono<{ Bindings: Env }>();

feedRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const view = (c.req.query('view') ?? 'following') as FeedView;
  if (!FEED_VIEWS.includes(view)) return c.json({ error: 'invalid', field: 'view' }, 400);
  const cursor = parseCursor(c.req.query('before'));
  if (cursor === undefined) return c.json({ error: 'invalid', field: 'before' }, 400);

  const db = c.env.DB;
  const now = Date.now();
  const window = { since: now - WINDOW_DAYS * DAY_MS, now };
  const home = await db
    .prepare('SELECT id, slug, timezone FROM gyms WHERE slug = COALESCE((SELECT home_gym_id FROM players WHERE id = ?), ?)')
    .bind(player.id, DEFAULT_GYM)
    .first<HomeGym>();

  const ctx = await feedContext(db, player.id, view);
  let merged = await viewCards(db, c.env, player.id, home, window, ctx);
  const hidden = new Set(ctx.hidden);
  const closed = new Set(ctx.closed);
  let suggested: FeedPerson[] | null = null;
  // Never empty (spec call 5): a Following with no post from anyone else in the window adds This gym's cards, on every
  // page, with suggestions on the first. Decided on the whole window, so paging never switches between the two.
  // The viewer's own Following cards (raids, week, private sessions, other gyms) stay, unless This gym already has them.
  if (view === 'following' && home && !merged.some((card) => fromOthers(card, player.id))) {
    const gymCtx = await feedContext(db, player.id, 'gym');
    const gym = await viewCards(db, c.env, player.id, home, window, gymCtx);
    const inGym = new Set(gym.flatMap((card) => (card.type === 'together' ? [card.id, ...card.people.map((p) => p.sessionId)] : [card.id])));
    merged = [...gym, ...merged.filter((card) => !inGym.has(card.id))];
    for (const id of gymCtx.hidden) hidden.add(id);
    for (const id of gymCtx.closed) closed.add(id);
    if (!cursor) suggested = await suggestions(db, player.id, home.id, now);
  }

  const older = merged.sort(newestFirst).filter((card) => !cursor || after(card, cursor));
  const page = older.slice(0, PAGE);
  const caughtUp = older.length <= PAGE;
  // A reaction on a session that went private is kept but shown to nobody, its owner included.
  // Together cards hold only public sessions; each climber's row carries their own session's tally.
  const sessionIds = page.flatMap((card) =>
    card.type === 'session' && !card.private ? [card.id] : card.type === 'together' ? card.people.map((p) => p.sessionId) : [],
  );
  const tallies = await reactionTallies(db, player.id, 'session', sessionIds, ctx.blocked);
  for (const card of page) {
    if (card.type === 'session') card.reactions = tallies.get(card.id) ?? emptyTally();
    if (card.type === 'together') card.people = card.people.map((p) => ({ ...p, reactions: tallies.get(p.sessionId) ?? emptyTally() }));
  }
  // Comment counts for the public session cards only; nobody can comment on a private session.
  const publicIds = page.flatMap((card) => (card.type === 'session' && !card.private ? [card.id] : []));
  const comments = await commentCounts(db, player.id, publicIds, ctx.blocked);
  for (const card of page) if (card.type === 'session') card.comments = comments.get(card.id) ?? 0;
  const milestoneIds = page.flatMap((card) => (card.type === 'milestone' ? [card.id] : []));
  const congrats = await reactionTallies(db, player.id, 'milestone', milestoneIds, ctx.blocked);
  for (const card of page) {
    if (card.type !== 'milestone') continue;
    const tally = congrats.get(card.id)!;
    card.congrats = tally.counts.RESPECT;
    card.mine = tally.mine.includes('RESPECT');
  }
  await fillGrades(db, player.id, [...page.flatMap(peopleOn), ...(suggested ?? [])], quietFor(ctx, hidden, closed), now);

  const last = page.at(-1);
  return c.json({
    cards: page,
    nextBefore: caughtUp || !last ? null : `${last.at}:${last.id}`,
    caughtUp,
    suggestions: suggested,
  } satisfies FeedResponse);
});
