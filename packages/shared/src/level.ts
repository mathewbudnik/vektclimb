// The level curve, shared by the worker (profile) and the web (the tick moment's mini helix).

/** level = floor(sqrt(xp / 100)) + 1; xpToNext is the XP still missing for the next level. */
export function levelOf(xp: number) {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
  return { level, xpToNext: level * level * 100 - xp };
}

/** The lifetime XP where this level starts and where the next one starts. */
export function levelBounds(level: number): { start: number; end: number } {
  return { start: (level - 1) * (level - 1) * 100, end: level * level * 100 };
}

/** How far this lifetime XP is through its own level, 0..1. */
export function levelProgress(xp: number): number {
  const { start, end } = levelBounds(levelOf(xp).level);
  return (Math.max(0, xp) - start) / (end - start);
}
