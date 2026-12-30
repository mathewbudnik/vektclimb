// The streak's month: a ring on each climbed day, and at the end of each week whether it held the streak.
import { monthRows, plusDays, weekdayDate, type CalendarSend, type Streak } from '@vekt/shared';
import { RemixIcon } from '../design/remixIcons';
import { ACCENT } from '../you/sheetParts';
import { Ring } from './Ring';
import { dayLabel, joined, weekLook, type WeekLook } from './view';

const SAID: Record<Exclude<WeekLook, 'none'>, string> = { counted: 'counted', saved: 'saved', paused: 'paused', missed: 'no climbing', open: 'no climbing yet' };
const ICON = { counted: 'check', saved: 'history', paused: 'pause' } as const;

function WeekDisc({ look }: { look: WeekLook }) {
  if (look === 'none') return null;
  if (look === 'missed') return <span className="relative size-7 rounded-full border border-white/25" />;
  if (look === 'open') return <span className="relative size-7 rounded-full border-[1.5px] border-dashed" style={{ borderColor: ACCENT, opacity: 0.7 }} />;
  return (
    <span className="relative grid size-7 place-items-center rounded-full text-[#121214]" style={{ background: ACCENT }}>
      <RemixIcon name={ICON[look]} className="size-[17px]" />
    </span>
  );
}

export type CalendarProps = {
  /** YYYY-MM */
  month: string;
  today: string;
  /** Null while the streak loads: the month is drawn with nothing on it. */
  streak: Streak | null;
  climbed: ReadonlySet<string>;
  /** By day; undefined while the month's sends load. */
  sends: ReadonlyMap<string, readonly CalendarSend[]> | undefined;
  picked: string | undefined;
  onPick: (day: string) => void;
};

export function Calendar({ month, today, streak, climbed, sends, picked, onPick }: CalendarProps) {
  const rows = monthRows(month);
  const looks = rows.map((w) => (streak ? weekLook(streak.markOf(w), w, today) : 'none'));
  return (
    <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_44px] px-3">
      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
        <span key={i} aria-hidden className="text-center text-[13px] text-fg-muted">
          {d}
        </span>
      ))}
      <span aria-hidden />
      {rows.map((w, row) => {
        const look = looks[row]!;
        const up = joined(looks[row - 1], look);
        const down = joined(look, looks[row + 1]);
        return [
          ...Array.from({ length: 7 }, (_, i) => {
            const day = plusDays(w, i);
            const on = climbed.has(day);
            const out = day.slice(0, 7) !== month ? 'opacity-50' : '';
            const number = day === picked ? 'bg-fg font-semibold text-[#121214]' : `${day === today ? 'shadow-[inset_0_0_0_1.5px_var(--fg-muted)]' : ''} ${(on || day === today) && !out ? '' : 'text-fg-muted'}`;
            const inside = (
              <>
                <span className={`grid h-[18px] min-w-6 place-items-center rounded-full text-[12px] leading-none font-medium tabular-nums ${number} ${out}`}>{Number(day.slice(8))}</span>
                <span className={`grid flex-1 place-items-center ${out}`}>{on ? <Ring sends={sends?.get(day) ?? []} /> : <i className={`size-1 rounded-full bg-fg-muted ${day > today ? 'opacity-0' : 'opacity-40'}`} />}</span>
              </>
            );
            const box = 'flex h-[62px] flex-col items-center pt-1';
            return on ? (
              <button key={day} type="button" data-day={day} aria-label={dayLabel(day, sends?.get(day))} aria-pressed={day === picked} aria-current={day === today ? 'date' : undefined} onClick={() => onPick(day)} className={`cursor-pointer ${box}`}>
                {inside}
              </button>
            ) : (
              <span key={day} aria-hidden className={box}>
                {inside}
              </span>
            );
          }),
          <span key={`week-${w}`} data-week={w} data-mark={look} data-band={[up && 'up', down && 'down'].filter(Boolean).join(' ') || undefined} className="relative grid h-[62px] place-items-center pt-[22px]">
            {/* Each week draws its own half of the band, from the row's edge to the middle of its disc. */}
            {up && <i className={`absolute top-0 left-1/2 w-7 -translate-x-1/2 h-[42px]`} style={BAND} />}
            {down && <i className="absolute top-[42px] bottom-0 left-1/2 w-7 -translate-x-1/2" style={BAND} />}
            <WeekDisc look={look} />
            {look !== 'none' && (
              <span className="sr-only">
                Week of {weekdayDate(w)}, {SAID[look]}
              </span>
            )}
          </span>,
        ];
      })}
    </div>
  );
}

const BAND = { background: `color-mix(in srgb, ${ACCENT} 18%, transparent)` };
