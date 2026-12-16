// Three sheet heights, after Apple Maps' place card (halftone-map lab round 7, lab/halftone-map/R7.tsx Sheet).
// Pure maths for a glass sheet (design/sheetKit.tsx GlassSheet): where each height sits, which one a drag or fling
// lands on, when a drag closes the sheet, and what a drag or wheel on the sheet's content does (design/sheetGestures.ts
// wires those to the DOM). The map's own sheets (map/GymSheet.tsx) have fixed heights and do not use this.
// Where a release lands is design/release.ts's projection (rule 2, momentum: the speed at release, not just the place).
import { DECELERATION, pickSnap, project } from './release';
export { releaseVelocity, STOPPED_MS, VELOCITY_MS } from './release';

export type Detent = 'small' | 'half' | 'full';
export const DETENTS: readonly Detent[] = ['small', 'half', 'full'];
/** Each height as a share of the screen. */
export const DETENT_FRACTION: Record<Detent, number> = { small: 0.26, half: 0.52, full: 0.93 };

/** How far down the sheet is pushed, in px, when it rests at `d` (0 = fully open). */
export const detentOffset = (d: Detent, vh: number): number => vh * (DETENT_FRACTION.full - DETENT_FRACTION[d]);

/**
 * Where a drag lets go: the height nearest to where its release speed (px per ms, positive downward) would glide it
 * from `offset` (release.ts pickSnap, at iOS's scroll deceleration). A flick goes on a height or two; a drag that had
 * stopped lands where it was let go.
 */
export const snapDetent = (offset: number, velocity: number, vh: number): Detent =>
  DETENTS[pickSnap(DETENTS.map((d) => detentOffset(d, vh)), offset, velocity, DECELERATION.scroll)]!;

/** How far below its smallest height a sheet must be dragged or flung, as a share of that height, to close. */
export const CLOSE_PAST = 0.4;

/**
 * A drag on the grabber or the content that lets go at `offset` (px down from fully open) moving at `velocity` (px per
 * ms, down positive) closes the sheet: where it would glide to is past the line.
 */
export const flingCloses = (offset: number, velocity: number, vh: number): boolean =>
  offset + project(velocity, DECELERATION.scroll) > detentOffset('small', vh) + vh * DETENT_FRACTION.small * CLOSE_PAST;

// ----- the content's own gestures: below full height the sheet moves first, at full the content scrolls -----

/** Finger travel (px) before a drag on the content picks an axis: over a tap's wobble, under the browsers' pan threshold. */
export const DRAG_SLOP = 6;

/** The axis a drag moves along once it has gone DRAG_SLOP, or null before that. Diagonal counts as vertical. */
export const axisOf = (dx: number, dy: number): 'x' | 'y' | null => (Math.hypot(dx, dy) < DRAG_SLOP ? null : Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x');

/**
 * Whether a vertical drag on the content moves the sheet (true) or scrolls the content (false). Below full height the
 * sheet takes every vertical drag (it grows before anything scrolls, so the last row is always reachable); at full
 * only a pull down (`dy` > 0) that starts with the content at its top.
 */
export const sheetTakesDrag = (detent: Detent, dy: number, atTop: boolean): boolean => detent !== 'full' || (dy > 0 && atTop);

/**
 * Where a content drag puts the sheet (`y`, px down from fully open) and the content (`scroll`, its scrollTop): the sheet
 * follows the finger up to fully open, and the rest of the travel scrolls the content, so one drag up from half shows
 * the rows below. `y0` and `scroll0` are where both were when the sheet took the drag, `dy` the finger's travel since.
 */
export function dragSplit(y0: number, dy: number, scroll0: number): { y: number; scroll: number } {
  const want = y0 + dy;
  return want >= 0 ? { y: want, scroll: scroll0 } : { y: 0, scroll: scroll0 - want };
}

/** How fast a content scroll handed over from a drag slows down: its speed is kept at this share per ms (iOS's normal rate). */
export const COAST_DECAY = 0.998;

/** A coasting scroll after `dt` ms: its new speed and how far it went (px per ms, px). It stops below 0.02 px per ms. */
export function coast(v: number, dt: number): { v: number; dx: number } {
  const next = v * COAST_DECAY ** dt;
  return { v: Math.abs(next) < 0.02 ? 0 : next, dx: ((v + next) / 2) * dt };
}

/** A pause longer than this (ms) between wheel events starts a new burst. A trackpad's coasting keeps one burst going. */
export const WHEEL_GAP_MS = 200;
/** How long (ms) a wheel burst is held after it moved the sheet: the sheet's spring, so the two do not move at once. */
export const WHEEL_SETTLE_MS = 300;

/** One run of wheel events in one direction: when it last moved, its sign, whether it began with the content at its top,
 * and when it last moved the sheet. */
export type WheelBurst = { last: number; sign: 1 | -1; fromTop: boolean; acted: number | null };

const bigger: Record<Detent, Detent | null> = { small: 'half', half: 'full', full: null };
const smaller: Record<Detent, Detent | null> = { small: null, half: 'small', full: 'half' };

/**
 * What one wheel event over a sheet at `detent` does. `dy` > 0 scrolls toward the content's end (a finger moving up on
 * a trackpad); `atTop` is whether the content is at its top now; `t` is the event's time.
 * - Toward the end below full: the sheet grows a height (small to half, half to full). Its events are held
 *   (`swallow`) for WHEEL_SETTLE_MS while the sheet moves; then the burst grows it again, or at full scrolls the
 *   content, so one long swipe at half raises the sheet and then runs down the content, like a drag.
 * - Toward the top, in a burst that began with the content at its top: the sheet shrinks one height (full to half,
 *   half to small), once per burst. A burst that began lower down scrolls the content and never shrinks the sheet,
 *   so a fling back to the top coasts to a stop there instead of carrying on into the sheet.
 * - Never closes the sheet: Escape and the close button are a mouse's ways out.
 * Otherwise the content scrolls as usual (`to` null, `swallow` false).
 */
export function wheelStep(burst: WheelBurst | null, detent: Detent, e: { t: number; dy: number; atTop: boolean }): { burst: WheelBurst | null; to: Detent | null; swallow: boolean } {
  if (e.dy === 0) return { burst, to: null, swallow: false };
  const sign = e.dy > 0 ? 1 : -1;
  const fresh = !burst || e.t - burst.last > WHEEL_GAP_MS || sign !== burst.sign;
  const b: WheelBurst = fresh ? { last: e.t, sign, fromTop: e.atTop, acted: null } : { ...burst, last: e.t };
  if (b.acted !== null && e.t - b.acted < WHEEL_SETTLE_MS) return { burst: b, to: null, swallow: true };
  const to = sign > 0 ? bigger[detent] : b.fromTop && b.acted === null ? smaller[detent] : null;
  return to ? { burst: { ...b, acted: e.t }, to, swallow: true } : { burst: b, to: null, swallow: false };
}
