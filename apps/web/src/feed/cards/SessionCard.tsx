// A session post, wall first (spec call 2): who, the walls they took drawn in their ink, "Took …", three stats,
// grade chips in hold colours, FA lines, then reactions. A ⋯ menu keeps your own session private, or unfollows.
import { useQueryClient } from '@tanstack/react-query';
import type { SessionCard as SessionCardData } from '@vekt/shared';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../design/icons';
import { setSessionPrivate, unfollow } from '../api';
import { Reactions } from '../Reactions';
import { WallDrawing } from '../WallDrawing';
import { FollowButton, Stats, Who, card as cardClass, inkOf, list, num, quiet, type CardProps } from './parts';

/** Plastic's hold colours, as `holdName` names them (packages/shared/src/holdName.ts). Hold data, not theme. */
const HOLD_HEX: Record<string, string> = {
  Red: '#FC0D1B',
  Orange: '#FD9827',
  Yellow: '#FFFD38',
  Green: '#389867',
  Blue: '#376BFB',
  Purple: '#7F0F7E',
  Pink: '#FC28FC',
  Black: '#000000',
  White: '#FFFFFF',
  Grey: '#808080',
};

export const PRIVATE_NOTE = 'Hidden from the feed. Walls you take still show your name.';

function Chips({ grades, more }: { grades: SessionCardData['grades']; more: number }) {
  if (grades.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {grades.map((g, i) => (
        <span key={i} data-grade-chip={g.grade} className={`${num} inline-flex items-center gap-1 rounded-md border border-hair-strong px-1.5 py-0.5 text-[12px] font-bold`}>
          <span
            className="size-2.5 rounded-full border border-fg/30"
            style={{ background: (g.hold && HOLD_HEX[g.hold]) || 'transparent' }}
            aria-hidden="true"
          />
          {g.grade}
          {g.hold && <span className="sr-only">, {g.hold.toLowerCase()}</span>}
        </span>
      ))}
      {more > 0 && <span className={`${num} inline-flex items-center px-1 text-[12px] font-bold text-fg-muted`}>+{more}</span>}
    </div>
  );
}

/** The post's ⋯: one action. Own post: the private switch. Someone you follow: Unfollow. Nothing to offer: no menu. */
function PostMenu({ card }: { card: SessionCardData }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // Open, it closes on Escape (focus back on the ⋯) or on a press anywhere outside it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);
  const label = card.own ? (card.private ? 'Show this session in the feed' : 'Keep this session private') : card.person.following ? 'Unfollow' : null;
  if (!label) return null;

  async function act() {
    setBusy(true);
    setError(false);
    try {
      if (card.own) await setSessionPrivate(card.gym, card.day, !card.private);
      else await unfollow(card.person.userId);
      setOpen(false);
      await qc.invalidateQueries({ queryKey: ['feed'] });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={root} className="relative shrink-0">
      <button
        ref={trigger}
        type="button"
        aria-label="More for this session"
        aria-haspopup="menu"
        aria-expanded={open}
        data-post-menu
        onClick={() => setOpen((v) => !v)}
        className="vekt-press -mr-2 grid size-11 place-items-center rounded-full text-fg-muted hover:text-fg"
      >
        <Icon name="dotsThree" className="size-6" />
      </button>
      {open && (
        <div role="menu" className="absolute top-full right-0 z-10 flex w-64 flex-col rounded-xl border border-hair-strong bg-bg p-1 shadow-lg">
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => void act()}
            className="vekt-press flex min-h-11 flex-col items-start justify-center rounded-lg px-3 py-2 text-left hover:bg-fg/5 disabled:opacity-40"
          >
            <span className="text-[15px] font-semibold">{label}</span>
            {card.own && !card.private && <span className={quiet}>{PRIVATE_NOTE}</span>}
          </button>
          {error && (
            <p role="alert" className="px-3 pb-2 text-[13px] font-medium">
              Could not save. Try again.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function SessionCard({ card, view, now }: CardProps<SessionCardData>) {
  const ink = inkOf(card.person, card.own);
  const inks = Object.fromEntries(card.piecesTaken.map((w) => [w, ink]));
  const right = (
    <>
      {!card.own && <FollowButton person={card.person} />}
      <PostMenu card={card} />
    </>
  );
  return (
    <article data-feed-card="session" data-private={card.private || undefined} className={`${cardClass} ${card.private ? 'opacity-90' : ''}`}>
      <Who
        person={card.person}
        you={card.own}
        gym={card.gym}
        at={card.at}
        now={now}
        extra={card.private ? <span className="text-[12px] font-semibold text-fg-muted">Private</span> : undefined}
        right={right}
      />
      {/* With nothing taken the whole gym stands in, so a post still leads with its wall. */}
      <WallDrawing gym={card.gym} wallIds={card.piecesTaken} inks={inks} whole={card.piecesTaken.length === 0} height={card.piecesTaken.length === 0 ? 120 : 150} />
      {card.pieceNames.length > 0 && <p className="text-[15px] font-semibold">Took {list(card.pieceNames)}</p>}
      <Stats items={[['Sends', card.sends], ['Hardest', card.hardest ?? '–'], ['Flashes', card.flashes]]} />
      <Chips grades={card.grades} more={card.moreGrades} />
      {card.faNames.map((fa) => (
        <p key={`${fa.wall}:${fa.name}`} className="text-[14px]">
          Named the FA on {fa.wall}: “{fa.name}”
        </p>
      ))}
      {card.private ? <p className={quiet}>{PRIVATE_NOTE}</p> : <Reactions sessionId={card.id} name={card.person.name} tally={card.reactions} own={card.own} view={view} />}
    </article>
  );
}
