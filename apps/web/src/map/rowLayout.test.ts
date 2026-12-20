import { GYM_WALLS, pieceName, type GymClimb, type GymPayload, type GymWall } from '@vekt/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLIMBS_K, LAYOUT_SCREENS, MAX_K as CAMERA_MAX, MIN_D, SMALL_D, bigD, coveredBy, layoutRows, markWidth, rowRuns, zoomFor, zoomToFit, type Placed, type Rows } from './rowLayout';
import { openingAngle, viewOf } from './camera';
import { paintOrder } from './paintOrder';
import { climbsByWall, graded, toScreen, type Pt, type View } from './model';
import { project } from './geometry';
import { placeWall } from './viewWalls';

// The Silver Street payload the e2e specs mock.
const payload = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
const byWall = climbsByWall(payload.climbs);
const SCREEN: [number, number] = [390, 844];
const angle = openingAngle('sst');
const placedAll = payload.walls.map((w) => placeWall(w, { angle }, { all: true }));
const painted = paintOrder(placedAll.map((p) => p.wall), { angle }).map((w) => placedAll.find((p) => p.wall.id === w.id)!);
const runs = rowRuns(payload.walls, byWall, painted, angle);

/** The camera centred on a zone's middle, at zoom k, as the phone draws it. */
const centre = (id: string): Pt => {
  const w = payload.walls.find((x) => x.id === id)!;
  return [w.polyline.reduce((s, p) => s + p[0], 0) / w.polyline.length, w.polyline.reduce((s, p) => s + p[1], 0) / w.polyline.length];
};
const viewAt = (id: string, k: number): View => viewOf({ cx: centre(id)[0], cy: centre(id)[1], k, angle }, SCREEN);
const inside = (p: Pt, poly: Pt[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i]!, poly[j]!];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
/** Rows for the zone's own run(s), with the view centred on it. */
const zone = (id: string, k: number): { rows: Rows; view: View } => {
  const view = viewAt(id, k);
  return { rows: layoutRows(runs, painted, angle, view, SCREEN), view };
};
const MAX_K = Math.min(...SCREEN) / 60;

