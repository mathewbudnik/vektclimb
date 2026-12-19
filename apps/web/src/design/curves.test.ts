import { cubicBezier } from 'motion/react';
import { describe, expect, it } from 'vitest';
import { HOUSE_CURVE } from './curves';
import { SPRING_S, springEase } from './spring';

describe('the house curve', () => {
  it('is the house spring: as long, and never more than 1 % of the way off it', () => {
    expect(HOUSE_CURVE.duration).toBe(SPRING_S);
    const curve = cubicBezier(...HOUSE_CURVE.ease);
    for (let p = 0; p <= 1; p += 0.02) expect(Math.abs(curve(p) - springEase(p)), `at ${p.toFixed(2)}`).toBeLessThan(0.0101);
  });
});
