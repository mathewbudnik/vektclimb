import { TIERS } from '@vekt/shared/tiers';
import { pressFeedback } from '../design/haptics';
import type { TierName } from './model';

type Props = {
  tier: TierName;
  onChange: (t: TierName) => void;
  /** Band per tier, e.g. `V3–4`, and how many climbs on the floor sit in it. */
  bands: Record<TierName, string>;
  counts: Record<TierName, number>;
};

const label = (t: TierName) => t.charAt(0) + t.slice(1).toLowerCase();

/** Strava's filter pills: which tier's climbs and territory the map shows. */
export function TierSelector({ tier, onChange, bands, counts }: Props) {
  return (
    <div role="radiogroup" aria-label="Tier" className="flex gap-2 overflow-x-auto">
      {TIERS.map((t) => {
        const on = t === tier;
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={on}
            title={`${counts[t]} climbs`}
            onPointerDown={(e) => {
              e.stopPropagation();
              pressFeedback('tick');
            }}
            onClick={() => onChange(t)}
            className={[
              'vekt-press flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[14px] shadow-sm',
              on ? 'border-fg bg-fg text-bg' : 'border-hair-strong bg-bg text-fg',
            ].join(' ')}
          >
            <span className="font-bold">{label(t)}</span>
            <span className={on ? 'opacity-80' : 'text-fg-muted'}>{bands[t]}</span>
          </button>
        );
      })}
    </div>
  );
}
