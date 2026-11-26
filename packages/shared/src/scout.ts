// Scout & Lock rules (docs/superpowers/specs/2026-11-26-scout-and-lock-design.md). Pure; the worker applies them.

/** The first this-many counting senders of a climb can scout it. */
export const SCOUT_CAP = 5;
/** A style locks onto a climb when this many scouts picked it. */
export const STYLE_LOCK_MIN = 3;
/** An unfilled window locks this long after its first scout. */
export const TIMEOUT_DAYS = 14;
/** The fewest scouts a timeout lock needs; fewer stays unscouted. */
export const MIN_SCOUTS_TO_LOCK = 3;
export const SCOUT_XP = 15;
export const ACCURATE_XP = 10;

const DAY_MS = 86_400_000;

/** Median of the grade offsets (-1, 0, +1); skipped (null) votes don't count. Even count: the lower middle. 0 with no votes. */
export function medianOffset(offsets: (number | null)[]): number {
  const votes = offsets.filter((o): o is number => o !== null).sort((a, b) => a - b);
  if (votes.length === 0) return 0;
  return votes[Math.ceil(votes.length / 2) - 1]!;
}

/** Styles picked by at least `min` scouts: at most 2, most votes first, then by id. */
export function lockedStyles(votes: string[][], min = STYLE_LOCK_MIN): string[] {
  const counts = new Map<string, number>();
  for (const vote of votes) for (const id of new Set(vote)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts]
    .filter(([, n]) => n >= min)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, 2)
    .map(([id]) => id);
}

/** Lock when the window is full, or (3+ scouts) when the first scout is over 14 days old or the set has ended. */
export function shouldLock(x: { scouts: number; firstScoutAt: number | null; setEnded: boolean; now: number }): boolean {
  if (x.scouts >= SCOUT_CAP) return true;
  if (x.scouts < MIN_SCOUTS_TO_LOCK) return false;
  return x.setEnded || (x.firstScoutAt !== null && x.now - x.firstScoutAt > TIMEOUT_DAYS * DAY_MS);
}
