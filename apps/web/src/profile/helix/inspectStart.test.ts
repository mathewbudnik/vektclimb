import { describe, expect, it } from 'vitest';
import { OPEN_MASTERY, POWER_CLIMBER, buildHelixMastery } from './fixtures';
import { rungY } from './geometry';
import { PILLAR_IDS, nextStyle } from './model';
import { flatCamera, inspectPanRatio, projectFrame, type FlatView } from './projection2d';
import { bestRungForPillar, startRung } from './useHelixNav';

const inspect = (panY: number): FlatView => ({ yaw: 0.35, pitch: 0.085, panY, depth: 'inspect', width: 375, height: 600, wireHeight: 1 });

describe('where Inspect opens', () => {
  it('opens on V0 when nothing is lit, whichever way you go in', () => {
    expect(startRung(OPEN_MASTERY)).toBe(0);
    for (const p of PILLAR_IDS) expect(bestRungForPillar(OPEN_MASTERY, p).rung).toBe(0);
  });

  it('opens a pillar you have not started at its first style', () => {
    const slabOnly = buildHelixMastery({ 'terrain-slab': 0.2 });
    expect(bestRungForPillar(slabOnly, 'holds').rung).toBe(0);
  });

  it('keeps the whole stage in use at both ends of the grades', () => {
    const low = inspect(rungY(0));
    const lowYs = projectFrame(OPEN_MASTERY, low, flatCamera(low)).rungYs!;
    expect(lowYs[0]!).toBeGreaterThan(490);
    expect(lowYs[0]!).toBeLessThan(600 - 44);
    expect(lowYs[4]!).toBeLessThan(150);
    const high = inspect(rungY(9));
    const highYs = projectFrame(OPEN_MASTERY, high, flatCamera(high)).rungYs!;
    expect(highYs[9]!).toBeGreaterThan(44);
    expect(highYs[9]!).toBeLessThan(100);
  });

  it('a drag follows the finger: the pan ratio matches the camera', () => {
    const a = flatCamera(inspect(0));
    const b = flatCamera(inspect(1));
    expect(b.worldCy - a.worldCy).toBeCloseTo(inspectPanRatio);
  });
});

describe('nextStyle', () => {
  it('is the lowest style you have not lit, in the pillar you are looking at', () => {
    expect(nextStyle(OPEN_MASTERY, 'holds')?.id).toBe('holds-jug');
    expect(nextStyle(OPEN_MASTERY, null)?.id).toBe('terrain-slab');
    expect(nextStyle(buildHelixMastery({ 'terrain-slab': 0.2 }), 'terrain')?.id).toBe('terrain-vert');
    expect(nextStyle(POWER_CLIMBER, 'terrain')).not.toBeNull();
  });
});