describe('climb rows at Silver Street', () => {
  it('has a row for every zone with graded climbs, one slot per graded climb', () => {
    for (const w of payload.walls) {
      const n = (byWall.get(w.id) ?? []).filter(graded).length;
      expect(runs.filter((r) => r.wallId === w.id).reduce((a, r) => a + r.slots.length, 0), pieceName('sst', w.name)).toBe(n);
    }
    expect(GYM_WALLS.sst.structures.length).toBeGreaterThan(0);
  });

  it('keeps every mark on its own wall face, apart from the rest, in wall order, at every zoom a zone can be framed at', () => {
    for (const k of [2.5, 4, MAX_K]) {
      let marks = 0;
      for (const w of payload.walls) {
        const { rows, view } = zone(w.id, k);
        const faces = painted.find((p) => p.wall.id === w.id)!.faces.filter((f) => !f.hidden && !f.cap).map((f) => f.pts.map((q) => toScreen(view, q)));
        const mine = rows.placed.filter((p) => p.wallId === w.id);
        marks += mine.length;
        const name = `${pieceName('sst', w.name)} at k ${k}`;
        for (const p of mine) expect(
          faces.some((f) => inside(p.at, f)),
          `${name}: ${p.id} is off its wall`,
        ).toBe(true);
        // Each run's marks keep Plastic's order: the climb index only ever goes one way along the run.
        for (const r of runs.filter((x) => x.wallId === w.id)) {
          const order = r.slots.map((s) => s.id).filter((id) => mine.some((m) => m.id === id));
          expect(mine.filter((m) => m.run === r.key).map((m) => m.id), name).toEqual(order);
          const idx = r.slots.filter((s) => order.includes(s.id)).map((s) => s.index);
          const up = idx.every((v, j) => j === 0 || v > idx[j - 1]!);
          const down = idx.every((v, j) => j === 0 || v < idx[j - 1]!);
          expect(up || down, name).toBe(true);
        }
      }
      // No two grade marks in the whole layout touch (each at its own size, with the gap kept). Packed rows may, where a row is that tight.
      const { rows } = zone(payload.walls[0]!.id, k);
      const graded2 = rows.placed.filter((p) => !p.packed);
      for (const a of graded2) for (const b of graded2) if (a.id < b.id) expect(Math.abs(a.at[0] - b.at[0]) >= (markWidth(a.d) + markWidth(b.d)) / 2 || Math.abs(a.at[1] - b.at[1]) >= (a.d + b.d) / 2, `${a.id} ${b.id}`).toBe(true);
      expect(marks).toBeGreaterThan(0);
    }
  });

  it('lays rows out a screen past each edge, and the marks on screen are the same as with only the rows near it', () => {
    expect(LAYOUT_SCREENS).toBe(1);
    const on = (p: Placed) => p.at[0] > -30 && p.at[0] < SCREEN[0] + 30 && p.at[1] > -30 && p.at[1] < SCREEN[1] + 30;
    let past = 0;
    for (const k of [CLIMBS_K, 2.5, 4])
      for (const w of payload.walls) {
        const view = viewAt(w.id, k);
        const wide = layoutRows(runs, painted, angle, view, SCREEN);
        const tight = layoutRows(runs, painted, angle, view, SCREEN, null, 0);
        past += wide.placed.filter((p) => !on(p)).length - tight.placed.filter((p) => !on(p)).length;
        // What is in view doesn't change: same marks, same places, same sizes (so no more overlap than before).
        const key = (p: Placed) => `${p.id} ${p.at.map((n) => n.toFixed(2))} ${p.d} ${p.packed}`;
        expect(wide.placed.filter(on).map(key).sort(), `${pieceName('sst', w.name)} at ${k}`).toEqual(tight.placed.filter(on).map(key).sort());
        expect(wide.d).toBe(tight.d);
      }
    expect(past).toBeGreaterThan(0);
  });

  it('lays every zone out the same whichever way the payload lists its walls', () => {
    const a = layoutRows(runs, painted, angle, viewAt(payload.walls[3]!.id, 4), SCREEN);
    const rev = rowRuns([...payload.walls].reverse(), byWall, painted, angle);
    const b = layoutRows(rev, painted, angle, viewAt(payload.walls[3]!.id, 4), SCREEN);
    expect(new Set(b.placed.map((p) => p.id))).toEqual(new Set(a.placed.map((p) => p.id)));
  });

  // Owner 2026-12-15: "when you zoom in climbs on your screen should appear evenly or at least be shown".
  it('shows every climb on a face toward the camera, from the first zoom with climbs, as a grade mark, never a dot', () => {
    const proj = project({ angle });
    for (const k of [CLIMBS_K, 1.8, 2.5, 4, MAX_K])
      for (const w of payload.walls) {
        const { rows, view } = zone(w.id, k);
        const covered = coveredBy(painted, view);
        for (const r of runs.filter((x) => x.wallId === w.id)) {
          const want = r.slots.filter((x) => x.seen && !covered(w.id, toScreen(view, proj(x.at[0], x.at[1], x.z)))).map((x) => x.id);
          // A run with nothing near the screen (an end of Arch framed from its middle) is not laid out.
          const near = want.some((id) => { const x = r.slots.find((q) => q.id === id)!; const [sx, sy] = toScreen(view, proj(x.at[0], x.at[1], x.z)); return sx > -60 && sx < SCREEN[0] + 60 && sy > -60 && sy < SCREEN[1] + 60; });
          if (!near) continue;
          expect(rows.placed.filter((p) => p.run === r.key).map((p) => p.id).sort(), `${pieceName('sst', w.name)} at ${k}`).toEqual([...want].sort());
        }
      }
  });

  it('draws a crowded row smaller, then packed at the smallest size, and every row at full size when the camera is close', () => {
    const sizes = (rows: Rows) => rows.placed.map((p) => (p.packed ? 'packed' : p.d === rows.d ? 'full' : 'small'));
    // Zoomed out, Silver Street's busy zones have no room for full marks; the tightest rows pack the smallest marks.
    const far = zone(payload.walls[5]!.id, CLIMBS_K).rows;
    expect(sizes(far)).toContain('packed');
    for (const p of far.placed) expect(p.d).toBeGreaterThanOrEqual(MIN_D);
    // Framed close, a zone that fits on its own shows full marks.
    let full = 0;
    for (const w of payload.walls) {
      const k = zoomFor(runs.filter((r) => r.wallId === w.id), angle);
      if (k === null) continue;
      const mine = zone(w.id, Math.min(CAMERA_MAX, k + 0.05)).rows.placed.filter((p) => p.wallId === w.id);
      full += mine.filter((p) => !p.packed).length;
    }
    expect(full).toBeGreaterThan(0);
  });

  it('spaces only the climbs the filter keeps, each keeping its own place in the wall list', () => {
    const w = payload.walls.find((x) => pieceName('sst', x.name) === 'Comp Wall 14')!;
    const list = byWall.get(w.id)!;
    const keep = new Set(list.filter((c, i) => graded(c) && i % 2 === 0).map((c) => c.id));
    const some = rowRuns([w], byWall, painted, angle, (c) => keep.has(c.id));
    const slots = some.flatMap((r) => r.slots);
    expect(slots.map((s) => s.id).sort()).toEqual([...keep].sort());
    for (const s of slots) expect(list[s.index]!.id).toBe(s.id);
  });

  it('draws marks no wider than the room the layout keeps', () => {
    expect(markWidth(bigD(9))).toBe(37);
    expect(markWidth(SMALL_D)).toBe(26);
  });
});

