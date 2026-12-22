// The glass menu's row roles (design/GlassMenu.tsx rowRole): what a screen reader is told each row is.
import { describe, expect, it } from 'vitest';
import { menuPlace, rowRole } from './GlassMenu';

describe('rowRole', () => {
  it('a radio menu: every row is a radio, checked or not', () => {
    expect(rowRole('radio', { id: 'a', label: 'Traffic', on: true })).toEqual({ role: 'radio', checked: true });
    expect(rowRole('radio', { id: 'b', label: 'Mine', on: false })).toEqual({ role: 'radio', checked: false });
    expect(rowRole('radio', { id: 'c', label: 'Projects' })).toEqual({ role: 'radio', checked: false });
  });
  it('a menu: a row with on set is a checkable menuitemradio (the gym picker: the current gym checked)', () => {
    expect(rowRole('menu', { id: 'sst', label: 'Silver Street', on: true })).toEqual({ role: 'menuitemradio', checked: true });
    expect(rowRole('menu', { id: 'memorial', label: 'Memorial City', on: false })).toEqual({ role: 'menuitemradio', checked: false });
  });
  it('a menu: a row without on is a plain action', () => {
    expect(rowRole('menu', { id: 'about', label: 'About this gym', icon: 'arrowRightS' })).toEqual({ role: 'menuitem' });
  });
});

describe('menuPlace', () => {
  it('a menu taller than the window fits inside it, 10 px from each edge (its list scrolls)', () => {
    // The spray problem's More menu for staff: 8 rows in 4 groups (389 px), on a phone in landscape (360 px tall).
    const box = menuPlace({ left: 300, top: 300, width: 44, height: 44 }, 8, 4, 'right', 800, 360);
    expect(box.top).toBe(10);
    expect(box.height).toBe(340);
  });
  it('a menu that fits keeps its full height', () => {
    expect(menuPlace({ left: 20, top: 20, width: 44, height: 44 }, 3, 1, 'left', 390, 844).height).toBe(3 * 44 + 10);
  });
});
