import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GradeDots, PILL_W, WallDots, dotsHeight, layoutDots, perRow, rowPitchOf, type PlacedDot } from './GradeDots';

const SIZE = 20;
const area = { left: 0, right: 200, bottom: 100 };

/** No two pills overlap: in one row, centres at least a pill's width apart; across rows, at least its height. */
function expectNoOverlap(placed: PlacedDot[], size: number) {
  for (let i = 0; i < placed.length; i++)
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i]!;
      const b = placed[j]!;
      const apart = Math.abs(a.x - b.x) >= size * PILL_W - 1e-9 || Math.abs(a.y - b.y) >= size - 1e-9;
      expect(apart).toBe(true);
    }
}

function expectInside(placed: PlacedDot[], size: number, a = area) {
  for (const p of placed) {
    expect(p.x - (size * PILL_W) / 2).toBeGreaterThanOrEqual(a.left - 1e-9);
    expect(p.x + (size * PILL_W) / 2).toBeLessThanOrEqual(a.right + 1e-9);
    // Above the wall's top edge, never on it.
    expect(p.y + size / 2).toBeLessThan(a.bottom);
  }
}

const dots = (xs: (number | null)[]) => xs.map((x, i) => ({ id: `c${i}`, x }));

describe('layoutDots', () => {
  it('places nothing for no climbs', () => {
    expect(layoutDots([], area, SIZE)).toEqual([]);
  });

  it('puts a lone dot over its spot, in one row above the wall', () => {
    const [p] = layoutDots(dots([80]), area, SIZE);
    expect(p).toMatchObject({ id: 'c0', x: 80, row: 0 });
    expect(p!.y + SIZE / 2).toBeLessThan(area.bottom);
  });

  it('keeps well-spaced dots over their spots, in one row', () => {
    const placed = layoutDots(dots([20, 80, 150]), area, SIZE);
    expect(placed.map((p) => p.x)).toEqual([20, 80, 150]);
    expect(new Set(placed.map((p) => p.row))).toEqual(new Set([0]));
  });

  it('pushes apart dots whose spots are the same or close, without overlap, in left-to-right order', () => {
    const placed = layoutDots(dots([100, 100, 101, 99, 100]), area, SIZE);
    expectNoOverlap(placed, SIZE);
    expectInside(placed, SIZE);
    const xs = placed.map((p) => p.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });

  it('orders by spot, not by list order: the leftmost spot gets the leftmost dot', () => {
    const placed = layoutDots(dots([150, 20, 80]), area, SIZE);
    expect(placed.map((p) => p.id)).toEqual(['c1', 'c2', 'c0']);
  });

  it('keeps dots inside the area when spots crowd an edge', () => {
    const placed = layoutDots(dots([0, 0, 1, 199, 200, 200]), area, SIZE);
    expectNoOverlap(placed, SIZE);
    expectInside(placed, SIZE);
  });

  it('places climbs with no spot yet after the dot before them', () => {
    const placed = layoutDots(dots([null, 50, null, 150]), area, SIZE);
    expect(placed.map((p) => p.id)).toEqual(['c0', 'c1', 'c2', 'c3']);
    expectNoOverlap(placed, SIZE);
    expectInside(placed, SIZE);
  });

  it('wraps into a second row above when one row can’t hold them all, with no overlaps', () => {
    const n = perRow(area.right - area.left, SIZE) + 3;
    const placed = layoutDots(dots(Array.from({ length: n }, () => 100)), area, SIZE);
    expect(Math.max(...placed.map((p) => p.row))).toBe(1);
    expectNoOverlap(placed, SIZE);
    expectInside(placed, SIZE);
    // The second row sits a pitch above the first.
    const y0 = placed.find((p) => p.row === 0)!.y;
    const y1 = placed.find((p) => p.row === 1)!.y;
    expect(y0 - y1).toBeCloseTo(rowPitchOf(SIZE));
    // Every other dot goes up, so each row still reads left to right.
    for (const row of [0, 1]) {
      const xs = placed.filter((p) => p.row === row).map((p) => p.x);
      expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    }
  });

  it('adds as many rows as it takes on a narrow wall, and they fit in dotsHeight', () => {
    const narrow = { left: 0, right: 50, bottom: 100 };
    const placed = layoutDots(dots(Array.from({ length: 17 }, (_, i) => i * 3)), narrow, SIZE);
    const rows = Math.max(...placed.map((p) => p.row)) + 1;
    expect(rows).toBe(Math.ceil(17 / perRow(50, SIZE)));
    expectNoOverlap(placed, SIZE);
    expectInside(placed, SIZE, narrow);
    const top = Math.min(...placed.map((p) => p.y - SIZE / 2));
    expect(narrow.bottom - top).toBeCloseTo(dotsHeight(rows, SIZE));
  });

  it('fits exactly perRow dots in one row', () => {
    const n = perRow(area.right - area.left, SIZE);
    const placed = layoutDots(dots(Array.from({ length: n }, () => 0)), area, SIZE);
    expect(new Set(placed.map((p) => p.row))).toEqual(new Set([0]));
    expectNoOverlap(placed, SIZE);
    expectInside(placed, SIZE);
  });
});

describe('WallDots', () => {
  const climbs = [
    { id: 'a', hex: '#7f0f7e', hex2: null, label: 'V4', x: 40 },
    { id: 'b', hex: '#fffd38', hex2: '#000000', label: 'V10', x: 90 },
    { id: 'c', hex: '#000000', hex2: null, label: '5.10a', x: 140 },
  ];

  it('draws one round dot per climb with its grade, in the ink that reads on its colour', () => {
    const html = renderToStaticMarkup(<svg><WallDots dots={climbs} area={area} size={SIZE} /></svg>);
    expect(html.match(/data-dot=/g)).toHaveLength(3);
    expect(html).toContain('>V4<');
    expect(html).toContain('>10a<');
    expect(html).toMatch(/fill="#ffffff"[^>]*>V4</);
    expect(html).toMatch(/fill="#121214"[^>]*>V10</);
    expect(html).not.toContain('data-faded');
  });

  it('keeps the picked climb bright and fades the rest', () => {
    const html = renderToStaticMarkup(<svg><WallDots dots={climbs} area={area} size={SIZE} selectedId="b" /></svg>);
    expect(html.match(/data-faded/g)).toHaveLength(2);
    expect(html).toMatch(/data-dot="b" opacity="1"/);
    expect(html).toContain('data-selected');
  });
});

describe('GradeDots (a plain row)', () => {
  const row = [
    { id: 'a', hex: '#7f0f7e', hex2: null, label: 'V4' },
    { id: 'b', hex: '#fffd38', hex2: '#000000', label: 'V10' },
  ];

  it('draws one dot per climb, all bright with no focus', () => {
    const html = renderToStaticMarkup(<GradeDots dots={row} />);
    expect(html.match(/data-dot=/g)).toHaveLength(2);
    expect(html).not.toContain('data-faded');
    expect(html).not.toContain('<button');
  });

  it('keeps the focused climb bright, fades the rest, and offers taps with onPick', () => {
    const html = renderToStaticMarkup(<GradeDots dots={row} focusId="b" onPick={() => {}} />);
    expect(html).toMatch(/data-dot="a" data-faded="true"/);
    expect(html).not.toMatch(/data-dot="b" data-faded/);
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toContain('aria-pressed="true"');
  });
});
