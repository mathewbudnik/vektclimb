// The Gym overview's two charts. Plastic's content, drawn quietly: climbs per grade as slim columns split by hold
// colour, and climbs per colour as ranked rows (dot, name, bar, count) so no colour name is ever cut short. No borders
// round the marks: a 1 px gap in the page colour separates the colours inside a column, and one baseline sits under
// all of them. Plain boxes sized in pixels, so they render the same on the server and need no chart library. Colours are
// the map's paint (packages/shared/src/holdColours.ts), so a pink here is the pink of the marks.
import { HOLD_PAINT, gradeLabelOf, holdFamily, holdFill, type WallKind } from '@vekt/shared';
import { verdict } from '../resetStats';
import { labelLift } from '../targets';
import type { Count, GradeBar, Paint } from './stats';

const ROOM = 112; // the tallest column, in pixels

export const fill = (p: Paint): string | undefined => holdFill(p.hex, p.hex2) ?? undefined;
/** Black is near the page's own colour, so its blocks and dots carry the marks' brighter edge. */
const edge = (p: Paint): string | undefined => (holdFamily(p.hex) === 'black' ? `inset 0 0 0 1px ${HOLD_PAINT.black.edge}` : undefined);
/** A grade short enough to sit under a column: "V4", and a route without its "5." ("10a", "In"). */
const short = (grade: number | null, kind: WallKind) => {
  const label = gradeLabelOf(grade, kind);
  return kind === 'rope' ? label.replace(/^5\./, '').replace('Intro', 'In') : label;
};
const px = (n: number, max: number) => (n === 0 ? 0 : Math.max(3, Math.round((n / max) * ROOM)));

type Props = {
  bars: GradeBar[];
  kind: WallKind;
  /** A set to compare against (the reset screen's Show previous set), at 30 %: behind the bars, or on top with `stackGhost`. */
  ghost?: GradeBar[];
  stackGhost?: boolean;
  /** Climbs per grade the targets ask for ("3": 4), marked on each column with Plastic's verdict. */
  targets?: Record<string, number> | null;
};

const keyOf = (grade: number | null) => (grade == null ? 'none' : String(grade));
const VERDICT = { on: 'on target', warning: 'a little off target', off: 'off target' } as const;
const DOT = { on: 'border-fg bg-bg', warning: 'border-ink-vermilion-text bg-bg', off: 'border-ink-vermilion-text bg-ink-vermilion-text' } as const;

/** One column's colours, the gym's first at the foot; the page shows through a 1 px gap. */
const Parts = ({ bar, kind, faded = false }: { bar: GradeBar; kind: WallKind; faded?: boolean }) => (
  <>
    {bar.parts.map((p) => (
      <div
        key={p.paint.key}
        data-colour={p.paint.key}
        title={`${gradeLabelOf(bar.grade, kind)} ${p.paint.name}: ${p.count}${faded ? ' before' : ''}`}
        className={`min-h-px w-full ${p.paint.hex == null ? 'bg-hair-strong' : ''}`}
        style={{ flexGrow: p.count, flexBasis: 0, background: fill(p.paint), boxShadow: edge(p.paint), opacity: faded ? 0.3 : undefined }}
      />
    ))}
  </>
);

