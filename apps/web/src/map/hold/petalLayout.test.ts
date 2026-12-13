import { describe, expect, it } from 'vitest';
import type { Pt } from '../model';
import { BOTTOM_CLEAR, R1, TOP_CLEAR, petalLayout, wedgePath } from './petalLayout';

const SIZE: [number, number] = [390, 844];
const rad = (a: number) => (a * Math.PI) / 180;

describe('petalLayout', () => {
  it('opens east at mid screen with petals at -50, 0, 50', () => {
    const l = petalLayout([195, 422], SIZE, 1);
    expect(l.side).toBe(1);
    expect(l.petals.map((p) => p.angle)).toEqual([-50, 0, 50]);
    expect(l.petals.map((p) => p.action)).toEqual(['flash', 'send', 'try']);
  });

  it('opens west at mid screen with petals at 230, 180, 130', () => {
    const l = petalLayout([195, 422], SIZE, -1);
    expect(l.side).toBe(-1);
    expect(l.petals.map((p) => p.angle)).toEqual([230, 180, 130]);
  });

  it('flips to the west when the east side would pass the edge', () => {
    expect(petalLayout([330, 422], SIZE, 1).side).toBe(-1);
  });

  it('flips to the east when the west side would pass the edge', () => {
    expect(petalLayout([60, 422], SIZE, -1).side).toBe(1);
  });

  it('keeps every petal tip inside the clear band near the top and bottom', () => {
    for (const side of [1, -1] as const) {
      for (const y of [80, 800]) {
        const origin: Pt = [195, y];
        for (const p of petalLayout(origin, SIZE, side).petals) {
          const tipY = y + Math.sin(rad(p.angle)) * R1;
          expect(tipY).toBeGreaterThanOrEqual(TOP_CLEAR - 1);
          expect(tipY).toBeLessThanOrEqual(SIZE[1] - BOTTOM_CLEAR + 1);
        }
      }
    }
  });

  it('puts Flash above Try on both sides', () => {
    for (const side of [1, -1] as const) {
      const [flash, , tryP] = petalLayout([195, 422], SIZE, side).petals;
      expect(flash.centre[1]).toBeLessThan(tryP.centre[1]);
    }
  });

  it('puts centre, label and glow on the petal angle', () => {
    const p = petalLayout([195, 422], SIZE, 1).petals[0];
    expect(p.centre[0]).toBeCloseTo(Math.cos(rad(-50)) * 105);
    expect(p.centre[1]).toBeCloseTo(Math.sin(rad(-50)) * 105);
    expect(p.label[0]).toBeCloseTo(200 + Math.cos(rad(-50)) * 104);
    expect(p.glow[1]).toBeCloseTo(200 + Math.sin(rad(-50)) * 120 - 50);
  });
});

describe('wedgePath', () => {
  it('is a closed path', () => {
    const d = wedgePath(0);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
  });
});
