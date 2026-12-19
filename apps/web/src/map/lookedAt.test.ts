import { describe, expect, it } from 'vitest';
import { faceDistance, lookedAt } from './lookedAt';
import type { MapOverlay } from './GymMap';
import type { Pt } from './model';

const box = (x: number, y: number, w = 40, h = 40): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const wall = (id: string, pts: Pt[], o: { hidden?: boolean; cap?: boolean } = {}) => ({ wall: { id }, faces: [{ key: '0.0', pts, ...o }] });
const at = (painted: unknown[]) => lookedAt({ painted: painted as MapOverlay['painted'], view: { x: 0, y: 0, k: 1 }, size: [400, 1000] });

describe('the wall being looked at', () => {
  it('measures to the face, not its middle: 0 inside it', () => {
    expect(faceDistance(box(0, 0), [20, 20])).toBe(0);
    expect(faceDistance(box(0, 0), [50, 20])).toBe(10);
  });
  it('is the one nearest the middle of the screen', () => {
    expect(at([wall('far', box(0, 0)), wall('near', box(180, 440))])).toBe('near');
  });
  it('a long wall under the middle beats a short one just beside it', () => {
    expect(at([wall('short', box(215, 440, 20, 40)), wall('long', box(-300, 440, 510, 40))])).toBe('long');
  });
  it('reads climbing faces only: a hidden face or a top does not count', () => {
    expect(at([wall('hidden', box(180, 440), { hidden: true }), wall('top', box(180, 440), { cap: true }), wall('shown', box(0, 0))])).toBe('shown');
    expect(at([])).toBeNull();
  });
});
