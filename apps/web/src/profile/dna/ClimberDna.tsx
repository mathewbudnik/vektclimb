// Climber DNA on You (spec section 5): the style name, the top three skills, then the DNA turning slowly.
// Tap the DNA to unravel it into one bar per skill; tap Wind it up or press Escape to go back.
// Without WebGL (or if the 3D context is lost) the bars show on their own, so You never breaks.
import type { Dna, StyleId } from '@vekt/shared';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Component, Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSheetLanded } from '../../design/sheetContext';
import { DnaBars, DnaCard } from './DnaBars';
import { dnaHeading, skillWithGrade } from './model';
import { useDna } from './useDna';

const LazyDnaHelix3d = lazy(() => import('./DnaHelix3d').then((m) => ({ default: m.DnaHelix3d })));

const ACTION = 'vekt-press inline-flex min-h-11 items-center self-start px-2 text-[15px] font-medium underline underline-offset-4';

/** Can this browser open a WebGL context? Checked once; the test context is released straight away. */
let webglChecked: boolean | null = null;
export function canUseWebGL(): boolean {
  if (webglChecked !== null) return webglChecked;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    webglChecked = gl != null;
  } catch {
    webglChecked = false;
  }
  return webglChecked;
}

/** Catches a 3D failure (no context, lost context) and hands it up instead of taking the page down. */
class Catch3d extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Heading({ dna }: { dna: Dna }) {
  const { title, note } = dnaHeading(dna);
  const top = dna.top.map((id) => dna.skills.find((s) => s.id === id)).filter((s) => s != null);
  return (
    <div className="flex flex-col gap-1">
      <p data-dna-style className="text-[22px] leading-[1.15] font-semibold">
        {title}
      </p>
      {note && (
        <p data-dna-note className="text-[15px] text-fg-muted">
          {note}
        </p>
      )}
      {top.length > 0 && (
        <p data-dna-top className="flex flex-wrap gap-x-4 text-[15px] font-medium tabular-nums">
          {top.map((s) => (
            <span key={s.id}>{skillWithGrade(s)}</span>
          ))}
        </p>
      )}
    </div>
  );
}

/**
 * Whether any of an element is on screen: false once it is scrolled away or a page covers it (you/SheetPages.tsx clips the
 * page under to nothing). True until the browser says otherwise. Give the returned ref to the element.
 */
function useOnScreen(): [(el: Element | null) => void, boolean] {
  const [el, ref] = useState<Element | null>(null);
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!el || typeof IntersectionObserver !== 'function') return;
    const io = new IntersectionObserver((entries) => setOn(entries.at(-1)!.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [el]);
  return [ref, on];
}

type Phase = 'helix' | 'unravelling' | 'bars' | 'winding';

export function DnaView({ dna }: { dna: Dna }) {
  const reduced = useReducedMotion() ?? false;
  const [failed, setFailed] = useState(false);
  // Building the 3D helix takes a tenth of a second or two: not while the sheet it is in slides up.
  const landed = useSheetLanded();
  // It turns, so it draws on every frame: only while someone can see it, or scrolling below it and the next page stutter.
  const [helixRef, seen] = useOnScreen();
  const draw3d = useMemo(() => canUseWebGL(), []) && !failed;
  const [phase, setPhase] = useState<Phase>('helix');
  const [selected, setSelected] = useState<StyleId | null>(null);
  // Without 3D there is nothing to unravel: the bars are the DNA.
  const shown: Phase = draw3d ? phase : 'bars';

  // Reduced motion skips the unravel: the bars and the helix swap with a fade.
  const unravel = () => setPhase(reduced ? 'bars' : 'unravelling');
  const windUp = () => {
    setSelected(null);
    setPhase(reduced ? 'helix' : 'winding');
  };

  useEffect(() => {
    if (shown !== 'bars' || !draw3d) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && windUp();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: reduced ? 0.15 : 0.25 } };

  return (
    <section data-climber-dna data-dna-view={shown} aria-label="Climber DNA" className="flex flex-col gap-3">
      <Heading dna={dna} />
      <AnimatePresence mode="wait" initial={false}>
        {shown === 'bars' ? (
          <motion.div key="bars" {...fade} className="flex flex-col gap-3">
            {draw3d && (
              <button type="button" data-dna-wind className={`${ACTION} -ml-2`} onClick={windUp}>
                Wind it up
              </button>
            )}
            <DnaBars dna={dna} selected={selected} onSelect={setSelected} />
            <DnaCard dna={dna} selected={selected} hint="Tap a skill for its next step." />
          </motion.div>
        ) : (
          <motion.div key="helix" {...fade} className="flex flex-col gap-3">
            <button
              ref={helixRef}
              type="button"
              data-dna-helix
              aria-label="Climber DNA. Tap to see every skill."
              onClick={() => shown === 'helix' && unravel()}
              className="mx-auto h-[440px] w-full max-w-[420px] cursor-pointer lg:h-[520px]"
            >
              {landed && (
                <Catch3d onError={() => setFailed(true)}>
                  <Suspense fallback={<span className="block h-full w-full" aria-busy="true" />}>
                    <LazyDnaHelix3d
                      dna={dna}
                      spin={!reduced && seen}
                      target={shown === 'unravelling' ? 1 : 0}
                      from={shown === 'winding' ? 1 : 0}
                      onSettled={(at) => setPhase(at === 1 ? 'bars' : 'helix')}
                      onError={() => setFailed(true)}
                    />
                  </Suspense>
                </Catch3d>
              )}
            </button>
            <DnaCard dna={dna} selected={null} hint="Tap to see every skill." />
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export function ClimberDna() {
  const dna = useDna(true);
  if (dna.isPending) {
    return (
      <p className="text-[15px] text-fg-muted" aria-busy="true">
        Reading your DNA.
      </p>
    );
  }
  if (dna.isError) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-[15px]">Your DNA didn't load.</p>
        <button type="button" className={`${ACTION} -ml-2`} onClick={() => void dna.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  return <DnaView dna={dna.data} />;
}
