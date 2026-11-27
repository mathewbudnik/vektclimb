import { describe, expect, it } from 'vitest';
import { GYMS } from '@vekt/shared';
import { nearestGym } from './nearestGym';

const at = (slug: string) => GYMS.find((g) => g.slug === slug)!;

describe('nearestGym', () => {
  it('inside 150 m returns that gym', () => {
    const g = at('memorial');
    expect(nearestGym({ lat: g.lat + 0.0005, lng: g.lng })).toBe('memorial'); // ~55 m
  });
  it('a gym that is not playable yet is never offered', () => {
    const g = at('katy');
    expect(nearestGym({ lat: g.lat, lng: g.lng })).toBeNull();
  });
  it('outside every radius returns null', () => {
    const g = at('memorial');
    expect(nearestGym({ lat: g.lat + 0.01, lng: g.lng })).toBeNull(); // ~1.1 km
  });
  it('a vague fix (accuracy over 100 m) returns null', () => {
    const g = at('memorial');
    expect(nearestGym({ lat: g.lat, lng: g.lng, accuracy: 101 })).toBeNull();
    expect(nearestGym({ lat: g.lat, lng: g.lng, accuracy: 100 })).toBe('memorial');
  });
  it('picks the nearer of two gyms in range', () => {
    const near = { slug: 'memorial' as const, lat: 29.0, lng: -95.0 };
    const far = { slug: 'sst' as const, lat: 29.0008, lng: -95.0 }; // ~89 m north of `near`
    const fix = { lat: 29.0005, lng: -95.0 }; // 55 m from near, 33 m from far: both in range
    expect(nearestGym(fix, [near, far])).toBe('sst');
    expect(nearestGym({ lat: 29.0001, lng: -95.0 }, [far, near])).toBe('memorial');
  });
});
