// The capture moment (Crown step 2): a send took a wall from a real climber. The map stays in view through the
// middle; the panel states what happened, the numbers and what it takes to lose it again. One Continue button,
// which hides only this layer: the tick sheet under it stays as it is. From lg it is the 440 px side panel.
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, type CSSProperties } from 'react';
import { haptic } from '../design/haptics';
import { mapFirstOn } from '../map/mapFirst';
import { SHEET_FRAC } from '../map/WallSheet';
import type { CaptureView } from './capture';

function Stat({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[13px] text-fg-muted">{label}</span>
      <span className={`text-[22px] leading-tight font-semibold tabular-nums ${className ?? 'text-fg'}`}>
        {Math.round(value)}
      </span>
    </div>
  );
}

export function CaptureMoment({
  view,
  sendLine,
  fromHex,
  gymName,
  onContinue,
}: {
  view: CaptureView;
  sendLine: string;
  fromHex: string;
  gymName: string;
  onContinue: () => void;
}) {
  const reduced = useReducedMotion() ?? false;
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const felt = useRef(false);
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    if (felt.current || reduced) return;
    felt.current = true;
    haptic('flip');
  }, [reduced]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} data-capture-moment="" className="fixed inset-0 z-[60] flex flex-col">
      <div className="flex shrink-0 items-center justify-center bg-bg pt-[env(safe-area-inset-top)] lg:hidden">
        <p className="flex h-14 items-center text-[17px] font-semibold text-fg">{gymName}</p>
      </div>
      {/* The map shows through here, but takes no taps. */}
      <div className="min-h-0 flex-1" />
      <motion.div
        initial={reduced ? { opacity: 0 } : { y: '100%' }}
        animate={reduced ? { opacity: 1 } : { y: 0 }}
        transition={{ duration: reduced ? 0.12 : 0.22, ease: 'easeOut' }}
        // On a phone as tall as the tick sheet, so the map above it is framed the same and nothing under it peeks out.
        className="flex h-(--sheet-h) shrink-0 flex-col border-t border-hair bg-bg px-4 pt-5 pb-[max(env(safe-area-inset-bottom),1rem)] lg:absolute lg:top-14 lg:right-0 lg:bottom-0 lg:h-auto lg:w-[440px] lg:border-t-0 lg:border-l lg:px-6 lg:pt-6"
        style={{ '--sheet-h': `${SHEET_FRAC * 100}dvh` } as CSSProperties}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-4">
          <p className="text-[13px] text-fg-muted">{sendLine}</p>
          {/* Map-first: titles at 800 (the glass build's type rule); off, as before. */}
          <h2 id={titleId} className={`mt-1 text-[22px] leading-tight text-fg ${mapFirstOn() ? 'font-[800]' : 'font-semibold'}`}>
            <span className="text-yours">You</span> took {view.title.wall} from <span style={{ color: fromHex }}>{view.title.from}</span>
          </h2>
          {view.held && <p className="mt-1 text-[13px] text-fg-muted">{view.held}</p>}
          <div className="mt-5 flex gap-8">
            <Stat label="You" value={view.mine} className="text-yours" />
            <Stat label={view.title.from} value={view.theirs} />
            {view.holding !== null && <Stat label="Walls you hold" value={view.holding} />}
          </div>
          <p data-capture-takeback="" className="mt-5 border-t border-hair py-4 text-[15px] text-fg">
            {view.takeBack}
          </p>
          {view.also.map((a) => (
            <p key={a.wallId} data-capture-also="" className="border-t border-hair py-4 text-[15px] text-fg">
              {a.line}
            </p>
          ))}
        </div>
        <button ref={button} type="button" onClick={onContinue} className="vekt-cta h-12 w-full shrink-0 text-[15px]">
          Continue
        </button>
      </motion.div>
    </div>
  );
}
