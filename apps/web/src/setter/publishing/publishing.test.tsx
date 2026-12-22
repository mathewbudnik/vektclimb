// Round 4, track P: what a refused publish says.
import { describe, expect, it } from 'vitest';
import { NotReadyError, notReadyLine } from '../apiPublish';

describe('notReadyLine', () => {
  it('names the climb and what it is missing', () => {
    expect(notReadyLine(new NotReadyError([{ climbId: 'c', text: 'purple V?', problems: ['no_grade'] }]))).toBe('Not published: purple V? has no grade.');
    expect(notReadyLine(new NotReadyError([{ climbId: 'a', text: 'orange V5', problems: ['not_complete'] }, { climbId: 'b', text: 'red V2', problems: ['no_colour', 'no_spot'] }]))).toBe(
      'Not published: orange V5 is not Complete; red V2 has no color, no spot.',
    );
    expect(notReadyLine(new Error('x'))).toBeNull();
  });
});
