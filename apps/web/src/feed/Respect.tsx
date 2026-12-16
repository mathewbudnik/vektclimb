// Respect, VEKT's kudos (spec 2026-12-06-sessions-feed, call 3): one button where the old feed had four reaction pills.
// The count is every kind on the session, so old Send/Burl/Clean reactions still count; the button toggles RESPECT.
//
// The tap shows at once and rolls back if the server refuses. Which cached data it patches is the `cache` prop:
// - the feed: `feedRespectCache(view)`, which finds the session on its own card or on a together card's row;
// - the session page: `sessionRespectCache(id)`, a `SessionDetail` under ['session', id] with `reactions` at the top.
// Any other screen passes its own { key, apply }: `apply` gets the cached data and returns it with the tally flipped.
import { useQueryClient, type InfiniteData, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { REACTION_KINDS, type FeedResponse, type FeedView, type ReactionTally, type SessionDetail } from '@vekt/shared';
import { useState } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { reactFeed } from './api';
import { feedKey } from './useFeed';
import { PARKED } from '../parked';

type Flip = (t: ReactionTally) => ReactionTally;
export type RespectCache = { key: QueryKey; apply: (data: unknown, sessionId: string, flip: Flip) => unknown };

/** Every kind counts toward the number shown. */
export const respectCount = (t: ReactionTally): number => REACTION_KINDS.reduce((n, k) => n + (t.counts[k] ?? 0), 0);
export const respected = (t: ReactionTally): boolean => t.mine.includes('RESPECT');

export const flipRespect: Flip = (t) => {
  const on = respected(t);
  return {
    mine: on ? t.mine.filter((k) => k !== 'RESPECT') : [...t.mine, 'RESPECT'],
    counts: { ...t.counts, RESPECT: Math.max(0, t.counts.RESPECT + (on ? -1 : 1)) },
  };
};

export const feedRespectCache = (view: FeedView): RespectCache => ({
  key: feedKey(view),
  apply: (data, sessionId, flip) => {
    const d = data as InfiniteData<FeedResponse> | undefined;
    return (
      d && {
        ...d,
        pages: d.pages.map((p) => ({
          ...p,
          cards: p.cards.map((c) => {
            if (c.type === 'session' && c.id === sessionId) return { ...c, reactions: flip(c.reactions) };
            if (c.type === 'together' && c.people.some((x) => x.sessionId === sessionId))
              return { ...c, people: c.people.map((x) => (x.sessionId === sessionId ? { ...x, reactions: flip(x.reactions) } : x)) };
            return c;
          }),
        })),
      }
    );
  },
});

export const sessionRespectCache = (id: string): RespectCache => ({
  key: ['session', id],
  apply: (data, _sessionId, flip) => {
    const d = data as SessionDetail | undefined;
    return d && { ...d, reactions: flip(d.reactions) };
  },
});

/**
 * Flip RESPECT in the cache, send it, and on a refusal flip it back: the inverse of this tap, not a snapshot, so a
 * second quick tap that went through isn't undone with it. Resolves false when it was refused.
 */
export async function toggleRespect(qc: QueryClient, cache: RespectCache, sessionId: string): Promise<boolean> {
  const flipHere = (d: unknown) => cache.apply(d, sessionId, flipRespect);
  qc.setQueryData(cache.key, flipHere);
  let ok = true;
  try {
    await reactFeed({ targetType: 'session', targetId: sessionId, kind: 'RESPECT' });
  } catch {
    qc.setQueryData(cache.key, flipHere);
    ok = false;
  }
  // The feed and the session page both show this tally: refresh both, whichever one was tapped.
  void qc.invalidateQueries({ queryKey: cache.key });
  void qc.invalidateQueries({ queryKey: ['feed'] });
  void qc.invalidateQueries({ queryKey: ['session', sessionId] });
  return ok;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "4 gave respect · 2 comments", either half alone, or null with neither. Reactor names aren't in the API, so none are made up. */
export function socialLine(respect: number, comments: number): string | null {
  const parts = [respect > 0 ? `${respect} gave respect` : null, comments > 0 ? plural(comments, 'comment') : null].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

function useRespect(cache: RespectCache, sessionId: string) {
  const qc = useQueryClient();
  const [error, setError] = useState(false);
  const toggle = async () => {
    setError(false);
    if (!(await toggleRespect(qc, cache, sessionId))) setError(true);
  };
  return { toggle, error };
}

const actionButton = 'vekt-press flex min-h-11 items-center justify-center py-2.5 disabled:cursor-default';

type BarProps = {
  sessionId: string;
  tally: ReactionTally;
  /** Your own session: the line shows, the Respect button doesn't work (you can't respect yourself). */
  own: boolean;
  name: string;
  onComment: () => void;
  onShare: () => void;
  comments?: number;
  cache: RespectCache;
};

/** The social line, then Respect, Comment and Share across the card under a hairline. */
export function RespectBar({ sessionId, tally, own, name, onComment, onShare, comments = 0, cache }: BarProps) {
  const { toggle, error } = useRespect(cache, sessionId);
  const on = respected(tally);
  // Fist bumps are paused with the feed (parked.ts): no Respect button, and no Respect count in the line.
  const paused = PARKED.feed;
  const line = socialLine(paused ? 0 : respectCount(tally), comments);
  return (
    <div className="flex flex-col">
      {line && (
        <p data-social-line className="px-4 pt-2.5 text-[13px] text-fg-muted tabular-nums">
          {line}
        </p>
      )}
      <div className={`mt-2.5 grid ${paused ? 'grid-cols-2' : 'grid-cols-3'} border-t border-hair`}>
        {!paused && (
        <button
          type="button"
          data-respect={sessionId}
          aria-pressed={own ? undefined : on}
          aria-label={own ? 'Respect (your own session)' : `Give ${name} respect`}
          disabled={own}
          onClick={() => void toggle()}
          className={`${actionButton} ${own ? 'text-fg-muted opacity-40' : on ? 'text-yours' : 'text-fg'}`}
        >
          <RemixIcon filled={on && !own} className="size-[22px]" name="thumbUp" />
        </button>
        )}
        <button type="button" data-comment={sessionId} aria-label="Comment" onClick={onComment} className={`${actionButton} text-fg`}>
          <RemixIcon className="size-[22px]" name="chat" />
        </button>
        <button type="button" data-share={sessionId} aria-label="Share" onClick={onShare} className={`${actionButton} text-fg`}>
          <RemixIcon className="size-[22px]" name="share" />
        </button>
      </div>
      {error && (
        <p role="alert" className="px-4 pb-2 text-[13px] text-fg">
          Could not give respect. Try again.
        </p>
      )}
    </div>
  );
}

/** One climber's Respect on a together card's row: the thumb and the count. Your own row shows the count only. */
export function RespectButton({ sessionId, tally, own, name, cache }: { sessionId: string; tally: ReactionTally; own: boolean; name: string; cache: RespectCache }) {
  const { toggle, error } = useRespect(cache, sessionId);
  const on = respected(tally);
  const count = respectCount(tally);
  return (
    <span className="flex shrink-0 flex-col items-end">
      <button
        type="button"
        data-respect={sessionId}
        aria-pressed={own ? undefined : on}
        aria-label={own ? `Respect on your session: ${count}` : `Give ${name} respect`}
        disabled={own}
        onClick={() => void toggle()}
        className={`vekt-press -mr-2 inline-flex min-h-11 min-w-11 items-center justify-center gap-1 px-2 text-[13px] tabular-nums disabled:cursor-default ${on && !own ? 'text-yours' : 'text-fg-muted'}`}
      >
        <RemixIcon filled={on && !own} className="size-[18px]" name="thumbUp" />
        {count > 0 && <span>{count}</span>}
      </button>
      {error && (
        <span role="alert" className="text-[12px] text-fg">
          Could not give respect. Try again.
        </span>
      )}
    </span>
  );
}
