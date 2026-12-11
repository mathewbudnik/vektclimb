import { DEFAULT_CONFIG } from '@vekt/engine';
import type { GymClimb } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { predictPoints } from './Payoff';

const bands = DEFAULT_CONFIG.tierBands;
const climb = (gradeNumeric: number): GymClimb => ({
  id: `c${gradeNumeric}`, wallId: 'w', setId: 's', grade: `V${gradeNumeric}`, gradeNumeric, holdColor: '#000', holdColor2: null, spatialIndex: 0, isFeature: false, faName: null, setAt: null, tags: [],
});

describe('predictPoints: stand-in tier', () => {
  it('a Prime climb on a wall with no Apex climbs scores 100 for an Apex player', () => {
    expect(predictPoints([{ climb: climb(6), isFlash: false }], 'APEX', bands, [6, 5])).toBe(100);
  });
  it('the same climb on a wall with an Apex climb stays a warm-up', () => {
    expect(predictPoints([{ climb: climb(6), isFlash: false }], 'APEX', bands, [9, 6])).toBe(25);
  });
});
