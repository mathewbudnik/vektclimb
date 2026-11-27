import { describe, expect, it } from 'vitest';
import { DEFAULT_GYM, GYMS, PLAYABLE_GYMS, gymInfo, isGymSlug } from './gyms';

describe('gym registry', () => {
  it('lists the three Houston gyms in picker order', () => {
    expect(GYMS.map((g) => [g.slug, g.name, g.plasticId])).toEqual([
      ['sst', 'Silver Street', '37'],
      ['memorial', 'Memorial City', '1331'],
      ['katy', 'Katy', '40'],
    ]);
  });
  it('only Katy has ropes', () => {
    expect(GYMS.filter((g) => g.disciplines.includes('rope')).map((g) => g.slug)).toEqual(['katy']);
  });
  it('only seeded gyms are playable: Katy resolves but is not offered', () => {
    expect(PLAYABLE_GYMS.map((g) => g.slug)).toEqual(['sst', 'memorial']);
    expect(isGymSlug('katy')).toBe(true);
  });
  it('validates slugs', () => {
    expect(isGymSlug('memorial')).toBe(true);
    expect(isGymSlug('nonsense')).toBe(false);
    expect(isGymSlug(undefined)).toBe(false);
  });
  it('defaults to Silver Street', () => expect(gymInfo(DEFAULT_GYM).name).toBe('Silver Street'));
});
