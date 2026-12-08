// The colour × grade count grid, shared by the Reset screen and Plan the day.
import type { SetterColor, WallKind } from '@vekt/shared';
import { gradeLabel, nClimbs } from './grades';
import { gradeColumns, totalOf, type Counts } from './plan';
import { Swatch } from './Swatch';

/**
 * `maxGrade`: the highest grade column (at least V10); higher grades the counts already hold get a column too. A rope
 * wall (`kind`) gets every route grade in one row that scrolls sideways inside the grid, not the page.
 */
export function CountGrid({ colors, counts, maxGrade, onChange, kind = 'boulder' }: { colors: SetterColor[]; counts: Counts; maxGrade: number; onChange: (next: Counts) => void; kind?: WallKind }) {
  const cols = gradeColumns(maxGrade, counts, kind);
  const none = kind === 'rope' ? '5.?' : 'V?';
  const set = (colorId: string, col: string, n: number) => onChange({ ...counts, [colorId]: { ...counts[colorId], [col]: Math.max(0, Math.min(40, n)) } });
  return (
    <ul className="flex flex-col divide-y divide-hair border-y border-hair">
      {colors.map((k) => (
        <li key={k.id} className="py-3">
          <p className="mb-2 flex items-center gap-2 text-[15px] font-semibold">
            <Swatch color={k} />
            {k.name}
            <span className="ml-auto text-[13px] font-normal text-fg-muted tabular-nums">{nClimbs(totalOf({ [k.id]: counts[k.id] ?? {} }))}</span>
          </p>
          <div className={kind === 'rope' ? 'flex gap-1.5 overflow-x-auto pb-1' : 'grid grid-cols-6 gap-1.5 sm:grid-cols-12'}>
            {cols.map((col) => (
              <label key={col} className={`flex flex-col items-center gap-0.5 text-[12px] text-fg-muted ${kind === 'rope' ? 'w-14 shrink-0' : ''}`}>
                {col === 'none' ? none : gradeLabel(Number(col), kind)}
                <input
                  aria-label={`${k.name} ${col === 'none' ? 'no grade' : gradeLabel(Number(col), kind)}`}
                  className="h-10 w-full rounded-lg border border-hair-strong bg-bg text-center text-[16px] tabular-nums text-fg outline-none focus:border-fg"
                  inputMode="numeric"
                  value={counts[k.id]?.[col] || ''}
                  placeholder="0"
                  onChange={(e) => set(k.id, col, Number(e.target.value.replace(/\D/g, '')) || 0)}
                />
              </label>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}
