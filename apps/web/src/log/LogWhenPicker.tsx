// The When row of a log: Today, Yesterday, or any earlier day through a native date input. Days are the gym's
// own calendar days (YYYY-MM-DD); the caller works out today, the earliest day and the latest from the gym's zone.
// Map-first (owner 2026-12-14, liquid glass): the three choices are the kit's quiet glass pills and the picked one takes
// the kit's one filled colour (design/sheet.css .vekt-glass-fill), in every flow that shows the picker (the spray log too).
// Off, the old chips.
import { GlassButton } from '../design/GlassButton';
import { mapFirstOn } from '../map/mapFirst';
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

/** Map-first: a quiet glass pill, filled when it is the picked day. */
const pill = (on: boolean) => `h-11 shrink-0 px-4 text-[15px] font-semibold whitespace-nowrap ${on ? 'vekt-glass-fill' : ''}`;

export function LogWhenPicker({ value, onChange, min, max }: Props) {
  const yesterday = addDays(max, -1);
  const picked = value !== 'today' && value !== yesterday;
  const glass = mapFirstOn();
  return (
    <div className="flex min-w-0 flex-col">
      <div role="group" aria-label="When" className="flex flex-wrap items-center gap-2">
        {glass ? (
          <>
            <GlassButton shape="capsule" lens={false} data-log-when="today" aria-pressed={value === 'today'} onClick={() => onChange('today')} className={pill(value === 'today')}>
              Today
            </GlassButton>
            <GlassButton shape="capsule" lens={false} data-log-when="yesterday" aria-pressed={value === yesterday} onClick={() => onChange(yesterday)} className={pill(value === yesterday)}>
              Yesterday
            </GlassButton>
          </>
        ) : (
          <>
            <button type="button" data-log-when="today" aria-pressed={value === 'today'} onClick={() => onChange('today')} className="vekt-chip px-3 text-[13px]">
              Today
            </button>
            <button type="button" data-log-when="yesterday" aria-pressed={value === yesterday} onClick={() => onChange(yesterday)} className="vekt-chip px-3 text-[13px]">
              Yesterday
            </button>
          </>
        )}
        {/* The chip shows its own text ("Pick a date", or the day in words): a native date input has no placeholder on Android and clips its value. The input sits over it, transparent, so the whole chip taps. */}
        <span
          data-picked={picked}
          className={
            glass
              ? `vekt-glass relative inline-flex min-w-[7rem] items-center justify-center rounded-full ${pill(picked)}`
              : 'relative inline-flex h-11 min-w-[7rem] items-center justify-center rounded-full border border-hair px-3 text-[13px] data-[picked=true]:border-fg'
          }
        >
          <span data-log-when-label aria-hidden="true" className="pointer-events-none whitespace-nowrap">
            {picked ? whenLabel(value) : 'Pick a date'}
          </span>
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
            className="absolute -inset-px h-[calc(100%+2px)] w-[calc(100%+2px)] cursor-pointer opacity-0"
            // The kit puts every child of .vekt-glass in the flow (glass.css: position relative, over the glass layers),
            // which would set the input beside the label and stretch the pill; it stays laid over the chip.
            style={glass ? { position: 'absolute' } : undefined}
          />
        </span>
      </div>
      {value !== 'today' && (
        <p data-log-when-confirm role="status" className="pb-1 text-[13px] text-fg-muted">
          Logging for {whenLabel(value)}
        </p>
      )}
    </div>
  );
}
