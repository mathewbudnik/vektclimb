import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TAG_ICONS, type SetterTag } from '@vekt/shared';
import { TagBadge, TAG_ICON_PATHS } from './TagBadge';
import { groupTags, tagLabel, tagName } from './tags';

describe('tagLabel', () => {
  it('drops the group', () => expect(tagLabel('movement-drop-knee')).toBe('drop knee'));
});

const tag = (over: Partial<SetterTag>): SetterTag => ({
  id: over.key ?? 'x', key: 'x', name: 'X', type: 'custom', color: '#000000', icon: 'circle', builtin: false, retired: false, ...over,
});
const tags: SetterTag[] = [
  tag({ key: 'holds-crimp', name: 'Crimp', type: 'grip', builtin: true }),
  tag({ key: 'tag-1', name: 'League Boulder', type: 'general' }),
  tag({ key: 'tag-2', name: 'Zero-G 2025', type: 'custom', retired: true }),
  tag({ key: 'movement-heel-hook', name: 'Heel hook', type: 'footwork', builtin: true }),
];

describe('groupTags', () => {
  it('lists the groups that have tags, in Plastic’s order, leaving out removed tags', () => {
    expect(groupTags(tags).map((g) => [g.title, g.tags.map((t) => t.name)])).toEqual([
      ['General', ['League Boulder']],
      ['Grip', ['Crimp']],
      ['Footwork', ['Heel hook']],
    ]);
  });

  it('keeps removed tags when asked, for a climb that still has one', () => {
    expect(groupTags(tags, { keep: ['tag-2'] })[0]).toMatchObject({ title: 'Custom', tags: [{ name: 'Zero-G 2025' }] });
  });
});

describe('tagName', () => {
  it('names a stored key from the gym’s tags, a removed one included', () => {
    expect(tagName(tags, 'tag-2')).toBe('Zero-G 2025');
    expect(tagName(tags, 'holds-crimp')).toBe('Crimp');
  });
  it('falls back to the skill words for a key the list doesn’t have yet', () => expect(tagName([], 'movement-drop-knee')).toBe('drop knee'));
});

describe('tag icons', () => {
  it('has a drawing for each of Plastic’s 24 icons', () => {
    for (const icon of TAG_ICONS) expect(TAG_ICON_PATHS[icon]).toMatch(/^M/);
  });
  it('draws the badge in the tag’s colour, with no text of its own', () => {
    const html = renderToStaticMarkup(<TagBadge tag={{ color: '#aa2200', icon: 'star' }} />);
    expect(html).toContain('#aa2200');
    expect(html).toContain('aria-hidden="true"');
  });
});
