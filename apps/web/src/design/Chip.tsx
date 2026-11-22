import { pressFeedback } from './haptics';

export type ChipState = 'idle' | 'sent' | 'flash';

const NEXT: Record<ChipState, ChipState> = { idle: 'sent', sent: 'flash', flash: 'idle' };
const SPOKEN: Record<ChipState, string> = { idle: 'not sent', sent: 'sent', flash: 'flash' };

export function nextChipState(state: ChipState): ChipState {
  return NEXT[state];
}

type ChipProps = {
  grade: string;
  /** Hold color from Plastic, any CSS color. */
  color: string;
  state: ChipState;
  /** Called with the next state in the cycle idle → sent → flash → idle. */
  onToggle?: (next: ChipState) => void;
};

/**
 * One climb in the wall sheet. Idle is an outline; sent inverts to solid ink;
 * flash (tapped twice) adds an inset double rule, the print-shop mark for "again".
 */
export function Chip({ grade, color, state, onToggle }: ChipProps) {
  const on = state !== 'idle';
  return (
    <button
      type="button"
      data-state={state}
      aria-label={`${grade}, ${SPOKEN[state]}`}
      onPointerDown={() => pressFeedback('tick')}
      onClick={() => onToggle?.(NEXT[state])}
      className={[
        'vekt-press relative grid h-16 min-w-16 place-items-center rounded-xs border px-3',
        on ? 'border-fg bg-fg text-bg' : 'border-hair-strong bg-transparent text-fg',
      ].join(' ')}
    >
      <span
        aria-hidden="true"
        className="absolute top-1.5 left-1.5 size-2.5"
        // Border follows the chip's text color so light and dark holds stay visible on both states.
        style={{ background: color, boxShadow: '0 0 0 1px color-mix(in oklch, currentColor 45%, transparent)' }}
      />
      <span className="vekt-mono text-xl leading-none font-medium tracking-tight">{grade}</span>
      {state === 'flash' && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-1 border-2 border-bg" />
      )}
    </button>
  );
}
