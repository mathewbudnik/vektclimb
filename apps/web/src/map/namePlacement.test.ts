import { plasticName, structureOf, type GymPayload } from '@vekt/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openingAngle, viewOf } from './camera';
import { clipLines } from './countPlacement';
import { shownGym, type Box, type Pt, type View } from './model';
import { LABEL_H, labelWidth, placeNames, screenFaces, type NameLabel } from './namePlacement';
import { paintOrder } from './paintOrder';
import { placeWall } from './viewWalls';

// The Silver Street payload the e2e specs mock.
// As the app shows it ("Hummingbird 12", not Plastic's "Zone 12"): the names' widths are the real ones.
const payload = shownGym('sst', JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload);
const angle = openingAngle('sst');
const placedAll = payload.walls.map((w) => placeWall(w, { angle }, { all: true }));
const painted = paintOrder(placedAll.map((p) => p.wall), { angle }).map((w) => placedAll.find((p) => p.wall.id === w.id)!);
const PHONE: [number, number] = [390, 844];
const DESK: [number, number] = [1280, 800];
/** Beside its wall: OUT px off its top, up to 7 more where that spot is taken, a little more off a rounded corner (Pearl).
 *  The bounding-box placement this replaces put names 50-100 px away. */
const NEAR = 24;

const centre = (ids: string[]): Pt => {
  const pts = payload.walls.filter((w) => ids.includes(w.id)).flatMap((w) => w.polyline);
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
};
const viewAt = (c: Pt, k: number, size: [number, number]): View => viewOf({ cx: c[0], cy: c[1], k, angle }, size);
/** A wall as drawn on screen (its top and its side faces), as closed outlines. */
const screenEdges = (id: string, view: View): Pt[][] => {
  const { caps, sides } = screenFaces(painted, view);
  return [...caps, ...sides].filter((c) => c.id === id).map((c) => [...c.pts, c.pts[0]!]);
};
/** How far a box is from some polylines, px (0 if one crosses it): sampled every px along each segment. */
const boxDist = (b: Box, lines: Pt[][]): number => {
  let best = Infinity;
  for (const l of lines)
    for (let i = 1; i < l.length; i++) {
      const [a, c] = [l[i - 1]!, l[i]!];
      const n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1])));
      for (let s = 0; s <= n; s++) {
        const p: Pt = [a[0] + ((c[0] - a[0]) * s) / n, a[1] + ((c[1] - a[1]) * s) / n];
        best = Math.min(best, Math.hypot(Math.max(b[0] - p[0], 0, p[0] - b[2]), Math.max(b[1] - p[1], 0, p[1] - b[3])));
      }
    }
  return best;
};
const boxOf = (l: NameLabel): Box => {
  const [hw, hh] = [labelWidth(l.name) / 2, LABEL_H / 2];
  return [l.at[0] - hw, l.at[1] - hh, l.at[0] + hw, l.at[1] + hh];
};
const structure = (id: string) => structureOf('sst', plasticName(payload.walls.find((w) => w.id === id)!.name)).name;

