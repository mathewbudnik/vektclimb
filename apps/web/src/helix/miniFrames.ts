export type MiniPlay = {
  from: number;
  to: number;
  levelUp: boolean;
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
    // A level-up ends full: the helix is the level just earned. The gauge beside it shows the remainder.
    return [...fill, ...spinFrames(), frameName(FILL_MAX_STEP)];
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
  holdMs = 0,
): number => {
  const total = fillCount + spinCount;
  if (total === 0) return 0;
  const fillSpan = fillCount > 0 ? fillMs : 0;
  let index: number;
  if (fillCount > 0 && elapsed < fillSpan) index = Math.floor((elapsed / fillSpan) * fillCount);
  else if (fillCount > 0 && elapsed < fillSpan + holdMs) index = fillCount - 1;
  else if (spinCount > 0) index = fillCount + Math.floor(((elapsed - fillSpan - holdMs) / spinMs) * spinCount);
  else index = fillCount - 1;
  return Number.isFinite(index) ? Math.min(total - 1, Math.max(0, index)) : 0;
};

export const FILL_MS = 900;
export const SPIN_MS = 600;
// The beat at the top before a level-up spins (hit-stop): full, glowing, still.
export const HOLD_MS = 140;
// A full level-up fill (17 frames) takes the whole 0.9 s; shorter fills take less, so a one-step fill
// goes straight into the spin instead of holding still.
const FILL_FRAME_MS = FILL_MS / LEVEL_UP_FILL_MAX;

const isSpin = (name: string): boolean => name.startsWith('s');

export type Segment = { names: string[]; ms: number };

const fillSegment = (names: string[]): Segment => ({ names, ms: Math.min(FILL_MS, names.length * FILL_FRAME_MS) });

// Fill frames, spin frames, then the remainder (which shows at once).
export const segmentsOf = (names: string[]): { fill: Segment; hold: { ms: number }; spin: Segment; tail: string[] } => {
  const firstSpin = names.findIndex(isSpin);
  if (firstSpin === -1) return { fill: fillSegment(names), hold: { ms: 0 }, spin: { names: [], ms: SPIN_MS }, tail: [] };
  let lastSpin = firstSpin;
  while (lastSpin + 1 < names.length && isSpin(names[lastSpin + 1] ?? '')) lastSpin += 1;
  return {
    fill: fillSegment(names.slice(0, firstSpin)),
    hold: { ms: firstSpin > 0 ? HOLD_MS : 0 },
    spin: { names: names.slice(firstSpin, lastSpin + 1), ms: SPIN_MS },
    tail: names.slice(lastSpin + 1),
  };
};

type Theme = 'light' | 'dark';

/** What a play has drawn so far: `key` names the play, `theme` the theme its frames were decoded in. */
export type MiniShown = { key: string; name: string; glow: number; done: boolean; theme: Theme };
export type MiniView = { name: string; glow: number; done: boolean };

const lastOf = (names: string[]): string => names[names.length - 1] ?? 'f05';

// The frame to draw now. Anything other than a play in progress, in the theme it was decoded in, shows the
// last frame: so a theme switch mid-play never draws a frame that was not decoded, and a stopped play stays put.
export const miniView = (o: { names: string[]; key: string; run: boolean; reduced: boolean; theme: Theme; shown: MiniShown | null }): MiniView => {
  const last: MiniView = { name: lastOf(o.names), glow: 0, done: true };
  if (!o.run || o.reduced) return last;
  if (!o.shown || o.shown.key !== o.key) return { name: o.names[0] ?? last.name, glow: 0, done: false };
  if (o.shown.done || o.shown.theme !== o.theme) return last;
  return { name: o.shown.name, glow: o.shown.glow, done: false };
};

/** A play starts once per sheet: run flipping false then true again does not replay it. */
export const shouldPlay = (o: { run: boolean; reduced: boolean; key: string; startedKey: string | null }): boolean =>
  o.run && !o.reduced && o.startedKey !== o.key;
