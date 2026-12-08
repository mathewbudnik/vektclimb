// What the Swap and Change sheets work out: which cached day holds a set, the climbs a swap could pair with, and the line after a refusal.
import type { SetterClimb, SetterColor, SetterDay, WallKind } from '@vekt/shared';
import { SetterError } from '../api';
import { notYoursLine } from '../wallList';

export type SwapWhat = 'grade' | 'colour';

/** The date of the cached day whose walls hold this set (the board's own day), or undefined. */
export const dateOfSet = (days: SetterDay[], setId: string): string | undefined => days.find((d) => d.walls.some((w) => w.set?.id === setId))?.date;

/**
 * The day's other climbs this one could swap with: in pending sets, not stripped, with a colour, a different grade (or colour),
 * and for a grade swap on a wall of the same kind. Yours first, then held ones, pool slots last; each group by wall order, stretch and place.
 */
export const swapPartners = (day: SetterDay, climb: SetterClimb, what: SwapWhat, kindOf: (wallId: string) => WallKind): SetterClimb[] => {
  if (what === 'colour' && climb.colorId == null) return [];
  const kind = kindOf(climb.wallId);
  const rows: { c: SetterClimb; order: number }[] = [];
  for (const w of day.walls) {
    if (w.set?.status !== 'pending') continue;
    if (what === 'grade' && kindOf(w.id) !== kind) continue;
    for (const c of w.set.climbs) {
      if (c.id === climb.id || c.stripped || c.colorId == null) continue;
      if (what === 'grade' ? c.grade === climb.grade : c.colorId === climb.colorId) continue;
      rows.push({ c, order: w.wallOrder });
    }
  }
  const group = (c: SetterClimb) => (c.claimedBy === day.me ? 0 : c.claimedBy ? 1 : 2);
  return rows
    .sort((x, y) => group(x.c) - group(y.c) || x.order - y.order || (x.c.stretch ?? 0) - (y.c.stretch ?? 0) || (x.c.pos ?? 0) - (y.c.pos ?? 0))
    .map((r) => r.c);
};

/** The line a sheet shows after a refused save. A 409 or 404 (the climb was deleted) also means the sheet re-reads the day. */
export const swapError = (e: unknown, sheet: 'swap' | 'change'): string => {
  if (!(e instanceof SetterError)) return 'That didn’t save. Check your connection and try again.';
  if (e.status === 409 || e.status === 404) return sheet === 'swap' ? 'Someone changed one of these. Here’s the latest.' : 'Someone changed this climb. Here’s the latest.';
  if (e.status === 403) return notYoursLine(e) ?? 'This one is someone else’s.';
  if (e.code === 'color_retired' || e.code === 'color_not_found') return 'That colour isn’t available.';
  if (e.status === 400) return sheet === 'swap' ? 'That swap isn’t possible.' : 'That change isn’t possible.';
  return 'That didn’t save. Check your connection and try again.';
};

/** The colour the Change sheet starts on: the climb's own, unless the gym no longer offers it (retired), then none. */
export const startColour = (colors: Pick<SetterColor, 'id'>[], colorId: string | null): string | null =>
  colorId != null && colors.some((c) => c.id === colorId) ? colorId : null;
