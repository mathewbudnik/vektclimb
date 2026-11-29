import { readFileSync } from 'node:fs';
import { divisionMeta, type GymPayload } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { plateOf, slabInk, slabSides, type InkState } from './plate';

const gym = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;

describe('slabInk', () => {
  it('full ink is the division material, unmixed', () => {
    const m = divisionMeta(2);
    expect(slabInk(2, 'full')).toEqual({ top: m.topFill, left: m.rimLight, right: m.rimDark, stroke: m.accent, strokeWidth: 2.4 });
  });

  it('rest ink is pre-mixed toward the background at 55%', () => {
    expect(slabInk(5, 'rest').top).toBe(`color-mix(in srgb, ${divisionMeta(5).topFill} 55%, var(--bg))`);
  });

  it('locked ink is mixed at 30% with a hairline stroke', () => {
    const ink = slabInk(7, 'locked');
    expect(ink.stroke).toBe('var(--hair)');
    expect(ink.left).toContain('30%');
  });

  it('never uses saturate or filter', () => {
    const states: InkState[] = ['full', 'rest', 'locked'];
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
