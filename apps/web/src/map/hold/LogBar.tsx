// The bar under the map after a hold-menu log: what was logged, what the server said, and Undo while a send can still
// be taken back. Looks follow the owner-approved prototype's toast (docs/prototypes/flick-log/template.html). Details
// (rating, grade opinion, comments) are not here: "Add details" posts the send and the map opens the climb page.
// The map-first app says the same in its dock instead: LogDock.tsx, which shares the words and icons here.
import { Link } from '@tanstack/react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { RemixIcon, type RemixName } from '../../design/remixIcons';
import type { Bar } from './useMapLog';
import './petal.css';

const SPRING = { type: 'spring', bounce: 0, visualDuration: 0.3 } as const;
const BUTTON = 'vekt-press inline-flex min-h-11 shrink-0 items-center rounded-full text-[14px] font-semibold';

type Text = { title: string; sub: string | null };

export function textOf(bar: Bar): Text {
  if (bar.kind === 'note') return { title: bar.text, sub: null };
  if (bar.kind === 'try') return { title: `Try ${bar.tries} on ${bar.climb.grade}`, sub: bar.climb.wallName };
  const wall = bar.climb.wallName;
  switch (bar.phase) {
    case 'failed':
      return { title: 'Not saved', sub: bar.notice };
    case 'queued':
      return { title: bar.flash ? `Flashed ${bar.climb.grade}` : `Sent ${bar.climb.grade}`, sub: bar.line ?? wall };
    case 'saved': {
      const parts = [bar.xp !== null ? `+${bar.xp} XP` : null, bar.line, bar.notice].filter((p): p is string => Boolean(p));
      return { title: bar.flash ? `Flashed ${bar.climb.grade}` : `Sent ${bar.climb.grade}`, sub: parts.length > 0 ? parts.join(' · ') : wall };
    }
    default:
      return { title: bar.flash ? `Flashed ${bar.climb.grade}` : `Sent ${bar.climb.grade}`, sub: wall };
  }
}

export const iconOf = (bar: Bar): RemixName | null => (bar.kind === 'note' ? null : bar.kind === 'try' ? 'add' : bar.flash ? 'flashlight' : 'check');

function Actions({ bar, onUndo, onDetails }: { bar: Bar; onUndo(): void; onDetails(): void }) {
  if (bar.kind === 'note') {
    return bar.link ? (
      <Link to={bar.link.to} className={`${BUTTON} px-3.5 text-yours`}>
        {bar.link.label}
      </Link>
    ) : null;
  }
  const undo = (
    <button type="button" data-log-undo onClick={onUndo} className={`${BUTTON} bg-[var(--track)] px-3.5 text-fg`}>
      Undo
    </button>
  );
  if (bar.kind === 'try') return undo;
  const details = (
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

export function LogBar({ bar, onUndo, onDetails }: { bar: Bar | null; onUndo(): void; onDetails(): void }) {
  const calm = useReducedMotion();
  return (
    <AnimatePresence>
      {bar && (
        <motion.div
          key="bar"
          data-log-bar={bar.kind}
          data-log-phase={bar.kind === 'send' ? bar.phase : undefined}
          className="vekt-petals vekt-petal-glass pointer-events-auto absolute right-3 left-3 mx-auto flex max-w-[440px] items-center gap-2.5 rounded-[28px] py-[9px] pr-[9px] pl-2.5"
          style={{ bottom: 'calc(16px + env(safe-area-inset-bottom))' }}
          initial={calm ? { opacity: 0 } : { y: 24, scale: 0.96, opacity: 0 }}
          animate={calm ? { opacity: 1 } : { y: 0, scale: 1, opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          transition={SPRING}
        >
          <BarBody bar={bar} onUndo={onUndo} onDetails={onDetails} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function BarBody({ bar, onUndo, onDetails }: { bar: Bar; onUndo(): void; onDetails(): void }) {
  const { title, sub } = textOf(bar);
  const icon = iconOf(bar);
  return (
    <>
      {icon && (
        <span className="grid size-[38px] shrink-0 place-items-center rounded-full bg-yours text-bg">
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
      <Actions bar={bar} onUndo={onUndo} onDetails={onDetails} />
    </>
  );
}
