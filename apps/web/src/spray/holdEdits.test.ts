import { SPRAY_HOLD_MIN_AREA_PX, polygonAreaPx, ringAt, toPx, type PhotoSize, type Pt, type SprayHold } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { UNDO_DEPTH, changeCount, edit, handleSizes, initEdit, defaultRadius, isDirty, isSameHold, isSmallOnScreen, removedIds, copyCandidates, copyNoteShown, reviewRemoval, selectionOrder, targetAt, type EditAction, type EditState } from './holdEdits';

const photo: PhotoSize = { width: 2048, height: 1536 };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const set = (holds: SprayHold[] = [], version = 0) => ({ photoId: 'p', width: photo.width, height: photo.height, version, editable: true, holds });
const run = (s: EditState, ...as: EditAction[]) => as.reduce((acc, a) => edit(acc, a, photo), s);
const place = (n: number, at: Pt = [0.5, 0.5]): EditAction => ({ type: 'place', at, id: id(n) });
const square = (n: number, cx: number, cy: number, half = 0.02): SprayHold => ({
  id: id(n),
  points: [[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]],
});

describe('place, undo, redo', () => {
  it('place makes one selected, dirty hold; undo removes it; redo brings it back', () => {
    const s0 = initEdit(set());
    const s1 = run(s0, place(1));
    expect(s1.holds).toHaveLength(1);
    expect(s1.holds[0]!.id).toBe(id(1));
    expect(s1.holds[0]!.points).toHaveLength(8);
    expect(s1.selected).toBe(id(1));
    expect(isDirty(s1)).toBe(true);
    expect(changeCount(s1)).toBe(1);
    const s2 = run(s1, { type: 'undo' });
    expect(s2.holds).toHaveLength(0);
    expect(isDirty(s2)).toBe(false);
    expect(s2.selected).toBeNull();
    const s3 = run(s2, { type: 'redo' });
    expect(s3.holds).toEqual(s1.holds);
    expect(isDirty(s3)).toBe(true);
  });
  it('undo and redo with nothing to do return the same state object', () => {
    const s = initEdit(set());
    expect(edit(s, { type: 'undo' }, photo)).toBe(s);
    expect(edit(s, { type: 'redo' }, photo)).toBe(s);
  });
  it('a new edit after undo drops the redo stack', () => {
    const s = run(initEdit(set()), place(1), { type: 'undo' }, place(2));
    expect(s.future).toHaveLength(0);
  });
  it('101 placements keep 100 undo steps', () => {
    let s = initEdit(set());
    for (let i = 0; i < 101; i++) s = run(s, place(i + 1, [0.02 + (i % 25) * 0.038, 0.05 + Math.floor(i / 25) * 0.2]));
    expect(s.holds).toHaveLength(101);
    expect(s.past).toHaveLength(UNDO_DEPTH);
    expect(UNDO_DEPTH).toBe(100);
  });
  it('refuses a hold with an id already in the set', () => {
    const s = run(initEdit(set()), place(1));
    expect(edit(s, place(1, [0.2, 0.2]), photo)).toBe(s);
  });
});

describe('the ring', () => {
  it('near a corner is clamped into 0..1 and still a valid hold', () => {
    for (const at of [[0, 0], [1, 1], [0, 1], [1, 0], [0.001, 0.5]] as Pt[]) {
      const s = run(initEdit(set()), place(1, at));
      expect(s.holds).toHaveLength(1);
      for (const [x, y] of s.holds[0]!.points) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(1);
      }
    }
  });
  it('is round in pixels on a 2048x320 photo', () => {
    const wide: PhotoSize = { width: 2048, height: 320 };
    const s = edit(initEdit({ ...set(), width: 2048, height: 320 }), place(1), wide);
    const px = s.holds[0]!.points.map((p) => toPx(p, wide));
    const cx = px.reduce((a, p) => a + p[0], 0) / px.length;
    const cy = px.reduce((a, p) => a + p[1], 0) / px.length;
    const radii = px.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(0.5);
  });
  it('every new hold has the default size, whatever the last hold was resized to', () => {
    const s1 = run(initEdit(set()), place(1), { type: 'scale', factor: 1.2 }, { type: 'scale', factor: 1.2 }, place(2, [0.2, 0.2]));
    const first = polygonAreaPx(s1.holds[0]!.points, photo);
    const second = polygonAreaPx(s1.holds[1]!.points, photo);
    expect(first).toBeGreaterThan(second * 1.8);
    const fresh = run(initEdit(set()), place(1, [0.2, 0.2]));
    expect(polygonAreaPx(fresh.holds[0]!.points, photo)).toBeCloseTo(second, 6);
  });
  it('the default radius is 2% of the short side', () => {
    const s = run(initEdit(set()), place(1));
    const c = toPx([0.5, 0.5], photo);
    const r = Math.hypot(toPx(s.holds[0]!.points[0]!, photo)[0] - c[0], toPx(s.holds[0]!.points[0]!, photo)[1] - c[1]);
    expect(r).toBeCloseTo(0.02 * 1536, 0);
  });
});

