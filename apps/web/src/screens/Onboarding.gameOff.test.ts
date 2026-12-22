import { describe, expect, it } from 'vitest';
import { accountFlow, closeOnboarding, howto, onboardingHref, profileLede, returnTo, signInLede } from './Onboarding';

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

describe('onboarding comes back to the sheet that sent the climber (map-first)', () => {
  it('a Sign in carries the sheet in ?next=', () => {
    expect(onboardingHref('/climb/c 1')).toBe('/onboarding?next=%2Fclimb%2Fc%201');
    expect(onboardingHref()).toBe('/onboarding');
  });

  it('comes back to an address in this app, and to the map for anything else', () => {
    expect(returnTo('/climb/c1')).toBe('/climb/c1');
    expect(returnTo('/settings')).toBe('/settings');
    expect(returnTo('/?gym=sst&wall=w1')).toBe('/?gym=sst&wall=w1');
    expect(returnTo('/climb/c1#rate')).toBe('/climb/c1#rate');
    for (const bad of [undefined, null, 12, '', 'climb/c1', 'https://evil.example/x', '//evil.example/x', '/\\evil.example/x', '/\t/evil.example', 'javascript:alert(1)'])
      expect(returnTo(bad)).toBe('/');
  });

  it('never comes back to onboarding or a gate, which would loop', () => {
    for (const loop of ['/onboarding', '/onboarding/', '/onboarding?next=/x', '/welcome', '/agree', '/restore']) expect(returnTo(loop)).toBe('/');
  });
});

describe('"I have an account" goes straight to signing in', () => {
  it('its address carries ?account=1, with or without a sheet to come back to', () => {
    expect(onboardingHref(undefined, true)).toBe('/onboarding?account=1');
    expect(onboardingHref('/climb/c1', true)).toBe('/onboarding?next=%2Fclimb%2Fc1&account=1');
    expect(onboardingHref('/climb/c1')).toBe('/onboarding?next=%2Fclimb%2Fc1');
  });

  it('reads the flag as the router parses it (a number) or as a string, and nothing else', () => {
    expect(accountFlow({ account: 1 })).toBe(true);
    expect(accountFlow({ account: '1' })).toBe(true);
    for (const no of [{}, { account: 0 }, { account: 'yes' }, { next: '/x' }]) expect(accountFlow(no)).toBe(false);
  });
});

describe('Close', () => {
  // Replacing onboarding's entry left [map, map]: the first Back (Android's too) did nothing you could see (fe-climber-15).
  it('goes back to the entry behind onboarding when there is one', () => {
    const calls: string[] = [];
    const history = { canGoBack: () => true, back: () => void calls.push('back') };
    closeOnboarding(history, (href) => void calls.push(`replace ${href}`), '/?sheet=climb');
    expect(calls).toEqual(['back']);
  });

  it('opened directly, it goes to `back` in place of onboarding', () => {
    const calls: string[] = [];
    const history = { canGoBack: () => false, back: () => void calls.push('back') };
    closeOnboarding(history, (href) => void calls.push(`replace ${href}`), '/');
    expect(calls).toEqual(['replace /']);
  });

  it('come from the welcome poster, it goes to `back` in place of onboarding, not back to the poster', () => {
    const calls: string[] = [];
    const history = { canGoBack: () => true, back: () => void calls.push('back') };
    closeOnboarding(history, (href) => void calls.push(`replace ${href}`), '/', true);
    expect(calls).toEqual(['replace /']);
  });
});
