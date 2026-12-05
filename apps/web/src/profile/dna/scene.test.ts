import { describe, expect, test } from 'vitest';
import { MADE_UP_DNA } from './fixtures';
import { H, R, T, buildScene, cameraHeight, cordPoint, cordRadius, CR, linkReach, rowSwing, rowZ } from './scene';

describe('DNA unravel (unr.py)', () => {
  test('at u = 0 a cord sits on the dna.py helix', () => {
    const [x, y, z] = cordPoint(1, 2, 0.5, 0);
    const an = -((1 * 2 * Math.PI) / 3 + 0.5 * T * 2 * Math.PI) + 0.9;
    expect(x).toBeCloseTo(Math.cos(an) * R);
    expect(z).toBeCloseTo(-Math.sin(an) * R);
    expect(y).toBeCloseTo(-H / 2 + 0.5 * H + 0.5 * CR * 1.86);
  });

  test('at u = 1 every cord lies flat in its own row, length set by its height', () => {
    const start = cordPoint(2, 5, 0, 1);
    const end = cordPoint(2, 5, 0.6, 1);
    expect(start[1]).toBeCloseTo(rowZ(2, 5));
    expect(end[1]).toBeCloseTo(rowZ(2, 5));
    expect(end[0] - start[0]).toBeCloseTo(0.6 * 2.75);
  });

  test('rows swing in one after another, top first', () => {
    expect(rowSwing(0, 0, 0.3)).toBeGreaterThan(rowSwing(2, 5, 0.3));
    expect(rowSwing(2, 5, 1)).toBe(1);
  });

  test('links pull in first, the camera levels and cords thicken by the end', () => {
    expect(linkReach(0)).toBe(1);
    expect(linkReach(0.16)).toBe(0);
    expect(cameraHeight(0)).toBeCloseTo(2.4);
    expect(cameraHeight(1)).toBe(0);
    expect(cordRadius(false, 1)).toBeCloseTo(CR * 1.55);
  });

  test('the made-up climber has a cord per sent skill, a stub per unsent one and a pale top per strand', () => {
    const { cords, sticks } = buildScene(MADE_UP_DNA);
    expect(cords.filter((c) => c.ink === 'pale' && c.key.endsWith(':pale'))).toHaveLength(3);
    expect(cords.filter((c) => c.key.endsWith(':stub')).map((c) => c.key)).toEqual(['holds-pocket:stub']);
    // ten links: two halves and a band each
    expect(sticks).toHaveLength(30);
    expect(sticks.filter((s) => s.band === 'glow')).toHaveLength(1);
  });
});
