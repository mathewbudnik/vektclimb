import { describe, expect, it } from 'vitest';
import { dockLine } from './MapBoard';

describe('the map board dock', () => {
  const base = { error: null, flash: null, warm: null, mine: 0, empty: 0 };
  it('leads a setter through the day: take spots, give them a grade and colour, swap', () => {
    expect(dockLine(base)).toBe('Tap a zone’s name to take four spots');
    expect(dockLine({ ...base, mine: 4, empty: 4 })).toBe('Tap one of your spots to give it a grade and colour');
    expect(dockLine({ ...base, mine: 4, empty: 0 })).toBe('Tap two of yours to swap places');
  });
  it('puts a refusal first, then what just happened, then a warm note', () => {
    const all = { error: 'Every spot on Zone 7 is taken.', flash: 'Swapped places', warm: 'Orange next to red: both warm', mine: 4, empty: 0 };
    expect(dockLine(all)).toBe('Every spot on Zone 7 is taken.');
    expect(dockLine({ ...all, error: null })).toBe('Swapped places');
    expect(dockLine({ ...all, error: null, flash: null })).toBe('Orange next to red: both warm');
  });
});
