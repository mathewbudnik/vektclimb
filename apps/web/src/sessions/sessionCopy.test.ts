import { describe, expect, it } from 'vitest';
import { climbTryNote, deleteNote, sessionLine, sentOnTryLine } from './sessionCopy';

const base = { walls: ['The Arch', 'Cave'], sends: 4, flashes: 1, tries: 0 };

describe('sessionLine', () => {
  it('walls, sends and flashes, as before', () => {
    expect(sessionLine(base)).toBe('The Arch, Cave · 4 sends · 1 flash');
  });

  it('adds the day\'s tries', () => {
    expect(sessionLine({ ...base, flashes: 0, tries: 7 })).toBe('The Arch, Cave · 4 sends · 7 tries');
    expect(sessionLine({ ...base, tries: 1 })).toBe('The Arch, Cave · 4 sends · 1 flash · 1 try');
  });

  it('a day with only tries says tries, not "0 sends"', () => {
    expect(sessionLine({ walls: ['Cave'], sends: 0, flashes: 0, tries: 6 })).toBe('Cave · 6 tries');
  });

  it('leaves out walls it doesn\'t know, with no leading dot', () => {
    expect(sessionLine({ walls: [], sends: 0, flashes: 0, tries: 3 })).toBe('3 tries');
  });
});

describe('sentOnTryLine', () => {
  const c = (grade: string, sentOnTry?: number | null) => ({ grade, sentOnTry });

  it('names the sends that took more than one try, newest first', () => {
    expect(sentOnTryLine([c('V6', 5), c('V2', 1), c('V3', 2), c('V1', null), c('V4')])).toBe('V6 on the 5th try · V3 on the 2nd try');
  });

  it('two at most, then how many more', () => {
    expect(sentOnTryLine([c('V6', 5), c('V5', 3), c('V3', 2), c('V2', 11)])).toBe('V6 on the 5th try · V5 on the 3rd try · 2 more');
  });

  it('null when no send took more than one try', () => {
    expect(sentOnTryLine([c('V2', 1), c('V3', null), c('V4')])).toBeNull();
  });
});

describe('climbTryNote', () => {
  it('Flash, the try number from the second on, or nothing', () => {
    expect(climbTryNote({ flash: true, sentOnTry: 1 })).toBe('Flash');
    expect(climbTryNote({ flash: false, sentOnTry: 4 })).toBe('4th try');
    expect(climbTryNote({ flash: false, sentOnTry: null })).toBe('');
    expect(climbTryNote({ flash: false })).toBe('');
  });
});

describe('deleteNote', () => {
  it('only a scored send with the game on gets the line', () => {
    expect(deleteNote(true, true)).toBe('Points and walls it took stay as they are.');
    expect(deleteNote(true, false)).toBeNull();
    expect(deleteNote(false, true)).toBeNull();
  });
});
