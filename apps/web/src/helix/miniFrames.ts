export type MiniPlay = {
  from: number;
  to: number;
  levelUp: boolean;
  remainder: number;
};

const FILL_MIN_STEP = 5;
const FILL_MAX_STEP = 50;
const SPIN_FRAMES = 17;
const PLAY_MAX_FRAMES = 35;
const LEVEL_UP_FILL_MAX = SPIN_FRAMES;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const frameName = (step: number): string => `f${String(step).padStart(2, '0')}`;

const spinFrames = (): string[] =>
  Array.from({ length: SPIN_FRAMES }, (_, i) => `s${String(i + 1).padStart(2, '0')}`);

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

// Keep every stride-th step, always keeping the first and the last. The stride
// starts at 2 and widens only until the result fits within `max` frames.
const thin = (steps: number[], max: number): number[] => {
  if (steps.length <= max) return steps;
  const lastIndex = steps.length - 1;
  let stride = 2;
  for (;;) {
    const picked = steps.filter((_, i) => i % stride === 0 || i === lastIndex);
    if (picked.length <= max) return picked;
    stride += 1;
  }
};

export const fillStep = (progress: number): number =>
  Math.max(FILL_MIN_STEP, Math.round(clamp01(progress) * FILL_MAX_STEP));

export const framesFor = (play: MiniPlay): string[] => {
  const start = fillStep(play.from);

  if (play.levelUp) {
    const fill = thin(range(start, FILL_MAX_STEP), LEVEL_UP_FILL_MAX).map(frameName);
    return [...fill, ...spinFrames(), frameName(fillStep(play.remainder))];
  }

  const end = fillStep(play.to);
  if (play.to <= play.from) return [frameName(start)];
  return thin(range(start, end), PLAY_MAX_FRAMES).map(frameName);
};

export const miniFrameUrl = (theme: 'light' | 'dark', name: string): string =>
  `/assets/helix-mini/${theme}/${name}.webp`;

// Index of the frame to show `elapsed` ms into a play: fill frames share
// `fillMs`, spin frames share `spinMs`. Empty segments are skipped, and the
// result is always an integer in [0, fillCount + spinCount - 1].
export const frameIndexAt = (
  elapsed: number,
  fillCount: number,
  spinCount: number,
  fillMs: number,
  spinMs: number,
): number => {
  const total = fillCount + spinCount;
  if (total === 0) return 0;
  const fillSpan = fillCount > 0 ? fillMs : 0;
  let index: number;
  if (fillCount > 0 && elapsed < fillSpan) index = Math.floor((elapsed / fillSpan) * fillCount);
  else if (spinCount > 0) index = fillCount + Math.floor(((elapsed - fillSpan) / spinMs) * spinCount);
  else index = fillCount - 1;
  return Number.isFinite(index) ? Math.min(total - 1, Math.max(0, index)) : 0;
};
