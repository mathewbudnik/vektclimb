import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { spotsOf } from './mapLayers';
import type { Pt } from './model';
import { climbingSides, falloff, gymHeat, inPoly, reachOf, segDist, spreadOf } from './wallHeat';

const gymOf = (slug: string) => JSON.parse(readFileSync(new URL(`../../e2e/fixtures/${slug}-gym.json`, import.meta.url), 'utf8')) as GymPayload;
const SST = gymOf('sst');
const MEMORIAL = gymOf('memorial');
const wallId = (gym: GymPayload, name: string) => gym.walls.find((w) => w.name === name)!.id;
/** The gym's heat with every climb at `w`, or only the climbs of the walls named. */
const heatOf = (gym: GymPayload, only?: string[]) => {
  const ids = only?.map((n) => wallId(gym, n));
  return gymHeat(
    gym.walls,
    spotsOf(gym).map((s) => ({ ...s, w: !ids || ids.includes(s.wallId) ? 1 : 0 })),
  ).field;
};

// A thin panel along the x axis, 4 deep (Silver Street's walls are panels 3 to 8 deep): one long side at y 0, the other at
// y 4, joined by two end caps. Its floor zone, when it has one, lies in front of the y 0 side.
const PANEL: Pt[] = [
  [0, 0],
  [300, 0],
  [300, 4],
  [0, 4],
  [0, 0],
];
const FRONT_ZONE: Pt[] = [
  [0, -30],
  [300, -30],
  [300, 0],
  [0, 0],
];
/** Climbs every 20 units from x0 to x1, at y, all with heat w. */
const climbs = (x0: number, x1: number, w: number, y = 0, wallId = 'p') =>
  Array.from({ length: Math.floor((x1 - x0) / 20) + 1 }, (_, i) => ({ x: x0 + i * 20, y, w, wallId }));
const panel = (zone: Pt[] | null, spots: ReturnType<typeof climbs>) => gymHeat([{ id: 'p', polyline: PANEL, zone }], spots).field;
/** How far the printed heat (a dot shows from 0.04) runs from a point, stepping by 1 until it is gone. */
const extent = (f: (x: number, y: number) => number, x: number, y: number, d: [number, number]) => {
  let n = 0;
  while (f(x + d[0] * (n + 1), y + d[1] * (n + 1)) >= 0.04 && n < 400) n++;
  return n;
};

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

describe('the band reaches further where the wall is busier (owner pick C2, 2026-12-18)', () => {
  it('reaches a third of a wall height off a quiet stretch and 90 units off the busiest', () => {
    expect(reachOf(0)).toBe(14);
    expect(reachOf(1)).toBe(90);
    expect(falloff(0, 30)).toBe(1);
    expect(falloff(30, 30)).toBe(0);
  });

  it('a busy stretch prints far further out from the wall than a quiet one', () => {
    const busy = extent(panel(FRONT_ZONE, climbs(40, 260, 1)), 150, -1, [0, -1]);
    const quiet = extent(panel(FRONT_ZONE, climbs(40, 260, 0.15)), 150, -1, [0, -1]);
    expect(busy).toBeGreaterThan(70);
    expect(quiet).toBeLessThan(20);
  });

  it('spreads along the wall with the climbs, so two busy climbs with a quiet gap between them run into one band', () => {
    expect(spreadOf(1)).toBeGreaterThan(2 * spreadOf(0.1));
    const f = panel(FRONT_ZONE, [
      { x: 100, y: 0, w: 1, wallId: 'p' },
      { x: 140, y: 0, w: 1, wallId: 'p' },
    ]);
    expect(f(120, -4)).toBeGreaterThan(0.5);
  });
});