describe('wall names at Silver Street', () => {
  it("close in, each zone's name sits just beside its own wall, nearer it than any other wall", () => {
    let checked = 0;
    for (const size of [PHONE, DESK])
      for (const w of payload.walls)
        for (const k of [1.6, 2.5, 4]) {
          const view = viewAt(centre([w.id]), k, size);
          for (const l of placeNames({ payload, painted, view, angle, size, pieces: true })) {
            const b = boxOf(l);
            const own = boxDist(b, screenEdges(l.wallId!, view));
            const name = `${l.name} at k ${k}, ${size[0]} px`;
            expect(own, name).toBeLessThanOrEqual(NEAR);
            for (const o of payload.walls) if (o.id !== l.wallId) expect(boxDist(b, screenEdges(o.id, view)), `${name} vs ${o.name}`).toBeGreaterThan(own);
            checked++;
          }
        }
    expect(checked).toBeGreaterThan(100);
  });

  it('names the two zones the owner saw floating in empty floor beside their own walls (Hummingbird 7 and 12)', () => {
    for (const zone of ['Hummingbird 7', 'Hummingbird 12']) {
      const w = payload.walls.find((x) => x.name === zone)!;
      const view = viewAt(centre([w.id]), 2.5, PHONE);
      const l = placeNames({ payload, painted, view, angle, size: PHONE, pieces: true }).find((x) => x.wallId === w.id);
      expect(l, w.name).toBeDefined();
      expect(boxDist(boxOf(l!), screenEdges(w.id, view)), w.name).toBeLessThanOrEqual(NEAR);
    }
  });

  it("at the gym view, each structure's name sits beside one of its own walls, nearer them than any other structure's", () => {
    for (const size of [PHONE, DESK]) {
      const view = viewAt(centre(payload.walls.map((w) => w.id)), size[0] < 500 ? 0.45 : 0.9, size);
      const labels = placeNames({ payload, painted, view, angle, size, pieces: false });
      expect(labels.length, `${size[0]} px`).toBeGreaterThanOrEqual(4);
      for (const l of labels) {
        const b = boxOf(l);
        const mine = payload.walls.filter((w) => structure(w.id) === l.name);
        const own = Math.min(...mine.map((w) => boxDist(b, screenEdges(w.id, view))));
        expect(own, l.name).toBeLessThanOrEqual(NEAR);
        for (const o of payload.walls) if (structure(o.id) !== l.name) expect(boxDist(b, screenEdges(o.id, view)), `${l.name} vs ${o.name}`).toBeGreaterThan(own);
      }
    }
  });

  it('names the tapped zone close in, beside its own top, even where its neighbours crowd every other spot', () => {
    let named = 0;
    let bare = 0;
    for (const w of payload.walls)
      for (const k of [3, 5]) {
        const view = viewAt(centre([w.id]), k, PHONE);
        const hit = (first: string | null) => placeNames({ payload, painted, view, angle, size: PHONE, pieces: true, first }).find((l) => l.wallId === w.id);
        if (!hit(null)) bare++;
        const l = hit(w.id);
        if (!l) continue;
        named++;
        expect(boxDist(boxOf(l), screenEdges(w.id, view)), `${w.name} at k ${k}`).toBeLessThanOrEqual(NEAR);
      }
    // Every zone and zoom: the tapped zone is named (without the tap, some of these had no spot).
    expect(bare).toBeGreaterThan(0);
    expect(named).toBe(payload.walls.length * 2);
  });

  it('never puts two names on top of each other, or under the top bar or the dock', () => {
    for (const size of [PHONE, DESK])
      for (const w of payload.walls) {
        const view = viewAt(centre([w.id]), 2.5, size);
        const boxes = placeNames({ payload, painted, view, angle, size, pieces: true }).map(boxOf);
        for (const [i, a] of boxes.entries()) {
          expect(a[1]).toBeGreaterThanOrEqual(88);
          expect(a[3]).toBeLessThanOrEqual(size[1] - 96);
          for (const c of boxes.slice(i + 1)) expect(a[2] <= c[0] || c[2] <= a[0] || a[3] <= c[1] || c[3] <= a[1]).toBe(true);
        }
      }
  });
});

describe('clipping a wall edge to the screen', () => {
  it('keeps only the part inside, split where the line leaves and comes back', () => {
    const r: Box = [0, 0, 100, 100];
    expect(clipLines([[[-50, 50], [50, 50]]], r)).toEqual([[[0, 50], [50, 50]]]);
    expect(clipLines([[[10, 10], [90, 10], [150, 10], [150, 90], [90, 90]]], r)).toEqual([[[10, 10], [90, 10], [100, 10]], [[100, 90], [90, 90]]]);
    expect(clipLines([[[200, 200], [300, 300]]], r)).toEqual([]);
  });
});
