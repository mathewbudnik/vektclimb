import type { LogTake } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { captureView } from './capture';
import type { LogOutcome } from './useLogQueue';

const DAY = 86_400_000;
const NOW = 100 * DAY;
const take = (over: Partial<LogTake> = {}): LogTake => ({
  wallId: 'w1',
  from: { userId: 'lena', name: 'Lena', ink: 'orange' },
  mine: 330,
  theirs: 300,
  heldSince: NOW - 9 * DAY - 3_600_000,
  ...over,
});
const synced = (takes?: LogTake[]): LogOutcome => ({ status: 'synced', accepted: [], rejected: [], ...(takes ? { takes } : {}) });
const run = { wallId: 'w1', wallName: 'Arch 2', holding: 3 };
const names = (id: string) => ({ w1: 'Arch 2', w2: 'Comp Wall 15' })[id] ?? id;

describe('captureView', () => {
  it('a take on the run’s wall is the headline', () => {
    expect(captureView(run, synced([take()]), 100, NOW, names)).toEqual({
      title: { wall: 'Arch 2', from: 'Lena' },
      fromId: 'lena',
      fromInk: 'orange',
      held: 'Lena held it 9 days',
      mine: 330,
      theirs: 300,
      holding: 4,
      takeBack: 'Lena needs 1 send to take it back.',
      also: [],
    });
  });

  it('several sends to take it back read plural', () => {
    expect(captureView(run, synced([take({ mine: 500, theirs: 300 })]), 100, NOW, names)?.takeBack).toBe('Lena needs 3 sends to take it back.');
  });

  it('a take on another wall only: nothing shows', () => {
    expect(captureView(run, synced([take({ wallId: 'w2' })]), 100, NOW, names)).toBeNull();
  });

  it('no takes, or not synced: nothing shows', () => {
    expect(captureView(run, synced(), 100, NOW, names)).toBeNull();
    expect(captureView(run, synced([]), 100, NOW, names)).toBeNull();
    expect(captureView(run, { status: 'queued' }, 100, NOW, names)).toBeNull();
    expect(captureView(run, { status: 'failed' } as LogOutcome, 100, NOW, names)).toBeNull();
    expect(captureView(run, undefined, 100, NOW, names)).toBeNull();
  });

  it('two takes: the run’s wall is the headline, the other an also row', () => {
    const v = captureView(run, synced([take({ wallId: 'w2', from: { userId: 'sam', name: 'Sam' } }), take()]), 100, NOW, names);
    expect(v?.title).toEqual({ wall: 'Arch 2', from: 'Lena' });
    expect(v?.also).toEqual([{ wallId: 'w2', line: 'Also took Comp Wall 15' }]);
    expect(v?.holding).toBe(5);
  });

  it('held: since today, one day, unknown', () => {
    expect(captureView(run, synced([take({ heldSince: NOW - 3_600_000 })]), 100, NOW, names)?.held).toBe('Lena held it since today');
    expect(captureView(run, synced([take({ heldSince: NOW - DAY - 1 })]), 100, NOW, names)?.held).toBe('Lena held it 1 day');
    expect(captureView(run, synced([take({ heldSince: null })]), 100, NOW, names)?.held).toBeNull();
  });

  it('holding is null when the run does not know it; a missing ink is null', () => {
    const v = captureView({ wallId: 'w1', wallName: 'Arch 2' }, synced([take({ from: { userId: 'lena', name: 'Lena' } })]), 100, NOW, names);
    expect(v?.holding).toBeNull();
    expect(v?.fromInk).toBeNull();
  });
});
