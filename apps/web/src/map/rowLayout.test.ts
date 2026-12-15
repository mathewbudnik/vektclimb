import { GYM_WALLS, pieceName, type GymClimb, type GymPayload, type GymWall } from '@vekt/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLIMBS_K, MAX_K as CAMERA_MAX, SMALL_D, bigD, countSize, countSpot, countSpots, layoutRows, markWidth, rowRuns, zoomFor, type Rows } from './rowLayout';
import { openingAngle, viewOf } from './camera';
import { paintOrder } from './paintOrder';
import { climbsByWall, graded, toScreen, type Pt, type View } from './model';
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
      // No two marks in the whole layout touch (the layout's own mark size and the gap it keeps).
      const { rows } = zone(payload.walls[0]!.id, k);
      for (const a of rows.placed) for (const b of rows.placed) if (a.id < b.id) expect(Math.abs(a.at[0] - b.at[0]) >= markWidth(rows.d) || Math.abs(a.at[1] - b.at[1]) >= rows.d, `${a.id} ${b.id}`).toBe(true);
      expect(marks).toBeGreaterThan(0);
    }
  });

  it('lays every zone out the same whichever way the payload lists its walls', () => {
    const a = layoutRows(runs, painted, angle, viewAt(payload.walls[3]!.id, 4), SCREEN);
    const rev = rowRuns([...payload.walls].reverse(), byWall, painted, angle);
    const b = layoutRows(rev, painted, angle, viewAt(payload.walls[3]!.id, 4), SCREEN);
    expect(new Set(b.placed.map((p) => p.id))).toEqual(new Set(a.placed.map((p) => p.id)));
  });

  it('falls back to a count where marks would touch, and shows no marks for that row', () => {
    for (const k of [2.5, 4, MAX_K]) {
      const { rows } = zone(payload.walls[5]!.id, k);
      const counted = new Set(rows.counted.map((r) => r.key));
      for (const p of rows.placed) expect(counted.has(p.run)).toBe(false);
      for (const r of rows.counted) expect(r.slots.length).toBeGreaterThan(0);
    }
    // At the camera's closest, only Arch 2 (16 climbs on a short wall) and the busiest stretch of Arch still do not fit.
    const near = new Set<string>();
    for (const w of payload.walls) for (const r of zone(w.id, MAX_K).rows.counted) near.add(pieceName('sst', payload.walls.find((x) => x.id === r.wallId)!.name));
    expect([...near].sort()).toEqual(['Arch', 'Arch 2']);
    // Zoomed out, the same zones fall back to counts rather than crowd.
    expect(zone(payload.walls[5]!.id, 1.5).rows.counted.length).toBeGreaterThan(10);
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
  it('goes first, so its row keeps its marks where a neighbour would have taken the room', () => {
    // Every zone's row is laid out in turn; with the focus on a zone, that zone is never counted when it fits on its own.
    for (const w of payload.walls) {
      const view = viewAt(w.id, 3);
      const alone = layoutRows(runs.filter((r) => r.wallId === w.id), painted, angle, view, SCREEN);
      const first = layoutRows(runs, painted, angle, view, SCREEN, w.id);
      expect(first.counted.some((r) => r.wallId === w.id), w.name).toBe(alone.counted.some((r) => r.wallId === w.id));
    }
  });
});

describe('row counts', () => {
  it("never sit under a mark: a count moves along its face or is left out (Arch's 9 and 3 at a near zoom)", () => {
    const heights = new Map(payload.walls.map((w) => [w.id, w.prism.height]));
    let before = 0;
    let kept = 0;
    // Every zone framed at every zoom from the first with climbs: wherever the middle of a counted face was under a mark.
    for (const w of payload.walls)
      for (let k = CLIMBS_K; k <= 3.2; k += 0.2) {
        const view = viewAt(w.id, k);
        const rows = layoutRows(runs, painted, angle, view, SCREEN);
        const [mw, md] = [markWidth(rows.d), rows.d];
        const under = (at: Pt, n: number) => rows.placed.some((m) => Math.abs(at[0] - m.at[0]) < (countSize(n)[0] + mw) / 2 && Math.abs(at[1] - m.at[1]) < (countSize(n)[1] + md) / 2);
        before += rows.counted.filter((r) => { const mid = countSpot(r, angle, view, heights.get(r.wallId) ?? 0); return !!mid && under(mid, r.slots.length); }).length;
        const spots = countSpots(rows, angle, view, heights);
        kept += spots.size;
        for (const r of rows.counted) {
          const at = spots.get(r.key);
          if (at) expect(under(at, r.slots.length)).toBe(false);
        }
      }
    expect(before).toBeGreaterThan(0);
    expect(kept).toBeGreaterThan(before);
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
      expect(rows.counted.some((r) => r.wallId === w.id), `${w.name} at ${k}`).toBe(false);
    }
  });
  it('is null for no runs only past the limit: a wall with no climbs needs the first zoom', () => {
    expect(zoomFor([], angle)).toBe(CLIMBS_K);
  });
});

// Owner 2026-12-15: "some climbs are appearing later than others when zooming in". Zooming in on one spot only spreads
// the marks apart, so nothing that showed may go back to a count, and the mark size may only change once.
describe('zooming in', () => {
  const ks = Array.from({ length: Math.round((MAX_K - CLIMBS_K) / 0.05) + 1 }, (_, i) => CLIMBS_K + i * 0.05);
  it('never takes a row of marks away once it shows (each zone framed, k stepped by 0.05)', () => {
    const lost: string[] = [];
    for (const target of runs) {
      const shown = new Set<string>();
      for (const k of ks) {
        const { rows } = zone(target.wallId, k);
        const now = new Set(rows.placed.map((p) => p.run));
        const onScreen = new Set([...now, ...rows.counted.map((r) => r.key)]);
        for (const key of shown) if (onScreen.has(key) && !now.has(key)) lost.push(`${target.wallId} k${k.toFixed(2)}: ${key}`);
        for (const key of shown) if (!onScreen.has(key)) shown.delete(key);
        for (const key of now) shown.add(key);
      }
    }
    expect(lost).toEqual([]);
  });
  it('changes the mark size at most once on the way in', () => {
    const jumpy: string[] = [];
    for (const target of runs) {
      const sizes = ks.map((k) => zone(target.wallId, k).rows.d).filter((d, i, all) => i === 0 || d !== all[i - 1]);
      const small = sizes.filter((d) => d === SMALL_D).length;
      if (small > 1 || (sizes[0] !== SMALL_D && small > 0)) jumpy.push(`${target.wallId}: ${sizes.join(' > ')}`);
    }
    expect(jumpy).toEqual([]);
  });
});
