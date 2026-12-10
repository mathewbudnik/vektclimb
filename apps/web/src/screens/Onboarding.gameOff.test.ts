import { describe, expect, it } from 'vitest';
import { howto, profileLede, signInLede } from './Onboarding';

const TERRITORY = /wall|take|hold|division|crew|bount|XP|score|swords/i;

describe('onboarding copy', () => {
  it('teaches the territory game when the game is on', () => {
    expect(howto(true)['howto-2'].head).toBe('Take walls');
    expect(profileLede(true)).toContain('Your name shows on walls you hold.');
  });

  it('with the game off, no panel or profile line mentions walls, taking, divisions, crews or XP', () => {
    const panels = howto(false);
    expect(Object.keys(panels)).toHaveLength(3);
    for (const p of [panels['howto-2'], panels['howto-3']]) expect(`${p.head} ${p.body}`).not.toMatch(TERRITORY);
    expect(profileLede(false)).not.toMatch(TERRITORY);
    expect(profileLede(false)).toContain('18 or older');
  });

  it('the sign-in line talks about walls only with the game on', () => {
    expect(signInLede(true)).toContain('hold walls');
    expect(signInLede(false)).not.toMatch(TERRITORY);
    expect(signInLede(false)).toContain('Sign in');
  });

  it('keeps the first panel (logging sends) the same either way', () => {
    expect(howto(false)['howto-1']).toEqual(howto(true)['howto-1']);
  });
});