describe('points', () => {
  const start = () => run(initEdit(set([square(1, 0.5, 0.5)])), { type: 'select', id: id(1) });
  it('movePoint is one undo step and keeps the shape', () => {
    const s = run(start(), { type: 'movePoint', id: id(1), index: 2, to: [0.55, 0.56] });
    expect(s.holds[0]!.points[2]).toEqual([0.55, 0.56]);
    expect(s.past).toHaveLength(1);
  });
  it('a drag that would cross is refused: same state object, no undo step', () => {
    const s = start();
    const bad = edit(s, { type: 'movePoint', id: id(1), index: 2, to: [0.52, 0.47] }, photo);
    expect(bad).toBe(s);
    expect(bad.past).toHaveLength(0);
  });
  it('movePoint rounds to 4 decimals and clamps into 0..1', () => {
    const s = run(initEdit(set([square(1, 0.97, 0.5)])), { type: 'movePoint', id: id(1), index: 1, to: [1.4, 0.480012345] });
    expect(s.holds[0]!.points[1]).toEqual([1, 0.48]);
  });
  it('addPoint puts a point at the middle of the edge and selects it', () => {
    const s = run(start(), { type: 'addPoint', id: id(1), afterIndex: 0 });
    expect(s.holds[0]!.points).toHaveLength(5);
    expect(s.holds[0]!.points[1]).toEqual([0.5, 0.48]);
    expect(s.point).toBe(1);
  });
  it('addPoint stops at 24 points', () => {
    let s = start();
    for (let i = 0; i < 30; i++) s = run(s, { type: 'addPoint', id: id(1), afterIndex: 0 });
    expect(s.holds[0]!.points.length).toBeLessThanOrEqual(24);
  });
  it('removePoint needs a selected point and never goes below 3', () => {
    let s = start();
    expect(edit(s, { type: 'removePoint' }, photo)).toBe(s);
    s = run(s, { type: 'selectPoint', index: 1 }, { type: 'removePoint' });
    expect(s.holds[0]!.points).toHaveLength(3);
    expect(s.point).toBeNull();
    const again = run(s, { type: 'selectPoint', index: 0 });
    expect(edit(again, { type: 'removePoint' }, photo)).toBe(again);
  });
  it('selecting is not an undo step', () => {
    const s = run(initEdit(set([square(1, 0.5, 0.5)])), { type: 'select', id: id(1) }, { type: 'selectPoint', index: 2 });
    expect(s.past).toHaveLength(0);
    expect(isDirty(s)).toBe(false);
    expect(s.point).toBe(2);
  });
  it('selecting another hold clears the selected point', () => {
    const s = run(initEdit(set([square(1, 0.3, 0.5), square(2, 0.7, 0.5)])), { type: 'select', id: id(1) }, { type: 'selectPoint', index: 2 }, { type: 'select', id: id(2) });
    expect(s.selected).toBe(id(2));
    expect(s.point).toBeNull();
  });
});

