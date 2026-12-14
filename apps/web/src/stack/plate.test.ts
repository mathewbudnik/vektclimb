import { readFileSync } from 'node:fs';
import { type GymPayload } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { etching, plateOf, slabInk, slabSides, type InkState } from './plate';
import { RANK_INK } from './rankInk';

const gym = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;

describe('slabInk', () => {
  it('full ink is the neutral slab, unmixed', () => {
    const m = RANK_INK;
    expect(slabInk(2, 'full')).toEqual({ top: m.topFill, left: m.rimLight, right: m.rimDark, stroke: m.accent, strokeWidth: 2.4, etch: m.accent });
  });

  it('every floor is the same neutral slab whatever its rank (owner, 2026-12-13), yours edged in indigo', () => {
    const m = RANK_INK;
    expect(slabInk(4, 'rest')).toMatchObject({ top: m.topFill, left: m.rimLight, right: m.rimDark, stroke: m.accent });
    expect(slabInk(4, 'mine')).toMatchObject({ top: m.topFill, stroke: 'var(--indigo)' });
    expect(slabInk(5, 'rest')).toEqual(slabInk(1, 'rest'));
  });

  it('floors above your peak fade their division into the page, still opaque', () => {
    for (const v of Object.values(slabInk(7, 'locked'))) if (typeof v === 'string') expect(v).toMatch(/^color-mix\(in srgb, #[0-9A-F]{6} \d+%, var\(--bg\)\)$/i);
  });

  it('never uses saturate or filter', () => {
    const states: InkState[] = ['full', 'mine', 'rest', 'locked'];
    for (let floor = 0; floor <= 8; floor++) {
      for (const state of states) {
        for (const v of Object.values(slabInk(floor, state))) expect(String(v)).not.toMatch(/saturate|filter/);
      }
    }
  });
});

describe('slabSides', () => {
  it('shows two sides of the fixture gym, one of them on the left', () => {
    const sides = slabSides(plateOf(gym));
    expect(sides).toHaveLength(2);
    expect(sides.filter((s) => s.left)).toHaveLength(1);
  });
});

describe('etching', () => {
  it('engraves every wall of the fixture gym inside the plate', () => {
    const plate = plateOf(gym);
    const { walls } = etching(gym, plate);
    expect(walls.match(/M/g)).toHaveLength(gym.walls.length);
    for (const [, x, y] of walls.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) {
      expect(Number(x)).toBeGreaterThanOrEqual(-1);
      expect(Number(x)).toBeLessThanOrEqual(plate.width + 1);
      expect(Number(y)).toBeGreaterThanOrEqual(-1);
      expect(Number(y)).toBeLessThanOrEqual(plate.height + 1);
    }
  });
});
