import { describe, expect, it } from 'vitest';
import { levelSentence, sendsLabel, sentenceCase, titlesLine } from './copy';

describe('profile copy', () => {
  it('sentence-cases names and titles, keeping the roman rank', () => {
    expect(sentenceCase('SLAB II')).toBe('Slab II');
    expect(sentenceCase('OVERHANG')).toBe('Overhang');
    expect(sentenceCase('CORE')).toBe('Core');
  });

  it('level sentence names the tier and the next level', () => {
    expect(levelSentence('CORE', false, 7, 480)).toEqual({ lead: 'Level 7 in Core.', next: '480 XP', rest: ' to level 8.' });
  });
  it('adds a thousands separator only from 4 digits', () => {
    expect(levelSentence('CORE', false, 7, 999).next).toBe('999 XP');
    expect(levelSentence('CORE', false, 7, 1200).next).toBe('1,200 XP');
  });
  it('has no next clause at max level', () => {
    expect(levelSentence('APEX', false, 30, 0)).toEqual({ lead: 'Level 30 in Apex.', next: null, rest: '' });
  });
  it('says provisional', () => {
    expect(levelSentence('BASE', true, 1, 100).lead).toBe('Level 1 in Base, provisional.');
  });

  it('titles as a plain list with a closing full stop', () => {
    expect(titlesLine(['SLAB II', 'CRIMP I', 'OVERHANG II'])).toBe('Slab II, Crimp I, Overhang II.');
    expect(titlesLine([])).toBe('No style titles yet. Slab I comes at 10 sends.');
  });

  it('style rows read as sends and share', () => {
    expect(sendsLabel(27, 90)).toBe('27 sends, 30%');
    expect(sendsLabel(1, 4)).toBe('1 send, 25%');
    expect(sendsLabel(0, 0)).toBe('0 sends');
  });
});
