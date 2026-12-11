import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GymClimb } from '@vekt/shared';
import { NO_FILTER, type ClimbFilter } from './climbFilter';
import { effectiveFilter } from './useClimbFilter';

const climb = (id: string, over: Partial<GymClimb> = {}): GymClimb => ({
  id, wallId: 'w', setId: 's', grade: 'V3', gradeNumeric: 3, holdColor: '#e53935', holdColor2: null, spatialIndex: 0, isFeature: false, faName: null, setAt: null, tags: [], ...over,
});
afterEach(() => vi.unstubAllGlobals());

describe('effectiveFilter', () => {
  const saved: ClimbFilter = { ...NO_FILTER, colors: ['Blue'], tags: ['movement-dyno'] };
  it('keeps the saved colours and tags while the gym has no climbs loaded', () => {
    expect(effectiveFilter(saved, [])).toBe(saved);
  });
  it('drops colours and tags no loaded climb has, without touching the saved copy', () => {
    const out = effectiveFilter(saved, [climb('a')]);
    expect(out.colors).toEqual([]);
    expect(out.tags).toEqual([]);
    expect(saved.colors).toEqual(['Blue']);
  });
  it('never writes to storage', () => {
    const set = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: set, removeItem: set });
    effectiveFilter(saved, [climb('a')]);
    expect(set).not.toHaveBeenCalled();
  });
});
