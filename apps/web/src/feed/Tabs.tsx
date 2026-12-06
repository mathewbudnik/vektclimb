// Full-width underline tabs (Strava pass, "Tabs inside a screen"): the picked one in fg with a 2 px accent underline.
// A tablist: the picked tab is the one tab stop and the arrow keys move between them.
import { useRef, type KeyboardEvent } from 'react';

export function UnderlineTabs<T extends string>({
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
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (options.findIndex((o) => o.value === value) + step + options.length) % options.length;
    onChange(options[next]!.value);
    tabs.current[next]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} {...dataAttr} onKeyDown={onKeyDown} className="flex border-b border-hair">
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={`vekt-press -mb-px min-h-12 flex-1 border-b-2 text-[15px] focus-visible:outline-offset-[-4px] ${
              on ? 'border-indigo font-semibold text-fg' : 'border-transparent font-medium text-fg-muted'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
