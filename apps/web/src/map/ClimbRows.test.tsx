import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ClimbRows, flagSpot, type RowLayout } from './ClimbRows';
import { markWidth } from './rowLayout';

const mark = (id: string, x: number) => ({ id, wallId: 'w', run: 'w:0', index: 0, at: [x, 0] as [number, number], d: 20, packed: false, p: [0, 0, 0] as [number, number, number] });
const layoutOf = (packed = false) => ({
  runs: [{ wallId: 'w', key: 'w:0', slots: [], face: [], top: [] }],
  rows: { placed: [mark('a', 0), mark('b', 60), mark('c', 120)].map((m) => ({ ...m, packed })), d: 20, squeezed: 0 },
  info: new Map(['a', 'b', 'c'].map((id) => [id, { id, grade: 'V4', hex: '#2DBD5C' }])),
}) as unknown as RowLayout;
const draw = (ids: string[], { sent = new Set<string>(), packed = false, picked }: { sent?: Set<string>; packed?: boolean; picked?: ReadonlySet<string> } = {}) => renderToStaticMarkup(<ClimbRows layout={layoutOf(packed)} at="w" picked={picked} selected={null} hot={null} sent={sent} flagged={{ ids, ink: '#4C70FF' }} />);
const count = (html: string, what: string) => html.split(what).length - 1;

describe('the climb that would win the wall', () => {
  it('gets a flag in my ink on a bigger mark, and the others stay bright', () => {
    const html = draw(['b']);
    expect(count(html, 'data-win-flag')).toBe(1);
    expect(html).toContain('background:#4C70FF');
    expect(count(html, `width:${markWidth(24)}px;height:24px`)).toBe(2); // the mark, and the flag's box over it
    expect(count(html, 'calc(var(--face, 1) * 1)')).toBe(4);
  });
  it('a wall that takes two sends has two flags; one already sent has none', () => {
    expect(count(draw(['a', 'b']), 'data-win-flag')).toBe(2);
    expect(count(draw(['a', 'b'], { sent: new Set(['a']) }), 'data-win-flag')).toBe(1);
  });
  it('a finger on the flag is a finger on the climb', () => {
    expect(count(draw(['b']), 'data-climb-id="b"')).toBe(2);
  });
  it('in a packed row the mark keeps its size, so it hides no neighbour', () => {
    const html = draw(['b'], { packed: true });
    expect(count(html, 'data-win-flag')).toBe(1);
    expect(html).not.toContain('height:24px');
  });
  it('stays bright while a layer fades the climbs outside it', () => {
    const html = draw(['b'], { picked: new Set(['a']) });
    expect(count(html, '* 0.3)')).toBe(1);
  });
  it('stands over the mark, and beside it where another climb is right above', () => {
    const m = (id: string, x: number, y: number) => ({ id, at: [x, y] as const, d: 20, packed: false });
    const [me, above, right] = [m('me', 0, 0), m('above', 2, -26), m('right', 40, 0)];
    expect(flagSpot(me, 24, [me, right])[0]).toBe(0);
    expect(flagSpot(me, 24, [me, above])[0]).toBeGreaterThan(0);
    expect(flagSpot(me, 24, [me, above, right])[0]).toBeLessThan(0);
  });
});
