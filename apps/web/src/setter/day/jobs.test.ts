import { describe, expect, it } from 'vitest';
import { SetterError } from '../api';
import { afterFail } from './jobs';

describe('a setting-day change that did not go', () => {
  it('waits for sign-in on 401 and sends again after 429', () => {
    expect(afterFail(new SetterError(401, 'signed_out'), 1)).toBe('signin');
    expect(afterFail(new SetterError(429, 'slow_down'), 1)).toEqual({ wait: 2500 });
  });

  it('drops what the server refused', () => {
    expect(afterFail(new SetterError(409, 'stale'), 1)).toBe('drop');
    expect(afterFail(new SetterError(403, 'not_yours'), 1)).toBe('drop');
  });

  it('keeps a change through any run of server errors, waiting longer each time up to 30 s', () => {
    expect(afterFail(new SetterError(500, 'http_500'), 1)).toEqual({ wait: 2500 });
    expect(afterFail(new SetterError(503, 'http_503'), 2)).toEqual({ wait: 5000 });
    expect(afterFail(new SetterError(500, 'http_500'), 4)).toEqual({ wait: 20000, stuck: true });
    expect(afterFail(new SetterError(500, 'http_500'), 40)).toEqual({ wait: 30000, stuck: true });
  });

  it('says it is waiting once a change has met three server errors in a row', () => {
    expect(afterFail(new SetterError(500, 'http_500'), 2)).toEqual({ wait: 5000 });
    expect(afterFail(new SetterError(500, 'http_500'), 3)).toEqual({ wait: 10000, stuck: true });
    expect(afterFail(new SetterError(429, 'slow_down'), 3)).toEqual({ wait: 10000, stuck: true });
  });

  it('gives up on a change the server has failed for 5 minutes, so the ones behind it can go', () => {
    expect(afterFail(new SetterError(500, 'http_500'), 30, 4 * 60_000)).toEqual({ wait: 30000, stuck: true });
    expect(afterFail(new SetterError(500, 'http_500'), 30, 5 * 60_000)).toBe('drop');
    expect(afterFail(new SetterError(429, 'slow_down'), 30, 5 * 60_000)).toBe('drop');
  });
});
