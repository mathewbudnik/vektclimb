import { describe, expect, it } from 'vitest';
import type { Best, Progress } from './api';
import { bestsSetBy } from './progress';

const best = (value: number, previous: number | null, ascentId: string): Best => ({ value, previous, ascentId, at: 1, gym: 'sst', day: '2026-12-01' });
const empty = { sends: 0, flashes: 0, hardest: null, rows: [] };
const progress = (previous: number | null, weeks = 7): Progress => ({
  pyramid: { d30: empty, d90: empty, all: empty },
  bests: {
    hardestSend: best(6, previous, 'a1'),
    hardestFlash: best(4, previous, 'a2'),
    sessionSends: best(15, previous, 'a3'),
    weekRun: { ...best(weeks, previous, 'a4'), from: '2026-10-19', to: '2026-11-30' },
  },
  currentRun: 0,
  wallsSent: [],
});

describe('bestsSetBy', () => {
  it('names each best that beat an earlier one', () => {
    expect(bestsSetBy(progress(3), ['a1', 'a2', 'a3', 'a4'])).toEqual([
      'Hardest flash: V4', 'Most sends in a session: 15', 'Longest run of weeks climbing: 7 weeks',
    ]);
  });
  it('says nothing for first-ever bests', () => {
    expect(bestsSetBy(progress(null), ['a1', 'a2', 'a3', 'a4'])).toEqual([]);
  });
  it('never reports a hardest send', () => {
    expect(bestsSetBy(progress(3), ['a1'])).toEqual([]);
  });
  it('says nothing for ascents that set nothing', () => {
    expect(bestsSetBy(progress(3), ['zzz'])).toEqual([]);
  });
  it('pluralises weeks for any value but 1', () => {
    expect(bestsSetBy(progress(1, 2), ['a4'])).toEqual(['Longest run of weeks climbing: 2 weeks']);
    expect(bestsSetBy(progress(0, 1), ['a4'])).toEqual(['Longest run of weeks climbing: 1 week']);
  });
});
