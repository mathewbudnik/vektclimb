import { TIERS } from '@vekt/shared/tiers';
import { useRef } from 'react';
import { ChipRow } from '../design/ChipRow';
import { pressFeedback } from '../design/haptics';
import type { TierName } from './model';

type Props = {
  tier: TierName;
  onChange: (t: TierName) => void;
  /** Band per tier, e.g. `V3–4`. */
  bands: Record<TierName, string>;
};

const label = (t: TierName) => t.charAt(0) + t.slice(1).toLowerCase();

/**
 * Strava's filter pills: which tier's climbs and territory the map shows. A radio group as the
 * ARIA pattern has it: the checked pill is the one tab stop, and the arrow keys move to the next
 * or previous tier, selecting it as they go.
 */
export function TierSelector({ tier, onChange, bands }: Props) {
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation(); // the arrows turn the map elsewhere: not from here
    const next = (TIERS.indexOf(tier) + step + TIERS.length) % TIERS.length;
    onChange(TIERS[next]!);
    radios.current[next]?.focus();
  };
  return (
    <ChipRow label="Tier" role="radiogroup" activeIndex={TIERS.indexOf(tier)} onKeyDown={onKeyDown}>
      {TIERS.map((t, i) => {
        const on = t === tier;
        return (
          <button
            key={t}
            ref={(el) => {
              radios.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onPointerDown={(e) => {
              e.stopPropagation();
              pressFeedback('tick');
            }}
            onClick={() => onChange(t)}
            className={[
              'vekt-press flex min-h-11 shrink-0 snap-start items-center gap-1 rounded-full border px-2.5 text-[12.5px] shadow-sm sm:gap-1.5 sm:px-3.5 sm:text-[14px]',
              on ? 'border-fg bg-fg text-bg' : 'border-hair-strong bg-tile text-fg',
            ].join(' ')}
          >
            <span className="font-bold">{label(t)}</span>
            <span className={on ? 'opacity-80' : 'text-fg-muted'}>{bands[t]}</span>
          </button>
        );
      })}
    </ChipRow>
  );
}
