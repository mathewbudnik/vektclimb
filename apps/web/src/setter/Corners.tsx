// The corner controls (owner 2026-12-17, option B "corner buttons" of docs/prototypes/cleanup-plan-2026-12-17): the chip
// under the gym chip, top left, that names the open wall or zone and switches it; the pink main action, top right; and one
// small vertical glass stack under it for the views or the map's tools. The chip and the stack are the tab bar's glass
// (.vekt-glass); the picked view and the main action are the one pink (--select, aubergine words). Each control is 44 px.
import { createContext, useContext, useLayoutEffect, useState, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { GlassButton } from '../design/GlassButton';
import { pressFeedback } from '../design/haptics';
import { RemixIcon, type RemixName } from '../design/remixIcons';

/** The corners' top, px: the shell pads its floating header by max(10px, the safe area), so a phone's notch moves them down. */
export function useCornerTop(): number {
  const [top, setTop] = useState(10);
  useLayoutEffect(() => {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;top:0;height:0;padding-top:env(safe-area-inset-top);visibility:hidden;pointer-events:none';
    document.body.appendChild(el);
    setTop(Math.max(10, parseFloat(getComputedStyle(el).paddingTop) || 0));
    el.remove();
  }, []);
  return top;
}

/** The shell's corner places a screen fills from inside (a map screen's state lives in the screen, not the shell). */
export type CornerSlots = { under: HTMLElement | null; action: HTMLElement | null; side: HTMLElement | null };
export const CornerSlotsContext = createContext<CornerSlots | null>(null);

/**
 * Puts `children` in one of the shell's corners: under the gym chip, the main action, or the stack under it. Outside a
 * corner shell (a test's render) it stays where it is written, so what a screen puts in its corners can still be read.
 */
export function Corner({ slot, children }: { slot: keyof CornerSlots; children: ReactNode }) {
  const slots = useContext(CornerSlotsContext);
  if (!slots) return <div data-corner-inline={slot}>{children}</div>;
  const el = slots[slot];
  return el ? createPortal(children, el) : null;
}

/**
 * The wall chip: the wall or zone open in bold with ▾, a quiet line under it ("0 of 15 placed"). A tap opens its menu
 * (the caller's), which switches between the day's walls. `clear` adds an × that closes the wall.
 */
export function WallChip({ title, sub, open, onClick, clear, caret = true, ref }: {
  title: string;
  sub?: ReactNode;
  open?: boolean;
  onClick: (el: HTMLButtonElement) => void;
  clear?: { label: string; onClear: () => void };
  caret?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
    return (
      <span className="flex max-w-[calc(100vw-140px)] items-center gap-1" data-corner="wall" data-glass-layer>
        <GlassButton
          ref={ref}
          shape="capsule"
          data-wall-chip
          aria-haspopup={caret ? 'menu' : undefined}
          aria-expanded={caret ? !!open : undefined}
          onClick={(e) => onClick(e.currentTarget)}
          className={`min-h-11 min-w-0 flex-col !items-start !justify-center !gap-0 py-1 pl-4 ${clear ? 'pr-2' : 'pr-3'} text-left`}
        >
          <span className="flex max-w-full items-center gap-1 text-[16px] leading-[1.2] font-semibold">
            <span className="truncate">{title}</span>
            {caret && <RemixIcon name="caretDown" className="size-[18px] shrink-0 text-fg-muted" />}
          </span>
          {sub && <span className="max-w-full truncate text-[13px] leading-[1.2] font-normal text-fg-muted tabular-nums">{sub}</span>}
        </GlassButton>
        {clear && (
          <GlassButton aria-label={clear.label} onClick={clear.onClear} className="size-11 shrink-0 text-fg-muted">
            <RemixIcon name="close" className="size-5" />
          </GlassButton>
        )}
      </span>
    );
}

/** The screen's main action, top right: a pink pill ("Publish 15"). `gray`: not yet, as the setting day's grey Publish. */
export function PinkPill({ children, onClick, disabled, gray, shaking, attr }: { children: ReactNode; onClick: () => void; disabled?: boolean; gray?: boolean; shaking?: boolean; attr?: Record<string, string | boolean | undefined> }) {
  return (
    <button
      type="button"
      {...attr}
      disabled={disabled}
      aria-disabled={gray || undefined}
      onPointerDown={() => pressFeedback('tick')}
      onClick={onClick}
      className={`vekt-press inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full ${gray ? 'bg-[#26262A] text-[#F2F2F3]' : 'bg-[var(--select)] text-[var(--on-select)] active:bg-[var(--setter-fill-press)]'} px-5 text-[16px] font-semibold whitespace-nowrap shadow-[0_2px_10px_rgb(0_0_0/0.35)] tabular-nums disabled:cursor-default disabled:opacity-50 ${shaking ? 'vekt-shake' : ''}`}
    >
      {children}
    </button>
  );
}

export type StackItem = { id: string; label: string; icon: RemixName; on?: boolean; count?: number };

/**
 * The glass stack under the main action: one 44 px button per item, one above the other. `kind="views"`: the items are
 * views of one thing (tabs, the open one pink). `kind="tools"`: each is a switch or an opener (pink while on).
 */
export function CornerStack({ items, kind, label, onPick }: { items: StackItem[]; kind: 'views' | 'tools'; label: string; onPick: (id: string) => void }) {
  return (
    <div data-corner="stack" data-glass-layer role={kind === 'views' ? 'tablist' : 'group'} aria-label={label} aria-orientation="vertical" className="vekt-glass flex w-12 flex-col rounded-[24px] p-[2px]">
      {items.map((it, i) => (
        <button
          key={it.id}
          type="button"
          data-view={kind === 'views' ? it.id : undefined}
          data-tool={kind === 'tools' ? it.id : undefined}
          role={kind === 'views' ? 'tab' : undefined}
          aria-selected={kind === 'views' ? !!it.on : undefined}
          aria-pressed={kind === 'tools' ? !!it.on : undefined}
          aria-label={it.count ? `${it.label}, ${it.count} on` : it.label}
          title={it.label}
          onPointerDown={() => pressFeedback('tick')}
          onClick={() => onPick(it.id)}
          className={`relative grid size-11 cursor-pointer place-items-center rounded-full transition-colors duration-150 ${it.on ? 'bg-[var(--select)] text-[var(--on-select)]' : 'text-fg'} ${i > 0 && !it.on && !items[i - 1]!.on ? 'shadow-[0_-1px_0_rgb(255_255_255/0.12)]' : ''}`}
        >
          <RemixIcon name={it.icon} className="size-[22px]" />
          {!!it.count && (
            <span aria-hidden="true" className="absolute -top-1 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-fg px-1 text-[11px] leading-none font-semibold text-bg tabular-nums">
              {it.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
