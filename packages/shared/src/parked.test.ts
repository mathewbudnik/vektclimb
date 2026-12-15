import { describe, expect, it } from 'vitest';
import { PARKED, isParked, type ParkedFeature } from './parked';

describe('isParked', () => {
  it('parks crews, divisions, trophies and FA naming', () => {
    expect([...PARKED]).toEqual(['crews', 'divisions', 'trophies', 'faNaming']);
    for (const f of PARKED) expect(isParked(f)).toBe(true);
    expect(isParked('crews')).toBe(true);
  });

  it('an unparked list switches only the features it names back on', () => {
    expect(isParked('crews', ['crews'])).toBe(false);
    expect(isParked('divisions', ['crews'])).toBe(true);
    for (const f of PARKED) expect(isParked(f, [f])).toBe(false);
  });

  it('an unknown feature is not parked', () => {
    expect(isParked('map' as ParkedFeature)).toBe(false);
  });
});