describe('move, scale, delete', () => {
  it('moveHold shifts every point and is one undo step', () => {
    const s = run(initEdit(set([square(1, 0.5, 0.5)])), { type: 'moveHold', id: id(1), dx: 0.1, dy: -0.05 });
    expect(s.holds[0]!.points[0]).toEqual([0.58, 0.43]);
    expect(s.past).toHaveLength(1);
  });
  it('moveHold that moves nothing is refused', () => {
    const s = initEdit(set([square(1, 0.5, 0.5)]));
    expect(edit(s, { type: 'moveHold', id: id(1), dx: 0, dy: 0 }, photo)).toBe(s);
  });
  it('Bigger stops at 10% of the photo', () => {
    let s = run(initEdit(set()), place(1));
    for (let i = 0; i < 80; i++) s = run(s, { type: 'scale', factor: 1.2 });
    const area = polygonAreaPx(s.holds[0]!.points, photo);
    expect(area).toBeLessThanOrEqual(0.1 * photo.width * photo.height);
    expect(area).toBeGreaterThan(0.02 * photo.width * photo.height);
    expect(edit(s, { type: 'scale', factor: 1.2 }, photo)).toBe(s);
  });
  it('Smaller stops at the minimum area', () => {
    let s = run(initEdit(set()), place(1));
    for (let i = 0; i < 80; i++) s = run(s, { type: 'scale', factor: 1 / 1.2 });
    const area = polygonAreaPx(s.holds[0]!.points, photo);
    expect(area).toBeGreaterThanOrEqual(SPRAY_HOLD_MIN_AREA_PX);
    expect(edit(s, { type: 'scale', factor: 1 / 1.2 }, photo)).toBe(s);
  });
  it('scale without a selected hold is refused', () => {
    const s = initEdit(set([square(1, 0.5, 0.5)]));
    expect(edit(s, { type: 'scale', factor: 1.2 }, photo)).toBe(s);
  });
  it('delete then undo restores the same id', () => {
    const s0 = initEdit(set([square(1, 0.3, 0.5), square(2, 0.7, 0.5)]));
    const s1 = run(s0, { type: 'select', id: id(2) }, { type: 'delete' });
    expect(s1.holds.map((h) => h.id)).toEqual([id(1)]);
    expect(s1.selected).toBeNull();
    expect(changeCount(s1)).toBe(1);
    const s2 = run(s1, { type: 'undo' });
    expect(s2.holds.map((h) => h.id)).toEqual([id(1), id(2)]);
    expect(isDirty(s2)).toBe(false);
  });
  it('delete with nothing selected is refused', () => {
    const s = initEdit(set([square(1, 0.5, 0.5)]));
    expect(edit(s, { type: 'delete' }, photo)).toBe(s);
  });
});

describe('saved, load, restore', () => {
  it('markSaved clears dirty but keeps the stacks; undo after it is dirty again', () => {
    const s1 = run(initEdit(set([], 4)), place(1));
    const saved = run(s1, { type: 'markSaved', version: 5 });
    expect(isDirty(saved)).toBe(false);
    expect(saved.version).toBe(5);
    expect(saved.past).toHaveLength(1);
    expect(changeCount(saved)).toBe(0);
    const undone = run(saved, { type: 'undo' });
    expect(isDirty(undone)).toBe(true);
    expect(changeCount(undone)).toBe(1);
  });
  it('load starts again from their set, with no undo history', () => {
    const s = run(initEdit(set()), place(1));
    const loaded = run(s, { type: 'load', set: set([square(9, 0.4, 0.4)], 7) });
    expect(loaded.holds.map((h) => h.id)).toEqual([id(9)]);
    expect(loaded.version).toBe(7);
    expect(loaded.past).toHaveLength(0);
    expect(isDirty(loaded)).toBe(false);
  });
  it('restore swaps in the backup as one undo step and is dirty', () => {
    const s = run(initEdit(set([square(1, 0.5, 0.5)])), { type: 'restore', holds: [square(1, 0.5, 0.5), square(2, 0.2, 0.2)] });
    expect(s.holds).toHaveLength(2);
    expect(isDirty(s)).toBe(true);
    expect(run(s, { type: 'undo' }).holds).toHaveLength(1);
  });
  it('restore with the backup base version keeps that version, so a stale base reaches the conflict prompt', () => {
    const s = run(initEdit(set([square(1, 0.5, 0.5)], 7)), { type: 'restore', holds: [square(1, 0.5, 0.5), square(2, 0.2, 0.2)], baseVersion: 4 });
    expect(s.version).toBe(4);
    expect(isDirty(s)).toBe(true);
    expect(run(s, { type: 'markSaved', version: 8 }).version).toBe(8);
    expect(run(initEdit(set([], 7)), { type: 'restore', holds: [square(1, 0.5, 0.5)] }).version).toBe(7);
  });
  it('changeCount counts added, changed and removed holds against the saved set', () => {
    const s0 = initEdit(set([square(1, 0.2, 0.2), square(2, 0.5, 0.5), square(3, 0.8, 0.8)]));
    const s = run(s0, place(4, [0.5, 0.2]), { type: 'moveHold', id: id(1), dx: 0.05, dy: 0 }, { type: 'select', id: id(3) }, { type: 'delete' });
    expect(changeCount(s)).toBe(3);
  });
});

