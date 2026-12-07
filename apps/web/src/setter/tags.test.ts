import { describe, expect, it } from 'vitest';
import { readable, tagLabel } from './tags';

describe('tagLabel', () => {
  it('drops the group', () => expect(tagLabel('movement-drop-knee')).toBe('drop knee'));
});

describe('readable', () => {
  it('writes raw tag ids the way chips read', () =>
    expect(readable('Three V5s share holds-crimp (Comp Wall 13 and Comp Wall 14)')).toBe('Three V5s share crimp (Comp Wall 13 and Comp Wall 14)'));
  it('handles multi-word tags and leaves other text alone', () => {
    expect(readable('Two share movement-drop-knee')).toBe('Two share drop knee');
    expect(readable('Your orange V5 is next to your orange V3: same colour')).toBe('Your orange V5 is next to your orange V3: same colour');
  });
});
