import type { SprayHoldSet, SprayHoldUse } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { countsOf } from './HoldUse';

const noop = () => {};
type Q<T> = { isPending: boolean; isError: boolean; data: T | null | undefined; refetch: () => void };
let useQ: Q<SprayHoldUse>;
let holdsQ: Q<SprayHoldSet>;
vi.mock('./useReset', () => ({ useHoldUse: () => useQ }));
vi.mock('./useHolds', () => ({ useHolds: () => holdsQ }));
const { HoldUseControls, HoldUsePhoto } = await import('./HoldUsePhoto');

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sq = (n: number): [number, number][] => [[0.05 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.2], [0.1 + n * 0.08, 0.25], [0.05 + n * 0.08, 0.25]];
const holdSet: SprayHoldSet = { photoId: 'p1', width: 2048, height: 1536, version: 1, editable: true, holds: [1, 2, 3, 4].map((n) => ({ id: id(n), points: sq(n) })) };
const use: SprayHoldUse = { photoId: 'p1', problems: 5, holds: [[id(1), 1, 3, 0, 0], [id(2), 0, 1, 0, 0]] };
const text = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

const controls = (over: Partial<Parameters<typeof HoldUseControls>[0]> = {}) =>
  renderToStaticMarkup(
    <HoldUseControls on={false} onToggle={noop} status="ready" onRetry={noop} counts={countsOf(use)} holdIds={holdSet.holds.map((h) => h.id)} picked={null} onShow={noop} onPick={noop} {...over} />,
  );

describe('HoldUseControls', () => {
  it('off: only the toggle, as a pressed-state button of 44 px', () => {
    const h = controls();
    expect(h).toMatch(/<button[^>]*aria-pressed="false"[^>]*>Show hold use<\/button>/);
    expect(h).toContain('min-h-11');
    expect(h).toContain('focus-visible:outline-offset-[-2px]');
    expect(text(h)).not.toContain('Problems using each hold');
  });
  it('on and ready: Hide hold use, the legend, an empty readout region and the screen-reader summary', () => {
    const h = controls({ on: true });
    expect(h).toMatch(/<button[^>]*aria-pressed="true"[^>]*>Hide hold use<\/button>/);
    expect(text(h)).toContain('Problems using each hold');
    expect(text(h)).toContain('None 1–2 3–5 6–10 11 or more');
    expect(h).toContain('role="status"');
    expect(text(h)).toContain('4 holds. 2 are not in any published problem. The most used is in 4 problems.');
  });
  it('on, has a Select a hold list in reading order, so a keyboard or screen reader can read any hold', () => {
    const h = controls({ on: true, picked: id(2) });
    expect(text(h)).toContain('Select a hold');
    expect(h.match(/<option/g)).toHaveLength(5);
    expect(h).toMatch(/<option value="[^"]*" selected="">Hold \d</);
    expect(h).toMatch(/<select[^>]*min-h-11/);
    expect(text(controls())).not.toContain('Select a hold');
  });
  it('a tapped hold is read out, with Show these problems for a used one', () => {
    const t = text(controls({ on: true, picked: id(1) }));
    expect(t).toContain('In 4 problems: 1 start, 3 hand.');
    expect(t).toContain('Show these problems');
    const unused = text(controls({ on: true, picked: id(3) }));
    expect(unused).toContain('Not in any published problem.');
    expect(unused).not.toContain('Show these problems');
  });
  it('loading and failed say so, and the failure has Try again', () => {
    expect(text(controls({ on: true, status: 'loading' }))).toContain('Loading hold use');
    const h = controls({ on: true, status: 'error' });
    expect(text(h)).toContain("Couldn't load hold use.");
    expect(h).toContain('role="alert"');
    expect(h).toMatch(/<button[^>]*>Try again<\/button>/);
    expect(text(h)).not.toContain('Problems using each hold');
  });
});

describe('HoldUsePhoto', () => {
  const photo = { id: 'p1', width: 2048, height: 1536 };
  const html = (staff: boolean) => renderToStaticMarkup(<HoldUsePhoto photo={photo} url="blob:x" alt="Photo of the wall" staff={staff} />);
  beforeEach(() => {
    useQ = { isPending: false, isError: false, data: use, refetch: noop };
    holdsQ = { isPending: false, isError: false, data: holdSet, refetch: noop };
  });
  it('shows the photo to everyone and the toggle to staff only', () => {
    expect(html(false)).toContain('aria-label="Photo of the wall"');
    expect(text(html(false))).not.toContain('Show hold use');
    expect(text(html(true))).toContain('Show hold use');
    expect(html(true)).toContain('aria-label="Photo of the wall"');
  });
  it('off, the photo scrolls the page and draws no holds', () => {
    const h = html(true);
    expect(h).toContain('touch-pan-y');
    expect(h).not.toContain('data-hold=');
  });
});