export function GradeChart({ bars, kind, ghost, stackGhost = false, targets = null }: Props) {
  // Every grade either set has, in order, no grade last: a grade only the previous set had still gets its column.
  const byKey = new Map(bars.map((b) => [keyOf(b.grade), b]));
  const ghostBy = new Map((ghost ?? []).map((b) => [keyOf(b.grade), b]));
  const grades = [...new Set([...bars, ...(ghost ?? [])].map((b) => b.grade))].sort((a, b) => (a == null ? 1 : b == null ? -1 : a - b));
  const cols = grades.map((grade) => {
    const key = keyOf(grade);
    const bar = byKey.get(key) ?? { grade, total: 0, parts: [] };
    const old = ghostBy.get(key);
    const total = bar.total + (stackGhost ? (old?.total ?? 0) : 0);
    const want = targets?.[key] ?? 0;
    return { key, bar, old, total, want, verdict: want > 0 ? verdict(total, want) : null };
  });
  const max = Math.max(1, ...cols.map((c) => Math.max(c.total, c.old?.total ?? 0, c.want)));
  const said = cols.filter((c) => c.total > 0).map((c) => `${gradeLabelOf(c.bar.grade, kind)} ${c.total}`).join(', ');
  return (
    <div className="overflow-x-auto">
      <div role="img" aria-label={`Climbs per grade, split by hold colour: ${said}`} className="min-w-fit">
        {/* A target dot can stand above its column and lift the count over it: room for that too. */}
        <div className="flex items-end gap-1.5 border-b border-hair-strong" style={{ height: `${ROOM + (targets ? 32 : 20)}px` }}>
          {cols.map(({ key, bar, old, total, want, verdict: v }) => {
            const barPx = px(total, max);
            const dotPx = v ? px(want, max) : null;
            return (
              <div key={key} className={`relative flex h-full flex-1 flex-col items-center justify-end gap-1 ${kind === 'rope' ? 'min-w-6' : 'min-w-5'}`}>
                <span className="text-[11px] font-medium tabular-nums text-fg-muted" style={{ marginBottom: labelLift(Math.max(barPx, old && !stackGhost ? px(old.total, max) : 0), dotPx === null ? null : dotPx + 4) }}>
                  {total || ''}
                </span>
                <div className="relative flex w-full max-w-6 flex-col justify-end" style={{ height: `${Math.max(barPx, old && !stackGhost ? px(old.total, max) : 0)}px` }}>
                  {old && !stackGhost && (
                    <div data-ghost="behind" className="absolute inset-x-0 bottom-0 flex flex-col-reverse gap-px overflow-hidden rounded-t-[3px]" style={{ height: `${px(old.total, max)}px` }}>
                      <Parts bar={old} kind={kind} faded />
                    </div>
                  )}
                  <div className="relative flex w-full flex-col-reverse gap-px overflow-hidden rounded-t-[3px]" style={{ height: `${barPx}px` }}>
                    <Parts bar={bar} kind={kind} />
                    {old && stackGhost && (
                      <div data-ghost="stacked" className="flex w-full flex-col-reverse gap-px" style={{ flexGrow: old.total, flexBasis: 0 }}>
                        <Parts bar={old} kind={kind} faded />
                      </div>
                    )}
                  </div>
                </div>
                {v && dotPx !== null && (
                  <span
                    title={`${gradeLabelOf(bar.grade, kind)} ${VERDICT[v]} (${total} of ${want})`}
                    className={`absolute left-1/2 size-2 -translate-x-1/2 rounded-full border-2 ${DOT[v]}`}
                    style={{ bottom: `${dotPx - 4}px` }}
                  />
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-1.5 flex gap-1.5">
          {cols.map(({ key, bar }) => (
            <span key={key} className={`flex-1 whitespace-nowrap text-center text-[11px] tabular-nums text-fg-muted ${kind === 'rope' ? 'min-w-6' : 'min-w-5'}`}>
              {short(bar.grade, kind)}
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
            <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ring-1 ring-hair-strong ${c.paint.hex == null ? 'bg-tile' : ''}`} style={{ background: fill(c.paint), boxShadow: edge(c.paint) }} />
            <span className="truncate">{c.paint.name}</span>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden="true">
            <span data-colour={c.paint.key} className={`block h-full rounded-full shadow-[inset_0_0_0_1px_var(--color-hair-strong)] ${c.paint.hex == null ? 'bg-hair-strong' : ''}`} style={{ width: `${(c.count / max) * 100}%`, background: fill(c.paint), boxShadow: edge(c.paint) }} />
          </span>
          <span className="text-right text-[13px] tabular-nums text-fg-muted">{c.count}</span>
        </li>
      ))}
    </ul>
  );
}