describe('targetAt', () => {
  const holds = [square(1, 0.5, 0.5, 0.05)];
  const k = 0.5; // 22 screen px = 44 photo px
  const px = (p: Pt): Pt => [p[0] / photo.width, p[1] / photo.height];
  it('on empty photo is empty', () => {
    expect(targetAt(holds, null, [0.1, 0.1], k, photo)).toEqual({ kind: 'empty' });
  });
  it('on a hold body is that hold, with whether it is selected', () => {
    expect(targetAt(holds, null, [0.5, 0.5], k, photo)).toEqual({ kind: 'hold', id: id(1), selected: false });
    expect(targetAt(holds, id(1), [0.5, 0.5], k, photo)).toEqual({ kind: 'hold', id: id(1), selected: true });
  });
  it('a selected hold hands out its point handles first, within 22 screen px', () => {
    const corner = toPx(holds[0]!.points[1]!, photo);
    const near = px([corner[0] + 30, corner[1]]);
    expect(targetAt(holds, id(1), near, k, photo)).toEqual({ kind: 'point', id: id(1), index: 1 });
    const far = px([corner[0] + 60, corner[1] - 60]);
    expect(targetAt(holds, id(1), far, k, photo).kind).not.toBe('point');
  });
  it('no handles for an unselected hold: a tap just inside its corner is the hold', () => {
    const corner = toPx(holds[0]!.points[1]!, photo);
    expect(targetAt(holds, null, px([corner[0] - 5, corner[1] + 5]), k, photo)).toMatchObject({ kind: 'hold' });
  });
  it('the middle of an edge hands out a mid handle', () => {
    const a = toPx(holds[0]!.points[0]!, photo);
    const b = toPx(holds[0]!.points[1]!, photo);
    expect(targetAt(holds, id(1), px([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), k, photo)).toEqual({ kind: 'mid', id: id(1), index: 0 });
  });
  it('the tolerance is in screen pixels: zoomed in it is smaller on the photo', () => {
    const corner = toPx(holds[0]!.points[1]!, photo);
    const p = px([corner[0] + 30, corner[1]]);
    expect(targetAt(holds, id(1), p, 0.5, photo).kind).toBe('point');
    expect(targetAt(holds, id(1), p, 3, photo).kind).not.toBe('point');
  });
});

describe('targetAt on small holds and between handles', () => {
  const px = (p: Pt): Pt => [p[0] / photo.width, p[1] / photo.height];
  it('inside a small selected hold the body wins over its vertices', () => {
    const small = [square(1, 0.5, 0.5, 0.004)]; // about 16 px wide on the photo, 3 px at k = 0.19
    const k = 0.19;
    expect(targetAt(small, id(1), [0.5, 0.5], k, photo)).toEqual({ kind: 'hold', id: id(1), selected: true });
    const corner = small[0]!.points[1]!;
    // just inside the corner: still the body
    expect(targetAt(small, id(1), [corner[0] - 0.0005, corner[1] + 0.0005], k, photo)).toMatchObject({ kind: 'hold' });
  });
  it('a vertex pick never reaches past 35% of its shortest adjacent edge', () => {
    const mid = [square(1, 0.5, 0.5, 0.02)]; // 82 x 61 px: shortest edge 61, tolerance min(44, 21.5)
    const c = toPx(mid[0]!.points[1]!, photo);
    expect(targetAt(mid, id(1), px([c[0] + 15, c[1]]), 0.5, photo).kind).toBe('point');
    expect(targetAt(mid, id(1), px([c[0] + 30, c[1]]), 0.5, photo).kind).not.toBe('point');
  });
  it('a middle handle wins over a vertex when it is nearer', () => {
    const big = [square(1, 0.5, 0.5, 0.05)];
    const a = toPx(big[0]!.points[0]!, photo);
    const b = toPx(big[0]!.points[1]!, photo);
    const nearMid = px([(a[0] + b[0]) / 2 - 20, (a[1] + b[1]) / 2]);
    expect(targetAt(big, id(1), nearMid, 0.5, photo)).toEqual({ kind: 'mid', id: id(1), index: 0 });
  });
});

describe('coalescing and order', () => {
  const start = () => run(initEdit(set([square(1, 0.5, 0.5)])), { type: 'select', id: id(1) });
  it('moves of the same hold within 400 ms are one undo step', () => {
    let s = start();
    for (let i = 0; i < 20; i++) s = edit(s, { type: 'moveHold', id: id(1), dx: 0.001, dy: 0, at: 1000 + i * 30 }, photo);
    expect(s.past).toHaveLength(1);
    expect(s.holds[0]!.points[0]![0]).toBeCloseTo(0.48 + 0.02, 4);
    expect(run(s, { type: 'undo' }).holds[0]!.points[0]).toEqual([0.48, 0.48]);
  });
  it('a pause, another hold or another edit starts a new step', () => {
    let s = edit(start(), { type: 'moveHold', id: id(1), dx: 0.001, dy: 0, at: 1000 }, photo);
    s = edit(s, { type: 'moveHold', id: id(1), dx: 0.001, dy: 0, at: 1600 }, photo);
    expect(s.past).toHaveLength(2);
    s = edit(s, { type: 'scale', factor: 1.2 }, photo);
    s = edit(s, { type: 'moveHold', id: id(1), dx: 0.001, dy: 0, at: 1650 }, photo);
    expect(s.past).toHaveLength(4);
  });
  it('moves without a time are never coalesced', () => {
    const s = run(start(), { type: 'moveHold', id: id(1), dx: 0.001, dy: 0 }, { type: 'moveHold', id: id(1), dx: 0.001, dy: 0 });
    expect(s.past).toHaveLength(2);
  });
  it('markSaved after a refused edit still marks what is on screen', () => {
    const s = run(start(), place(2, [0.2, 0.2]));
    const refused = edit(s, { type: 'movePoint', id: id(2), index: 0, to: [5, 5] }, photo);
    expect(run(refused, { type: 'markSaved', version: 9 })).toMatchObject({ version: 9 });
    expect(isDirty(run(refused, { type: 'markSaved', version: 9 }))).toBe(false);
  });
  it('selectionOrder reads top to bottom, then left to right', () => {
    const hs = [square(1, 0.8, 0.5), square(2, 0.2, 0.5), square(3, 0.5, 0.2), square(4, 0.5, 0.8)];
    expect(selectionOrder(hs, photo)).toEqual([id(3), id(2), id(1), id(4)]);
  });
});

describe('what selects a hold (the rule)', () => {
  const px = (p: Pt): Pt => [p[0] / photo.width, p[1] / photo.height];
  const two = [square(1, 0.3, 0.5, 0.05), square(2, 0.7, 0.5, 0.05)];
  it('a tap outside every outline places, even right next to an unselected hold, at any zoom', () => {
    const edge = toPx(two[1]!.points[1]!, photo); // top right corner of hold 2
    for (const k of [0.19, 0.5, 3]) expect(targetAt(two, null, px([edge[0] + 3, edge[1] - 3]), k, photo)).toEqual({ kind: 'empty' });
  });
  it('a tap inside an unselected outline selects it', () => {
    expect(targetAt(two, null, [0.7, 0.5], 0.19, photo)).toEqual({ kind: 'hold', id: id(2), selected: false });
  });
  it('a tap within reach of the selected hold only counts as that hold', () => {
    const edge = toPx(two[0]!.points[1]!, photo);
    const near = px([edge[0] + 12, edge[1] - 12]);
    const t = targetAt(two, id(1), near, 0.5, photo);
    expect(t.kind === 'point' || t.kind === 'hold').toBe(true);
    expect(targetAt(two, id(2), near, 0.5, photo)).toEqual({ kind: 'empty' });
  });
});

describe('handles on short edges', () => {
  const px = (p: Pt): Pt => [p[0] / photo.width, p[1] / photo.height];
  it('a middle handle is reachable on a 30 px edge: nearer to the middle than to a vertex means the middle', () => {
    // A 100 x 30 px rectangle on screen at k = 1; its left edge (30 px) runs from point 3 up to point 0.
    const w = 100 / photo.width;
    const h = 30 / photo.height;
    const r: SprayHold = { id: id(1), points: [[0.5, 0.5], [0.5 + w, 0.5], [0.5 + w, 0.5 + h], [0.5, 0.5 + h]] };
    const top = toPx(r.points[0]!, photo);
    const sizes = handleSizes(r.points, photo, 1);
    expect(sizes.vertex[0]).toBeCloseTo(10, 6);
    expect(sizes.mid[3]).toBeCloseTo(10, 6);
    // 12 px up from the bottom-left point: 3 px from the middle of the left edge, 12 from the point.
    expect(targetAt([r], id(1), px([top[0], top[1] + 18]), 1, photo)).toEqual({ kind: 'mid', id: id(1), index: 3 });
    // 4 px from the top-left point: the point is nearer.
    expect(targetAt([r], id(1), px([top[0], top[1] + 4]), 1, photo)).toEqual({ kind: 'point', id: id(1), index: 0 });
  });
  it('handle sizes: hit reach is at most 22 screen px and a third of the edge; drawn dots are at most 25% of the hold', () => {
    const big = handleSizes([[0.1, 0.1], [0.3, 0.1], [0.3, 0.3], [0.1, 0.3]], photo, 0.5);
    expect(big.vertex.every((v) => v <= 44 + 1e-9)).toBe(true);
    expect(big.dot).toBeCloseTo(12, 6); // 6 screen px at 0.5
    const tiny = handleSizes([[0.5, 0.5], [0.5 + 12 / 2048, 0.5], [0.5 + 12 / 2048, 0.5 + 12 / 1536], [0.5, 0.5 + 12 / 1536]], photo, 0.19);
    expect(tiny.dot).toBeLessThanOrEqual(0.25 * 12 + 1e-9);
    expect(tiny.mid.every((m) => m <= 4 + 1e-9)).toBe(true);
  });
});

describe('isSmallOnScreen', () => {
  it('is true under 60 screen px on the longest side, at fit and not when zoomed', () => {
    const sq = square(1, 0.5, 0.5, 0.01).points; // 41 x 31 photo px
    expect(isSmallOnScreen(sq, photo, 0.19)).toBe(true);
    expect(isSmallOnScreen(sq, photo, 1)).toBe(true);
    expect(isSmallOnScreen(sq, photo, 2)).toBe(false);
  });
});

describe('removedIds (what a save takes off the wall)', () => {
  const a = square(1, 0.2, 0.2);
  const b = square(2, 0.5, 0.5);
  const c = square(3, 0.8, 0.8);
  it('is the ids in the saved set that are missing from the new one', () => {
    expect(removedIds([a, b, c], [a, c])).toEqual([id(2)]);
    expect(removedIds([a, b], [])).toEqual([id(1), id(2)]);
  });
  it('a reshaped hold is not removed', () => {
    expect(removedIds([a, b], [a, { ...b, points: square(2, 0.52, 0.5).points }])).toEqual([]);
  });
  it('a hold removed and put back by undo is not removed', () => {
    const s0 = initEdit(set([a, b]));
    const s1 = run(s0, { type: 'select', id: id(2) }, { type: 'delete' });
    expect(removedIds(s1.savedHolds, s1.holds)).toEqual([id(2)]);
    const s2 = run(s1, { type: 'undo' });
    expect(removedIds(s2.savedHolds, s2.holds)).toEqual([]);
  });
  it('new holds are not removed', () => {
    expect(removedIds([a], [a, b])).toEqual([]);
  });
});

describe('copyIn (copy outlines from the last photo)', () => {
  const from: SprayHold[] = [square(11, 0.2, 0.2), square(12, 0.5, 0.5), square(13, 0.8, 0.8)];
  it('fills an empty set with new ids and the same points, as one undo step', () => {
    const s0 = initEdit(set([]));
    const s1 = edit(s0, { type: 'copyIn', holds: from }, photo);
    expect(s1.holds).toHaveLength(3);
    expect(s1.holds.map((h) => h.points)).toEqual(from.map((h) => h.points));
    expect(s1.holds.map((h) => h.id).filter((x) => from.some((f) => f.id === x))).toEqual([]);
    expect(new Set(s1.holds.map((h) => h.id)).size).toBe(3);
    expect(s1.past).toHaveLength(1);
    const s2 = edit(s1, { type: 'undo' }, photo);
    expect(s2.holds).toEqual([]);
  });
  it('is refused on a set that already has holds', () => {
    const s0 = initEdit(set([square(1, 0.1, 0.1)]));
    expect(edit(s0, { type: 'copyIn', holds: from }, photo)).toBe(s0);
  });
  it('is refused when there is nothing to copy', () => {
    const s0 = initEdit(set([]));
    expect(edit(s0, { type: 'copyIn', holds: [] }, photo)).toBe(s0);
  });
});

describe('copyCandidates (which photos to copy outlines from)', () => {
  const entry = (id: string, version: number, width = 2048, height = 1536) => ({ id, version, width, height });
  const cur = entry('p3', 3);
  it('is the older versions that fit, nearest first', () => {
    expect(copyCandidates([cur, entry('p1', 1), entry('p2', 2)], cur)).toEqual(['p2', 'p1']);
  });
  it('never a newer photo or the same one, and nothing without a list', () => {
    expect(copyCandidates([cur], cur)).toEqual([]);
    expect(copyCandidates([entry('p4', 4), cur], cur)).toEqual([]);
    expect(copyCandidates(null, cur)).toEqual([]);
    expect(copyCandidates(undefined, cur)).toEqual([]);
  });
  it('needs the width-to-height ratio within 2%, and skips a version that does not fit', () => {
    expect(copyCandidates([cur, entry('p2', 2, 2048 * 1.019, 1536)], cur)).toEqual(['p2']);
    expect(copyCandidates([cur, entry('p2', 2, 2048 * 1.03, 1536)], cur)).toEqual([]);
    expect(copyCandidates([cur, entry('p2', 2, 1536, 2048), entry('p1', 1)], cur)).toEqual(['p1']);
  });
  it('tries at most 5', () => {
    const many = [cur, ...[2, 1, 0, -1, -2, -3, -4].map((v) => entry(`q${v}`, v))];
    expect(copyCandidates(many, cur)).toHaveLength(5);
  });
});

describe('what a save over someone else\'s holds takes off', () => {
  const a = square(1, 0.2, 0.2);
  const b = square(2, 0.5, 0.5);
  const c = square(3, 0.8, 0.8);
  it('is measured against their set, not the set this editor opened with', () => {
    // I opened with [a, b]; someone saved [a, b, c]; mine is [a, b]. Saving over theirs takes c off.
    const mine = [a, b];
    expect(removedIds([a, b], mine)).toEqual([]);
    expect(removedIds([a, b, c], mine)).toEqual([id(3)]);
  });
});

describe('reviewRemoval (the check before a save)', () => {
  const none = { total: 0, drafts: 0, others: 0, problems: [] };
  it('does not ask the worker when no hold is coming off', async () => {
    let called = 0;
    const out = await reviewRemoval([], async () => (called++, none));
    expect(out).toEqual({ kind: 'save' });
    expect(called).toBe(0);
  });
  it('saves when nothing uses the holds', async () => {
    expect(await reviewRemoval(['h1'], async () => none)).toEqual({ kind: 'save' });
  });
  it('warns when a problem, a draft or an unseen problem uses them', async () => {
    for (const r of [{ ...none, total: 1 }, { ...none, drafts: 1 }, { ...none, others: 1 }]) expect(await reviewRemoval(['h1'], async () => r)).toEqual({ kind: 'warn', check: r });
  });
  it('a refused or failed check is its own answer, not a save', async () => {
    expect(await reviewRemoval(['h1'], async () => Promise.reject(new TypeError('offline')))).toEqual({ kind: 'failed' });
  });
});

describe('copyNoteShown (the Copied n holds line)', () => {
  const from: SprayHold[] = [square(11, 0.2, 0.2), square(12, 0.5, 0.5)];
  it('shows only while the copied set is untouched: not after Undo, nor after a hand edit', () => {
    const s0 = initEdit(set([]));
    const s1 = edit(s0, { type: 'copyIn', holds: from }, photo);
    expect(copyNoteShown(s1.holds, s1.holds)).toBe(true);
    const undone = edit(s1, { type: 'undo' }, photo);
    expect(copyNoteShown(s1.holds, undone.holds)).toBe(false);
    const handed = run(undone, place(1), place(2, [0.2, 0.2]), place(3, [0.8, 0.8]));
    expect(copyNoteShown(s1.holds, handed.holds)).toBe(false);
    const moved = edit(s1, { type: 'moveHold', id: s1.holds[0]!.id, dx: 0.01, dy: 0 }, photo);
    expect(copyNoteShown(s1.holds, moved.holds)).toBe(false);
    expect(copyNoteShown(null, s1.holds)).toBe(false);
  });
});

describe('reshape: a tap\'s round outline takes the hold\'s own shape', () => {
  const shape: Pt[] = [[0.49, 0.49], [0.52, 0.49], [0.52, 0.52]];
  const placed = run(initEdit(set()), place(1));
  const ring = placed.holds[0]!.points;
  const reshape: EditAction = { type: 'reshape', id: id(1), from: ring, points: shape };

  it('swaps the points without adding an undo step or moving the selection', () => {
    const s = run(placed, { type: 'select', id: null }, reshape);
    expect(s.holds[0]!.points).toEqual(shape);
    expect(s.selected).toBeNull();
    expect(s.past).toHaveLength(1);
    expect(run(s, { type: 'undo' }).holds).toEqual([]);
  });

  it('reaches the copies kept for undo, so undoing a later tap leaves the shape', () => {
    const s = run(placed, place(2, [0.2, 0.2]), reshape, { type: 'undo' });
    expect(s.holds.map((h) => h.points)).toEqual([shape]);
  });

  it('reaches the redo copy too', () => {
    const s = run(placed, { type: 'undo' });
    expect(run(s, reshape, { type: 'redo' }).holds[0]!.points).toEqual(shape);
  });

  it('leaves a hold alone once someone has changed it', () => {
    const moved = run(placed, { type: 'moveHold', id: id(1), dx: 0.05, dy: 0 });
    expect(run(moved, reshape)).toBe(moved);
  });

  it('refuses an outline the server would refuse', () => {
    expect(run(placed, { ...reshape, points: [[0.1, 0.1], [0.2, 0.2], [0.2, 0.1], [0.1, 0.2]] })).toBe(placed);
  });
});

describe('a shape found inside the picked hold', () => {
  const big = square(1, 0.5, 0.5, 0.05).points as Pt[];
  it('is the same hold when it covers about as much', () => {
    expect(isSameHold(square(2, 0.5, 0.5, 0.045).points as Pt[], big, photo)).toBe(true);
  });
  it('is a hold on top when it is clearly smaller', () => {
    expect(isSameHold(square(2, 0.5, 0.5, 0.015).points as Pt[], big, photo)).toBe(false);
  });
});

describe('a round outline tapped onto the picked hold', () => {
  const ring = ringAt([0.5, 0.5], defaultRadius(photo), photo);
  it('is refused on another round outline, so rings never stack', () => {
    expect(isSameHold(ring, ring, photo)).toBe(true);
  });
  it('is allowed on a big hold', () => {
    expect(isSameHold(ring, square(1, 0.5, 0.5, 0.05).points as Pt[], photo)).toBe(false);
  });
});
