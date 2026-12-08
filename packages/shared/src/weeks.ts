import type { Weeks } from './api';

/** True when these ascents are what carried the current week to its goal: it was unmet before them and is met now. */
export function goalMetBy(weeks: Weeks, ascentIds: readonly string[]): boolean {
  const w = weeks.weeks.at(-1);
  if (!w || w.goal === null) return false;
  const before = w.sessionDays.filter((s) => s.ascentIds.some((id) => !ascentIds.includes(id))).length;
  return before < w.goal && w.goal <= w.sessions;
}
