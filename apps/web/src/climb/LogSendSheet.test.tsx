import { describe, expect, it } from 'vitest';
import { choiceOf } from './LogSendSheet';

const base = { flash: false, when: 'today' as const, tries: 3, stars: null, vote: null, note: '' };

describe('choiceOf', () => {
  it('sends the tries before a send, and none with a flash', () => {
    expect(choiceOf(base).tries).toBe(3);
    expect(choiceOf({ ...base, flash: true }).tries).toBe(0);
  });

  it('leaves untouched rating parts out', () => {
    expect(choiceOf(base).rating).toEqual({});
    expect(choiceOf({ ...base, stars: 4 }).rating).toEqual({ stars: 4 });
    expect(choiceOf({ ...base, vote: -1 }).rating).toEqual({ gradeVote: -1 });
  });

  it('trims the note', () => {
    expect(choiceOf({ ...base, note: '  heel hook  ' }).note).toBe('heel hook');
  });
});
