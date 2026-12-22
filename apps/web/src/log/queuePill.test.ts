import { describe, expect, it } from 'vitest';
import { pillLine } from './useLogQueue';

const q = { dropped: 0, waiting: 0, blocked: null, others: 0 } as const;

describe('the queue pill says one thing (D24)', () => {
  it('nothing to say: no pill', () => expect(pillLine(q, false)).toBeNull());
  it('offline alone shows, and merges with sends waiting', () => {
    expect(pillLine(q, true)).toBe('offline');
    expect(pillLine({ ...q, waiting: 2 }, true)).toBe('offline');
    expect(pillLine({ ...q, waiting: 2 }, false)).toBe('waiting');
  });
  it('dropped > blocked > others > offline', () => {
    expect(pillLine({ ...q, dropped: 1, waiting: 1, blocked: 'signin', others: 1 }, true)).toBe('dropped');
    expect(pillLine({ ...q, waiting: 1, blocked: 'signin', others: 1 }, true)).toBe('blocked');
    expect(pillLine({ ...q, others: 1 }, true)).toBe('others');
  });
});
