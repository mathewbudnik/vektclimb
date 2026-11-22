import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG as cfg, isGeoVerified } from '../src/index';

const gym = { lat: 29.7604, lng: -95.3698 };
// ~111,320 m per degree latitude
const north = (m: number) => ({ lat: gym.lat + m / 111_320, lng: gym.lng });

describe('isGeoVerified', () => {
  it('same point', () => expect(isGeoVerified({ ...gym, accuracy: 20 }, gym, cfg)).toBe(true));
  it('200 m away, accuracy 80', () => expect(isGeoVerified({ ...north(200), accuracy: 80 }, gym, cfg)).toBe(true));
  it('400 m away, accuracy 300 (credit capped)', () =>
    expect(isGeoVerified({ ...north(400), accuracy: 300 }, gym, cfg)).toBe(false));
  it('null position', () => expect(isGeoVerified(null, gym, cfg)).toBe(false));
});
