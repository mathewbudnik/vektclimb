import { describe, expect, it } from 'vitest';
import type { Pt } from './model';
import { edgeHeatAt, faceHeat, falloff, floorField, gymHeat, reachOf, runHeat, segDist, spreadOf, wallRuns } from './wallHeat';

// A long thin block wall along the x axis, 10 deep: its floor runs out from y < 0 (front) and y > 10 (back).
const LONG: Pt[] = [
  [0, 0],
  [300, 0],
  [300, 10],
  [0, 10],
];
const block = (poly: Pt[]) => ({ polyline: poly });
/** Climbs on the front face, every 20 units from x0 to x1, all with heat w. */
const front = (x0: number, x1: number, w: number) => Array.from({ length: Math.floor((x1 - x0) / 20) + 1 }, (_, i) => ({ x: x0 + i * 20, y: 0, w }));
const fieldOf = (poly: Pt[], spots: { x: number; y: number; w: number }[]) => floorField(wallRuns(block(poly), spots).runs, 'band');

describe('segDist', () => {
  it('measures to the nearest point of the segment, not its ends', () => {
    expect(segDist([50, -20], [0, 0], [100, 0])).toMatchObject({ d: 20, t: 0.5 });
    expect(segDist([130, 0], [0, 0], [100, 0])).toMatchObject({ d: 30, t: 1 });
    expect(segDist([-30, 40], [0, 0], [100, 0])).toMatchObject({ d: 50, t: 0 });
  });
  it('says which side the point is on', () => {
    expect(Math.sign(segDist([50, -5], [0, 0], [100, 0]).side)).toBe(-1);
    expect(Math.sign(segDist([50, 5], [0, 0], [100, 0]).side)).toBe(1);
  });
  it('copes with a zero-length segment', () => {
    expect(segDist([3, 4], [0, 0], [0, 0])).toMatchObject({ d: 5, t: 0 });
  });
});

describe('falloff', () => {
  it('is full at the face and nothing at the reach; the hottest stay bright further out', () => {
    expect(falloff(0, 30)).toBe(1);
    expect(falloff(30, 30)).toBe(0);
    expect(falloff(15, 30)).toBeGreaterThan(0);
    expect(falloff(15, 30)).toBeLessThan(0.5);
    expect(falloff(15, 30, 1)).toBeGreaterThan(0.5);
  });
  it('reaches about a third of a wall height (12) when faint, nearly a wall height and a half (56) at the hottest', () => {
    expect(reachOf(0)).toBe(12);
    expect(reachOf(1)).toBe(56);
  });
});

// A thin panel (Zone 12 is about 4 units thick, its climbs pinned to one long side): floor on both sides.
const PANEL: Pt[] = [
  [0, 0],
  [300, 0],
  [300, 4],
  [0, 4],
];
/** How far the printed heat (a dot shows from 0.04) runs from a point, stepping by 1 until it is gone. */
const extent = (f: (x: number, y: number) => number, x: number, y: number, d: [number, number]) => {
  let n = 0;
  while (f(x + d[0] * (n + 1), y + d[1] * (n + 1)) >= 0.04 && n < 400) n++;
  return n;
};

describe('a lone send (live Silver Street, 2026-12-16: four sends in a week)', () => {
  it('prints a band clearly longer along the wall than it is wide across it, not a disc', () => {
    const f = fieldOf(PANEL, [{ x: 150, y: 0, w: 1 }]);
    const along = extent(f, 150, -1, [1, 0]) + extent(f, 150, -1, [-1, 0]);
    // Across both sides of the panel, as the eye sees it from above.
    const across = extent(f, 150, -1, [0, -1]) + 6 + extent(f, 150, 5, [0, 1]);
    // Before: 132 along by 114 across, a disc. The narrowest is bounded by the busiest climb still reaching 25 out (below).
    expect(along).toBeGreaterThanOrEqual(1.7 * across);
  });

  it('a long busy stretch keeps its full reach out from the wall', () => {
    const f = fieldOf(PANEL, front(40, 260, 1));
    expect(extent(f, 150, -1, [0, -1])).toBeGreaterThan(50);
  });

  it('a long stretch keeps its full reach however faint it is: only a short hot stretch narrows', () => {
    for (const w of [1, 0.2]) expect(wallRuns(block(PANEL), front(40, 260, w)).runs.every((r) => r.wide === undefined), `heat ${w}`).toBe(true);
  });
});