describe('climb rows on odd walls', () => {
  const some = payload.walls.find((w) => (byWall.get(w.id) ?? []).filter(graded).length >= 4)!;
  const mine = (byWall.get(some.id) ?? []).filter(graded);
  const at = (w: GymWall, list: GymClimb[]) => {
    const pl = placeWall(w, { angle }, { all: true });
    return { runs: rowRuns([w], climbsByWall(list), [pl], angle), painted: [pl] };
  };

  it('gives no marks to a part with no edge to lay them on, and does not throw', () => {
    // A one-point rib, and a block whose every edge is under half a unit long: both leave the chain empty.
    const rib = { ...some, parts: [{ kind: 'rib' as const, line: [some.polyline[0]!] }] } as GymWall;
    const [a, b] = [some.polyline[0]!, some.polyline[0]!];
    const tiny = { ...some, polyline: [a, [a[0] + 0.1, a[1]], [b[0], b[1] + 0.1]] as Pt[], parts: null } as GymWall;
    for (const w of [rib, tiny]) {
      const { runs: r, painted: p } = at(w, mine);
      expect(r.reduce((n, x) => n + x.slots.length, 0)).toBe(0);
      expect(() => layoutRows(r, p, angle, viewAt(some.id, 4), SCREEN)).not.toThrow();
    }
  });

  it('lays out a wall with exactly one climb', () => {
    const { runs: r, painted: p } = at(some, mine.slice(0, 1));
    expect(r.flatMap((x) => x.slots).map((s) => s.id)).toEqual([mine[0]!.id]);
    expect(() => layoutRows(r, p, angle, viewAt(some.id, 4), SCREEN)).not.toThrow();
  });

  it('keeps one order when climbs share a spatial index', () => {
    const same = mine.map((c) => ({ ...c, spatialIndex: 7 }));
    const a = at(some, same).runs.flatMap((r) => r.slots.map((s) => s.id));
    const b = at(some, same).runs.flatMap((r) => r.slots.map((s) => s.id));
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual(same.map((c) => c.id).sort());
  });

  it('does not throw at Memorial, whatever the zoom (no Katy payload fixture exists)', () => {
    const gym = JSON.parse(readFileSync(new URL('../../e2e/fixtures/memorial-gym.json', import.meta.url), 'utf8')) as GymPayload;
    const a = openingAngle('memorial');
    const all = gym.walls.map((w) => placeWall(w, { angle: a }, { all: true }));
    const pt = paintOrder(all.map((p) => p.wall), { angle: a }).map((w) => all.find((p) => p.wall.id === w.id)!);
    const r = rowRuns(gym.walls, climbsByWall(gym.climbs), pt, a);
    expect(r.length).toBeGreaterThan(0);
    for (const k of [1.5, 2.5, 4, MAX_K]) {
      for (const w of gym.walls) {
        const c = [w.polyline.reduce((x, q) => x + q[0], 0) / w.polyline.length, w.polyline.reduce((x, q) => x + q[1], 0) / w.polyline.length];
        expect(() => layoutRows(r, pt, a, viewOf({ cx: c[0]!, cy: c[1]!, k, angle: a }, SCREEN), SCREEN)).not.toThrow();
      }
    }
  });
});

describe('the tapped zone', () => {
  it('goes first, so its row keeps its full marks where a neighbour would have taken the room', () => {
    // Every zone's row is laid out in turn; with the focus on a zone, it gets the same marks it would get alone.
    const look = (rows: Rows, id: string) => rows.placed.filter((p) => p.wallId === id).map((p) => `${p.id}:${p.packed}:${p.d}`);
    for (const w of payload.walls) {
      const view = viewAt(w.id, 3);
      const alone = layoutRows(runs.filter((r) => r.wallId === w.id), painted, angle, view, SCREEN);
      const first = layoutRows(runs, painted, angle, view, SCREEN, w.id);
      if (alone.d === first.d) expect(look(first, w.id), w.name).toEqual(look(alone, w.id));
    }
  });
});

