import { TIERS } from '@vekt/shared/tiers';
import { motion } from 'motion/react';
import { pressFeedback } from '../design/haptics';
import type { TierName } from './model';

type Props = {
  tier: TierName;
  onChange: (t: TierName) => void;
  /** Band per tier, e.g. `V3–4`. */
  bands: Record<TierName, string>;
};

const SPRING = { type: 'spring', stiffness: 1000, damping: 42 } as const;

const title = (t: TierName) => t.charAt(0) + t.slice(1).toLowerCase();

/** The tier whose climbs and layers the map shows: four plain names, the active one underlined. */
export function TierSelector({ tier, onChange, bands }: Props) {
  return (
    <div role="radiogroup" aria-label="Tier" className="grid grid-cols-4">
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
            className={['vekt-press [paint-order:stroke_fill] [-webkit-text-stroke:3px_var(--bg)] flex min-h-12 flex-col items-start justify-center px-1', on ? 'text-fg' : 'text-fg-muted'].join(' ')}
          >
            <span className="relative text-[17px] leading-6 font-semibold lg:text-[20px]">
              {title(t)}
              {on && <motion.span layoutId="tier-on" transition={SPRING} aria-hidden="true" className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-fg" />}
            </span>
            <span className="mt-1 text-[12px] leading-4 font-normal whitespace-nowrap text-fg-muted">{bands[t]}</span>
          </button>
        );
      })}
    </div>
  );
}
