// Setting is done by 4 pm (owner 2026-12-19): after that, what is still open is asked about, and so is anything left over
// from an earlier day. Work begun after 4 is left alone until the next day.
import type { SetterJob } from '@vekt/shared';

export const DONE_BY = 16;
const at = (ms: number, timeZone: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
};

export function lateJobs(open: SetterJob[], now: number, timeZone: string): { jobs: SetterJob[]; text: string } {
  const n = at(now, timeZone);
  const old = open.filter((j) => at(j.at, timeZone).day < n.day);
  const today = n.hour >= DONE_BY ? open.filter((j) => at(j.at, timeZone).day === n.day && at(j.at, timeZone).hour < DONE_BY) : [];
  const jobs = [...old, ...today];
  const day = old[0] && new Date(old[0].at).toLocaleDateString('en-US', { timeZone, month: 'short', day: 'numeric' });
  return { jobs, text: !jobs.length ? '' : day ? `Started ${day} and not up yet` : `It’s past 4. ${jobs.length === 1 ? 'This area isn’t' : 'These areas aren’t'} up yet` };
}
