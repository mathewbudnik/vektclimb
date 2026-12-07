import { describe, expect, it } from 'vitest';
import { ageTone, ageWords } from './setterAge';

describe('ageTone', () => {
  it('on an 8-week wall: none to 27 days, orange from 28, red from 56', () => {
    expect(ageTone(0, 8)).toBe('none');
    expect(ageTone(27, 8)).toBe('none');
    expect(ageTone(28, 8)).toBe('orange');
    expect(ageTone(55, 8)).toBe('orange');
    expect(ageTone(56, 8)).toBe('red');
    expect(ageTone(400, 8)).toBe('red');
  });

  it('scales to an odd rotation: 5 weeks is orange from day 18 (17.5), red from 35', () => {
    expect(ageTone(17, 5)).toBe('none');
    expect(ageTone(18, 5)).toBe('orange');
    expect(ageTone(34, 5)).toBe('orange');
    expect(ageTone(35, 5)).toBe('red');
  });

  it('a slow wall stays uncoloured for longer', () => {
    expect(ageTone(56, 26)).toBe('none');
    expect(ageTone(91, 26)).toBe('orange');
  });

  it('no rotation or nothing up: no colour', () => {
    expect(ageTone(300, 0)).toBe('none');
    expect(ageTone(null, 8)).toBe('none');
  });
});

describe('ageWords', () => {
  it('days under two weeks, whole weeks after', () => {
    expect(ageWords(1)).toBe('1 day up');
    expect(ageWords(4)).toBe('4 days up');
    expect(ageWords(13)).toBe('13 days up');
    expect(ageWords(14)).toBe('2 weeks up');
    expect(ageWords(28)).toBe('4 weeks up');
    expect(ageWords(55)).toBe('7 weeks up');
    expect(ageWords(56)).toBe('8 weeks up');
  });
});
