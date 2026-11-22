import { describe, expect, it } from 'vitest';
import { isClean, mixesScripts } from '../src/moderation';

describe('isClean', () => {
  it.each([
    'fuck', 'F.u_c-k', 'fvck', 'sh1t', 'Big Shiiit', 'ASS', 'fag 99', 'B!TCH', 'n4zi', 'shithead', 'BigShit', 'Asss',
    // Cyrillic / Greek confusables
    'fuсk', 'fυck', 'ѕhit', 'ΒΙΤϹΗ', 'сunt',
  ])('blocks %s', (s) => {
    expect(isClean(s)).toBe(false);
  });

  it.each([
    'Cassie', 'Dickson', 'Hancock', 'Nigel', 'Scott', 'Spicer', 'Cumberland', 'Moss.Back_1', 'Ana', 'Fagan',
    'Nigeria', 'Therapist', 'Torpedo', 'Scunthorpe', 'Shitake', 'Spicy', 'Niger', 'As', 'Assam', 'Анна', 'Σοφία',
  ])(
    'allows %s',
    (s) => {
      expect(isClean(s)).toBe(true);
    },
  );
});

describe('mixesScripts', () => {
  it.each(['Mоss', 'fυck', 'Анна Smith'])('flags %s', (s) => expect(mixesScripts(s)).toBe(true));
  it.each(['Moss Back', 'Анна', 'Σοφία', 'Zoë_2'])('allows %s', (s) => expect(mixesScripts(s)).toBe(false));
});
