// Personal-best rows for the Progress section: label, value and a plain-fact meta line each.
import { gymInfo, type Best, type Progress } from '@vekt/shared';

export type BestRow = { key: keyof Progress['bests']; label: string; value: string; meta: string };

/** "2026-11-12" is a gym-local calendar day, so format it in UTC to keep it that day. */
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayLabel = (day: string) => DAY.format(new Date(`${day}T00:00:00Z`));
const where = (b: Best) => `${dayLabel(b.day)}, ${gymInfo(b.gym).name}`;
const weeks = (n: number) => `${n} ${n === 1 ? 'week' : 'weeks'}`;

export function bestRows(bests: Progress['bests'], currentRun: number): BestRow[] {
  const rows: BestRow[] = [];
  const { hardestSend, hardestFlash, sessionSends, weekRun } = bests;
  if (hardestSend) rows.push({ key: 'hardestSend', label: 'Hardest send', value: `V${hardestSend.value}`, meta: `First V${hardestSend.value} · ${where(hardestSend)}` });
  if (hardestFlash) rows.push({ key: 'hardestFlash', label: 'Hardest flash', value: `V${hardestFlash.value}`, meta: `First V${hardestFlash.value} flash · ${where(hardestFlash)}` });
  if (sessionSends) rows.push({ key: 'sessionSends', label: 'Most sends in a session', value: String(sessionSends.value), meta: where(sessionSends) });
  if (weekRun) {
    const span = `Weeks of ${dayLabel(weekRun.from)} to ${dayLabel(weekRun.to)}`;
    const now = currentRun > 0 && currentRun < weekRun.value ? ` · this run: ${weeks(currentRun)}` : '';
    rows.push({ key: 'weekRun', label: 'Longest run of weeks climbing', value: weeks(weekRun.value), meta: span + now });
  }
  return rows;
}
