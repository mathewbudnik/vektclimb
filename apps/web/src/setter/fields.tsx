// The form pieces the climb editor and the entry sheet share.
import type { ReactNode } from 'react';

export const select = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-2 text-[16px]';
export const input = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-3 text-[16px] outline-none focus:border-fg';
export const chip = 'min-h-9 rounded-full border border-hair-strong px-3 text-[14px] font-semibold aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg';
/** The same chip at a thumb-sized 44 px, for the entry sheet. */
export const chipTall = chip.replace('min-h-9', 'min-h-11');

export const toDay = (ms: number | null) => (ms == null ? '' : new Date(ms).toISOString().slice(0, 10));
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
