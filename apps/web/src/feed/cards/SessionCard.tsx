// A session post (spec 2026-12-06-sessions-feed, call 2): who and where, the title ("Took …" or "Wednesday session"),
// three stats, the walls taken in the climber's ink, grades with hold-colour dots, then Respect, Comment and Share.
// Tapping the title, stats, drawing or grades opens the session page. A ⋯ menu keeps your own session private, or unfollows.
import { useQueryClient } from '@tanstack/react-query';
import type { SessionCard as SessionCardData } from '@vekt/shared';
import { useEffect, useRef, useState } from 'react';
import { RemixIcon } from '../../design/remixIcons';
import { useGameOn } from '../../gym/useGameOn';
import { setSessionPrivate, unfollow } from '../api';
import { RespectBar, feedRespectCache } from '../Respect';
import { sessionPath } from '../share';
import { ShareNote, useShare } from '../ShareNote';
import { WallDrawing } from '../WallDrawing';
import { FollowButton, Stats, Who, card as cardClass, gymName, inkOf, list, num, quiet, title, weekday, type CardProps } from './parts';

/** Plastic's hold colours, as `holdName` names them (packages/shared/src/holdName.ts). Hold data, not theme. */
export const HOLD_HEX: Record<string, string> = {
  Red: '#FC0D1B',
  Orange: '#FD9827',
  Yellow: '#FFFD38',
  Green: '#389867',
  'Neon green': '#42DF35',
  Mint: '#AAF0D1',
  Blue: '#376BFB',
  Purple: '#7F0F7E',
  Pink: '#FC28FC',
  Black: '#000000',
  White: '#FFFFFF',
  Grey: '#808080',
};

export const PRIVATE_NOTE = 'Hidden from the feed. Walls you take still show your name.';
/** With the game off there are no walls to take, so the note says only what privacy does. */
export const privateNote = (gameOn: boolean) => (gameOn ? PRIVATE_NOTE : 'Hidden from the feed.');

/** "Took Comp Wall 15 and Geo 20" when pieces were taken, else "Wednesday session" from the gym-local day. */
export const sessionTitle = (card: Pick<SessionCardData, 'pieceNames' | 'day'>): string =>
  card.pieceNames.length > 0 ? `Took ${list(card.pieceNames)}` : `${weekday(card.day)} session`;

/** The share sheet's title: "Lena's session at Silver Street", or "Your session at …". */
export const shareTitle = (card: Pick<SessionCardData, 'own' | 'person' | 'gym'>): string =>
  `${card.own ? 'Your' : `${card.person.name}'s`} session at ${gymName(card.gym)}`;

/** "9 on the spray wall · hardest Night Shift", "All 9 …" when every send was there; null with none. */
export const sprayLine = (card: Pick<SessionCardData, 'sends' | 'spray'>): string | null => {
  const spray = card.spray;
  if (!spray || spray.sends === 0) return null;
  const count = `${spray.sends === card.sends ? 'All ' : ''}${spray.sends} on the spray wall`;
  return spray.hardestName === null ? count : `${count} · hardest ${spray.hardestName}`;
};

/** Grades as plain text, each with a dot in its hold colour (no chips). */
function Grades({ grades, more }: { grades: SessionCardData['grades']; more: number }) {
  if (grades.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-4 pb-0.5 text-[13px]">
      {grades.map((g, i) => (
        <span key={i} data-grade-chip={g.grade} data-grade={g.grade} className={`${num} inline-flex items-center gap-1`}>
          <span
            className="size-2 rounded-full ring-1 ring-fg/35"
            style={{ background: (g.hold && HOLD_HEX[g.hold]) || 'transparent' }}
            aria-hidden="true"
          />
          {g.grade}
          {g.hold && <span className="sr-only">, {g.hold.toLowerCase()}</span>}
        </span>
      ))}
      {more > 0 && <span className={`${num} text-fg-muted`}>+{more}</span>}
    </div>
  );
}

/**
 * The post's ⋯: one action. Own post: the private switch. Someone you follow: Unfollow. Nothing to offer: no menu.
 * The session page shows it for your own session; `onSaved` refreshes that page too.
 */
export function PostMenu({ card, onSaved }: { card: Pick<SessionCardData, 'own' | 'private' | 'gym' | 'day' | 'person'>; onSaved?: () => void }) {
  const qc = useQueryClient();
  const gameOn = useGameOn();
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
      onSaved?.();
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
        <RemixIcon className="size-6" name="dotsThree" />
      </button>
      {open && (
        <div role="menu" className="absolute top-full right-0 z-10 flex w-64 flex-col rounded-2xl bg-bg p-1 shadow-lg ring-1 ring-hair">
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => void act()}
            className="vekt-press flex min-h-11 flex-col items-start justify-center rounded-lg px-3 py-2 text-left hover:bg-fg/5 disabled:opacity-40"
          >
            <span className="text-[15px] font-semibold">{label}</span>
            {card.own && !card.private && <span className={quiet}>{privateNote(gameOn)}</span>}
          </button>
          {error && (
            <p role="alert" className="px-3 pb-2 text-[13px]">
              Could not save. Try again.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function SessionCard({ card, view, now, go }: CardProps<SessionCardData> & { go: (href: string) => void }) {
  const { note, share } = useShare();
  const gameOn = useGameOn();
  const ink = inkOf(card.person, card.own);
  const inks = Object.fromEntries(card.piecesTaken.map((w) => [w, ink]));
  const href = sessionPath(card.id);
  const spray = sprayLine(card);
  const right = (
    <>
      {!card.own && <FollowButton person={card.person} />}
      <PostMenu card={card} />
    </>
  );

  return (
    <article data-feed-card="session" data-private={card.private || undefined} className={cardClass}>
      <Who person={card.person} you={card.own} gym={card.gym} at={card.at} now={now} extra={card.private ? ' · Private' : undefined} right={right} go={go} />
      <a
        href={href}
        data-session-link={card.id}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          go(href);
        }}
        className="flex flex-col text-fg"
      >
        <h3 className={title}>{sessionTitle(card)}</h3>
        <Stats items={[['Sends', card.sends], ['Hardest', card.hardest ?? '–'], ['Flashes', card.flashes]]} />
        {card.piecesTaken.length > 0 && <WallDrawing gym={card.gym} wallIds={card.piecesTaken} inks={inks} />}
        <div className={card.piecesTaken.length > 0 ? 'pt-2.5' : ''}>
          <Grades grades={card.grades} more={card.moreGrades} />
        </div>
        {spray && (
          <p data-spray-line className={`${quiet} px-4 pt-1.5`}>
            {spray}
          </p>
        )}
        {card.faNames.map((fa) => (
          <span key={`${fa.wall}:${fa.name}`} className="px-4 pt-1.5 text-[13px]">
            Named the FA on {fa.wall}: “{fa.name}”
          </span>
        ))}
      </a>
      {card.private ? (
        <p className={`${quiet} px-4 pt-2.5 pb-3.5`}>{privateNote(gameOn)}</p>
      ) : (
        <RespectBar
          sessionId={card.id}
          tally={card.reactions}
          own={card.own}
          name={card.person.name}
          comments={card.comments}
          cache={feedRespectCache(view)}
          onComment={() => go(`${href}?comment=1`)}
          onShare={() => void share(shareTitle(card), `${location.origin}${href}`)}
        />
      )}
      <ShareNote note={note} />
    </article>
  );
}
