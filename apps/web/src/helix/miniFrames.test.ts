import { describe, expect, test } from 'vitest';
import { fillStep, frameIndexAt, framesFor, miniFrameUrl } from './miniFrames';

describe('mini helix frame sequence', () => {
  test('maps progress to a fill step with a 5 floor and a 50 ceiling', () => {
    expect(fillStep(0)).toBe(5);
    expect(fillStep(0.42)).toBe(21);
    expect(fillStep(1.3)).toBe(50);
  });

  test('plays every fill step between from and to', () => {
    expect(framesFor({ from: 0.4, to: 0.46, levelUp: false, remainder: 0 })).toEqual([
      'f20',
      'f21',
      'f22',
      'f23',
    ]);
  });

  test('shows a single frame when there is nothing to play', () => {
    expect(framesFor({ from: 0.5, to: 0.5, levelUp: false, remainder: 0 })).toEqual(['f25']);
  });

  test('plays the fill to 50, the spin, then the remainder on a level-up', () => {
    const up = framesFor({ from: 0.9, to: 1, levelUp: true, remainder: 0.2 });
    expect(up.slice(0, 6)).toEqual(['f45', 'f46', 'f47', 'f48', 'f49', 'f50']);
    expect(up.slice(6, 23)).toEqual(
      Array.from({ length: 17 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`),
    );
    expect(up.at(-1)).toBe('f10');
    expect(up.length).toBeLessThanOrEqual(35);
  });

  test('thins a long level-up fill but keeps its first and last frame within 35 total', () => {
    const up = framesFor({ from: 0.05, to: 1, levelUp: true, remainder: 0.5 });
    expect(up[0]).toBe('f05');
    expect(up.slice(-18, -1)).toEqual(
      Array.from({ length: 17 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`),
    );
    expect(up.at(-1)).toBe('f25');
    expect(up.length).toBeLessThanOrEqual(35);
  });

  test('thins a non-level-up fill longer than 35 frames and keeps the last step', () => {
    const play = framesFor({ from: 0, to: 1, levelUp: false, remainder: 0 });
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
