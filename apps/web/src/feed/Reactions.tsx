// The four reactions on one session: under a session post, or on a climber's row in a together card. Tap feedback
// first, rolled back if the server refuses; your own session shows the tally instead (as the Crew screen did).
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { REACTION_KINDS, type FeedResponse, type FeedView, type ReactionKind, type ReactionTally } from '@vekt/shared';
import { useState } from 'react';
import { VektGlyph, type VektGlyphName } from '../design/icons';
import { reactFeed } from './api';
import { num, quiet } from './cards/parts';
import { feedKey } from './useFeed';

export const KIND_LABEL: Record<ReactionKind, string> = { SEND: 'Send', BURL: 'Burl', CLEAN: 'Clean', RESPECT: 'Respect' };
const KIND_GLYPH: Record<ReactionKind, VektGlyphName> = { SEND: 'send', BURL: 'attack', CLEAN: 'clean', RESPECT: 'respect' };

const flip = (t: ReactionTally, kind: ReactionKind): ReactionTally => {
  const on = t.mine.includes(kind);
  return {
    mine: on ? t.mine.filter((k) => k !== kind) : [...t.mine, kind],
    counts: { ...t.counts, [kind]: Math.max(0, t.counts[kind] + (on ? -1 : 1)) },
  };
};

/** Flip one kind on a session's tally wherever it sits in the view's pages: its own card or a together card's row. */
function flipSession(qc: ReturnType<typeof useQueryClient>, view: FeedView, sessionId: string, kind: ReactionKind) {
  qc.setQueryData<InfiniteData<FeedResponse>>(feedKey(view), (d) =>
    d && {
      ...d,
      pages: d.pages.map((p) => ({
        ...p,
        cards: p.cards.map((c) => {
          if (c.type === 'session' && c.id === sessionId) return { ...c, reactions: flip(c.reactions, kind) };
          if (c.type === 'together' && c.people.some((x) => x.sessionId === sessionId))
            return { ...c, people: c.people.map((x) => (x.sessionId === sessionId ? { ...x, reactions: flip(x.reactions, kind) } : x)) };
          return c;
        }),
      })),
    },
  );
}

type Props = { sessionId: string; name: string; tally: ReactionTally; own: boolean; view: FeedView; compact?: boolean };

export function Reactions({ sessionId, name, tally, own, view, compact = false }: Props) {
  const qc = useQueryClient();
  const [error, setError] = useState(false);
  const { counts, mine } = tally;

  async function toggle(kind: ReactionKind) {
    setError(false);
    const key = feedKey(view);
    const before = qc.getQueryData(key);
    flipSession(qc, view, sessionId, kind);
    try {
      await reactFeed({ targetType: 'session', targetId: sessionId, kind });
    } catch {
      qc.setQueryData(key, before);
      setError(true);
    }
    void qc.invalidateQueries({ queryKey: key });
  }

  if (own) {
    const given = REACTION_KINDS.filter((k) => counts[k] > 0);
    return (
      <p data-reaction-tally={sessionId} className={`${quiet} ${compact ? '' : 'border-t border-hair pt-2'}`}>
        {given.length > 0
          ? given.map((k, n) => (
              <span key={k}>
                {n > 0 && ', '}
                {KIND_LABEL[k]} <span className={num}>{counts[k]}</span>
              </span>
            ))
          : 'Yours. No reactions yet.'}
      </p>
    );
  }

  return (
    <div className={`flex flex-col ${compact ? '' : 'border-t border-hair pt-2'}`}>
      <div role="group" aria-label={`React to ${name}`} className="-mx-1 flex flex-wrap items-center gap-0.5">
        {REACTION_KINDS.map((k) => {
          const on = mine.includes(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              aria-label={compact ? `${KIND_LABEL[k]} for ${name}` : undefined}
              data-reaction={k}
              data-reaction-target={sessionId}
              onClick={() => void toggle(k)}
              className={`vekt-press inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[13px] transition-colors ${
                on ? 'bg-indigo/10 font-bold text-yours' : 'font-medium text-fg-muted hover:bg-fg/5 hover:text-fg'
              }`}
            >
              <VektGlyph name={KIND_GLYPH[k]} size={16} />
              {!compact && <span>{KIND_LABEL[k]}</span>}
              {counts[k] > 0 && <span className={`${num} font-bold`}>{counts[k]}</span>}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="text-[14px] font-medium">
          Could not react. Try again.
        </p>
      )}
    </div>
  );
}
