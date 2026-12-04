import { useEffect, useRef, useState } from 'react';
import { useDomTheme } from '../design/useDomTheme';
import { framesFor, miniFrameUrl, type MiniPlay } from './miniFrames';

const FRAME_WIDTH = 176;
const FRAME_HEIGHT = 224;
const FILL_MS = 900;
const SPIN_MS = 600;
const DECODE_TIMEOUT_MS = 1500;
const GLOW_COLOR = '#E5D849';

type MiniHelixProps = {
  play: MiniPlay;
  size: number;
  run: boolean;
  reduced: boolean;
  delayMs?: number;
};

type Shown = { name: string; glow: number; done: boolean };

const lastOf = (names: string[]): string => names[names.length - 1] ?? 'f05';

const finiteOrZero = (value: number): number => (Number.isFinite(value) ? value : 0);

const isSpin = (name: string): boolean => name.startsWith('s');

// 0 at both ends of the spin, 1 in the middle: the glow fades in, then out.
const glowAt = (spinProgress: number): number => 1 - Math.abs(2 * spinProgress - 1);

type Segment = { names: string[]; ms: number };

// Fill frames, spin frames, then the remainder (which shows at once).
const segmentsOf = (names: string[]): { fill: Segment; spin: Segment; tail: string[] } => {
  const firstSpin = names.findIndex(isSpin);
  if (firstSpin === -1) return { fill: { names, ms: FILL_MS }, spin: { names: [], ms: SPIN_MS }, tail: [] };
  let lastSpin = firstSpin;
  while (lastSpin + 1 < names.length && isSpin(names[lastSpin + 1] ?? '')) lastSpin += 1;
  return {
    fill: { names: names.slice(0, firstSpin), ms: FILL_MS },
    spin: { names: names.slice(firstSpin, lastSpin + 1), ms: SPIN_MS },
    tail: names.slice(lastSpin + 1),
  };
};

const decodeFrame = (url: string): Promise<void> => {
  const img = new Image();
  img.src = url;
  return img.decode().catch(() => undefined);
};

export function MiniHelix({ play, size, run, reduced, delayMs = 700 }: MiniHelixProps) {
  const theme = useDomTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const from = finiteOrZero(play.from);
  const to = finiteOrZero(play.to);
  const remainder = finiteOrZero(play.remainder);
  const { levelUp } = play;

  const [shown, setShown] = useState<Shown>(() => {
    const names = framesFor({ from, to, levelUp, remainder });
    return { name: names[0] ?? 'f05', glow: 0, done: false };
  });

  useEffect(() => {
    const names = framesFor({ from, to, levelUp, remainder });
    const last = lastOf(names);

    if (!run || reduced) {
      setShown({ name: last, glow: 0, done: true });
      return;
    }

    setShown({ name: names[0] ?? last, glow: 0, done: false });

    let cancelled = false;
    let raf = 0;
    let decodeTimer = 0;
    const finish = () => setShown({ name: last, glow: 0, done: true });

    const animate = () => {
      const { fill, spin, tail } = segmentsOf(names);
      const fillEach = fill.names.length > 0 ? fill.ms / fill.names.length : 0;
      const spinEach = spin.names.length > 0 ? spin.ms / spin.names.length : 0;
      const total = fill.ms * Number(fill.names.length > 0) + spin.ms * Number(spin.names.length > 0);
      const startedAt = performance.now();
      let index = 0;

      const tick = (now: number) => {
        if (cancelled) return;
        const elapsed = now - startedAt;
        if (elapsed >= total && index >= fill.names.length + spin.names.length - 1) {
          finish();
          return;
        }
        // Advance at most one frame per animation frame so none is skipped silently.
        const fillMs = fill.names.length > 0 ? fill.ms : 0;
        const wanted =
          elapsed < fillMs
            ? Math.floor(elapsed / fillEach)
            : fill.names.length + Math.min(spin.names.length - 1, Math.floor((elapsed - fillMs) / spinEach));
        index = Math.max(index, Math.min(wanted, index + 1));
        const inSpin = index >= fill.names.length;
        const spinIndex = index - fill.names.length;
        const glow = inSpin ? glowAt((spinIndex + 0.5) / spin.names.length) : 0;
        const name = (inSpin ? spin.names[spinIndex] : fill.names[index]) ?? last;
        setShown({ name, glow, done: false });
        raf = requestAnimationFrame(tick);
      };

      if (fill.names.length + spin.names.length === 0) {
        setShown({ name: lastOf(tail), glow: 0, done: true });
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    const timer = window.setTimeout(() => {
      if (names.length < 2) {
        finish();
        return;
      }
      let timedOut = false;
      decodeTimer = window.setTimeout(() => {
        timedOut = true;
        if (!cancelled) finish();
      }, DECODE_TIMEOUT_MS);
      void Promise.all(names.map((name) => decodeFrame(miniFrameUrl(themeRef.current, name)))).then(() => {
        window.clearTimeout(decodeTimer);
        if (cancelled || timedOut) return;
        animate();
      });
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(decodeTimer);
      cancelAnimationFrame(raf);
    };
  }, [from, to, levelUp, remainder, run, reduced, delayMs]);

  const blur = size * 0.1 * shown.glow;

  return (
    <span
      data-mini-helix
      data-frame={shown.name}
      data-done={shown.done ? '' : undefined}
      aria-hidden="true"
      className="inline-block pointer-events-none"
      style={{ height: size, width: (size * FRAME_WIDTH) / FRAME_HEIGHT }}
    >
      <img
        src={miniFrameUrl(theme, shown.name)}
        alt=""
        draggable={false}
        className="block h-full w-full pointer-events-none"
        style={shown.glow > 0 ? { filter: `drop-shadow(0 0 ${blur}px ${GLOW_COLOR})` } : undefined}
      />
    </span>
  );
}
