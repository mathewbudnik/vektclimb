// The colour × grade count grid, shared by the Reset screen and Plan the day.
import type { SetterColor } from '@vekt/shared';
import { gradeLabel, nClimbs } from './grades';
import { totalOf, type Counts } from './plan';
import { Swatch } from './WallScreen';

/** V0–V10, any higher grade the counts already hold, then no grade. */
const columnsOf = (counts: Counts) => {
  const high = new Set(Object.values(counts).flatMap((row) => Object.keys(row).filter((k) => k !== 'none' && Number(k) > 10)));
  return [...Array.from({ length: 11 }, (_, g) => String(g)), ...[...high].sort((a, b) => Number(a) - Number(b)), 'none'];
};

export function CountGrid({ colors, counts, onChange }: { colors: SetterColor[]; counts: Counts; onChange: (next: Counts) => void }) {
  const cols = columnsOf(counts);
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
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
            {cols.map((col) => (
              <label key={col} className="flex flex-col items-center gap-0.5 text-[12px] text-fg-muted">
                {col === 'none' ? 'V?' : gradeLabel(Number(col))}
                <input
                  aria-label={`${k.name} ${col === 'none' ? 'no grade' : gradeLabel(Number(col))}`}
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