describe('the climbing side of a panel', () => {
  it('is the side its floor zone lies in front of, whichever face its climbs are pinned to', () => {
    // Climbs pinned to the back face: their heat still prints in front of the zone's side, and none behind.
    const f = panel(FRONT_ZONE, climbs(100, 200, 1, 4));
    expect(f(150, -6)).toBeGreaterThan(0.5);
    expect(f(150, 10)).toBe(0);
    expect(f(150, 40)).toBe(0);
  });

  it('with no zone, is the side its climbs are pinned to', () => {
    const front = panel(null, climbs(100, 200, 1, 0));
    expect(front(150, -6)).toBeGreaterThan(0.5);
    expect(front(150, 10)).toBe(0);
    const back = panel(null, climbs(100, 200, 1, 4));
    expect(back(150, 10)).toBeGreaterThan(0.5);
    expect(back(150, -6)).toBe(0);
  });

  it('with no zone and the pins tied, is the side facing the middle of the gym', () => {
    // One climb on each face; the middle of the gym is below the panel (+y).
    const pins: Pt[] = [
      [150, 0],
      [150, 4],
    ];
    const { climbs: faces, backs } = climbingSides({ id: 'p', polyline: PANEL }, pins, [150, 105]);
    expect(faces).toHaveLength(1);
    expect(faces[0]!.edges.every((e) => e.n[1] > 0)).toBe(true);
    expect(backs[0]!.edges.every((e) => e.n[1] < 0)).toBe(true);
  });

  it('a whole side climbs, round its bends, not just the stretch the zone reaches', () => {
    // A panel bent in the middle, its zone only under the first half.
    const bent: Pt[] = [
      [0, 0],
      [100, 0],
      [180, 40],
      [178, 44],
      [99, 4],
      [0, 4],
      [0, 0],
    ];
    const zone: Pt[] = [
      [0, -30],
      [80, -30],
      [80, 0],
      [0, 0],
    ];
    const f = gymHeat([{ id: 'p', polyline: bent, zone }], climbs(20, 180, 1, 0)).field;
    // In front of the far half, out from its face (its normal points up and right).
    expect(f(140 + 4.5, 20 - 9)).toBeGreaterThan(0.3);
    expect(f(140 - 4.5, 20 + 13)).toBe(0);
  });
});

describe('nothing behind a wall', () => {
  it('does not curl round a free end of a wall onto its back', () => {
    const f = panel(FRONT_ZONE, climbs(240, 300, 1));
    // Past the end the band rounds off: full straight out from the face, less the further round, nothing along the line of
    // the wall, and none beside the back or behind it.
    expect(f(300.5, -30)).toBeCloseTo(f(299.5, -30), 2);
    expect(f(320, -30)).toBeGreaterThan(f(330, -10));
    expect(f(330, -0.6)).toBeLessThan(0.02);
    for (const [x, y] of [
      [330, 1],
      [306, 8],
      [290, 8],
      [310, 30],
    ] as Pt[])
      expect(f(x, y), `${x},${y}`).toBe(0);
  });

  it('turns the corner between two walls set end to end, with no gap at the join', () => {
    // q carries on from p's end, turning away from the floor: the corner's floor is in front of neither face's own stretch.
    const q: Pt[] = [
      [300, 0],
      [400, 60],
      [397.9, 63.4],
      [297.9, 3.4],
      [300, 0],
    ];
    const zoneQ: Pt[] = [
      [300, 0],
      [400, 60],
      [420, 30],
      [320, -30],
    ];
    const walls = [
      { id: 'p', polyline: PANEL, zone: FRONT_ZONE },
      { id: 'q', polyline: q, zone: zoneQ },
    ];
    const onQ = [310, 330, 350, 370, 390].map((x) => ({ x, y: 0.6 * (x - 300), w: 1, wallId: 'q' }));
    const f = gymHeat(walls, [...climbs(200, 300, 1), ...onQ]).field;
    expect(f(310, -40)).toBeGreaterThan(0.3);
  });

  it("a busy band that reaches the back of another panel stops there instead of printing behind it", () => {
    // Panel q 40 units in front of p, facing away from it (its zone on its far side, its back toward p).
    const q: Pt[] = [
      [100, -44],
      [200, -44],
      [200, -40],
      [100, -40],
      [100, -44],
    ];
    const zoneQ: Pt[] = [
      [100, -80],
      [200, -80],
      [200, -44],
      [100, -44],
    ];
    const f = gymHeat(
      [
        { id: 'p', polyline: PANEL, zone: FRONT_ZONE },
        { id: 'q', polyline: q, zone: zoneQ },
      ],
      [...climbs(40, 260, 1), { x: 150, y: -44, w: 0, wallId: 'q' }],
    ).field;
    expect(f(150, -10)).toBeGreaterThan(0.5);
    // Right behind q's back, nearer to it than to p's face.
    expect(f(150, -36)).toBe(0);
    // And on q's own floor, past it, p's heat does not carry on.
    expect(f(150, -50)).toBe(0);
  });
});

