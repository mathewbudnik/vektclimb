// The line under the climb sheet's tiles after a log: what was logged and Undo while the send is still held (the flick's
// LogBar wording, map/hold/LogBar.tsx), what the server said once it answers, or a note (sign in first, link copied).
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect } from 'react';
import { HOUSE_CURVE } from '../design/curves';
import { GlassTile } from '../design/sheetKit';
import type { Bar } from '../map/hold/useMapLog';
import { OnboardingPill } from './pages';

export type SheetNote = { text: string; link?: { to: '/onboarding'; label: string } };

/** How long a note of the sheet's own stays. */
const NOTE_MS = 6000;

type Line = { key: string; title: string; sub: string | null; phase: string; undo: boolean; link?: SheetNote['link'] };

function lineOf(bar: Bar | null, note: SheetNote | null, climbId: string): Line | null {
  if (note) return { key: `note-${note.text}`, title: note.text, sub: null, phase: 'note', undo: false, link: note.link };
  if (!bar) return null;
  if (bar.kind === 'note') return { key: `note-${bar.text}`, title: bar.text, sub: null, phase: 'note', undo: false, link: bar.link };
  if (bar.kind !== 'send' || bar.climb.id !== climbId) return null;
  const title = `${bar.flash ? 'Flashed' : 'Sent'} ${bar.climb.grade}`;
  switch (bar.phase) {
    case 'held':
      return { key: 'send', title, sub: null, phase: 'held', undo: true };
    case 'posting':
      return { key: 'send', title, sub: 'Saving', phase: 'posting', undo: false };
    case 'failed':
      return { key: 'send', title: 'Not saved', sub: bar.notice, phase: 'failed', undo: false };
    case 'queued':
      return { key: 'send', title, sub: bar.line, phase: 'queued', undo: false };
    case 'saved': {
      const parts = [bar.xp !== null ? `+${bar.xp} XP` : null, bar.line, bar.notice].filter((p): p is string => Boolean(p));
      return { key: 'send', title, sub: parts.length ? parts.join(' · ') : 'Saved', phase: 'saved', undo: false };
    }
  }
}

export function SendLine({ bar, note, climbId, onUndo, onDismiss }: { bar: Bar | null; note: SheetNote | null; climbId: string; onUndo: () => void; onDismiss: () => void }) {
  const still = useReducedMotion() ?? false;
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(onDismiss, NOTE_MS);
    return () => clearTimeout(t);
  }, [note, onDismiss]);
  const line = lineOf(bar, note, climbId);
  return (
    <AnimatePresence initial={false}>
      {line && (
        <motion.div
          key={line.key}
          data-sheet-log={line.phase}
          role="status"
          className="mx-5 mt-3 flex min-h-[48px] items-center gap-3 rounded-[14px] bg-white/[0.06] py-1.5 pr-1.5 pl-4"
          initial={still ? { opacity: 0 } : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          transition={HOUSE_CURVE}
        >
          <div className="min-w-0 flex-1 py-1">
            <b className="block text-[15px] leading-tight font-semibold">{line.title}</b>
            {line.sub && <small className="block text-[13px] leading-snug text-fg-muted tabular-nums">{line.sub}</small>}
          </div>
          {line.undo && (
            <GlassTile name="sheet-undo" label="Undo the send" onTap={onUndo} className="type-label h-10 shrink-0 rounded-full px-4">
              Undo
            </GlassTile>
          )}
          {line.link && <OnboardingPill label={line.link.label} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
