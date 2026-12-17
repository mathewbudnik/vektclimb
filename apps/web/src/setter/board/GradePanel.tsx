// The panel for the boulder you tapped on the wall (round 4 A with round 6 A's grades, owner 2026-12-15): the boulder
// small in its colour, Finished, V0 to V8 as one row of big buttons with a dot for each still needed (amber when over
// plan), V9 to V13 as a small row under them, and the gym's colours. No words beyond the grades and Finished.
import { useState, type CSSProperties } from 'react';
import { SETTER_STATUS, holdFamily, holdFill, holdLook, type SetterClimb, type SetterColor } from '@vekt/shared';
import { RemixIcon } from '../../design/remixIcons';
import { spotKey, type Spot } from './mapSpots';

const COMMON = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const RARE = [9, 10, 11, 12, 13];
const AMBER = '#FFB020';

type Props = {
  spot: Spot;
  /** The boulder on the spot, with anything just tapped over it; null for an empty spot. */
  climb: SetterClimb | null;
  /** A grade picked before the boulder has a colour (saved with the colour). */
  draftGrade: number | null;
  left: Record<number, number>;
  over: Record<number, number>;
  colors: SetterColor[];
  /** Who holds the boulder, when it isn't you. */
  holderInitials: string | null;
  busy: boolean;
  onGrade(g: number): void;
  onColour(c: SetterColor): void;
  onFinished(): void;
};

/** A filled grade or chip in the map's paint for the hold colour and its ink; black gets a white edge, so it never reads as empty. */
const fillOf = (hex: string | null): CSSProperties => {
  if (!hex) return { background: '#F2F2F3', color: '#121214' };
  const look = holdLook(hex);
  return { background: look.background, color: look.color, boxShadow: look.family === 'black' ? `inset 0 0 0 1.5px ${look.edge}` : undefined };
};

const swatchBg = (c: SetterColor): string => holdFill(c.hex, c.hex2) ?? c.hex;

export function GradePanel({ spot, climb, draftGrade, left, over, colors, holderInitials, busy, onGrade, onColour, onFinished }: Props) {
  const colour = climb?.colorId ? colors.find((c) => c.id === climb.colorId) : undefined;
  const hex = colour ? colour.hex : null;
  const grade = draftGrade ?? climb?.grade ?? null;
  const ready = !!climb && climb.grade != null && climb.colorId != null && climb.stretch != null;
  const done = !!climb && climb.status >= SETTER_STATUS.COMPLETE;
  const label = (g: number) => `V${g}, ${left[g] ? `${left[g]} still needed` : over[g] ? `${over[g]} over plan` : 'on plan'}`;
  const mini: CSSProperties = hex ? fillOf(hex) : grade != null ? { background: '#D9D8DE', color: '#16141C' } : { border: '1.5px dashed rgb(255 255 255 / 0.5)' };

  return (
    <div data-grade-panel={spotKey(spot)} aria-busy={busy || undefined} role="group" aria-label="Grade and colour" className="vekt-glass-menu pointer-events-auto w-full max-w-[420px] rounded-[28px] px-[10px] pt-[10px] pb-2 text-[#F2F2F3]">
      <div className="flex min-h-[34px] items-center justify-between px-1 pb-2">
        <span className="flex items-center">
          <span data-mini className="inline-grid h-[30px] min-w-[46px] place-items-center rounded-[9px] px-[9px] text-[15px] font-semibold tabular-nums transition-colors duration-200" style={mini}>
            {grade != null ? `V${grade}` : ''}
          </span>
          {holderInitials && (
            <span data-holder className="ml-2 rounded-full bg-white/[0.14] px-[9px] py-1 text-[13px] font-medium">
              {holderInitials}
            </span>
          )}
        </span>
        <FinishedButton ready={ready} done={done} onFinished={onFinished} />
      </div>
      <div className="grid grid-cols-9 gap-[5px] pt-[2px] pb-1">
        {COMMON.map((g) => {
          const on = g === grade;
          const need = left[g] ?? 0;
          return (
            <button
              key={g}
              type="button"
              data-g={g}
              data-size="big"
              aria-label={label(g)}
              aria-pressed={on}
              onClick={() => onGrade(g)}
              className={`vekt-press flex h-[54px] flex-col items-center justify-center gap-[5px] rounded-[14px] shadow-[inset_0_1px_0_rgb(255_255_255/0.14)] transition-transform duration-200 ${need ? 'bg-white/[0.13] text-[#F2F2F3]' : 'bg-white/[0.08] text-[#A9A8B0]'} ${on ? 'scale-[1.06]' : ''}`}
              style={on ? fillOf(hex) : undefined}
            >
              <b className="text-[19px] leading-none font-semibold tracking-[-0.01em]">
                <span className="mr-px opacity-50">V</span>
                {g}
              </b>
              <span className="flex h-[5px] items-center gap-[3px]">
                {need
                  ? Array.from({ length: Math.min(3, need) }, (_, i) => <i key={i} data-dot="need" className="size-[5px] rounded-full bg-current opacity-75" />)
                  : over[g]
                    ? <i data-dot="over" className="size-[5px] rounded-full" style={{ background: AMBER }} />
                    : null}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex justify-end gap-[2px] pb-[2px]">
        {RARE.map((g) => {
          const on = g === grade;
          return (
            <button
              key={g}
              type="button"
              data-g={g}
              data-size="small"
              aria-label={label(g)}
              aria-pressed={on}
              onClick={() => onGrade(g)}
              className="vekt-press h-[30px] rounded-[15px] px-[9px] text-[13px] font-medium text-[#A9A8B0]"
              style={on ? fillOf(hex) : undefined}
            >
              <span className="mr-px opacity-50">V</span>
              {g}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-1 px-1 pt-[10px] pb-1">
        {colors.map((c) => {
          const on = c.id === climb?.colorId;
          const dark = holdFamily(c.hex) === 'black';
          return (
            <button
              key={c.id}
              type="button"
              data-colour={c.name}
              aria-label={c.name}
              aria-pressed={on}
              onClick={() => onColour(c)}
              className="vekt-press relative size-[30px] shrink-0 rounded-full"
              style={{ background: swatchBg(c), boxShadow: dark ? `inset 0 0 0 1.5px ${holdLook(c.hex).edge}` : 'inset 0 1px 0 rgb(255 255 255 / 0.45), 0 2px 6px rgb(0 0 0 / 0.35)' }}
            >
              {on && <span aria-hidden="true" className="absolute -inset-[5px] rounded-full shadow-[0_0_0_2px_#F2F2F3]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Finished: marks the boulder finished (or not, once it is); without a grade and a colour it shakes instead. */
function FinishedButton({ ready, done, onFinished }: { ready: boolean; done: boolean; onFinished(): void }) {
  const [shake, setShake] = useState(false);
  const press = () => {
    if (ready) return onFinished();
    setShake(true);
    setTimeout(() => setShake(false), 400);
  };
  return (
    <button
      type="button"
      data-finished
      aria-disabled={!ready}
      aria-pressed={done}
      onClick={press}
      className={`vekt-press flex h-[34px] items-center gap-1 rounded-full px-[13px] text-[14px] font-medium shadow-[inset_0_1px_0_rgb(255_255_255/0.18)] ${done ? 'bg-[#F2F2F3] text-[#121214]' : 'bg-white/10'} ${ready ? '' : 'opacity-40'} ${shake ? 'vekt-shake' : ''}`}
    >
      {done && <RemixIcon name="check" className="size-[16px]" />}
      Finished
    </button>
  );
}
