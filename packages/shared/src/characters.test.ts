import { describe, expect, it } from 'vitest';
import { GAME_CHARACTERS, isCharacterId } from './characters';
import { INKS } from './inks';

describe('game characters', () => {
  const sst = GAME_CHARACTERS.sst!;

  it('SST has three per tier, with unique ids that read as characters', () => {
    for (const tier of ['BASE', 'CORE', 'PRIME', 'APEX']) expect(sst.filter((c) => c.tier === tier)).toHaveLength(3);
    expect(new Set(sst.map((c) => c.id)).size).toBe(12);
    expect(sst.every((c) => isCharacterId(c.id))).toBe(true);
  });

  it('every home is a named wall and every ink is a real one', () => {
    const walls = ['Arch', 'Comp Wall', 'Geo', 'Hummingbird', 'Pearl', 'Wave Wall'];
    for (const c of sst) {
      expect(walls).toContain(c.home);
      expect(INKS.some((i) => i.id === c.ink)).toBe(true);
    }
  });

  it('only char- ids are characters', () => {
    expect(isCharacterId('char-sst-base-1')).toBe(true);
    expect(isCharacterId('7f3a')).toBe(false);
  });
});
