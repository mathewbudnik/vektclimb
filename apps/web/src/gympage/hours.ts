// The gym sheet's opening hours (map-first, 2026-12-14): the week as rows, days with the same hours run together, and the
// line under the gym's name. Times are the gym's own wall clock (GymHours.timezone), as the check-in reads them.
import type { GymHours } from '@vekt/shared';

const ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
type Day = (typeof ORDER)[number];
const SHORT: Record<Day, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };

/** '06:00' → '6 am', '23:30' → '11:30 pm', '12:00' → '12 pm', '00:00' → '12 am'. */
export function clock(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h % 24 >= 12 ? 'pm' : 'am'}`;
}

const span = (d: [string, string] | undefined): string => (d ? `${clock(d[0])} – ${clock(d[1])}` : 'Closed');

/** Mon–Fri 6 am – 11 pm, Sat 8 am – 10 pm, Sun 8 am – 8 pm. A missing day reads Closed. */
export function weekRows(days: GymHours['days']): { days: string; hours: string }[] {
  const rows: { days: string; hours: string }[] = [];
  for (let i = 0; i < ORDER.length; ) {
    const hours = span(days[ORDER[i]!]);
    let j = i;
    while (j + 1 < ORDER.length && span(days[ORDER[j + 1]!]) === hours) j++;
    rows.push({ days: i === j ? SHORT[ORDER[i]!] : `${SHORT[ORDER[i]!]}–${SHORT[ORDER[j]!]}`, hours });
    i = j + 1;
  }
  return rows;
}

const fmt = new Map<string, Intl.DateTimeFormat>();

/** The weekday and HH:MM on the gym's clock at `ms`. */
function wallClock(ms: number, timeZone: string): { day: Day; hhmm: string } {
  let f = fmt.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    fmt.set(timeZone, f);
  }
  const parts = Object.fromEntries(f.formatToParts(ms).map((p) => [p.type, p.value]));
  return { day: String(parts.weekday).slice(0, 3).toLowerCase() as Day, hhmm: `${parts.hour}:${parts.minute}` };
}

/** Under the gym's name: 'Open until 11 pm', 'Opens at 8 am', 'Opens tomorrow at 6 am', or 'Closed today'. */
export function openLine(h: GymHours, now: number): string {
  let at: { day: Day; hhmm: string };
  try {
    at = wallClock(now, h.timezone);
  } catch {
    return '';
  }
  const today = h.days[at.day];
  if (today && at.hhmm < today[0]) return `Opens at ${clock(today[0])}`;
  if (today && at.hhmm < today[1]) return `Open until ${clock(today[1])}`;
  const tomorrow = h.days[ORDER[(ORDER.indexOf(at.day) + 1) % ORDER.length]!];
  if (today && tomorrow) return `Opens tomorrow at ${clock(tomorrow[0])}`;
  return today ? 'Closed now' : 'Closed today';
}
