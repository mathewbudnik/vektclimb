// The bar under the map after a hold-menu log: what was logged, what the server said, and Undo while a send can still
// be taken back. Looks follow the owner-approved prototype's toast (docs/prototypes/flick-log/template.html). Details
// (rating, grade opinion, comments) are not here: "Add details" posts the send and the map opens the climb page.
// Map-first (`mapFirst`): the bar takes the dock's place (the map hides the dock while it shows) and its actions are the
// kit's quiet glass pills, not purple text. A send that was not saved shows a warning and what to do; one waiting to sync
// says so plainly, and the queue pill above says why.
import { Link } from '@tanstack/react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useRef } from 'react';
import { GlassButton } from '../../design/GlassButton';
import { RemixIcon, type RemixName } from '../../design/remixIcons';
import { wallAccentOf, wallAccentVar } from '../../design/wallAccent';
import { useGym } from '../../gym/GymContext';
import type { Bar } from './useMapLog';
import './petal.css';

const SPRING = { type: 'spring', bounce: 0, visualDuration: 0.3 } as const;
const BUTTON = 'vekt-press inline-flex min-h-11 shrink-0 items-center rounded-full text-[14px] font-semibold';
/** Map-first: a quiet glass pill (GlassButton, or the same class on the note's link). */
const PILL = 'h-11 shrink-0 px-4 text-[14px] font-semibold whitespace-nowrap';
/** Map-first: the dock's own foot, so the bar sits where the dock was. */
const DOCK_BOTTOM = 'max(20px, env(safe-area-inset-bottom))';

type Text = { title: string; sub: string | null };

/** Map-first: true whatever held the send (no signal, or a sign-in that the queue pill above asks for). */
const QUEUED_GLASS = 'Saved on this phone. Not synced yet.';
/** Map-first: a failed send's notice without the title's "Not saved.", in the queue pill's words. */
const nextStep = (notice: string | null) => notice?.replace(/^Not saved\.\s*/, '').replace(/^Try again\.$/, 'Log it again.') || null;

function textOf(bar: Bar, glass: boolean): Text {
  if (bar.kind === 'note') return { title: bar.text, sub: null };
  if (bar.kind === 'try') return { title: `Try ${bar.tries} on ${bar.climb.grade}`, sub: bar.climb.wallName };
  const wall = bar.climb.wallName;
  switch (bar.phase) {
    case 'failed':
      return { title: 'Not saved', sub: glass ? nextStep(bar.notice) : bar.notice };
    case 'queued':
      return { title: bar.flash ? `Flashed ${bar.climb.grade}` : `Sent ${bar.climb.grade}`, sub: glass ? QUEUED_GLASS : (bar.line ?? wall) };
    case 'saved': {
      const parts = [bar.xp !== null ? `+${bar.xp} XP` : null, bar.line, bar.notice].filter((p): p is string => Boolean(p));
      return { title: bar.flash ? `Flashed ${bar.climb.grade}` : `Sent ${bar.climb.grade}`, sub: parts.length > 0 ? parts.join(' · ') : wall };
    }
    default:
      return { title: bar.flash ? `Flashed ${bar.climb.grade}` : `Sent ${bar.climb.grade}`, sub: wall };
  }
}

const iconOf = (bar: Bar): RemixName | null => (bar.kind === 'note' ? null : bar.kind === 'try' ? 'add' : bar.flash ? 'flashlight' : 'check');
/** Map-first: a send that was not saved shows a warning, never the check of a send. */
const failedHere = (bar: Bar, glass: boolean) => glass && bar.kind === 'send' && bar.phase === 'failed';

