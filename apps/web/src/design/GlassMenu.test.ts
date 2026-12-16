// The glass menu's row roles (design/GlassMenu.tsx rowRole): what a screen reader is told each row is.
import { describe, expect, it } from 'vitest';
import { rowRole } from './GlassMenu';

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
