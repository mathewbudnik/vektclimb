import type { LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { inkFor } from './print';

const layer = (over: Partial<LayerStateDTO>): LayerStateDTO => ({
  key: 'w:BASE',
  unit: 'w',
  unitKind: 'wall',
  tier: 'BASE',
  holder: null,
  heldPct: 0.5,
  contested: false,
  fading: false,
  standings: [],
  ...over,
});
const holder = (userId: string) => ({ userId, displayName: userId });
const me = { userId: 'me', crewUserIds: new Set(['me', 'pal']) };

describe('inkFor', () => {
  it('you hold: cobalt faces and top', () => {
    expect(inkFor(layer({ holder: holder('me') }), me)).toEqual({ faces: 'c', top: 'c' });
  });
  it('a crewmate holds: cobalt', () => {
    expect(inkFor(layer({ holder: holder('pal') }), me)).toEqual({ faces: 'c', top: 'c' });
  });
  it('someone else holds: vermilion', () => {
    expect(inkFor(layer({ holder: holder('rival') }), me)).toEqual({ faces: 'v', top: 'v' });
  });
  it('contested with you in the top two: both inks', () => {
    const standings = [
      { userId: 'rival', displayName: 'r', live: 9 },
      { userId: 'me', displayName: 'm', live: 8 },
    ];
    expect(inkFor(layer({ holder: holder('rival'), contested: true, standings }), me)).toEqual({ faces: 'both', top: 'both' });
  });
  it('no holder: ink faces and an open top', () => {
    expect(inkFor(layer({}), me)).toEqual({ faces: 'k', top: null });
    expect(inkFor(undefined, me)).toEqual({ faces: 'k', top: null });
  });
  it('signed out and someone holds: vermilion', () => {
    expect(inkFor(layer({ holder: holder('rival') }), { userId: null, crewUserIds: new Set() })).toEqual({ faces: 'v', top: 'v' });
  });
  it('the TV has no viewer: held walls print cobalt, contested both', () => {
    const tv = { userId: null, crewUserIds: new Set<string>(), tv: true };
    expect(inkFor(layer({ holder: holder('rival') }), tv)).toEqual({ faces: 'c', top: 'c' });
    expect(inkFor(layer({ holder: holder('rival'), contested: true }), tv)).toEqual({ faces: 'both', top: 'both' });
  });
});
