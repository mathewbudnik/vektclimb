// Rows for choices inside the map-first spray sheets (owner 2026-12-13: no walls of pills; a row with a summary opens its
// check list). Built from the kit's rows (design/sheetKit.tsx); the kit has no summary-and-check-list row yet, so these
// live here until it does. Used by the filter sheet, a new problem's details, and the log and log-edit pages.
import { useState, type ReactNode } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { rowLight, SheetRow, SheetRows } from '../design/sheetKit';
import { addDays, type LogWhen } from '../log/checkIn';
import { whenLabel } from '../log/LogWhenPicker';

/** One choice: its name and what is picked; open, its options as rows under it. */
export function Pick({ title, summary, open, onToggle, data, children }: { title: string; summary: string; open: boolean; onToggle: () => void; data: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <SheetRows>
        <button type="button" data-row={data} aria-expanded={open} onClick={onToggle} {...rowLight} className="vekt-glass-row flex h-[50px] w-full cursor-pointer items-center gap-3 px-4 text-left active:bg-white/[0.05]">
          <span className="shrink-0 text-[16px]">{title}</span>
          <span className="min-w-0 flex-1 truncate text-right text-[15px] text-[#9A99A2]">{summary}</span>
          <RemixIcon name="arrowRightS" className={`size-5 shrink-0 text-[#6F6E76] motion-safe:transition-transform motion-safe:duration-200 ${open ? 'rotate-90' : ''}`} />
        </button>
        {open && children}
      </SheetRows>
    </div>
  );
}

/** A picked-one-of-many option: the kit's check row, read out as a radio. */
export const Radio = ({ title, on, onTap, data, attrs }: { title: string; on: boolean; onTap: () => void; data: string; attrs?: Record<string, string | undefined> }) => (
  <SheetRow title={title} checked={on} onTap={onTap} data={data} attrs={{ role: 'radio', 'aria-checked': on, 'aria-pressed': undefined, ...attrs }} />
);

/** A row whose value is a native picker (the phone's own wheel): a grade or a list. */
export function SelectRow({ label, value, options, onChange, data, attrs }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; data: string; attrs?: Record<`data-${string}`, string> }) {
  return (
    <label data-row={data} className="flex h-[50px] cursor-pointer items-center gap-3 px-4">
      <span className="flex-1 text-[16px]">{label}</span>
      <select aria-label={label} {...attrs} value={value} onChange={(e) => onChange(e.target.value)} className="max-w-[60%] cursor-pointer appearance-none rounded-md bg-transparent text-right text-[15px] text-[#9A99A2] outline-none focus-visible:ring-2 focus-visible:ring-white/40">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <RemixIcon name="caretDown" className="size-4 shrink-0 text-[#6F6E76]" />
    </label>
  );
}

/**
 * The day of a log (log/LogWhenPicker.tsx in the glass look): a Day row that says the day and opens Today, Yesterday and
 * Another day, the last the phone's own date picker. The same days, limits and data attributes as LogWhenPicker.
 */
export function GlassWhen({ value, onChange, min, max }: { value: LogWhen; onChange: (when: LogWhen) => void; min: string; max: string }) {
  const [open, setOpen] = useState(false);
  const yesterday = addDays(max, -1);
  const picked = value !== 'today' && value !== yesterday;
  const choose = (w: LogWhen) => {
    onChange(w);
    setOpen(false);
  };
  return (
    <>
      <Pick title="Day" summary={value === 'today' ? 'Today' : value === yesterday ? 'Yesterday' : whenLabel(value)} open={open} onToggle={() => setOpen((o) => !o)} data="log-when">
        <Radio title="Today" on={value === 'today'} onTap={() => choose('today')} data="when-today" attrs={{ 'data-log-when': 'today' }} />
        <Radio title="Yesterday" on={value === yesterday} onTap={() => choose(yesterday)} data="when-yesterday" attrs={{ 'data-log-when': 'yesterday' }} />
        {/* The native date input lies over the whole row, transparent, so the row taps it (as LogWhenPicker's chip). */}
        <label data-row="when-pick" className="vekt-glass-row relative flex h-[50px] cursor-pointer items-center gap-3 px-4">
          <span className="flex-1 text-[16px]">{picked ? whenLabel(value) : 'Another day'}</span>
          <span className={`grid size-[22px] place-items-center rounded-full ${picked ? 'bg-[#F2F2F3] text-[#121214]' : 'border border-white/25'}`}>{picked && <RemixIcon name="check" className="size-4" />}</span>
          <input
            type="date"
            data-log-when="pick"
            aria-label="Pick a date"
            min={min}
            max={max}
            value={picked ? value : ''}
            onChange={(e) => {
              const v = e.target.value;
              if (v === '' || v === max) choose('today');
              else if (v >= min && v < max) choose(v);
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
      </Pick>
      {value !== 'today' && (
        <p data-log-when-confirm role="status" className="sr-only">
          Logging for {whenLabel(value)}
        </p>
      )}
    </>
  );
}

/** The kit's rows card (design/sheetKit SheetRows) for a <ul> or <ol>, when its rows are list items. */
export const GLASS_GROUP = 'mx-4 overflow-hidden rounded-[14px] bg-white/[0.06] [&>*+*]:border-t [&>*+*]:border-white/[0.08]';

/**
 * The kit row (SheetRow) as a same-tab link through the router, for rows that open a page: the kit's SheetRow is a button
 * only. Same anatomy: what leads, the title over a quiet line, a quiet value, the chevron.
 */
export function LinkRow({ href, go, title, sub, value, leading, data }: { href: string; go: (href: string) => void; title: ReactNode; sub?: ReactNode; value?: ReactNode; leading?: ReactNode; data?: string }) {
  return (
    <a
      href={href}
      data-row={data}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
      {...rowLight}
      className={`vekt-glass-row flex w-full min-w-0 cursor-pointer items-center gap-3 px-4 text-left active:bg-white/[0.05] ${sub ? 'min-h-[60px] py-2' : 'h-[50px]'}`}
    >
      {leading}
      {sub ? (
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px]">{title}</span>
          <span className="block text-[13px] text-[#9A99A2]">{sub}</span>
        </span>
      ) : (
        <span className="min-w-0 flex-1 truncate text-[16px]">{title}</span>
      )}
      {value !== undefined && <span className="shrink-0 text-[15px] text-[#9A99A2] tabular-nums">{value}</span>}
      <RemixIcon name="arrowRightS" className="size-5 shrink-0 text-[#6F6E76]" />
    </a>
  );
}
