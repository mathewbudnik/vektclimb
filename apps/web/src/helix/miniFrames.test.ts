import { describe, expect, test } from 'vitest';
import { FILL_MS, HOLD_MS, SPIN_MS, fillStep, frameIndexAt, framesFor, miniFrameUrl, miniView, segmentsOf, shouldPlay, type MiniShown } from './miniFrames';

describe('mini helix frame sequence', () => {
  test('maps progress to a fill step with a 5 floor and a 50 ceiling', () => {
    expect(fillStep(0)).toBe(5);
    expect(fillStep(0.42)).toBe(21);
    expect(fillStep(1.3)).toBe(50);
  });

  test('plays every fill step between from and to', () => {
    expect(framesFor({ from: 0.4, to: 0.46, levelUp: false })).toEqual([
      'f20',
      'f21',
      'f22',
      'f23',
    ]);
  });

  test('shows a single frame when there is nothing to play', () => {
    expect(framesFor({ from: 0.5, to: 0.5, levelUp: false })).toEqual(['f25']);
  });

  test('plays the fill to 50, the spin, then ends full on a level-up', () => {
    const up = framesFor({ from: 0.9, to: 1, levelUp: true });
    expect(up.slice(0, 6)).toEqual(['f45', 'f46', 'f47', 'f48', 'f49', 'f50']);
    expect(up.slice(6, 23)).toEqual(
      Array.from({ length: 17 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`),
    );
    expect(up.at(-1)).toBe('f50');
    expect(up.length).toBeLessThanOrEqual(35);
  });

  test('thins a long level-up fill but keeps its first and last frame within 35 total', () => {
    const up = framesFor({ from: 0.05, to: 1, levelUp: true });
    expect(up[0]).toBe('f05');
    expect(up.slice(-18, -1)).toEqual(
      Array.from({ length: 17 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`),
    );
    expect(up.at(-1)).toBe('f50');
    expect(up.length).toBeLessThanOrEqual(35);
  });

  test('thins a non-level-up fill longer than 35 frames and keeps the last step', () => {
    const play = framesFor({ from: 0, to: 1, levelUp: false });
    expect(play[0]).toBe('f05');
    expect(play.at(-1)).toBe('f50');
    expect(play.length).toBeLessThanOrEqual(35);
  });

  test('builds the public webp url for a theme and frame', () => {
    expect(miniFrameUrl('dark', 'f07')).toBe('/assets/helix-mini/dark/f07.webp');
  });
});

describe('frameIndexAt', () => {
  test('lands on the last fill index at exactly fillMs with no spin frames', () => {
    expect(frameIndexAt(900, 4, 0, 900, 600)).toBe(3);
  });

  test('handles a spin-only play at elapsed 0', () => {
    expect(frameIndexAt(0, 0, 17, 900, 600)).toBe(0);
  });

  test('moves from fill into spin and clamps at the end', () => {
    expect(frameIndexAt(450, 10, 17, 900, 600)).toBe(5);
    expect(frameIndexAt(900, 10, 17, 900, 600)).toBe(10);
    expect(frameIndexAt(99999, 10, 17, 900, 600)).toBe(26);
  });
});

describe('segmentsOf', () => {
  test('a one-step fill before a level-up spin moves straight into the spin', () => {
    // 1590 of level 4 (900..1600) is 98.6 percent: f49, f50, then the spin.
    const { fill, spin } = segmentsOf(framesFor({ from: 690 / 700, to: 1, levelUp: true }));
    expect(fill.names).toEqual(['f49', 'f50']);
    expect(fill.ms).toBeLessThan(150);
    expect(spin.ms).toBe(SPIN_MS);
  });

  test('fill time grows with the frames and tops out at 0.9 s', () => {
    const short = segmentsOf(framesFor({ from: 0.4, to: 0.46, levelUp: false })).fill;
    expect(short.names).toHaveLength(4);
    expect(short.ms).toBeLessThan(FILL_MS);
    const fullUp = segmentsOf(framesFor({ from: 0, to: 1, levelUp: true })).fill.ms;
    expect(fullUp).toBeGreaterThan(800);
    expect(fullUp).toBeLessThanOrEqual(FILL_MS);
    expect(segmentsOf(framesFor({ from: 0, to: 1, levelUp: false })).fill.ms).toBe(FILL_MS);
    expect(FILL_MS).toBe(900);
    expect(SPIN_MS).toBe(600);
  });
});

describe('miniView', () => {
  const names = ['f20', 'f21', 'f22', 'f23'];
  const key = 'k';
  const playing: MiniShown = { key, name: 'f21', glow: 0, done: false, theme: 'light' };

  test('shows the first frame, still playing, before this play has drawn anything', () => {
    expect(miniView({ names, key, run: true, reduced: false, theme: 'light', shown: null })).toEqual({ name: 'f20', glow: 0, done: false });
  });

  test('shows the last frame at once when not running or with reduced motion', () => {
    expect(miniView({ names, key, run: false, reduced: false, theme: 'light', shown: playing })).toEqual({ name: 'f23', glow: 0, done: true });
    expect(miniView({ names, key, run: true, reduced: true, theme: 'light', shown: null })).toEqual({ name: 'f23', glow: 0, done: true });
  });

  test('shows the frame being played in the theme it was decoded for', () => {
    expect(miniView({ names, key, run: true, reduced: false, theme: 'light', shown: playing })).toEqual({ name: 'f21', glow: 0, done: false });
  });

  test('a theme switch mid-play lands on the last frame, done, instead of drawing undecoded frames', () => {
    expect(miniView({ names, key, run: true, reduced: false, theme: 'dark', shown: playing })).toEqual({ name: 'f23', glow: 0, done: true });
  });

  test('a stopped play stays on its last frame when run comes back', () => {
    const stopped: MiniShown = { ...playing, done: true };
    expect(miniView({ names, key, run: true, reduced: false, theme: 'light', shown: stopped })).toEqual({ name: 'f23', glow: 0, done: true });
  });
});

describe('shouldPlay', () => {
  test('plays a new play once, and never again when run flips false then true', () => {
    expect(shouldPlay({ run: true, reduced: false, key: 'k', startedKey: null })).toBe(true);
    expect(shouldPlay({ run: true, reduced: false, key: 'k', startedKey: 'k' })).toBe(false);
    expect(shouldPlay({ run: true, reduced: false, key: 'other', startedKey: 'k' })).toBe(true);
    expect(shouldPlay({ run: false, reduced: false, key: 'k', startedKey: null })).toBe(false);
    expect(shouldPlay({ run: true, reduced: true, key: 'k', startedKey: null })).toBe(false);
  });
});

describe('the hold before the spin', () => {
  test('a level-up holds on the full frame for HOLD_MS before the spin starts', () => {
    const { fill, hold, spin } = segmentsOf(framesFor({ from: 0.5, to: 1, levelUp: true }));
    expect(hold.ms).toBe(HOLD_MS);
    const last = fill.names.length - 1;
    expect(frameIndexAt(fill.ms + 1, fill.names.length, spin.names.length, fill.ms, spin.ms, hold.ms)).toBe(last);
    expect(frameIndexAt(fill.ms + HOLD_MS - 1, fill.names.length, spin.names.length, fill.ms, spin.ms, hold.ms)).toBe(last);
    expect(frameIndexAt(fill.ms + HOLD_MS + 1, fill.names.length, spin.names.length, fill.ms, spin.ms, hold.ms)).toBe(fill.names.length);
  });

  test('a plain fill has no hold', () => {
    expect(segmentsOf(framesFor({ from: 0.4, to: 0.46, levelUp: false })).hold.ms).toBe(0);
  });
});
