// The capture moment (Crown step 2): a send took a wall from a real climber. The map stays in view through the
// middle; the panel states what happened, the numbers and what it takes to lose it again. One Continue button,
// which hides only this layer: the tick sheet under it stays as it is. From lg it is the 440 px side panel.
// Map-first (after a flick on the map): no app strip, the kit's glass sheet and its filled capsule for Continue, the
// title and numbers at 800, and the map behind dimmed a little (its controls take no taps while this is up). From lg
// it is the 400 px glass card at the bottom left, where the kit's sheets sit.
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, type CSSProperties } from 'react';
import { GlassButton } from '../design/GlassButton';
import { haptic } from '../design/haptics';
import { mapFirstOn } from '../map/mapFirst';
import { SHEET_FRAC } from '../map/WallSheet';
import type { CaptureView } from './capture';

const PANEL =
  'flex h-(--sheet-h) shrink-0 flex-col border-t border-hair bg-bg px-4 pt-5 pb-[max(env(safe-area-inset-bottom),1rem)] lg:absolute lg:top-14 lg:right-0 lg:bottom-0 lg:h-auto lg:w-[440px] lg:border-t-0 lg:border-l lg:px-6 lg:pt-6';
/** Map-first: the glass sheet's surface and shape (design/sheetKit.tsx GlassSheet). */
const GLASS_PANEL =
  'vekt-glass-sheet mx-auto flex h-(--sheet-h) w-full max-w-[480px] shrink-0 flex-col overflow-hidden rounded-t-[34px] px-5 pt-6 pb-[max(env(safe-area-inset-bottom),1rem)] lg:mb-4 lg:ml-4 lg:w-[400px] lg:rounded-[30px]';

function Stat({ label, value, className, heavy }: { label: string; value: number; className?: string; heavy: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[13px] text-fg-muted">{label}</span>
      <span className={`text-[22px] leading-tight ${heavy ? 'font-[800]' : 'font-semibold'} tabular-nums ${className ?? 'text-fg'}`}>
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
  const glass = mapFirstOn();
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    if (felt.current || reduced) return;
    felt.current = true;
    haptic('flip');
  }, [reduced]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} data-capture-moment="" className={`fixed inset-0 z-[60] flex flex-col ${glass ? 'bg-black/30' : ''}`}>
      {!glass && (
        <div className="flex shrink-0 items-center justify-center bg-bg pt-[env(safe-area-inset-top)] lg:hidden">
          <p className="flex h-14 items-center text-[17px] font-semibold text-fg">{gymName}</p>
        </div>
      )}
      {/* The map shows through here, but takes no taps. */}
      <div className="min-h-0 flex-1" />
      <motion.div
        initial={reduced ? { opacity: 0 } : { y: '100%' }}
        animate={reduced ? { opacity: 1 } : { y: 0 }}
        transition={{ duration: reduced ? 0.12 : 0.22, ease: 'easeOut' }}
        // On a phone as tall as the tick sheet, so the map above it is framed the same and nothing under it peeks out.
        className={glass ? GLASS_PANEL : PANEL}
        style={{ '--sheet-h': `${SHEET_FRAC * 100}dvh` } as CSSProperties}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-4">
          <p className="text-[13px] text-fg-muted">{sendLine}</p>
          <h2 id={titleId} className={`mt-1 text-[22px] leading-tight text-fg ${glass ? 'font-[800]' : 'font-semibold'}`}>
            <span className="text-yours">You</span> took {view.title.wall} from <span style={{ color: fromHex }}>{view.title.from}</span>
          </h2>
          {view.held && <p className="mt-1 text-[13px] text-fg-muted">{view.held}</p>}
          <div className="mt-5 flex gap-8">
            <Stat label="You" value={view.mine} className="text-yours" heavy={glass} />
            <Stat label={view.title.from} value={view.theirs} heavy={glass} />
            {view.holding !== null && <Stat label="Walls you hold" value={view.holding} heavy={glass} />}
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
        {glass ? (
          <GlassButton ref={button} shape="capsule" lens={false} onClick={onContinue} className="vekt-glass-fill h-[50px] w-full shrink-0 justify-center text-[16px] font-semibold">
            Continue
          </GlassButton>
        ) : (
          <button ref={button} type="button" onClick={onContinue} className="vekt-cta h-12 w-full shrink-0 text-[15px]">
            Continue
          </button>
        )}
      </motion.div>
    </div>
  );
}
