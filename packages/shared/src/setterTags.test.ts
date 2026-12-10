import { describe, expect, it } from 'vitest';
import { SETTER_TAGS } from './setter';
import { BUILTIN_TAGS, GymTagBodySchema, TAG_ICONS, TAG_TYPES, isBuiltinKey } from './setterTags';

describe('built-in tags', () => {
  it('are the 18 skills, stored under the same ids so existing climbs keep them', () => {
    expect(BUILTIN_TAGS.map((t) => t.key).sort()).toEqual([...SETTER_TAGS].sort());
    expect(BUILTIN_TAGS.every((t) => isBuiltinKey(t.key))).toBe(true);
    expect(isBuiltinKey('tag-1234')).toBe(false);
  });

  it('each have a group, a colour and one of the icons', () => {
    for (const t of BUILTIN_TAGS) {
      expect(TAG_TYPES).toContain(t.type);
      expect(t.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(TAG_ICONS).toContain(t.icon);
    }
  });
});

describe('a gym tag body', () => {
  it('takes a name, a group, a colour and an icon', () => {
    expect(GymTagBodySchema.parse({ name: ' League Boulder ', type: 'custom', color: '#AA2200', icon: 'star' })).toEqual({
      name: 'League Boulder',
      type: 'custom',
      color: '#aa2200',
      icon: 'star',
    });
  });

  it('refuses an empty name, an unknown group or icon, or a bad colour', () => {
    const ok = { name: 'Crimps', type: 'grip', color: '#000000', icon: 'circle' };
    expect(GymTagBodySchema.safeParse({ ...ok, name: '  ' }).success).toBe(false);
    expect(GymTagBodySchema.safeParse({ ...ok, type: 'boldness' }).success).toBe(false);
    expect(GymTagBodySchema.safeParse({ ...ok, icon: 'rocket' }).success).toBe(false);
    expect(GymTagBodySchema.safeParse({ ...ok, color: 'red' }).success).toBe(false);
  });
});
