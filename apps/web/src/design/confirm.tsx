// The app's one confirm (D16): a question line over two glass tiles, the answer that takes something away in red. It
// replaces the browser's confirm and alert boxes. `ask` can be called from anywhere (a hook, a plain module, a click
// handler) and answers with a promise; the one ConfirmHost, drawn by the app shell (router.tsx Shell) for both the
// climber app and the setter app, shows the open question over everything. One question at a time: a new one answers the
// old one No.
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { GlassTile } from './sheetKit';

const PAIR = 'h-[50px] rounded-full text-[16px] font-semibold';
/** Inline: the kit's glass sets its own text colour over utility classes (glass.css is unlayered). The climb sheet's delete red (climbsheet/forms.tsx RED), so the app has one red. */
const RED = { color: 'var(--ink-vermilion-text)' };

/**
 * A question answered in glass: the climb sheet's delete step (climbsheet/pages.tsx DeleteStep), two kit tiles side by
 * side, Yes first. `destructive` (the default here) paints Yes red; otherwise it is the pink fill. With no `no` it is one
 * wide tile (a statement to acknowledge). A busy question ignores both until the answer is in.
 */
export function GlassConfirm({ yes, no, yesLabel, noLabel, busy = false, destructive = true, onYes, onNo }: { yes: string; no?: string; yesLabel?: string; noLabel?: string; busy?: boolean; destructive?: boolean; onYes: () => void; onNo?: () => void }) {
  const dim = busy ? 'opacity-40' : '';
  return (
    <div data-glass-confirm className={`grid gap-2 ${no ? 'grid-cols-2' : 'grid-cols-1'}`}>
      <GlassTile name="confirm-yes" label={yesLabel ?? yes} fill={!destructive} onTap={() => !busy && onYes()} className={`${PAIR} ${dim}`} style={destructive ? RED : undefined}>
        {yes}
      </GlassTile>
      {no && (
        <GlassTile name="confirm-no" label={noLabel ?? no} onTap={() => !busy && onNo?.()} className={`${PAIR} ${dim}`}>
          {no}
        </GlassTile>
      )}
    </div>
  );
}

export type AskOptions = {
  /** The answer that goes ahead ("Strip", "Leave"). */
  yes: string;
  /** The answer that keeps things as they are ("Cancel", "Stay"). Left out, the question is a statement with one answer. */
  no?: string;
  /** Yes takes something away: it is red. Otherwise it is the pink main button. */
  destructive?: boolean;
  /** `data-ask` on the question, for tests that look for one question by name. */
  name?: string;
};

type Open = AskOptions & { text: string; resolve: (yes: boolean) => void };

let open: Open | null = null;
/** The control that asked, focused again when the question closes. A newer question keeps the first one's. */
let opener: HTMLElement | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The question now open, if any (the host draws it; tests read it). */
export const openAsk = (): Readonly<Open> | null => open;

/** Ask `text`; true once Yes is tapped, false on No, Escape, a tap outside, or a newer question. */
export function ask(text: string, options: AskOptions): Promise<boolean> {
  if (open) open.resolve(false);
  else if (typeof document !== 'undefined') opener = (document.activeElement as HTMLElement | null) ?? null;
  return new Promise<boolean>((resolve) => {
    open = { ...options, text, resolve };
    emit();
  });
}

/** Answers the open question (the host's tiles; tests). */
export function answerAsk(yes: boolean): void {
  const a = open;
  if (!a) return;
  open = null;
  emit();
  // Back to the control that asked, if the answer left it on the page.
  const back = opener;
  opener = null;
  if (back?.isConnected) back.focus({ preventScroll: true });
  a.resolve(yes);
}

/** `ask` for a component. */
export const useConfirm = (): typeof ask => ask;

/** The question line over its answers: what the host draws, open to tests. */
export function ConfirmQuestion({ id, question: a }: { id?: string; question: Readonly<Open> }) {
  return (
    <>
      <p id={id} className="text-[16px] leading-[1.4] font-medium whitespace-pre-line">
        {a.text}
      </p>
      <div className="mt-4">
        <GlassConfirm yes={a.yes} no={a.no} destructive={a.destructive ?? false} onYes={() => answerAsk(true)} onNo={() => answerAsk(false)} />
      </div>
    </>
  );
}

const FADE = { duration: 0.2, ease: [0.25, 0.1, 0.25, 1] } as const;

/** Draws the open question at the foot of the screen (centred from `lg`), over every sheet and menu. Drawn once, by the shell. */
export function ConfirmHost() {
  const a = useSyncExternalStore(subscribe, openAsk, () => null);
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  // The host going away (the app switching between climber and setter) leaves nothing waiting.
  useEffect(() => () => answerAsk(false), []);
  useEffect(() => {
    if (!a) return;
    // Focus the safe answer, so Enter never takes something away by accident.
    panel.current?.querySelector<HTMLButtonElement>('[data-control="confirm-no"], [data-control="confirm-yes"]')?.focus({ preventScroll: true });
    // Escape answers No, and only that: marked handled before any sheet's own Escape listener sees it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      answerAsk(false);
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [a]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {a && (
        <motion.div key="confirm" data-confirm="" data-ask={a.name} className="fixed inset-0 z-[70] flex items-end justify-center lg:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={FADE}>
          <div aria-hidden className="absolute inset-0 bg-black/50" onPointerDown={(e) => e.stopPropagation()} onClick={() => answerAsk(false)} />
          <motion.div
            ref={panel}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={id}
            className="vekt-glass-sheet relative mx-3 mb-[max(12px,env(safe-area-inset-bottom))] w-[calc(100%-24px)] max-w-[456px] rounded-[30px] p-5 lg:mb-0"
            initial={{ y: 16 }}
            animate={{ y: 0 }}
            exit={{ y: 16 }}
            transition={FADE}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <ConfirmQuestion id={id} question={a} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
