import { describe, expect, it } from 'vitest';
import { withoutGymParam } from './GymContext';

describe('withoutGymParam', () => {
  it('drops gym and keeps the other params', () => {
    expect(withoutGymParam({ gym: 'sst', wall: 'a' })).toEqual({ wall: 'a' });
  });
  it('leaves a search without gym as it was', () => {
    expect(withoutGymParam({ wall: 'a' })).toEqual({ wall: 'a' });
    expect(withoutGymParam({})).toEqual({});
  });
});
