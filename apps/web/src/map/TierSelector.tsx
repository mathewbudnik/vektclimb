import { TIERS } from '@vekt/shared/tiers';
import { motion } from 'motion/react';
import { pressFeedback } from '../design/haptics';
import type { TierName } from './model';

type Props = {
  tier: TierName;
  onChange: (t: TierName) => void;
  /** Band per tier, e.g. `V3–4`, and how many climbs on the floor sit in it. */
  bands: Record<TierName, string>;
  counts: Record<TierName, number>;
};

const SPRING = { type: 'spring', stiffness: 1000, damping: 42 } as const;

/** Four-position selector switch: the tier whose climbs and layers the map shows. */
export function TierSelector({ tier, onChange, bands, counts }: Props) {
  return (
    <div role="radiogroup" aria-label="Tier" className="grid grid-cols-4 border border-hair-strong bg-bg">
      {TIERS.map((t) => {
        const on = t === tier;
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={on}
            onPointerDown={(e) => {
              e.stopPropagation();
              pressFeedback('tick');
            }}
            onClick={() => onChange(t)}
            className={[
              'vekt-press relative flex h-12 flex-col items-center justify-center gap-0.5 border-l border-hair-strong px-1 first:border-l-0 lg:flex-row lg:gap-2 lg:px-3',
              on ? 'text-bg' : 'text-fg',
            ].join(' ')}
          >
            {on && <motion.span layoutId="tier-on" transition={SPRING} aria-hidden="true" className="absolute inset-0 bg-fg" />}
            <span className="vekt-display relative text-[17px] tracking-[0.02em] lg:text-[20px]">{t}</span>
            <span className="vekt-mono relative text-[10px] leading-none whitespace-nowrap opacity-75 lg:text-[11px]">
              {bands[t]}
              <span className="hidden lg:inline"> // {String(counts[t]).padStart(3, '0')}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
