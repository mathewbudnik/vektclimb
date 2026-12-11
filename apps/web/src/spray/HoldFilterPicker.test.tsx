import type { SprayHoldSet } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const noop = () => {};
let holdsQ: { isPending: boolean; isError: boolean; data: SprayHoldSet | null | undefined; refetch: () => void };
vi.mock('./useHolds', () => ({ useHolds: () => holdsQ }));
const { HoldFilterPicker, pickerBody } = await import('./HoldFilterPicker');

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sq = (n: number): [number, number][] => [[0.05 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.25], [0.05 + n * 0.08, 0.25]];
const set = (n = 3): SprayHoldSet => ({ photoId: 'p1', width: 2048, height: 1536, version: 1, editable: false, holds: Array.from({ length: n }, (_, i) => ({ id: id(i + 1), points: sq(i) })) });
const PHOTO = { id: 'p1', width: 2048, height: 1536 };
const html = (url: string | null = 'blob:x') => renderToStaticMarkup(<HoldFilterPicker photo={PHOTO} url={url} onPick={noop} onCancel={noop} />);
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

beforeEach(() => {
  holdsQ = { isPending: false, isError: false, data: set(), refetch: noop };
});

describe('HoldFilterPicker', () => {
  it('has the title, the hint and the two buttons, with the pick disabled until a hold is tapped', () => {
    const h = html();
    const t = text(h);
    expect(t).toContain('Pick a hold');
    expect(t).toContain('Tap a hold on the photo.');
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*data-pick-hold|<button[^>]*data-pick-hold[^>]*disabled=""/);
    expect(t).toContain('Show problems using this hold');
    expect(h).toMatch(/<button[^>]*>Cancel<\/button>/);
  });
  it('draws the live holds on the photo, in a viewer that taps (edit mode, no page scroll)', () => {
    const h = html();
    expect(h.match(/data-hold="/g)).toHaveLength(3);
    expect(h).toContain('touch-none');
  });
  it('is reachable by keyboard: the holds are in a Select a hold list in the reading order', () => {
    const h = html();
    expect(h).toContain('Select a hold');
    expect(h.match(/<option/g)).toHaveLength(4); // None and three holds
    expect(h).toContain('>Hold 1<');
  });
  it('every button and select has 44 px and an inset focus ring', () => {
    for (const el of html().match(/<(?:button|select)[^>]*>/g) ?? []) {
      expect(el, el).toContain('min-h-11');
      expect(el, el).toContain('focus-visible:outline-offset-[-2px]');
    }
  });
  it('loading, no holds, failed and offline photo each have their own line', () => {
    holdsQ = { isPending: true, isError: false, data: undefined, refetch: noop };
    expect(text(html())).toContain('Loading the holds');
    holdsQ = { isPending: false, isError: false, data: set(0), refetch: noop };
    expect(text(html())).toContain('No holds are marked on this photo.');
    holdsQ = { isPending: false, isError: true, data: undefined, refetch: noop };
    expect(text(html())).toContain("Couldn't load the holds.");
    expect(text(html())).toContain('Try again');
    holdsQ = { isPending: false, isError: false, data: set(), refetch: noop };
    expect(text(html(null))).toContain('Loading the photo');
  });
  it('pickerBody names the chosen hold for a screen reader', () => {
    expect(pickerBody(null)).toBe('');
    expect(pickerBody('x')).toBe('Hold picked.');
  });
});