describe('Silver Street (e2e fixture)', () => {
  it('no heat in the gap between Hummingbird 7 and 12, with every climb in the gym at full heat', () => {
    const f = heatOf(SST);
    for (const p of [
      [698, 408],
      [650, 385],
      [690, 400],
      [720, 410],
      [560, 352],
    ] as Pt[])
      expect(f(...p), `${p}`).toBe(0);
  });

  // Open floor where a guard once cut a hard-edged gap into the heat: beside Pearl and Zone 1 where two walls meet end to
  // end, north of Zone 18's end, beside the Arch past Zone 3's end, and the thin seam off Zone 9's sharp tip (a corner that
  // turns more than a right angle).
  it('no gaps cut into the open floor, with every climb in the gym at full heat', () => {
    const f = heatOf(SST);
    for (const p of [
      [683.3, 183],
      [690, 160],
      [137.9, 280.7],
      [794.7, 123.9],
      [515.8, 180],
      [506.2, 209],
    ] as Pt[])
      expect(f(...p), `${p}`).toBeGreaterThan(0.1);
  });

  // Hand-picked from the plan (walls, zones and pins drawn): 6 units out in front of each wall's climbing face, and the same
  // behind it. Each wall's own climbs only, at full heat.
  it.each([
    ['Zone 7', [701, 371], [698, 388]], // Hummingbird 7: no zone, its pins on the north face; behind is the gap to 12
    ['Zone 12', [654.7, 408.7], [663.3, 395.2]], // Hummingbird 12: zone to the south-west; behind is the gap to 7
    ['Zone 13', [613.7, 497.6], [611.5, 512.8]], // Comp Wall 13: no zone, its pins on the north face; behind is outside
    ['Zone 21', [221.6, 182.6], [210, 194.6]], // Geo 21: zone to the north-east; behind is inside Geo
    ['Zone 22', [161, 225], [174, 214.3]], // Geo 22: zone to the west; behind is inside Geo
    ['Portside', [598.9, 155.2], [670, 150]], // Pearl: the zone's west and north-west faces; nothing off its east side
    ['Starboard', [599.5, 201.6], [662, 200]],
  ] as [string, Pt, Pt][])('%s climbs on the side its zone or pins say, and nothing prints on the other', (name, front, back) => {
    const f = heatOf(SST, [name]);
    expect(f(...front)).toBeGreaterThan(0.5);
    expect(f(...back)).toBe(0);
  });

  it('the Arch prints a round patch inside its floor zone, and nothing past it', () => {
    const arch = SST.walls.find((w) => w.name === 'Arch')!;
    const f = heatOf(SST, ['Arch']);
    // Every climb of the Arch warms the floor under it, except where it is pinned right at the edge of the zone.
    const toZoneEdge = (x: number, y: number) => Math.min(...arch.zone!.map((a, i) => segDist([x, y], a, arch.zone![(i + 1) % arch.zone!.length]!).d));
    const inside = spotsOf(SST).filter((s) => s.wallId === arch.id && inPoly([s.x, s.y], arch.zone!) && toZoneEdge(s.x, s.y) >= 8);
    expect(inside.length).toBeGreaterThan(5);
    for (const s of inside) expect(f(s.x, s.y)).toBeGreaterThan(0.3);
    const xs = SST.walls.flatMap((w) => w.polyline.map((p) => p[0]));
    const ys = SST.walls.flatMap((w) => w.polyline.map((p) => p[1]));
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 4)
      for (let y = Math.min(...ys); y < Math.max(...ys); y += 4) if (!inPoly([x, y], arch.zone!)) expect(f(x, y)).toBe(0);
  });
});

/**
 * The floor no one can stand on: cells closed in by walls (inside Hummingbird, inside Geo, inside the Arch's U), found by
 * filling the floor from the edge of the plan with the wall outlines as barriers. Independent of which side the heat
 * takes a wall to climb on. The Arch's ribs are left out (people stand under them).
 */
