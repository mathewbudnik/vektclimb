import { describe, expect, it } from 'vitest';
import { isClean } from '../src/moderation';

describe('isClean', () => {
  it.each(['fuck', 'F.u_c-k', 'fvck', 'sh1t', 'Big Shiiit', 'ASS', 'fag 99', 'B!TCH', 'n4zi'])('blocks %s', (s) => {
    expect(isClean(s)).toBe(false);
  });

  it.each(['Cassie', 'Dickson', 'Hancock', 'Nigel', 'Scott', 'Spicer', 'Cumberland', 'Moss.Back_1', 'Ana', 'Fagan'])(
    'allows %s',
    (s) => {
      expect(isClean(s)).toBe(true);
    },
  );
});
