import { describe, expect, it } from 'vitest';
import { GymNotFoundError, noRetryIfMissing } from './fetchGym';

describe('noRetryIfMissing', () => {
  it('retries a connection error once', () => {
    expect(noRetryIfMissing(0, new Error('boom'))).toBe(true);
    expect(noRetryIfMissing(1, new Error('boom'))).toBe(false);
  });

  it('never retries a gym that is not in the database', () => {
    expect(noRetryIfMissing(0, new GymNotFoundError('404'))).toBe(false);
  });
});
