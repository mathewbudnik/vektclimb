// The gym info menu editor: empty state, a saved link, the always-on note, and the list helpers.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GymMenuSchema, isMenuUrl, type GymMenu } from '@vekt/shared';
import { GymMenuForm, MenuItemSheet, newItem } from './GymMenuScreen';

const show = (menu: GymMenu) =>
  renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><GymMenuForm slug="sst" start={menu} /></QueryClientProvider>);
const noop = () => undefined;
const itemSheet = (item: GymMenu['items'][number]) => renderToStaticMarkup(<MenuItemSheet item={item} index={0} count={1} onChange={noop} onMove={noop} onRemove={noop} onClose={noop} />);

describe('a menu link', () => {
  it('needs a real https address', () => {
    expect(isMenuUrl('https://momentumclimbing.com/waiver')).toBe(true);
    expect(['', 'https://', 'https://http://x.com/a', 'https://localhost', 'http://x.com'].map(isMenuUrl)).toEqual([false, false, false, false, false]);
  });

  it('warns under a bad link and starts a new link empty', () => {
    const item = { id: 'a', kind: 'waiver', title: 'Waiver', body: { type: 'link', url: 'https://http://x.com' } } as const;
    expect(itemSheet(item)).toContain('Use a full web address starting with https://.');
    expect(show({ items: [item] })).toContain('Needs a full https:// address');
    expect(newItem('waiver').body).toEqual({ type: 'link', url: '' });
  });
});

describe('the gym menu screen', () => {
  it('with no items says so and offers to add one', () => {
    const page = show({ items: [] });
    expect(page).toContain('No menu items yet.');
    expect(page).toContain('Add an item');
    expect(page).toContain('Climbers don’t see this menu in VEKT yet.');
  });

  it('with a link item shows a row with its title and address; its sheet has the fields, Up, Down and Remove', () => {
    const item = { id: 'a', kind: 'waiver', title: 'Waiver', body: { type: 'link', url: 'https://example.com/waiver' } } as const;
    const page = show({ items: [item] });
    expect(page).toContain('data-row="menu-item-a"');
    expect(page).toContain('>Waiver<');
    expect(page).toContain('example.com/waiver');
    expect(page).not.toContain('No menu items yet.');
    expect(page).toContain('Climbers don’t see this menu in VEKT yet.');
    const sheet = itemSheet(item);
    expect(sheet).toContain('value="Waiver"');
    expect(sheet).toContain('https://example.com/waiver');
    expect(sheet).toContain('Remove');
    expect(sheet).toContain('Move Waiver up');
    expect(sheet).toContain('Move Waiver down');
  });

  it('adds each kind with its default title and a body of the right type', () => {
    for (const kind of ['hours', 'waiver', 'classes', 'membership', 'custom'] as const) {
      const item = newItem(kind);
      expect(item.kind).toBe(kind);
      expect(item.id).toBeTruthy();
      expect(GymMenuSchema.safeParse({ items: [{ ...item, body: item.body.type === 'text' ? { type: 'text', text: 'x' } : { type: 'link', url: 'https://example.com' } }] }).success).toBe(true);
    }
    expect(newItem('hours').title).toBe('Hours & Info');
  });
});
