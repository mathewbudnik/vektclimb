import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { TAG_COLORS, TAG_ICONS, type SetterTag } from '@vekt/shared';
import { TagBadge, TAG_COLOR_NAMES, TAG_ICON_NAMES, TAG_ICON_PATHS, badgeInk } from './TagBadge';
import { StyleChips } from './StyleChips';
import { groupTags, tagName } from './tags';
import { gymTagsOptions } from './apiTags';
import { TagForm, gymLoadLine, putTags } from './TagsScreen';
import { printBlocked } from './data/CardsScreen';
import { SetterError } from './api';

describe('a skill id the tag list lacks', () => {
  it('drops the group', () => expect(tagName([], 'movement-drop-knee')).toBe('drop knee'));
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
  it('shows a key with no hyphen as it is, never blank (audit S5)', () => expect(tagName([], 'odd')).toBe('odd'));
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
  it('draws a white icon unless white is under 3:1 on the fill, then a dark one (audit S9)', () => {
    expect(badgeInk('#d9a400')).toBe('dark');
    expect(badgeInk('#e07b24')).toBe('dark');
    expect(badgeInk('#ffffff')).toBe('dark');
    for (const c of ['#d14343', '#3c9a5f', '#2f7fd1', '#6e56cf', '#c2469b', '#6b7280']) expect(badgeInk(c), c).toBe('white');
    expect(renderToStaticMarkup(<TagBadge tag={{ color: '#d9a400', icon: 'star' }} />)).not.toContain('text-white');
    expect(renderToStaticMarkup(<TagBadge tag={{ color: '#d14343', icon: 'star' }} />)).toContain('text-white');
  });
});

describe('the tag form’s pickers (audit S10)', () => {
  it('names every icon by what it shows and every swatch by its colour', () => {
    for (const icon of TAG_ICONS) expect(TAG_ICON_NAMES[icon]).toMatch(/^[A-Z][a-z ]+$/);
    for (const c of TAG_COLORS) expect(TAG_COLOR_NAMES[c]).toMatch(/^[A-Z][a-z]+$/);
    expect(TAG_ICON_NAMES.bomb).toBe('Fire');
    expect(TAG_ICON_NAMES.dove).toBe('Leaf');
    expect(TAG_ICON_NAMES['hand-spock']).toBe('Thumbs up');
    expect(TAG_COLOR_NAMES['#d14343']).toBe('Red');
    expect(TAG_COLOR_NAMES['#d9a400']).toBe('Yellow');
  });
  it('labels the buttons with those names', () => {
    const html = renderToStaticMarkup(<TagForm label="Add tag" start={{ name: '', type: 'custom', color: '#d14343', icon: 'certificate' }} onSave={async () => undefined} onCancel={noop} />);
    expect(html).toContain('aria-label="Fire"');
    expect(html).toContain('aria-label="Red"');
    expect(html).not.toContain('aria-label="Icon');
    expect(html).not.toContain('aria-label="Colour #');
  });
});

describe('loading the gym’s tags', () => {
  it('retries a failed read like every other setter read (audit S5)', () => {
    expect(gymTagsOptions('sst')).not.toHaveProperty('retry');
  });
  it('holds Print until the tag names are in, and says why when they failed (audit S5)', () => {
    expect(printBlocked({ isSuccess: false, isError: false })).toEqual({ blocked: true, line: null });
    expect(printBlocked({ isSuccess: false, isError: true })).toEqual({ blocked: true, line: 'The gym’s tag names didn’t load, so Print is off. Reload the page to try again.' });
    expect(printBlocked({ isSuccess: true, isError: false })).toEqual({ blocked: false, line: null });
  });
});

describe('the Tags page', () => {
  it('tells a 403 from a dropped connection (audit S14)', () => {
    expect(gymLoadLine(new SetterError(403, 'not_staff'))).toBe('You don’t have access to this gym.');
    expect(gymLoadLine(new TypeError('Failed to fetch'))).toBe('Couldn’t load this gym. Check your connection and try again.');
    expect(gymLoadLine(new SetterError(500, 'http_500'))).toBe('Couldn’t load this gym. Check your connection and try again.');
  });
  it('puts a write’s answer in the cache and re-reads without waiting, so a failed re-read never leaves a button busy (audit S8)', () => {
    const qc = new QueryClient();
    const invalidate = vi.spyOn(qc, 'invalidateQueries').mockReturnValue(new Promise(() => undefined));
    const list = [tag({ key: 'tag-1', name: 'League Boulder' })];
    expect(putTags(qc, 'sst', list)).toBeUndefined();
    expect(qc.getQueryData(['setter', 'tags', 'sst'])).toBe(list);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['setter', 'tags', 'sst'] });
  });
});

type El = ReactElement<{ onClick?: () => void; 'aria-pressed'?: boolean; children?: ReactNode }>;
/** Every <button> in a rendered tree, and each of the kit's pick rows (CheckRow: title, checked, onTap) as a stand-in button. */
const buttons = (node: ReactNode): El[] => {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement(node)) return [];
  const el = node as ReactElement<{ onTap?: () => void; title?: unknown; checked?: boolean; children?: ReactNode }>;
  const row = el.props.onTap && typeof el.props.title === 'string' ? [createElement('button', { onClick: el.props.onTap, 'aria-pressed': el.props.checked }, el.props.title) as El] : [];
  return [...(el.type === 'button' ? [el as never as El] : row), ...buttons(el.props.children)];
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
