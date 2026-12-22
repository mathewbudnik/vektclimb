// The climbs walked through people to get to this one, each with the pages that were over it and where they were
// scrolled, so Back returns to that person. Kept outside the sheet: the host draws a new sheet for each climb.
// The walk holds only while each sheet is reached from the one before (a climb opened off a person page, or that
// climb's own Back): a sheet reached any other way (the map, a link, Escape then the same climb again, the browser's
// Back or Forward) starts a new walk, so a stale step can never show a Back that would land somewhere else.
export type Left<S> = { id: string; stack: S[]; scrolls: number[] };
type Step = Left<unknown> & { to: string };

/** `next`: the climb a step of the walk is opening, until its sheet is up. */
const walk: { trail: Step[]; resume: Left<unknown> | null; next: string | null } = { trail: [], resume: null, next: null };

/**
 * At a climb sheet's first draw: whether the walk led here (`through`), the step that did (its header Back), and the
 * pages it had if its Back led here. Reads only, so a draw done twice (StrictMode) sees the same.
 */
export function arrive<S>(climbId: string): { through: boolean; came: (Left<S> & { to: string }) | undefined; back: Left<S> | null } {
  if (walk.next !== climbId) return { through: false, came: undefined, back: null };
  const last = walk.trail.at(-1);
  return {
    through: true,
    came: last?.to === climbId ? (last as Left<S> & { to: string }) : undefined,
    back: walk.resume?.id === climbId ? (walk.resume as Left<S>) : null,
  };
}

/** Once the sheet is up, with what `arrive` said. A sheet the walk did not lead to starts a new one. Safe to run twice. */
export function settle(climbId: string, through: boolean): void {
  if (walk.next === climbId) walk.next = null;
  if (walk.resume?.id === climbId) walk.resume = null;
  if (!through) endWalk();
}

/** A climb opened off a person page: the sheet left, with its pages, for `to`. */
export function leave<S>(from: Left<S>, to: string): void {
  walk.trail = [...walk.trail, { ...from, to }];
  walk.resume = null;
  walk.next = to;
}

/** Back to the climb `came` names: it opens on the pages it had. */
export function stepBack<S>(came: Left<S>): void {
  walk.resume = came;
  walk.trail = walk.trail.slice(0, -1);
  walk.next = came.id;
}

/** The walk is over (the sheet closed by its own ×, or a sheet reached another way). */
export function endWalk(): void {
  walk.trail = [];
  walk.resume = null;
  walk.next = null;
}
