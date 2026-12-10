// The When row of a log: Today, Yesterday, or any earlier day through a native date input. Days are the gym's
// own calendar days (YYYY-MM-DD); the caller works out today, the earliest day and the latest from the gym's zone.
import type { LogWhen } from './checkIn';
import { addDays } from './checkIn';

type Props = {
  value: LogWhen;
  onChange: (when: LogWhen) => void;
  /** Earliest day the picker offers. */
  min: string;
  /** The gym's local today: the latest day, and the day that means 'today'. */
  max: string;
};

/** "Wed 2 Dec" for a YYYY-MM-DD day. */
export const whenLabel = (day: string): string => {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).formatToParts(Date.parse(`${day}T12:00:00Z`));
  const part = (t: string) => f.find((p) => p.type === t)?.value ?? '';
  return `${part('weekday')} ${part('day')} ${part('month')}`;
};

export function LogWhenPicker({ value, onChange, min, max }: Props) {
  const yesterday = addDays(max, -1);
  const picked = value !== 'today' && value !== yesterday;
  return (
    <div className="flex min-w-0 flex-col">
      <div role="group" aria-label="When" className="flex flex-wrap items-center gap-2">
        <button type="button" data-log-when="today" aria-pressed={value === 'today'} onClick={() => onChange('today')} className="vekt-chip px-3 text-[13px]">
          Today
        </button>
        <button type="button" data-log-when="yesterday" aria-pressed={value === yesterday} onClick={() => onChange(yesterday)} className="vekt-chip px-3 text-[13px]">
          Yesterday
        </button>
        <input
          type="date"
          data-log-when="pick"
          aria-label="Pick a date"
          min={min}
          max={max}
          value={picked ? value : ''}
          onChange={(e) => {
            const v = e.target.value;
            if (v === '' || v === max) onChange('today');
            else if (v >= min && v < max) onChange(v);
          }}
          className="h-11 min-w-0 rounded-full border border-hair bg-transparent px-3 text-[13px] data-[picked=true]:border-fg"
          data-picked={picked}
        />
      </div>
      {value !== 'today' && (
        <p data-log-when-confirm role="status" className="pb-1 text-[13px] text-fg-muted">
          Logging for {whenLabel(value)}
        </p>
      )}
    </div>
  );
}