describe('heat along the walls', () => {
  it('is the same at the same distance off a busy stretch, wherever along it you stand', () => {
    const f = fieldOf(LONG, front(40, 260, 1));
    const a = f(80, -12);
    const b = f(200, -12);
    expect(a).toBeGreaterThan(0.3);
    expect(Math.abs(a - b)).toBeLessThan(0.02);
  });

  it('has gone by a wall height and a half out from the hottest wall', () => {
    const f = fieldOf(LONG, front(40, 260, 1));
    expect(f(150, -2)).toBeGreaterThan(0.8);
    expect(f(150, -20)).toBeGreaterThan(0);
    expect(f(150, -60)).toBe(0);
    expect(f(150, -40)).toBeGreaterThan(0);
    expect(f(150, -80)).toBe(0);
  });

  it('a lone busy climb throws a band along the wall, not a disc: as far along as out, the along point is hotter', () => {
    const f = fieldOf(LONG, [{ x: 150, y: 0, w: 1 }]);
    expect(f(150 + 20, -2)).toBeGreaterThan(f(150, -22));
    expect(f(150 + 30, -2)).toBeGreaterThan(0);
    expect(f(150 + 80, -2)).toBe(0);
  });

  it('the busiest climbs spread further along the wall, and their band is wider and brighter than a faint one', () => {
    expect(spreadOf(1)).toBeGreaterThan(2 * spreadOf(0.1));
    const hot = fieldOf(LONG, [{ x: 150, y: 0, w: 1 }]);
    const faint = fieldOf(LONG, [{ x: 150, y: 0, w: 0.2 }]);
    expect(hot(150 + 40, -2)).toBeGreaterThan(0);
    expect(faint(150 + 40, -2)).toBe(0);
    expect(hot(150, -25)).toBeGreaterThan(0.2);
    expect(faint(150, -25)).toBe(0);
  });

  it('two busy climbs with a quiet gap between them blend into one band', () => {
    const f = fieldOf(LONG, [
      { x: 100, y: 0, w: 1 },
      { x: 140, y: 0, w: 1 },
    ]);
    expect(f(120, -4)).toBeGreaterThan(0.5);
  });

  it('prints on the floor side of a block only: nothing leaks through a thick block to behind it', () => {
    const thick: Pt[] = [
      [0, 0],
      [300, 0],
      [300, 60],
      [0, 60],
    ];
    const f = fieldOf(thick, front(40, 260, 1));
    expect(f(150, -5)).toBeGreaterThan(0.5);
    expect(f(150, 20)).toBe(0);
    expect(f(150, 64)).toBe(0);
    // a busy stretch up to the end of the wall carries round the corner onto its end face
    expect(fieldOf(thick, front(240, 300, 1))(304, 5)).toBeGreaterThan(0);
  });

  it('a thin panel warms both its faces, whichever side the climbs are pinned to', () => {
    const panel: Pt[] = [
      [0, 0],
      [300, 0],
      [300, 4],
      [0, 4],
    ];
    const { edges } = wallRuns(block(panel), front(100, 200, 1));
    // edge 0.2 runs back along the far face, from x 300 to 0
    expect(edgeHeatAt(edges.get('0.0')!, 0.5)).toBeGreaterThan(0.8);
    expect(edgeHeatAt(edges.get('0.2')!, 0.5)).toBeGreaterThan(0.8);
    expect(fieldOf(panel, front(100, 200, 1))(150, 12)).toBeGreaterThan(0.3);
  });

  it('follows the outline round a corner, and round the join of the ring', () => {
    // A square 100 a side: a climb at the corner (100, 0) warms both edges that meet there.
    const sq: Pt[] = [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ];
    const { edges } = wallRuns(block(sq), [{ x: 100, y: 0, w: 1 }]);
    expect(edgeHeatAt(edges.get('0.0')!, 0.9)).toBeGreaterThan(0.8);
    expect(edgeHeatAt(edges.get('0.1')!, 0.1)).toBeGreaterThan(0.8);
    expect(edgeHeatAt(edges.get('0.2')!, 0.5)).toBe(0);
    // A climb just past the ring's start warms the last edge's end through the join.
    const wrap = wallRuns(block(sq), [{ x: 5, y: 0, w: 1 }]).edges;
    expect(edgeHeatAt(wrap.get('0.3')!, 0.95)).toBeGreaterThan(0.7);
  });

  it('a rib has floor on both sides', () => {
    const rib = { polyline: [[0, 0], [100, 0]] as Pt[], parts: [{ kind: 'rib' as const, line: [[0, 0], [100, 0]] as Pt[] }] };
    const f = floorField(wallRuns(rib, [{ x: 50, y: 0, w: 1 }]).runs, 'band');
    expect(f(50, -10)).toBeGreaterThan(0.3);
    expect(Math.abs(f(50, -10) - f(50, 10))).toBeLessThan(1e-9);
  });

  it('a quiet wall beside a busy one stays cold along its length', () => {
    const quiet: Pt[] = [
      [0, -60],
      [300, -60],
      [300, -50],
      [0, -50],
    ];
    const { field } = gymHeat(
      [
        { id: 'busy', polyline: LONG },
        { id: 'quiet', polyline: quiet },
      ],
      [...front(100, 200, 1).map((s) => ({ ...s, wallId: 'busy' })), { x: 150, y: -50, w: 0, wallId: 'quiet' }],
      'band',
    );
    // On the far side of the quiet wall, along its length: no heat of its own.
    expect(field(150, -64)).toBe(0);
    expect(field(20, -46)).toBe(0);
  });

  it('wash: a fainter floor heat reaches past the band', () => {
    const { runs } = wallRuns(block(LONG), front(40, 260, 1));
    const r = runs.find((q) => q.a[0] >= 140 && q.a[1] === 0)!;
    expect(runHeat(r, [150, -75], 'band')).toBe(0);
    expect(runHeat(r, [150, -75], 'wash')).toBeGreaterThan(0);
    expect(runHeat(r, [150, -75], 'wash')).toBeLessThan(0.3);
  });
});

describe('faceHeat', () => {
  it('the hottest stretch climbs the whole face; a faint one only its foot, fading with height', () => {
    expect(faceHeat(1, 0)).toBe(1);
    expect(faceHeat(1, 0.9)).toBeGreaterThan(0);
    expect(faceHeat(0.3, 0.6)).toBe(0);
    expect(faceHeat(0.15, 0.3)).toBe(0);
    expect(faceHeat(0.6, 0.2)).toBeLessThan(faceHeat(0.6, 0));
  });
});
