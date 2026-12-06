import type { Best, WeekRun } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { bestRows } from './copy';

const best = (over: Partial<Best>): Best => ({ value: 6, previous: 5, ascentId: 'a1', at: 0, gym: 'sst', day: '2026-11-12', ...over });
const run = (over: Partial<WeekRun>): WeekRun => ({ ...best({ value: 6, day: '2026-11-23' }), from: '2026-10-19', to: '2026-11-23', ...over });
const all = { hardestSend: best({}), hardestFlash: best({ value: 4, gym: 'memorial', day: '2026-11-03' }), sessionSends: best({ value: 14, day: '2026-11-28' }), weekRun: run({}) };

describe('bestRows', () => {
  it('builds the four rows with exact labels, values and meta', () => {
    expect(bestRows(all, 0)).toEqual([
      { key: 'hardestSend', label: 'Hardest send', value: 'V6', meta: 'First V6 · 12 Nov, Silver Street' },
      { key: 'hardestFlash', label: 'Hardest flash', value: 'V4', meta: 'First V4 flash · 3 Nov, Memorial City' },
      { key: 'sessionSends', label: 'Most sends in a session', value: '14', meta: '28 Nov, Silver Street' },
      { key: 'weekRun', label: 'Longest run of weeks climbing', value: '6 weeks', meta: 'Weeks of 19 Oct to 23 Nov' },
    ]);
  });
  it('adds the current run only when it is under the best', () => {
    expect(bestRows(all, 3)[3]?.meta).toBe('Weeks of 19 Oct to 23 Nov · this run: 3 weeks');
    expect(bestRows(all, 1)[3]?.meta).toBe('Weeks of 19 Oct to 23 Nov · this run: 1 week');
    expect(bestRows(all, 6)[3]?.meta).toBe('Weeks of 19 Oct to 23 Nov');
    expect(bestRows(all, 9)[3]?.meta).toBe('Weeks of 19 Oct to 23 Nov');
  });
  it('leaves out null bests', () => {
    expect(bestRows({ ...all, hardestFlash: null, weekRun: null }, 0).map((r) => r.key)).toEqual(['hardestSend', 'sessionSends']);
  });
  it('says 1 week for a single week', () => {
    expect(bestRows({ ...all, weekRun: run({ value: 1, from: '2026-11-23', to: '2026-11-23' }) }, 0)[3]?.value).toBe('1 week');
  });
});
