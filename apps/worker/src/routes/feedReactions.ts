// POST /api/feed/reactions: a reaction on a session post, or a congratulation (RESPECT) on a milestone (spec calls 7, 12, 24).
// Toggles, like routes/reactions.ts. Who may react is read off the same cards the feed builds: anyone the post is shown to,
// except its poster; a private session takes none. Every refusal is the same 404, so it reveals nothing.
import { FeedReactionBodySchema, MilestoneKindSchema, parseSessionId, type FeedCard, type ReactionTally } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { milestoneCards } from '../feed/milestones';
import { reactionTallies } from '../feed/reactions';
import { sessionCards } from '../feed/sessions';
import { feedContext } from '../feed/visible';
import type { Env } from '../index';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 28;

/** The author of a milestone id `{userId}:{kind}:{value}`; a user id may hold colons, the kind and value do not. */
const milestoneAuthor = (id: string): string | null => {
  const parts = id.split(':');
  if (parts.length < 3 || !MilestoneKindSchema.safeParse(parts[parts.length - 2]).success) return null;
  return parts.slice(0, -2).join(':') || null;
};

export const feedReactionRoutes = new Hono<{ Bindings: Env }>();

feedReactionRoutes.post('/', async (c) => {
  const player = await requirePlayer(c);
  const parsed = FeedReactionBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400);
  const { targetType, targetId, kind } = parsed.data;
  const db = c.env.DB;
  c.header('Cache-Control', 'no-store');
  const notFound = () => c.json({ error: 'target_not_found' }, 404);

  const author = targetType === 'session' ? (parseSessionId(targetId)?.userId ?? null) : milestoneAuthor(targetId);
  if (!author || author === player.id) return notFound();
  const now = Date.now();
  const window = { since: now - WINDOW_DAYS * DAY_MS, now };
  const ctx = await feedContext(db, player.id, 'following');
  // The card as the reactor's feed would build it: missing, gone, blocked, hidden from them or private means no card.
  const cards: FeedCard[] =
    targetType === 'session'
      ? await sessionCards(db, player.id, [author], window, ctx)
      : await milestoneCards(db, player.id, [author], window, ctx);
  const card = cards.find((x) => x.id === targetId);
  if (!card || (card.type === 'session' && card.private)) return notFound();

  const removed = await db
    .prepare('DELETE FROM reactions WHERE user_id = ? AND target_type = ? AND target_id = ? AND kind = ?')
    .bind(player.id, targetType, targetId, kind)
    .run();
  const on = removed.meta.changes === 0;
  if (on) {
    await db
      .prepare('INSERT OR IGNORE INTO reactions (id, user_id, target_type, target_id, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), player.id, targetType, targetId, kind, now)
      .run();
  }
  const reactions: ReactionTally = (await reactionTallies(db, player.id, targetType, [targetId], ctx.blocked)).get(targetId)!;
  return c.json({ on, reactions });
});
