// The form pieces the climb editor and the entry sheet share.
import type { ReactNode } from 'react';

export const select = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-2 text-[16px]';
export const input = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-3 text-[16px] outline-none focus:border-fg';
export const chip = 'min-h-11 rounded-full border border-hair-strong px-3 text-[14px] font-semibold aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg';
/** The same chip at a thumb-sized 44 px, for the entry sheet. */
export const chipTall = chip.replace('min-h-9', 'min-h-11');

/** The day on this device's calendar, for a date input. A climb made at 8 pm in Houston is that day, not tomorrow's UTC day. */
export const toDay = (ms: number | null) => {
  if (ms == null) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const fromDay = (s: string) => (s ? Date.parse(`${s}T12:00:00Z`) : null);

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-[15px] font-semibold">
      {label}
      {children}
    </label>
  );
}

export function Scale({ label, value, onChange, tall = false }: { label: string; value: number; onChange: (n: number) => void; tall?: boolean }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="pb-1 text-[15px] font-semibold">{label}</legend>
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((n) => (
          <button key={n} type="button" className={`${tall ? chipTall : chip} min-w-11`} aria-pressed={value === n} onClick={() => onChange(n)}>
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export type ChoiceOption = { value: string; label: string; /** A hold colour, drawn as a dot before the label. */ hex?: string; hex2?: string | null };

/**
 * One choice from a short list, as a row of chips instead of a dropdown: every option is visible and one tap picks it.
 * `scroll` keeps a long row (grades) on one line that scrolls sideways.
 */
export function Choice({ label, value, options, onChange, disabled = false, scroll = false, describedBy }: {
  label: string;
  value: string;
  options: ChoiceOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  scroll?: boolean;
  describedBy?: string;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1" disabled={disabled} aria-describedby={describedBy}>
      <legend className="pb-1 text-[15px] font-semibold">{label}</legend>
      <div className={`flex gap-2 ${scroll ? '-mx-1 overflow-x-auto px-1 pb-1' : 'flex-wrap'}`}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className={`${chip} inline-flex shrink-0 items-center gap-1.5 disabled:opacity-50`}
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
          >
            {o.hex && (
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-full border border-hair-strong"
                style={{ background: o.hex2 ? `linear-gradient(135deg, ${o.hex} 50%, ${o.hex2} 50%)` : o.hex }}
              />
            )}
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Two or three views of one page (Map | List): a segmented switch, each segment a 44px button. */
export function ViewSwitch<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-full border border-hair-strong p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          className="min-h-11 flex-1 rounded-full px-4 text-[15px] font-semibold text-fg-muted aria-pressed:bg-fg aria-pressed:text-bg"
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
