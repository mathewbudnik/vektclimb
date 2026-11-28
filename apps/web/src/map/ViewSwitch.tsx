import { useRef } from 'react';
import { pressFeedback } from '../design/haptics';
import type { MapView } from './print';

const OPTIONS: { id: MapView; label: string }[] = [
  { id: 'crew', label: 'Crew' },
  { id: 'individual', label: 'Individual' },
];

/**
 * Crew (walls by side) or Individual (each climber's own ink). A radio group like the tier pills:
 * the checked option is the one tab stop and the arrows move between the two.
 */
export function ViewSwitch({ view, onChange }: { view: MapView; onChange: (v: MapView) => void }) {
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation(); // the arrows turn the map elsewhere: not from here
    const next = (OPTIONS.findIndex((o) => o.id === view) + step + OPTIONS.length) % OPTIONS.length;
    onChange(OPTIONS[next]!.id);
    radios.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Map view" data-map-view={view} className="flex shrink-0 gap-1.5 sm:gap-2" onKeyDown={onKeyDown}>
      {OPTIONS.map((o, i) => {
        const on = o.id === view;
        return (
          <button
            key={o.id}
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
            onClick={() => onChange(o.id)}
            className={[
              'vekt-press flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border px-3.5 text-[12.5px] font-bold shadow-sm sm:text-[14px]',
              on ? 'border-fg bg-fg text-bg' : 'border-hair-strong bg-bg text-fg',
            ].join(' ')}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
