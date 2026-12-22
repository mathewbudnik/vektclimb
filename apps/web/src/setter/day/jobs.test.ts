import { describe, expect, it } from 'vitest';
import { SetterError } from '../api';
import { afterFail } from './jobs';

describe('a setting-day change that did not go', () => {
  it('waits for sign-in on 401 and sends again after 429', () => {
    expect(afterFail(new SetterError(401, 'signed_out'), 1)).toBe('signin');
    expect(afterFail(new SetterError(429, 'slow_down'), 9)).toEqual({ wait: 2500 });
  });

  it('drops what the server refused', () => {
    expect(afterFail(new SetterError(409, 'stale'), 1)).toBe('drop');
    expect(afterFail(new SetterError(403, 'not_yours'), 1)).toBe('drop');
  });
});
