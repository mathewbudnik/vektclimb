import { beforeEach, describe, expect, it } from 'vitest';
import { closeSheet, isTopSheet, openSheet, openSheets } from './sheetStack';

const body = { style: { overflow: '' } };

beforeEach(() => {
  for (const id of openSheets()) closeSheet(id, body);
  body.style.overflow = '';
});

describe('sheetStack', () => {
  it('only the sheet opened last is on top, so Escape closes that one alone', () => {
    const entry = {};
    const swap = {};
    openSheet(entry, body);
    expect(isTopSheet(entry)).toBe(true);
    openSheet(swap, body);
    expect(isTopSheet(swap)).toBe(true);
    expect(isTopSheet(entry)).toBe(false);
    closeSheet(swap, body);
    expect(isTopSheet(entry)).toBe(true);
  });

  it('a sheet under the top one can close first', () => {
    const entry = {};
    const swap = {};
    openSheet(entry, body);
    openSheet(swap, body);
    closeSheet(entry, body);
    expect(isTopSheet(swap)).toBe(true);
    expect(openSheets()).toEqual([swap]);
  });

  it('the page stops scrolling with the first sheet and scrolls again when the last one closes, in either order', () => {
    body.style.overflow = 'auto';
    const entry = {};
    const swap = {};
    openSheet(entry, body);
    openSheet(swap, body);
    expect(body.style.overflow).toBe('hidden');
    // Both unmount in one go when the entry sheet closes with the swap sheet still open: the outer one first.
    closeSheet(entry, body);
    expect(body.style.overflow).toBe('hidden');
    closeSheet(swap, body);
    expect(body.style.overflow).toBe('auto');
  });

  it('opening or closing the same sheet twice changes nothing (effects run twice in development)', () => {
    const entry = {};
    openSheet(entry, body);
    openSheet(entry, body);
    expect(openSheets()).toEqual([entry]);
    closeSheet(entry, body);
    closeSheet(entry, body);
    expect(openSheets()).toEqual([]);
    expect(body.style.overflow).toBe('');
  });
});
