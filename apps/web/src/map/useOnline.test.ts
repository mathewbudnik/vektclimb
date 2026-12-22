import { describe, expect, it } from 'vitest';
import { networkDown } from './useOnline';

describe('networkDown (D24)', () => {
  it('the browser says it is offline', () => expect(networkDown(false, null)).toBe(true));
  it('a fetch that never reached the server (TypeError)', () => expect(networkDown(true, new TypeError('Failed to fetch'))).toBe(true));
  it('a server error is not a dropped connection', () => {
    expect(networkDown(true, new Error('500'))).toBe(false);
    expect(networkDown(true, null)).toBe(false);
  });
});
