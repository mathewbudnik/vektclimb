import { describe, expect, it } from 'vitest';
import { isGymSlug } from './gyms';
import { isPracticeSlug, isShelvedPracticeSlug, practiceName, practiceSlug, realGymSlug } from './practice';
import { pieceName, regionName } from './wallNames';

describe('practice copy slugs', () => {
  it('a practice copy is marked by its slug and is never one of the real gyms', () => {
    expect(practiceSlug('sst')).toBe('sst-practice');
    expect(isPracticeSlug('sst-practice')).toBe(true);
    expect(isPracticeSlug('sst-practice-old-1765500000000')).toBe(true);
    expect(isPracticeSlug('sst')).toBe(false);
    expect(isGymSlug('sst-practice')).toBe(false);
  });

  it('a replaced copy is shelved', () => {
    expect(isShelvedPracticeSlug('sst-practice')).toBe(false);
    expect(isShelvedPracticeSlug('sst-practice-old-1765500000000')).toBe(true);
    expect(isShelvedPracticeSlug('sst')).toBe(false);
  });

  it('leads back to the real gym', () => {
    expect(realGymSlug('sst-practice')).toBe('sst');
    expect(realGymSlug('sst-practice-old-1765500000000')).toBe('sst');
    expect(realGymSlug('memorial')).toBe('memorial');
    expect(practiceName('Silver Street')).toBe('Silver Street (practice)');
  });

  it('walls in the copy are named as in the real gym', () => {
    expect(pieceName('sst-practice', 'Zone 15')).toBe('Comp Wall 15');
    expect(regionName('sst-practice', 'Zone 13 / Zone 14')).toBe('Comp Wall');
  });
});
