import type { Progress } from './api';

/** Plain-fact lines for the personal bests these ascents set (hardest send is left out on purpose; first-ever bests set nothing). */
export function bestsSetBy(p: Progress, ascentIds: readonly string[]): string[] {
  const set = (id: string) => ascentIds.includes(id);
  const lines: string[] = [];
  const { hardestFlash, sessionSends, weekRun } = p.bests;
  if (hardestFlash && hardestFlash.previous !== null && set(hardestFlash.ascentId)) lines.push(`Hardest flash: V${hardestFlash.value}`);
  if (sessionSends && sessionSends.previous !== null && set(sessionSends.ascentId)) lines.push(`Most sends in a session: ${sessionSends.value}`);
  if (weekRun && weekRun.previous !== null && set(weekRun.ascentId)) lines.push(`Longest run of weeks climbing: ${weekRun.value} ${weekRun.value === 1 ? 'week' : 'weeks'}`);
  return lines;
}
