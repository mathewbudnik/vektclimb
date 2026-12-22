import { describe, expect, it } from 'vitest';
import { safeNext } from './next';

describe('safeNext: where sign-in returns to', () => {
  it('keeps a setter page asked for, with its search', () => {
    expect(safeNext('/setter/sst/wall/w1?set=s2')).toBe('/setter/sst/wall/w1?set=s2');
  });
  it('drops anything that is not a setter page on this site', () => {
    for (const bad of [undefined, 3, '', '/setter', '/gym/sst', '//evil.example/setter/', 'https://evil.example/setter/x', '/setter/../admin', '/setter/\\evil', '/setter//evil.example'])
      expect(safeNext(bad)).toBeUndefined();
  });
});