function closedIn(gym: GymPayload, cell = 2): Pt[] {
  const xs = gym.walls.flatMap((w) => w.polyline.map((p) => p[0]));
  const ys = gym.walls.flatMap((w) => w.polyline.map((p) => p[1]));
  const [x0, y0] = [Math.min(...xs) - 10, Math.min(...ys) - 10];
  const nx = Math.ceil((Math.max(...xs) + 10 - x0) / cell);
  const ny = Math.ceil((Math.max(...ys) + 10 - y0) / cell);
  const wall = new Uint8Array(nx * ny);
  const at = (i: number, j: number) => [x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell] as Pt;
  const blocks = gym.walls.flatMap((w) => (w.parts ?? [{ kind: 'block' as const, poly: w.polyline }]).flatMap((p) => (p.kind === 'block' ? [p.poly] : [])));
  for (const poly of blocks) {
    const bx = poly.map((p) => p[0]);
    const by = poly.map((p) => p[1]);
    for (let i = Math.max(0, Math.floor((Math.min(...bx) - 2 - x0) / cell)); i <= Math.min(nx - 1, Math.ceil((Math.max(...bx) + 2 - x0) / cell)); i++)
      for (let j = Math.max(0, Math.floor((Math.min(...by) - 2 - y0) / cell)); j <= Math.min(ny - 1, Math.ceil((Math.max(...by) + 2 - y0) / cell)); j++) {
        const p = at(i, j);
        // A cell touching an outline is wall too, so the small seams where walls meet end to end stay closed.
        if (inPoly(p, poly) || poly.some((a, k) => k > 0 && segDist(p, poly[k - 1]!, a).d < cell)) wall[j * nx + i] = 1;
      }
  }
  const seen = new Uint8Array(nx * ny);
  const queue: number[] = [];
  for (let i = 0; i < nx; i++) queue.push(i, (ny - 1) * nx + i);
  for (let j = 0; j < ny; j++) queue.push(j * nx, j * nx + nx - 1);
  while (queue.length) {
    const k = queue.pop()!;
    if (seen[k] || wall[k]) continue;
    seen[k] = 1;
    const i = k % nx;
    if (i > 0) queue.push(k - 1);
    if (i < nx - 1) queue.push(k + 1);
    if (k >= nx) queue.push(k - nx);
    if (k < nx * (ny - 1)) queue.push(k + nx);
  }
  const out: Pt[] = [];
  for (let k = 0; k < nx * ny; k++) if (!seen[k] && !wall[k]) out.push(at(k % nx, Math.floor(k / nx)));
  return out;
}

describe.each([
  ['Silver Street', SST],
  ['Memorial', MEMORIAL],
])('%s: no heat on floor closed in behind the walls', (_, gym) => {
  it('with every climb in the gym at full heat', () => {
    const shut = closedIn(gym);
    expect(shut.length).toBeGreaterThan(100);
    const f = heatOf(gym);
    const lit = shut.filter((p) => f(...p) > 0);
    expect(lit).toEqual([]);
  });

  it('nor just behind the back of any panel', () => {
    const f = heatOf(gym);
    const xs = gym.walls.flatMap((w) => w.polyline.map((p) => p[0]));
    const ys = gym.walls.flatMap((w) => w.polyline.map((p) => p[1]));
    const middle: Pt = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const spots = spotsOf(gym);
    let checked = 0;
    for (const w of gym.walls) {
      if ((w.parts ?? []).some((p) => p.kind === 'rib')) continue;
      const pins = spots.filter((s) => s.wallId === w.id).map((s): Pt => [s.x, s.y]);
      for (const back of climbingSides(w, pins, middle).backs)
        for (const e of back.edges) {
          if (Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) < 8) continue;
          const p: Pt = [(e.a[0] + e.b[0]) / 2 + 3 * e.n[0], (e.a[1] + e.b[1]) / 2 + 3 * e.n[1]];
          expect(f(...p), `${w.name} at ${p}`).toBe(0);
          checked++;
        }
    }
    expect(checked).toBeGreaterThan(30);
  });
});
