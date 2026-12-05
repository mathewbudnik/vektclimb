import type { StyleId } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import type { Scoutable } from './scout';
import { skillLabel, suggestions, tagOrder } from './tags';

const c = (id: string, grade: string): Scoutable => ({ clientId: id, climbId: `c-${id}`, grade, holdName: 'x', canScout: true });
const GRADES: Record<string, number | null> = { V1: 1, V3: 3, V5: 5, '?': null };
const gradeOf = (s: Scoutable) => GRADES[s.grade] ?? null;

describe('tagOrder', () => {
  const a = c('a', 'V3');
  const b = c('b', 'V5');
  const d = c('d', 'V3');
  const u = c('u', '?');
  const e = c('e', 'V1');

  it('hardest first, ties in logged order, ungraded last', () => {
    expect(tagOrder([a, u, b, d, e], gradeOf, new Set(), null).map((s) => s.clientId)).toEqual(['b', 'a', 'd', 'e', 'u']);
  });
  it('puts the scout target first', () => {
    expect(tagOrder([a, b, e], gradeOf, new Set(), 'e').map((s) => s.clientId)).toEqual(['e', 'b', 'a']);
  });
  it('leaves tagged climbs out, even the scout target', () => {
    expect(tagOrder([a, b, e], gradeOf, new Set(['b', 'e']), 'e').map((s) => s.clientId)).toEqual(['a']);
  });
});

describe('suggestions', () => {
  it('common first, then usual, then the strand defaults, 3 deduplicated', () => {
    expect(suggestions('holds', ['holds-pinch'], ['holds-pinch', 'holds-sloper'])).toEqual(['holds-pinch', 'holds-sloper', 'holds-jug']);
  });
  it('falls back to the first skills in order', () => {
    expect(suggestions('terrain', [], [])).toEqual(['terrain-slab', 'terrain-vert', 'terrain-dihedral']);
  });
  it('drops ids outside the strand and outside the 18', () => {
    const wrong = ['movement-dyno', 'holds-gaston', 'terrain-roof'] as StyleId[];
    expect(suggestions('terrain', wrong, wrong)).toEqual(['terrain-roof', 'terrain-slab', 'terrain-vert']);
  });
  it('caps at 3 when there are more common ones', () => {
    expect(suggestions('movement', ['movement-dyno', 'movement-mantle', 'movement-toe-hook', 'movement-drop-knee'], [])).toEqual([
      'movement-dyno',
      'movement-mantle',
      'movement-toe-hook',
    ]);
  });
});

describe('skillLabel', () => {
  it('reads as a name', () => {
    expect(skillLabel('movement-drop-knee')).toBe('Drop knee');
    expect(skillLabel('movement-heel-hook')).toBe('Heel hook');
    expect(skillLabel('holds-crimp')).toBe('Crimp');
    expect(skillLabel('terrain-overhang')).toBe('Overhang');
  });
});
