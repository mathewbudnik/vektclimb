import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lastVisitKey, readLastVisit, replayUrl, writeLastVisit } from './lastVisit';

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
});
afterEach(() => vi.unstubAllGlobals());

describe('last visit mark', () => {
  it('is kept per gym', () => {
    writeLastVisit('sst', 111);
    writeLastVisit('memorial', 222);
    expect(readLastVisit('sst')).toBe(111);
    expect(readLastVisit('memorial')).toBe(222);
    expect(readLastVisit('katy')).toBeNull();
    expect(data.has(lastVisitKey('memorial'))).toBe(true);
  });
  it('reads the old unscoped mark as Silver Street only', () => {
    data.set('vekt.lastVisit', '333');
    expect(readLastVisit('sst')).toBe(333);
    expect(readLastVisit('memorial')).toBeNull();
  });
  it('a scoped mark wins over the old one', () => {
    data.set('vekt.lastVisit', '333');
    writeLastVisit('sst', 444);
    expect(readLastVisit('sst')).toBe(444);
  });
  it('asks the replay for the gym', () => {
    expect(replayUrl('memorial', 5)).toBe('/api/replay?since=5&gym=memorial');
  });
});
