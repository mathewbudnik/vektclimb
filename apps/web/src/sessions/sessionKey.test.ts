import { describe, expect, it } from 'vitest';
import { sessionKey } from './SessionsSection';

describe('sessionKey', () => {
  it('tells the same day at two gyms apart', () => {
    expect(sessionKey({ gym: 'sst', day: '2026-11-26' })).not.toBe(sessionKey({ gym: 'memorial', day: '2026-11-26' }));
  });
});
