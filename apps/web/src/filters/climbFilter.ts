// What a climber narrows the gym's climbs by, and the per-gym memory of it. Pure: no React, no game wording.
import { holdName, type GymClimb } from '@vekt/shared';

export type ClimbFilter = {
  gradeMin: number | null;
  gradeMax: number | null;
  /** `holdName` names, e.g. "Blue". */
  colors: string[];
  unsent: boolean;
  newOnly: boolean;
  tags: string[];
  /** Only changes the row order in a wall sheet; it never narrows. */
  order: 'wall' | 'grade';
};

export const NO_FILTER: ClimbFilter = { gradeMin: null, gradeMax: null, colors: [], unsent: false, newOnly: false, tags: [], order: 'wall' };

/** Every narrowing choice dropped; how the climber likes rows ordered stays. */
export const cleared = (f: ClimbFilter): ClimbFilter => ({ ...NO_FILTER, order: f.order });

const NEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** How many narrowing choices are in use. "Unsent" needs a signed-in climber's sends. */
export function activeCount(f: ClimbFilter, signedIn: boolean): number {
  return [
    f.gradeMin !== null || f.gradeMax !== null,
    f.colors.length > 0,
    f.unsent && signedIn,
    f.newOnly,
    f.tags.length > 0,
  ].filter(Boolean).length;
}

export type FilterContext = { sent: ReadonlySet<string> | undefined; now: number };

export function matches(c: GymClimb, f: ClimbFilter, ctx: FilterContext): boolean {
  if (c.isFeature) return true;
  if (f.gradeMin !== null || f.gradeMax !== null) {
    if (c.gradeNumeric === null) return false;
    if (f.gradeMin !== null && c.gradeNumeric < f.gradeMin) return false;
    if (f.gradeMax !== null && c.gradeNumeric > f.gradeMax) return false;
  }
  if (f.colors.length > 0) {
    const names = [holdName(c.holdColor), c.holdColor2 === null ? null : holdName(c.holdColor2)];
    if (!names.some((n) => n !== null && f.colors.includes(n))) return false;
  }
  if (f.unsent && ctx.sent?.has(c.id)) return false;
  if (f.newOnly && (c.setAt === null || ctx.now - c.setAt > NEW_WINDOW_MS)) return false;
  if (f.tags.length > 0 && !c.tags.some((t) => f.tags.includes(t))) return false;
  return true;
}

export const filterClimbs = (climbs: GymClimb[], f: ClimbFilter, ctx: FilterContext): GymClimb[] => climbs.filter((c) => matches(c, f, ctx));

export type ShownContext = { signedIn: boolean; sent: ReadonlySet<string> | undefined; now: number };

/**
 * The ids a filter lets through, or undefined when nothing narrows. Signed out, sends are never read: they belong to
 * whoever was signed in before.
 */
export function shownIds(climbs: GymClimb[], f: ClimbFilter, ctx: ShownContext): ReadonlySet<string> | undefined {
  if (activeCount(f, ctx.signedIn) === 0) return undefined;
  return new Set(filterClimbs(climbs, f, { sent: ctx.signedIn ? ctx.sent : undefined, now: ctx.now }).map((c) => c.id));
}

/** The same, ignoring the Unsent choice: what done/total counts read, so "Unsent only" never makes progress look like zero. */
export const progressIds = (climbs: GymClimb[], f: ClimbFilter, ctx: ShownContext): ReadonlySet<string> | undefined =>
  shownIds(climbs, { ...f, unsent: false }, ctx);

/** The shown climbs plus any in `kept` the filter dropped, in the wall's order: what a wall sheet lists while it is open. */
export function keepListed(shown: GymClimb[], all: GymClimb[], kept: ReadonlySet<string>): GymClimb[] {
  if (kept.size === 0) return shown;
  const have = new Set(shown.map((c) => c.id));
  return all.filter((c) => have.has(c.id) || kept.has(c.id));
}

export function orderRows(climbs: GymClimb[], order: ClimbFilter['order']): GymClimb[] {
  const bySpot = (a: GymClimb, b: GymClimb) => a.spatialIndex - b.spatialIndex;
  if (order === 'wall') return [...climbs].sort(bySpot);
  return [...climbs].sort((a, b) => {
    if (a.gradeNumeric === b.gradeNumeric) return bySpot(a, b);
    if (a.gradeNumeric === null) return 1;
    if (b.gradeNumeric === null) return -1;
    return a.gradeNumeric - b.gradeNumeric;
  });
}

const keyFor = (gym: string) => `vekt.climbFilter.${gym}`;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function parseFilter(raw: unknown): ClimbFilter {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return NO_FILTER;
  const o = raw as Record<string, unknown>;
  let gradeMin = num(o.gradeMin);
  let gradeMax = num(o.gradeMax);
  if (gradeMin !== null && gradeMax !== null && gradeMin > gradeMax) [gradeMin, gradeMax] = [gradeMax, gradeMin];
  return {
    gradeMin,
    gradeMax,
    colors: strings(o.colors),
    unsent: o.unsent === true,
    newOnly: o.newOnly === true,
    tags: strings(o.tags),
    order: o.order === 'grade' ? 'grade' : 'wall',
  };
}

// Storage can be blocked (private windows, cleared site data), so every access is wrapped.
export function readFilter(gym: string): ClimbFilter {
  try {
    const text = localStorage.getItem(keyFor(gym));
    return text === null ? NO_FILTER : parseFilter(JSON.parse(text));
  } catch {
    return NO_FILTER;
  }
}

export function writeFilter(gym: string, f: ClimbFilter): void {
  try {
    const empty = JSON.stringify(f) === JSON.stringify(NO_FILTER);
    if (empty) localStorage.removeItem(keyFor(gym));
    else localStorage.setItem(keyFor(gym), JSON.stringify(f));
  } catch {
    // Not remembered; the filter still holds for this visit.
  }
}

/** Drops colours and tags no current climb has, so a stale choice can't leave an empty map. */
export function pruneFilter(f: ClimbFilter, climbs: GymClimb[]): ClimbFilter {
  const real = climbs.filter((c) => !c.isFeature);
  const colors = new Set(real.flatMap((c) => [holdName(c.holdColor), ...(c.holdColor2 === null ? [] : [holdName(c.holdColor2)])]));
  const tags = new Set(real.flatMap((c) => c.tags));
  return { ...f, colors: f.colors.filter((n) => colors.has(n)), tags: f.tags.filter((t) => tags.has(t)) };
}
