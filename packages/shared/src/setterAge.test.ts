import { describe, expect, it } from 'vitest';
import { ageStanding, ageTone, ageWords, pastAim } from './setterAge';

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

describe('ageTone with a target and a limit (ropes: aim 12 weeks, limit 16)', () => {
  it('none under half the aim, orange from 6 weeks up to the limit, red at 16 weeks', () => {
    expect(ageTone(41, 12, 16)).toBe('none');
    expect(ageTone(42, 12, 16)).toBe('orange');
    expect(ageTone(84, 12, 16)).toBe('orange');
    expect(ageTone(111, 12, 16)).toBe('orange');
    expect(ageTone(112, 12, 16)).toBe('red');
  });
  it('a limit below the target counts as the target', () => expect(ageTone(56, 8, 4)).toBe('red'));
  it('a slow wall (no rotation) has no colour whatever its limit', () => expect(ageTone(500, 0, 16)).toBe('none'));
});

describe('ageStanding', () => {
  it('boulders: half the rotation, then past it', () => {
    expect(ageStanding(27, 8)).toBeNull();
    expect(ageStanding(28, 8)).toBe('over half its 8-week rotation');
    expect(ageStanding(56, 8)).toBe('past its 8-week rotation');
  });
  it('ropes: which side of the aim, then past the limit', () => {
    expect(ageStanding(50, 12, 16)).toBe('over half the 12-week aim');
    expect(ageStanding(91, 12, 16)).toBe('past the 12-week aim');
    expect(ageStanding(112, 12, 16)).toBe('past the 16-week limit');
  });
  it('none for a slow wall', () => expect(ageStanding(300, 0)).toBeNull());
});

describe('pastAim', () => {
  it('only between the aim and the limit, and only when they differ', () => {
    expect(pastAim(83, 12, 16)).toBe(false);
    expect(pastAim(84, 12, 16)).toBe(true);
    expect(pastAim(112, 12, 16)).toBe(false);
    expect(pastAim(60, 8)).toBe(false);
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
