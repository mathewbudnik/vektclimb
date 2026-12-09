// The Gym overview's two charts. Plastic's content, drawn quietly: climbs per grade as slim columns split by hold
// colour, and climbs per colour as ranked rows (dot, name, bar, count) so no colour name is ever cut short. No borders
// round the marks: a 1 px gap in the page colour separates the colours inside a column, and one baseline sits under
// all of them. Plain boxes sized in pixels, so they render the same on the server and need no chart library.
import { gradeLabelOf, type WallKind } from '@vekt/shared';
import type { Count, GradeBar, Paint } from './stats';

const ROOM = 112; // the tallest column, in pixels

export const fill = (p: Paint): string | undefined => (p.hex == null ? undefined : p.hex2 ? `linear-gradient(135deg, ${p.hex} 50%, ${p.hex2} 50%)` : p.hex);
/** A grade short enough to sit under a column: "V4", and a route without its "5." ("10a", "In"). */
const short = (grade: number | null, kind: WallKind) => {
  const label = gradeLabelOf(grade, kind);
  return kind === 'rope' ? label.replace(/^5\./, '').replace('Intro', 'In') : label;
};
const px = (n: number, max: number) => (n === 0 ? 0 : Math.max(3, Math.round((n / max) * ROOM)));

export function GradeChart({ bars, kind }: { bars: GradeBar[]; kind: WallKind }) {
  const max = Math.max(1, ...bars.map((b) => b.total));
  const said = bars.filter((b) => b.total > 0).map((b) => `${gradeLabelOf(b.grade, kind)} ${b.total}`).join(', ');
  return (
    <div className="overflow-x-auto">
      <div role="img" aria-label={`Climbs per grade, split by hold colour: ${said}`} className="min-w-fit">
        <div className="flex items-end gap-1.5 border-b border-hair-strong" style={{ height: `${ROOM + 20}px` }}>
          {bars.map((b) => (
            <div key={b.grade ?? 'none'} className={`flex h-full flex-1 flex-col items-center justify-end gap-1 ${kind === 'rope' ? 'min-w-6' : 'min-w-5'}`}>
              <span className="text-[11px] font-medium tabular-nums text-fg-muted">{b.total || ''}</span>
              {/* The gym's first colour at the foot of the column, as in Plastic's chart; the page shows through a 1 px gap. */}
              <div className="flex w-full max-w-6 flex-col-reverse gap-px overflow-hidden rounded-t-[3px]" style={{ height: `${px(b.total, max)}px` }}>
                {b.parts.map((p) => (
                  <div
                    key={p.paint.key}
                    data-colour={p.paint.key}
                    title={`${gradeLabelOf(b.grade, kind)} ${p.paint.name}: ${p.count}`}
                    className={`min-h-px w-full ${p.paint.hex == null ? 'bg-hair-strong' : ''}`}
                    style={{ flexGrow: p.count, flexBasis: 0, background: fill(p.paint) }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex gap-1.5">
          {bars.map((b) => (
            <span key={b.grade ?? 'none'} className={`flex-1 whitespace-nowrap text-center text-[11px] tabular-nums text-fg-muted ${kind === 'rope' ? 'min-w-6' : 'min-w-5'}`}>
              {short(b.grade, kind)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ColourChart({ colours }: { colours: Count[] }) {
  const max = Math.max(1, ...colours.map((c) => c.count));
  return (
    <ul className="flex flex-col gap-2" aria-label="Climbs per hold colour">
      {colours.map((c) => (
        <li key={c.paint.key} className="grid grid-cols-[5.5rem_1fr_2rem] items-center gap-3" title={`${c.paint.name}: ${c.count}`}>
          <span className="flex min-w-0 items-center gap-2 text-[13px]">
            {/* The ring keeps black and white holds apart from the page in both themes. */}
            <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ring-1 ring-hair-strong ${c.paint.hex == null ? 'bg-tile' : ''}`} style={{ background: fill(c.paint) }} />
            <span className="truncate">{c.paint.name}</span>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-tile" aria-hidden="true">
            <span data-colour={c.paint.key} className={`block h-full rounded-full shadow-[inset_0_0_0_1px_var(--color-hair-strong)] ${c.paint.hex == null ? 'bg-hair-strong' : ''}`} style={{ width: `${(c.count / max) * 100}%`, background: fill(c.paint) }} />
          </span>
          <span className="text-right text-[13px] tabular-nums text-fg-muted">{c.count}</span>
        </li>
      ))}
    </ul>
  );
}
