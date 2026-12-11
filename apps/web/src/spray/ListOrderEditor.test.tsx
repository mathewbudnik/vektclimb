import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ListOrderEditor, moveItem, orderChanged } from './ListOrderEditor';

const noop = async () => {};
const items = [{ id: 'a', name: 'Quiet Otter' }, { id: 'b', name: 'Red Fox' }, { id: 'c', name: 'Blue Hare' }];
const html = (note?: string) => renderToStaticMarkup(<ListOrderEditor items={items} note={note} onSave={noop} onCancel={() => {}} />);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

describe('moveItem', () => {
  it('moves one place up or down without changing the input', () => {
    const o = ['a', 'b', 'c'];
    expect(moveItem(o, 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(o, 1, 1)).toEqual(['a', 'c', 'b']);
    expect(o).toEqual(['a', 'b', 'c']);
  });
  it('leaves the order alone at either end', () => {
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 5, 1)).toEqual(['a', 'b']);
  });
});

describe('orderChanged', () => {
  it('is true only when the order differs', () => {
    expect(orderChanged(['a', 'b'], ['a', 'b'])).toBe(false);
    expect(orderChanged(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(orderChanged(['a'], ['a', 'b'])).toBe(true);
  });
});

describe('ListOrderEditor', () => {
  it('lists each name with Move up and Move down buttons named for it', () => {
    const h = html();
    for (const n of items.map((i) => i.name)) {
      expect(h).toContain(`aria-label="Move ${n} up"`);
      expect(h).toContain(`aria-label="Move ${n} down"`);
    }
    expect(text(html())).toContain('Move up');
    expect(text(html())).toContain('Move down');
  });
  it('the first cannot go up and the last cannot go down', () => {
    const h = html();
    expect(h).toMatch(/aria-label="Move Quiet Otter up"[^>]*disabled=""|disabled=""[^>]*aria-label="Move Quiet Otter up"/);
    expect(h).toMatch(/aria-label="Move Blue Hare down"[^>]*disabled=""|disabled=""[^>]*aria-label="Move Blue Hare down"/);
    expect(h).not.toMatch(/aria-label="Move Red Fox up"[^>]*disabled=""/);
  });
  it('Save order waits for a change; Cancel is always there', () => {
    const h = html();
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Save order<\/button>/);
    expect(text(h)).toContain('Cancel');
  });
  it('has a polite status line for the move said aloud, empty to start', () => {
    expect(html()).toMatch(/<p[^>]*role="status"[^>]*><\/p>/);
  });
  it('says the note when given one', () => {
    expect(text(html('Benchmarks always come first.'))).toContain('Benchmarks always come first.');
    expect(text(html())).not.toContain('Benchmarks always come first.');
  });
  it('buttons are 44px with a focus ring', () => {
    const h = html();
    expect(h).toContain('min-h-11');
    expect(h).toContain('min-w-11');
    expect(h).toContain('focus-visible:outline-2');
  });
});
