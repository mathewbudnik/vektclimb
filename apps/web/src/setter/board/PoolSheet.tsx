// The pool as a sheet: the wall's unclaimed slots by grade, each marked with what taking it would warn about. Tap a slot,
// then one style chip (or "Place without a style") and it is placed.
import { useMemo, useState, type ReactNode } from 'react';
import type { SetterDay } from '@vekt/shared';
import { pill } from '../../design/pill';
import { gradeLabel } from '../grades';
import { Swatch } from '../WallScreen';
import { STYLE_GROUPS, poolOf, styleLabel, wouldWarn, type DayWall } from './board';

/** A bottom sheet on a phone, a centred card on a laptop. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative flex max-h-[85dvh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-t-2xl bg-bg p-5 lg:rounded-2xl">{children}</div>
    </div>
  );
}

/** The twelve style chips; one tap picks. */
export function StyleChips({ onPick, current }: { onPick: (tag: string) => void; current?: string | undefined }) {
  return (
    <div className="flex flex-col gap-3">
      {STYLE_GROUPS.map((g) => (
        <fieldset key={g.label} className="flex flex-col gap-2">
          <legend className="pb-1 text-[13px] font-semibold text-fg-muted">{g.label}</legend>
          <div className="flex flex-wrap gap-2">
            {g.tags.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={current === t}
                onClick={() => onPick(t)}
                className="vekt-press min-h-11 rounded-full border border-hair-strong px-4 text-[15px] font-semibold capitalize aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg"
              >
                {styleLabel(t)}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

type Props = {
  day: SetterDay;
  wall: DayWall;
  stretch: number;
  pos: number;
  busy: boolean;
  onTake: (climbId: string, tag: string | null) => void;
  onClose: () => void;
};

export function PoolSheet({ day, wall, stretch, pos, busy, onTake, onClose }: Props) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const colors = new Map(day.colors.map((c) => [c.id, c]));
  const pool = poolOf(wall);
  const warnings = useMemo(() => new Map(pool.map((c) => [c.id, wouldWarn(day, c.id, stretch, pos)])), [day, pool, stretch, pos]);
  // The slot may be taken by someone else while the sheet is open; then it is no longer picked.
  const picked = pool.find((c) => c.id === pickedId) ?? null;

  if (picked) {
    return (
      <Sheet label="Pick a style" onClose={onClose}>
        <h2 className="flex items-center gap-2 text-[17px] font-semibold">
          <Swatch color={colors.get(picked.colorId ?? '')} />
          {colors.get(picked.colorId ?? '')?.name} {gradeLabel(picked.grade)}
        </h2>
        <StyleChips onPick={(t) => onTake(picked.id, t)} />
        <button type="button" className={pill} disabled={busy} onClick={() => onTake(picked.id, null)}>
          Place without a style
        </button>
        <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" onClick={() => setPickedId(null)}>
          Back to the pool
        </button>
      </Sheet>
    );
  }
  return (
    <Sheet label="The pool" onClose={onClose}>
      <h2 className="text-[17px] font-semibold">{wall.name}: place {pos + 1} of stretch {stretch + 1}</h2>
      {pool.length === 0 && <p className="text-[15px] text-fg-muted">Nothing is left in the pool.</p>}
      <ul className="flex flex-col">
        {pool.map((c) => {
          const w = warnings.get(c.id) ?? [];
          return (
            <li key={c.id} className="border-b border-hair last:border-0">
              <button type="button" className="vekt-press flex min-h-12 w-full items-center gap-3 py-2 text-left" onClick={() => setPickedId(c.id)}>
                <Swatch color={colors.get(c.colorId ?? '')} />
                <span className="w-9 text-[17px] font-semibold tabular-nums">{gradeLabel(c.grade)}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] text-fg-muted">{colors.get(c.colorId ?? '')?.name ?? 'No colour'}</span>
                  {w.length > 0 && (
                    <span className="text-[13px] text-ink-vermilion-text">
                      <span className="font-bold" aria-hidden="true">! </span>
                      {w[0]!.text}
                      {w.length > 1 && ` and ${w.length - 1} more`}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}
