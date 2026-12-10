import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TAG_ICONS, type SetterTag } from '@vekt/shared';
import { TagBadge, TAG_ICON_PATHS } from './TagBadge';
import { StyleChips } from './StyleChips';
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
  it('calls an unlisted gym tag key a Gym tag, not its id', () => expect(tagName([], 'tag-9f3a2c')).toBe('Gym tag'));
  it('calls an all-digit key a Plastic tag', () => expect(tagName(tags, '252')).toBe('Plastic tag 252'));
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

type El = ReactElement<{ onClick?: () => void; 'aria-pressed'?: boolean; children?: ReactNode }>;
const buttons = (node: ReactNode): El[] => {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement(node)) return [];
  const el = node as El;
  return [...(el.type === 'button' ? [el] : []), ...buttons(el.props.children)];
};
const textOf = (node: ReactNode): string =>
  Array.isArray(node) ? node.map(textOf).join('') : isValidElement(node) ? textOf((node.props as { children?: ReactNode }).children) : node == null || typeof node === 'boolean' ? '' : String(node);
const noop = () => undefined;

describe('StyleChips', () => {
  it('groups a gym tag under Custom', () => {
    const html = renderToStaticMarkup(<StyleChips tags={[tag({ key: 'tag-1', name: 'League Boulder', type: 'custom' }), ...tags]} value={[]} onChange={noop} />);
    expect(html).toMatch(/<fieldset[^>]*><legend[^>]*>Custom<\/legend>.*?League Boulder.*?<\/fieldset>/);
  });

  it('shows a stored key that is not in the list, pressed, and lets it come off', () => {
    const onChange = vi.fn();
    const chips = buttons(StyleChips({ tags, value: ['252'], onChange }));
    const on = chips.find((b) => textOf(b).includes('Plastic tag 252'))!;
    expect(on.props['aria-pressed']).toBe(true);
    on.props.onClick!();
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('skillsOnly hides gym tags', () => {
    const html = renderToStaticMarkup(<StyleChips tags={[tag({ key: 'tag-1', name: 'League Boulder' }), ...tags]} value={[]} onChange={noop} skillsOnly />);
    expect(html).not.toContain('League Boulder');
    expect(html).toContain('Crimp');
  });

  it('shows the built-in tags before the gym’s have loaded', () => {
    expect(renderToStaticMarkup(<StyleChips tags={[]} value={[]} onChange={noop} />)).toContain('Heel hook');
  });
});
