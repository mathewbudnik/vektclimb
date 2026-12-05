import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDomTheme } from '../design/useDomTheme';
import { frameIndexAt, framesFor, miniFrameUrl, miniView, segmentsOf, shouldPlay, type MiniPlay, type MiniShown } from './miniFrames';

const FRAME_WIDTH = 176;
const FRAME_HEIGHT = 224;
const DECODE_TIMEOUT_MS = 1500;
const GLOW_COLOR = '#E5D849';

type MiniHelixProps = {
  play: MiniPlay;
  size: number;
  run: boolean;
  reduced: boolean;
  delayMs?: number;
  /** Told when the play moves from filling to spinning to done, however it gets there. */
  onPhase?: (phase: MiniPhase) => void;
};

// wait: on its first frame, not moving yet (the delay and the decode); fill; spin; done.
export type MiniPhase = 'wait' | 'fill' | 'spin' | 'done';

const lastOf = (names: string[]): string => names[names.length - 1] ?? 'f05';

const finiteOrZero = (value: number): number => (Number.isFinite(value) ? value : 0);

// 0 at both ends of the spin, 1 in the middle: the glow fades in, then out.
const glowAt = (spinProgress: number): number => 1 - Math.abs(2 * spinProgress - 1);

const decodeFrame = (url: string): Promise<void> => {
  const img = new Image();
  img.src = url;
  return img.decode().catch(() => undefined);
};

export function MiniHelix({ play, size, run, reduced, delayMs = 700, onPhase }: MiniHelixProps) {
  const theme = useDomTheme();
  const themeRef = useRef(theme);
  useLayoutEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  const from = finiteOrZero(play.from);
  const to = finiteOrZero(play.to);
  const remainder = finiteOrZero(play.remainder);
  const { levelUp } = play;
  const key = `${from}|${to}|${levelUp}|${remainder}`;
  const names = framesFor({ from, to, levelUp, remainder });

  // Only the play's own callbacks set this; the frame before a play starts, and after it stops, is derived.
  const [shown, setShown] = useState<MiniShown | null>(null);
  const startedKey = useRef<string | null>(null);

  useEffect(() => {
    if (!shouldPlay({ run, reduced, key, startedKey: startedKey.current })) return;
    const names = framesFor({ from, to, levelUp, remainder });
    const last = lastOf(names);

    let cancelled = false;
    let raf = 0;
    let decodeTimer = 0;
    const finish = () => setShown((prev) => ({ key, name: last, glow: 0, done: true, theme: prev?.theme ?? themeRef.current }));

    const animate = (playTheme: MiniShown['theme']) => {
      const { fill, spin } = segmentsOf(names);
      const total = fill.ms * Number(fill.names.length > 0) + spin.ms * Number(spin.names.length > 0);
      const startedAt = performance.now();
      let index = 0;

      const tick = (now: number) => {
        if (cancelled) return;
        const elapsed = now - startedAt;
        // The other theme's frames were not decoded: stop on the last frame instead of fetching them one by one.
        if (themeRef.current !== playTheme || (elapsed >= total && index >= fill.names.length + spin.names.length - 1)) {
          finish();
          return;
        }
        // Advance at most one frame per animation frame so none is skipped silently.
        const wanted = frameIndexAt(elapsed, fill.names.length, spin.names.length, fill.ms, spin.ms);
        index = Math.max(index, Math.min(wanted, index + 1));
        const inSpin = index >= fill.names.length;
        const spinIndex = index - fill.names.length;
        const glow = inSpin ? glowAt((spinIndex + 0.5) / spin.names.length) : 0;
        const name = (inSpin ? spin.names[spinIndex] : fill.names[index]) ?? last;
        setShown((prev) =>
          prev && prev.key === key && prev.name === name && prev.glow === glow && !prev.done ? prev : { key, name, glow, done: false, theme: playTheme },
        );
        raf = requestAnimationFrame(tick);
      };

      if (fill.names.length + spin.names.length === 0) {
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    const timer = window.setTimeout(() => {
      startedKey.current = key;
      const playTheme = themeRef.current;
      if (names.length < 2) {
        finish();
        return;
      }
      setShown({ key, name: names[0] ?? last, glow: 0, done: false, theme: playTheme });
      let timedOut = false;
      decodeTimer = window.setTimeout(() => {
        timedOut = true;
        if (!cancelled) finish();
      }, DECODE_TIMEOUT_MS);
      void Promise.all(names.map((name) => decodeFrame(miniFrameUrl(playTheme, name)))).then(() => {
        window.clearTimeout(decodeTimer);
        if (cancelled || timedOut) return;
        if (themeRef.current !== playTheme) finish();
        else animate(playTheme);
      });
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(decodeTimer);
      cancelAnimationFrame(raf);
      // A play cut short (run went false, or the sheet changed) ends on its last frame and is not replayed.
      setShown((prev) => (prev && prev.key === key && !prev.done ? { ...prev, name: last, glow: 0, done: true } : prev));
    };
  }, [key, from, to, levelUp, remainder, run, reduced, delayMs]);

  const view = miniView({ names, key, run, reduced, theme, shown });
  const phase: MiniPhase = view.done ? 'done' : view.name.startsWith('s') ? 'spin' : view.name !== names[0] ? 'fill' : 'wait';
  const onPhaseRef = useRef(onPhase);
  useLayoutEffect(() => {
    onPhaseRef.current = onPhase;
  }, [onPhase]);
  useEffect(() => {
    onPhaseRef.current?.(phase);
  }, [phase]);
  const blur = size * 0.1 * view.glow;

  return (
    <span
      data-mini-helix
      data-frame={view.name}
      data-done={view.done ? '' : undefined}
      aria-hidden="true"
      className="inline-block pointer-events-none"
      style={{ height: size, width: (size * FRAME_WIDTH) / FRAME_HEIGHT }}
    >
      <img
        src={miniFrameUrl(theme, view.name)}
        alt=""
        draggable={false}
        className="block h-full w-full pointer-events-none"
        style={view.glow > 0 ? { filter: `drop-shadow(0 0 ${blur}px ${GLOW_COLOR})` } : undefined}
      />
    </span>
  );
}