function Actions({ bar, onUndo, onDetails, glass }: { bar: Bar; onUndo(): void; onDetails(): void; glass: boolean }) {
  if (bar.kind === 'note') {
    return bar.link ? (
      <Link to={bar.link.to} className={glass ? `vekt-glass inline-flex items-center rounded-full ${PILL}` : `${BUTTON} px-3.5 text-yours`}>
        {bar.link.label}
      </Link>
    ) : null;
  }
  const undo = glass ? (
    <GlassButton shape="capsule" lens={false} data-log-undo onClick={onUndo} className={PILL}>
      Undo
    </GlassButton>
  ) : (
    <button type="button" data-log-undo onClick={onUndo} className={`${BUTTON} bg-[var(--track)] px-3.5 text-fg`}>
      Undo
    </button>
  );
  if (bar.kind === 'try') return undo;
  const details = glass ? (
    <GlassButton shape="capsule" lens={false} data-log-details onClick={onDetails} className={PILL}>
      Add details
    </GlassButton>
  ) : (
    <button type="button" data-log-details onClick={onDetails} className={`${BUTTON} px-1.5 text-yours`}>
      Add details
    </button>
  );
  if (bar.phase === 'held')
    return (
      <>
        {details}
        {undo}
      </>
    );
  return bar.phase === 'failed' ? null : details;
}

/** `onGone`: the bar's exit has finished (the map brings its dock back then). `onSize`: its height, as it changes. */
export function LogBar({
  bar,
  onUndo,
  onDetails,
  mapFirst = false,
  onGone,
  onSize,
}: {
  bar: Bar | null;
  onUndo(): void;
  onDetails(): void;
  mapFirst?: boolean;
  onGone?: () => void;
  onSize?: (height: number) => void;
}) {
  const calm = useReducedMotion();
  const sizeTo = useRef(onSize);
  sizeTo.current = onSize;
  // A second line of text makes the bar taller; the map keeps what sits above it clear of it.
  const measured = useCallback((el: HTMLDivElement | null) => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => sizeTo.current?.(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Taken off the screen with a bar up (the map gives way to a loading panel on a gym switch), the exit never runs:
  // it is gone all the same, or the map would keep its dock away for good.
  const goneTo = useRef(onGone);
  goneTo.current = onGone;
  useEffect(() => () => goneTo.current?.(), []);
  return (
    <AnimatePresence onExitComplete={onGone}>
      {bar && (
        <motion.div
          key="bar"
          ref={measured}
          data-log-bar={bar.kind}
          data-log-phase={bar.kind === 'send' ? bar.phase : undefined}
          className="vekt-petals vekt-petal-glass pointer-events-auto absolute right-3 left-3 mx-auto flex max-w-[440px] items-center gap-2.5 rounded-[28px] py-[9px] pr-[9px] pl-2.5"
          style={{ bottom: mapFirst ? DOCK_BOTTOM : 'calc(16px + env(safe-area-inset-bottom))' }}
          initial={calm ? { opacity: 0 } : { y: 24, scale: 0.96, opacity: 0 }}
          animate={calm ? { opacity: 1 } : { y: 0, scale: 1, opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          transition={SPRING}
        >
          <BarBody bar={bar} onUndo={onUndo} onDetails={onDetails} glass={mapFirst} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function BarBody({ bar, onUndo, onDetails, glass }: { bar: Bar; onUndo(): void; onDetails(): void; glass: boolean }) {
  const { title, sub } = textOf(bar, glass);
  const failed = failedHere(bar, glass);
  const icon = failed ? 'errorWarning' : iconOf(bar);
  // The check is in the colour of the wall you climbed on (owner 12-15: wall colour on ticks and icons), else the one
  // accent; it was the old indigo (audit 2026-12-18, row 24).
  const { slug } = useGym();
  const family = bar.climb ? wallAccentOf(slug, bar.climb.wallName) : null;
  return (
    <>
      {icon && (
        <span
          data-log-bar-icon
          className={`grid size-[38px] shrink-0 place-items-center rounded-full ${failed ? 'bg-[var(--red)] text-bg' : ''}`}
          style={failed ? undefined : { background: family ? wallAccentVar(family) : 'var(--indigo)', color: family ? 'var(--on-wall-accent)' : 'var(--on-accent)' }}
        >
          <RemixIcon name={icon} className="size-5" />
        </span>
      )}
      <div role="status" className="min-w-0 flex-1 pl-0.5">
        <b data-log-bar-title className="block text-[15px] leading-tight font-semibold text-fg">
          {title}
        </b>
        {sub && (
          <small data-log-bar-sub className="block text-[12.5px] text-fg-muted tabular-nums">
            {sub}
          </small>
        )}
      </div>
      <Actions bar={bar} onUndo={onUndo} onDetails={onDetails} glass={glass} />
    </>
  );
}
