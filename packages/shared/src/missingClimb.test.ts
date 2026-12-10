// K23: the body of a missing-climb report. The note follows K14's rule for user text.
import { describe, expect, it } from 'vitest';
import { REPORT_NOTE_MAX } from './api';
import { MISSING_CLIMB_NOTE_MAX, MissingClimbReportSchema } from './missingClimb';

const parse = (note?: string) => MissingClimbReportSchema.safeParse({ gym: 'sst', wallId: 'w1', ...(note === undefined ? {} : { note }) });

describe('MissingClimbReportSchema', () => {
  it('the note limit is the report note limit', () => {
    expect(MISSING_CLIMB_NOTE_MAX).toBe(REPORT_NOTE_MAX);
  });
  it('a missing note parses', () => {
    expect(parse().success).toBe(true);
  });
  it('an empty or blank note parses and trims to empty', () => {
    expect(parse('')).toMatchObject({ success: true, data: { note: '' } });
    expect(parse('   ')).toMatchObject({ success: true, data: { note: '' } });
  });
  it('keeps a newline and the emoji joiner', () => {
    expect(parse('Orange V4\nleft of the arete').success).toBe(true);
    expect(parse('Pink \u{1F9D7}‍♀️').success).toBe(true);
  });
  it.each([
    ['only invisible characters', '​‌⁠'],
    ['a bidi override', 'Orange‮ V4'],
    ['a bidi isolate', '⁦x'],
    ['a tab', 'a\tb'],
    ['a carriage return', 'a\r\nb'],
    ['a Hangul filler only', 'ㅤ'],
    ['201 characters', 'a'.repeat(REPORT_NOTE_MAX + 1)],
  ])('refuses %s', (_name, note) => {
    const r = parse(note);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.path[0]).toBe('note');
  });
  it('accepts exactly the limit', () => {
    expect(parse('a'.repeat(REPORT_NOTE_MAX)).success).toBe(true);
  });
  it('refuses a malformed gym slug and an empty wall id', () => {
    expect(MissingClimbReportSchema.safeParse({ gym: 'NOPE!', wallId: 'w1' }).success).toBe(false);
    expect(MissingClimbReportSchema.safeParse({ gym: 'sst', wallId: '' }).success).toBe(false);
  });
});
