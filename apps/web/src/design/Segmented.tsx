import { motion, useReducedMotion } from 'motion/react';
import { useId, useRef, type ReactNode } from 'react';
import { HOUSE_CURVE } from './curves';
import { pressFeedback } from './haptics';
import './glass.css';

// The app's one segmented control (D30): the setter's glass track (R3's grade vote), the picked segment pink
// (--select) and sliding there on the house curve. The setter's form kit (setter/fields.tsx Segmented) draws its
// aria-pressed version from the same pieces.

/** The track: a glass capsule with a 3 px inset. */
export const segTrack = 'vekt-glass flex rounded-full p-[3px]';
/** One segment: a 44 px button whose words turn dark on the pink when picked. */
export const segOption =
  'relative min-h-11 min-w-fit flex-1 cursor-pointer rounded-full px-2.5 text-[15px] font-semibold text-fg-muted transition-colors aria-checked:text-[var(--on-select)] aria-pressed:text-[var(--on-select)] disabled:cursor-default disabled:opacity-40';

/** The pink under the picked segment. Every segment of one control passes the same `group`, so it slides between them. */
export function SegmentFill({ group }: { group: string }) {
  const reduced = useReducedMotion() ?? false;
  return <motion.span layoutId={`seg-${group}`} aria-hidden="true" className="absolute inset-0 rounded-full bg-[var(--select)]" transition={reduced ? { duration: 0 } : HOUSE_CURVE} />;
}

/** A segment's words, above the pink (which comes after them, so a segment's text starts its markup). */
export const SegmentLabel = ({ children }: { children: ReactNode }) => <span className="relative z-[1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap">{children}</span>;

/**
 * Two to seven short options on one track. A radio group: the checked segment is the one tab stop and the arrows move
 * between them. `dataAttr` lands on the group.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  dataAttr,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  dataAttr?: Record<string, string>;
}) {
  const group = useId();
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation(); // the arrows turn the map elsewhere: not from here
    const next = (options.findIndex((o) => o.value === value) + step + options.length) % options.length;
    onChange(options[next]!.value);
    radios.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} {...dataAttr} className={`${segTrack} shrink-0`} onKeyDown={onKeyDown}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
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
            onClick={() => onChange(o.value)}
            className={segOption}
          >
            <SegmentLabel>{o.label}</SegmentLabel>
            {on && <SegmentFill group={group} />}
          </button>
        );
      })}
    </div>
  );
}
