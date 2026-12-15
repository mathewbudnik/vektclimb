// Rows for the glass sheets, next to the kit's SheetRows / SheetRow (design/sheetKit.tsx): a group's label and note,
// a fact that can't be tapped, a link row, an iOS switch on the glass kit, the filled action and a text field.
import { motion, useReducedMotion } from 'motion/react';
import { useId, type ReactNode } from 'react';
import { haptics } from '../design/haptics';
import { pressScale, SPRING_BACK, SPRING_IN, usePress } from '../design/press';
import { RemixIcon } from '../design/remixIcons';
import '../design/glass.css';
import '../design/sheet.css';

/** The quiet label over a group of rows (Apple Settings' section header), sentence case. */
export function GroupLabel({ children }: { children: ReactNode }) {
  return <h3 className="type-label mx-8 mt-7 -mb-3 text-[#8E8D95]">{children}</h3>;
}

/** A line under a group: what the rows above do, or a failed save (`alert`). */
export function GroupNote({ children, alert = false }: { children: ReactNode; alert?: boolean }) {
  return (
    <p role={alert ? 'alert' : undefined} className={`mx-8 mt-2 text-[13px] leading-[1.35] ${alert ? 'font-medium text-fg' : 'text-[#8E8D95]'} empty:hidden`}>
      {children}
    </p>
  );
}

/** A row that only states something (your email): no tap, no chevron. */
export function FactRow({ title, value, data }: { title: string; value: ReactNode; data?: string }) {
  return (
    <div data-row={data} className="flex h-[50px] items-center gap-3 px-4">
      <span className="flex-1 text-[16px]">{title}</span>
      <span className="min-w-0 truncate text-[15px] text-[#9A99A2]">{value}</span>
    </div>
  );
}

/** The light under the finger, as the kit's SheetRow does it (glass.css .vekt-glass-row), for rows the kit's SheetRow can't draw. */
export const rowLight = {
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--px', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--py', `${e.clientY - r.top}px`);
    e.currentTarget.dataset.pressed = '1';
  },
  onPointerUp: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
  onPointerLeave: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
  onPointerCancel: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
};

/** A row that is a real link (mail, a website): the kit row's look on an anchor. */
export function LinkRow({ title, value, href, data, external = false }: { title: string; value?: ReactNode; href: string; data?: string; external?: boolean }) {
  return (
    <a
      href={href}
      data-row={data}
      {...(external ? { target: '_blank', rel: 'noopener' } : {})}
      {...rowLight}
      className="vekt-glass-row flex h-[50px] w-full cursor-pointer items-center gap-3 px-4 text-left text-fg no-underline active:bg-white/[0.05]"
    >
      <span className="flex-1 text-[16px]">{title}</span>
      {value !== undefined && <span className="min-w-0 truncate text-[15px] text-[#9A99A2]">{value}</span>}
      <RemixIcon name={external ? 'externalLink' : 'arrowRightS'} className="size-5 shrink-0 text-[#6F6E76]" />
    </a>
  );
}

/** The kit's one filled colour (design/sheet.css .vekt-glass-fill), for a switch that is on. */
const ON = '#79c1b4';

/**
 * An iOS switch in the glass kit: a 51 x 31 track, the kit's fill colour when on, a white knob that stretches under the
 * finger and springs across. `on: null` is "not known yet": the knob waits in the middle and taps do nothing.
 */
export function GlassSwitch({ on, busy = false, labelledBy, onToggle }: { on: boolean | null; busy?: boolean; labelledBy: string; onToggle: () => void }) {
  const p = usePress();
  const reduced = useReducedMotion() ?? false;
  const off = busy || on === null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on === true}
      aria-busy={on === null || undefined}
      aria-disabled={off || undefined}
      aria-labelledby={labelledBy}
      {...p.handlers}
      onClick={() => {
        if (off) return;
        haptics.selectionChanged();
        onToggle();
      }}
      className="relative h-[31px] w-[51px] shrink-0 cursor-pointer rounded-full transition-colors duration-200 after:absolute after:-inset-2 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg aria-disabled:cursor-default aria-disabled:opacity-60"
      style={{ backgroundColor: on ? ON : 'rgb(255 255 255 / 0.16)' }}
    >
      <motion.span
        aria-hidden
        className="absolute top-[2px] left-[2px] block h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.28)]"
        style={{ originX: on ? 1 : 0 }}
        animate={{ x: on ? 20 : on === null ? 10 : 0, scaleX: !reduced && p.state !== 'up' ? 1.18 : 1 }}
        transition={reduced ? { duration: 0 } : SPRING_IN}
      />
    </button>
  );
}

/** A setting you switch: its name, an optional note under it, the switch at the end. */
export function SwitchRow({ label, note, on, busy, onToggle, data }: { label: string; note?: string; on: boolean | null; busy?: boolean; onToggle: () => void; data?: string }) {
  const id = useId();
  return (
    <div data-row={data} className="flex min-h-[50px] items-center gap-3 px-4 py-2">
      <span className="min-w-0 flex-1">
        <span id={id} className="block text-[16px]">
          {label}
        </span>
        {note && <span className="mt-0.5 block text-[13px] leading-[1.35] text-[#9A99A2]">{note}</span>}
      </span>
      <GlassSwitch on={on} busy={busy} labelledBy={id} onToggle={onToggle} />
    </div>
  );
}

/**
 * The one filled action on a page (the kit's GlassTile `fill`, as a real button so it can submit a form), or a plain
 * glass one (`plain`) for a second action. The kit's press: grows under the finger, springs back past 1.
 */
export function FillButton({
  children,
  type = 'button',
  disabled,
  onTap,
  name,
  plain = false,
  danger = false,
  className = '',
}: {
  children: ReactNode;
  type?: 'button' | 'submit';
  disabled?: boolean;
  onTap?: () => void;
  name?: string;
  plain?: boolean;
  danger?: boolean;
  className?: string;
}) {
  const p = usePress();
  const reduced = useReducedMotion() ?? false;
  return (
    <motion.button
      type={type}
      disabled={disabled}
      data-control={name}
      data-pressed={p.state !== 'up' || undefined}
      className={`vekt-glass ${plain || danger ? '' : 'vekt-glass-fill'} inline-flex h-[50px] cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-[16px] font-semibold disabled:cursor-default disabled:opacity-50 ${className}`}
      style={danger ? { backgroundColor: 'rgb(255 69 58 / 0.22)', color: '#FF6961' } : undefined}
      animate={{ scale: pressScale(p.state, reduced) }}
      transition={p.state === 'up' ? SPRING_BACK : SPRING_IN}
      {...p.handlers}
      onClick={p.guardClick(() => onTap?.())}
    >
      {children}
    </motion.button>
  );
}

/** A text field in the sheet's look: label over a rounded, lightly lit well. */
export const fieldInput =
  'h-12 w-full rounded-[14px] border-0 bg-white/[0.07] px-4 text-[17px] text-fg outline-none placeholder:text-[#6F6E76] focus-visible:ring-2 focus-visible:ring-white/40 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-[#FF6961]/70';
export const fieldLabel = 'type-label text-[#9A99A2]';

/** Plain text on a page (a page's opening line, a list's empty state). */
export function PageText({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return <p className={`mx-5 mt-4 text-[15px] leading-[1.45] ${muted ? 'text-[#9A99A2]' : ''}`}>{children}</p>;
}
