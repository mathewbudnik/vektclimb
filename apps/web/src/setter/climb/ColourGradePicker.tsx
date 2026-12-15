// Plastic's "Select colour & grade": a row of colour circles (UD, undecided, first) and a row of grades (V? first), each
// one tap. On a phone each row scrolls sideways; on a laptop they wrap, so nothing sits out of reach of a mouse. Used by
// the add-a-climb dialog and by the climb sheet's colour + grade row.
//
// In glass (wave 2): every circle and grade is a glass control with the kit's press, and the picked one turns white, as
// the setter's chips and segmented controls do (fields.tsx chip, Segmented). A colour sits as a disc inside its glass
// circle, so a picked colour shows a white ring round it.
import type { SetterColor, WallKind } from '@vekt/shared';
import { chip } from '../fields';
import { gradeLabel, gradesFor } from '../grades';
import { inkOn } from '../Swatch';

type Props = {
  colors: readonly SetterColor[];
  kind: WallKind;
  colorId: string | null;
  grade: number | null;
  onColor: (id: string | null) => void;
  onGrade: (grade: number | null) => void;
  disabled?: boolean;
};

/** Plastic's two letters for a colour: its first and last letter (Red RD, Black BK, Purple PE, Yellow YW). */
export const colourShort = (name: string): string => {
  const letters = name.replace(/[^a-z]/gi, '');
  return letters.length < 2 ? letters.toUpperCase() : `${letters[0]}${letters.at(-1)}`.toUpperCase();
};

/** A round glass control, white once picked. `.vekt-glass` is unlayered, so the picked and pressed fills need the important form. */
const circle =
  'vekt-glass grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-[12px] font-semibold text-[#B9B8C0] active:!bg-[var(--gk-fill-press)] disabled:cursor-default disabled:opacity-40 aria-pressed:!bg-[#F2F2F3] aria-pressed:!text-[#121214]';

// Each row scrolls sideways, which clips what spills past it: the glass lift (a 40 px shadow) would end in a hard dark
// band under the row, so the row's controls get a short lift that fits inside its padding.
const row = '-mx-1 -my-0.5 flex gap-2 overflow-x-auto px-1 py-2 [--gk-lift:0_2px_6px_rgb(0_0_0/0.35)] [scrollbar-width:none] lg:flex-wrap lg:overflow-visible';

export function ColourGradePicker({ colors, kind, colorId, grade, onColor, onGrade, disabled = false }: Props) {
  const grades: (number | null)[] = [null, ...gradesFor(kind)];
  return (
    <fieldset className="flex min-w-0 flex-col gap-3" disabled={disabled}>
      <div role="group" aria-label="Colour" className={row}>
        <button
          type="button"
          aria-pressed={colorId === null}
          aria-label="Undecided"
          className={circle}
          onClick={() => onColor(null)}
        >
          UD
        </button>
        {colors.map((k) => (
          <button
            key={k.id}
            type="button"
            aria-pressed={colorId === k.id}
            aria-label={k.name}
            title={k.name}
            className={circle}
            onClick={() => onColor(k.id)}
          >
            <span
              aria-hidden="true"
              className="grid size-[34px] place-items-center rounded-full text-[12px] font-semibold shadow-[inset_0_0_0_1px_rgb(255_255_255/0.18)]"
              style={{ background: k.hex2 ? `linear-gradient(135deg, ${k.hex} 50%, ${k.hex2} 50%)` : k.hex, color: inkOn(k.hex, k.hex2) }}
            >
              {colourShort(k.name)}
            </span>
          </button>
        ))}
      </div>
      <div role="group" aria-label="Grade" className={row}>
        {grades.map((n) => (
          <button
            key={n ?? 'none'}
            type="button"
            aria-pressed={grade === n}
            className={`${chip} min-w-11 shrink-0 tabular-nums`}
            onClick={() => onGrade(n)}
          >
            {gradeLabel(n, kind)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