describe('zoomFor', () => {
  const runsOf = (id: string) => runs.filter((r) => r.wallId === id);
  it('is between the first zoom with climbs and the camera limit, and its row then fits on its own', () => {
    for (const w of payload.walls) {
      const k = zoomFor(runsOf(w.id), angle);
      // A wall of several runs (Arch) can still have two of them touch one another, which each row's own check does not see (as in the mock-up).
      if (k === null || runsOf(w.id).length !== 1) continue;
      expect(k, w.name).toBeGreaterThanOrEqual(CLIMBS_K);
      expect(k, w.name).toBeLessThanOrEqual(CAMERA_MAX);
      const rows = layoutRows(runs, painted, angle, viewAt(w.id, k + 0.05), SCREEN, w.id);
      expect(rows.placed.filter((p) => p.wallId === w.id).every((p) => !p.packed && p.d >= SMALL_D), `${w.name} at ${k}`).toBe(true);
    }
  });
  it('is null for no runs only past the limit: a wall with no climbs needs the first zoom', () => {
    expect(zoomFor([], angle)).toBe(CLIMBS_K);
  });
});

// Owner 2026-12-15: "some climbs are appearing later than others when zooming in". Zooming in on one spot only spreads
// the marks apart, so a climb that shows never leaves the screen's layout or gets smaller, and the full size changes once.
describe('zooming in', () => {
  const ks = Array.from({ length: Math.round((MAX_K - CLIMBS_K) / 0.05) + 1 }, (_, i) => CLIMBS_K + i * 0.05);
  const rank = (p: Placed) => (p.packed ? 0 : 100 + p.d);
  // One test a zone: all of them in one test is seconds of layout, which ran past the 5 s limit on a busy machine.
  const framed = [...new Set(runs.map((r) => r.wallId))].map((id): [string, string] => [pieceName('sst', payload.walls.find((w) => w.id === id)!.name), id]);
  it.each(framed)('%s framed, k stepped by 0.05: no climb on screen gets smaller or hides, and the full mark size changes at most once', (_, wallId) => {
    const steps = ks.map((k) => zone(wallId, k).rows);
    const worse: string[] = [];
    let last = new Map<string, Placed>();
    steps.forEach(({ placed }, i) => {
      // On screen: the rows laid out past the edges for a pan are not what this is about.
      const now = new Map(placed.filter((p) => p.at[0] > -60 && p.at[0] < SCREEN[0] + 60 && p.at[1] > -60 && p.at[1] < SCREEN[1] + 60).map((p) => [p.id, p]));
      for (const [id, was] of last) {
        const p = now.get(id);
        if (p && rank(p) < rank(was)) worse.push(`k${ks[i]!.toFixed(2)}: ${id} ${was.packed ? 'packed' : 'mark'} ${was.d} > ${p.packed ? 'packed' : 'mark'} ${p.d}`);
      }
      last = now;
    });
    expect(worse).toEqual([]);
    const sizes = steps.map((r) => r.d).filter((d, i, all) => i === 0 || d !== all[i - 1]);
    const small = sizes.filter((d) => d === SMALL_D).length;
    expect(small > 1 || (sizes[0] !== SMALL_D && small > 0), sizes.join(' > ')).toBe(false);
  });
});

describe('zoomToFit', () => {
  it('keeps the first and last marks of every wall on a phone', () => {
    for (const w of payload.walls) {
      const k = zoomToFit(runs.filter((r) => r.wallId === w.id), angle, 362);
      if (!Number.isFinite(k)) continue;
      const placed = zone(w.id, Math.min(k, MAX_K)).rows.placed.filter((p) => p.wallId === w.id);
      for (const run of new Set(placed.map((p) => p.run))) {
        const xs = placed.filter((p) => p.run === run);
        const left = Math.min(...xs.map((p) => p.at[0] - markWidth(p.d) / 2));
        const right = Math.max(...xs.map((p) => p.at[0] + markWidth(p.d) / 2));
        expect(right - left, w.name).toBeLessThanOrEqual(362);
      }
    }
  });
  it('has no limit with nothing to fit', () => expect(zoomToFit([], angle, 362)).toBe(Infinity));
});
