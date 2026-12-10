// Plastic's "Select colour & grade": a row of colour circles (UD, undecided, first) and a row of grades (V? first), each
// one tap. On a phone each row scrolls sideways; on a laptop they wrap, so nothing sits out of reach of a mouse. Used by the add-a-climb dialog and by the climb sheet's colour + grade row.
import type { SetterColor, WallKind } from '@vekt/shared';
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

const ring = 'aria-pressed:ring-2 aria-pressed:ring-fg aria-pressed:ring-offset-2 aria-pressed:ring-offset-bg';

export function ColourGradePicker({ colors, kind, colorId, grade, onColor, onGrade, disabled = false }: Props) {
  const grades: (number | null)[] = [null, ...gradesFor(kind)];
  return (
    <fieldset className="flex min-w-0 flex-col gap-3" disabled={disabled}>
      <div role="group" aria-label="Colour" className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1.5 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible">
        <button
          type="button"
          aria-pressed={colorId === null}
          aria-label="Undecided"
          className={`grid size-11 shrink-0 place-items-center rounded-full border-2 border-hair-strong bg-bg text-caption font-semibold text-fg-muted disabled:opacity-50 ${ring}`}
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
            className={`grid size-11 shrink-0 place-items-center rounded-full border border-hair-strong text-caption font-semibold disabled:opacity-50 ${ring}`}
            style={{ background: k.hex2 ? `linear-gradient(135deg, ${k.hex} 50%, ${k.hex2} 50%)` : k.hex, color: inkOn(k.hex, k.hex2) }}
            onClick={() => onColor(k.id)}
          >
            {colourShort(k.name)}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Grade" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible">
        {grades.map((n) => (
          <button
            key={n ?? 'none'}
            type="button"
            aria-pressed={grade === n}
            className="min-h-11 min-w-11 shrink-0 rounded-lg px-2 text-body font-semibold tabular-nums text-fg-muted aria-pressed:bg-fg aria-pressed:text-bg disabled:opacity-50"
            onClick={() => onGrade(n)}
          >
            {gradeLabel(n, kind)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
