import { describe, expect, it } from 'vitest';
import { GYMS } from '@vekt/shared';
import { nearestGym } from './nearestGym';

const at = (slug: string) => GYMS.find((g) => g.slug === slug)!;

describe('nearestGym', () => {
  it('inside 150 m returns that gym', () => {
    const g = at('memorial');
    expect(nearestGym({ lat: g.lat + 0.0005, lng: g.lng })).toBe('memorial'); // ~55 m
  });
  it('outside every radius returns null', () => {
    const g = at('memorial');
    expect(nearestGym({ lat: g.lat + 0.01, lng: g.lng })).toBeNull(); // ~1.1 km
  });
});
