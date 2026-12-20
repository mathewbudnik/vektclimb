// The map's Filters: a bottom sheet over the map, and the tool button that opens it.
import { useEffect, useMemo, useRef } from 'react';
import { STYLE_IDS, gradeLabelOf, holdName, type GymClimb, type StyleId } from '@vekt/shared';
import { Segmented } from '../design/Segmented';
import { skillLabel } from '../log/tags';
import { holdLook } from '../map/holdLook';
import { ToolButton } from '../map/ToolButton';
import { activeCount, cleared, filterClimbs, type ClimbFilter } from './climbFilter';

/** The map tool: names how many choices are on, and shows the count in a small badge. */
export function FilterButton({ count, onClick }: { count: number; onClick(): void }) {
  return (
    <div className="relative">
      <ToolButton icon="filter" label={count > 0 ? `Filters, ${count} on` : 'Filters'} data-open-filters onClick={onClick} />
      {count > 0 && (
        <span aria-hidden="true" className="pointer-events-none absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-fg text-[12px] leading-none font-semibold text-bg tabular-nums">
          {count}
        </span>
      )}
    </div>
  );
}

const ORDERS = [
  { value: 'wall', label: 'Left to right' },
  { value: 'grade', label: 'By grade' },
] as const;

const toggle = (list: string[], v: string): string[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const chip = (on: boolean) =>
  `vekt-press flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] ring-1 ring-inset ${on ? 'bg-bg font-semibold text-yours ring-yours' : 'text-fg-muted ring-hair-strong'}`;

/** A change built from the stored filter, so a saved choice the gym has no climbs for this week isn't lost by an edit. */
export const changeFrom = (base: ClimbFilter, over: Partial<ClimbFilter>): ClimbFilter => ({ ...base, ...over });

const isStyle = (t: string): t is StyleId => (STYLE_IDS as readonly string[]).includes(t);

type Props = {
  /** What narrows the map now: the stored choice less colours and tags no climb has. Shown, and counted. */
  filter: ClimbFilter;
  /** The stored choice, which every change is built from. Defaults to `filter`. */
  base?: ClimbFilter;
  climbs: GymClimb[];
  signedIn: boolean;
  /** Your sends, for "Unsent only" and the count. */
  sent?: ReadonlySet<string>;
  onChange(f: ClimbFilter): void;
  onClose(): void;
};

export function FilterSheet({ filter, base = filter, climbs, signedIn, sent, onChange, onClose }: Props) {
  const sheet = useRef<HTMLElement>(null);
  const dismiss = useRef(onClose);
  dismiss.current = onClose;

  useEffect(() => {
    sheet.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    // Capture, so Escape closes this sheet and nothing under it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return (e.stopPropagation(), dismiss.current());
      if (e.key !== 'Tab') return;
      const stops = [...(sheet.current?.querySelectorAll<HTMLElement>('button:not(:disabled), select') ?? [])];
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
      else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  const real = useMemo(() => climbs.filter((c) => !c.isFeature), [climbs]);
  // Each grade is labelled the way a climb on it is (V4, 5.10b), plus any saved bound no climb has.
  const grades = useMemo(() => {
    const labels = new Map<number, string>();
    for (const c of real) if (c.gradeNumeric !== null && !labels.has(c.gradeNumeric)) labels.set(c.gradeNumeric, c.grade);
    for (const g of [filter.gradeMin, filter.gradeMax]) if (g !== null && !labels.has(g)) labels.set(g, gradeLabelOf(g, 'boulder'));
    return [...labels].sort((a, b) => a[0] - b[0]);
  }, [real, filter.gradeMin, filter.gradeMax]);
  const colors = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of real) for (const hex of [c.holdColor, c.holdColor2]) if (hex) seen.set(holdName(hex), seen.get(holdName(hex)) ?? hex);
    return [...seen];
  }, [real]);
  const tags = useMemo(() => [...new Set(real.flatMap((c) => c.tags))].filter(isStyle), [real]);
  const count = useMemo(() => filterClimbs(real, filter, { sent: signedIn ? sent : undefined, now: Date.now() }).length, [real, filter, sent, signedIn]);

  const set = (over: Partial<ClimbFilter>) => onChange(changeFrom(base, over));
  // Clear drops the narrowing choices and keeps the order, as the "Clear filters" link does.
  const idle = activeCount(filter, signedIn) === 0 && !filter.unsent;
  const gradeSelect = (label: string, value: number | null, pick: (n: number | null) => void) => (
    <label className="flex flex-1 flex-col gap-1 text-[13px] text-fg-muted">
      {label}
      <select
        value={value ?? ''}
        onChange={(e) => pick(e.target.value === '' ? null : Number(e.target.value))}
        className="min-h-11 rounded-xl bg-tile px-3 text-[15px] text-fg ring-1 ring-inset ring-hair-strong"
      >
        <option value="">Any</option>
        {grades.map(([g, label]) => (
          <option key={g} value={g}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
  const heading = 'mt-5 mb-2 text-[13px] font-semibold text-fg-muted';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-fg/40 lg:items-center" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="filters-title"
        data-filter-sheet
        className="max-h-[85dvh] w-full max-w-[440px] overflow-y-auto rounded-t-2xl border border-hair-strong bg-tile px-4 pt-4 pb-[max(env(safe-area-inset-bottom),1rem)] lg:rounded-2xl lg:pb-4"
      >
        <div className="flex items-center justify-between">
          <h2 id="filters-title" className="text-[22px] leading-[1.2] font-semibold">
            Filters
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="vekt-press -mr-2 flex size-11 items-center justify-center rounded-full text-fg-muted">
            ×
          </button>
        </div>

        <h3 className={heading}>Grade</h3>
        <div className="flex gap-3">
          {gradeSelect('From', filter.gradeMin, (n) => set({ gradeMin: n, gradeMax: n !== null && base.gradeMax !== null && base.gradeMax < n ? n : base.gradeMax }))}
          {gradeSelect('To', filter.gradeMax, (n) => set({ gradeMax: n, gradeMin: n !== null && base.gradeMin !== null && base.gradeMin > n ? n : base.gradeMin }))}
        </div>

        <h3 className={heading}>Colour</h3>
        <div className="flex flex-wrap gap-2">
          {colors.map(([name, hex]) => {
            const on = filter.colors.includes(name);
            return (
              <button key={name} type="button" aria-pressed={on} onClick={() => set({ colors: toggle(base.colors, name) })} className={chip(on)}>
                <span aria-hidden="true" className="size-4 rounded-full ring-1 ring-hair-strong" style={{ background: holdLook(hex).background }} />
                {name}
              </button>
            );
          })}
        </div>

        <h3 className={heading}>Show</h3>
        <div className="flex flex-wrap gap-2">
          {signedIn && (
            <button type="button" aria-pressed={filter.unsent} onClick={() => set({ unsent: !filter.unsent })} className={chip(filter.unsent)}>
              Unsent only
            </button>
          )}
          <button type="button" aria-pressed={filter.newOnly} onClick={() => set({ newOnly: !filter.newOnly })} className={chip(filter.newOnly)}>
            New this week
          </button>
        </div>

        {tags.length > 0 && (
          <>
            <h3 className={heading}>Tags</h3>
            <div className="flex flex-wrap gap-2">
              {tags.map((t) => {
                const on = filter.tags.includes(t);
                return (
                  <button key={t} type="button" aria-pressed={on} onClick={() => set({ tags: toggle(base.tags, t) })} className={chip(on)}>
                    {skillLabel(t)}
                  </button>
                );
              })}
            </div>
          </>
        )}

        <h3 className={heading}>Order on a wall</h3>
        <Segmented label="Order on a wall" value={filter.order} options={ORDERS} onChange={(order) => set({ order })} />

        <div className="mt-6 flex gap-3">
          <button type="button" disabled={idle} onClick={() => onChange(cleared(filter))} className="vekt-press min-h-12 px-4 text-[15px] text-fg-muted disabled:opacity-40">
            Clear
          </button>
          <button type="button" onClick={onClose} className={`vekt-cta min-h-12 flex-1 text-[17px] ${count === 0 ? 'opacity-60' : ''}`}>
            {count === 0 ? 'No climbs match' : `Show ${count} ${count === 1 ? 'climb' : 'climbs'}`}
          </button>
        </div>
      </section>
    </div>
  );
}
