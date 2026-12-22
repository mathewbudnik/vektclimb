// The glass kit's menu (owner, 2026-12-14; ported from lab/halftone-map/R7.tsx GlassMenu8, round 8 at g=2).
// It grows out of the control that opened it: it starts small on that control and springs open to the menu (useGrowFrom).
// Rows: a check when picked, the label, a quiet detail, a trailing Remix icon; inset hairlines between rows, a darker
// band between groups; each row brightens under the finger. The rows come with the menu, ready to tap (2026-12-19; they came
// in one after another, which took a third of a second).
// Portalled to <body> with position: fixed, so nothing the map draws can paint over it.
// Rule 1 (docs/plan/apple-motion-rules.md): one spring opens and closes it (design/interruptible.ts usePresenceSpring),
// so a close mid-open turns round from where it is, and a reopen mid-close turns it back; while it closes it takes no
// taps and no keys, so the next tap reaches what is under it. Rule 3: it dims and pushes back the map (design/depth.ts).
import { useCallback, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useGym } from '../gym/GymContext';
import { MENU_DEPTH, useDepthLayer } from './depth';
import { haptics } from './haptics';
import { usePaint, usePresenceSpring, type Spring } from './interruptible';
import { RemixIcon, type RemixName } from './remixIcons';
import { menuAccent } from './wallAccent';
import './glass.css';

export type GlassMenuItem = { id: string; label: string; on?: boolean; detail?: ReactNode; icon?: RemixName; /** Deletes something: red words, as a sheet's delete row. */ danger?: boolean };
export type Box = { left: number; top: number; width: number; height: number };

const DEFAULT_WIDTH = 272;
const ROW = 44;
const GROUP_GAP = 9;
const PAD = 5;
const EDGE = 10;
const MORPH: Spring = { stiffness: 525, damping: 42 };

export const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/** How small a surface starts when it grows out of a little button: smaller and its words are a smudge. */
const LEAST = 0.3;

/**
 * A menu or card grows out of its control: it is laid out once, at its place, and scaled up from the control's middle
 * as it fades in (iOS menus do the same), so no frame lays anything out. `progress` 0 is shut, 1 open.
 */
export function useGrowFrom(el: React.RefObject<HTMLElement | null>, progress: Parameters<typeof usePaint>[1], from: Box, to: Box): CSSProperties {
  const small = Math.min(1, Math.max(LEAST, from.width / to.width));
  const look = useCallback((p: number) => ({ transform: `scale(${small + (1 - small) * p})`, opacity: String(Math.min(1, Math.max(0, p * 3))) }), [small]);
  usePaint(el, progress, look);
  return { ...to, transformOrigin: `${from.left + from.width / 2 - to.left}px ${from.top + from.height / 2 - to.top}px` };
}

/** A menu's height with every row shown. */
const menuHeight = (rows: number, groups: number) => rows * ROW + (groups - 1) * GROUP_GAP + PAD * 2;

/**
 * Where the menu lands: under its control when the control is in the top half of the screen, over it otherwise;
 * lined up with the control's left edge, right edge or middle, and kept 10 px inside the screen. One taller than the
 * screen (a long menu on a phone in landscape) is cut to fit, and its list scrolls.
 */
export function menuPlace(from: Box, rows: number, groups: number, align: 'left' | 'right' | 'centre', vw: number, vh: number, width = DEFAULT_WIDTH): Box {
  const height = Math.min(menuHeight(rows, groups), vh - EDGE * 2);
  const want = align === 'left' ? from.left : align === 'right' ? from.left + from.width - width : from.left + from.width / 2 - width / 2;
  const left = Math.max(EDGE, Math.min(vw - width - EDGE, want));
  const below = from.top + from.height / 2 < vh / 2;
  const top = below ? from.top + from.height + 8 : from.top - height - 8;
  return { left, top: Math.max(EDGE, Math.min(vh - height - EDGE, top)), width: width, height };
}

/**
 * A row's role: radios in a radiogroup; in a menu, a row with `on` set (true or false) is a checkable menuitemradio
 * (the gym picker's gyms) and a row without it a plain menuitem (an action).
 */
export function rowRole(kind: 'radio' | 'menu', it: GlassMenuItem): { role: 'radio' | 'menuitemradio' | 'menuitem'; checked?: boolean } {
  if (kind === 'radio') return { role: 'radio', checked: Boolean(it.on) };
  return it.on === undefined ? { role: 'menuitem' } : { role: 'menuitemradio', checked: it.on };
}

/**
 * `kind="radio"`: one choice (rows are radios in a radiogroup, the picked one focused on open). `kind="menu"`: actions,
 * and choices among them: a row with `on` (true or false) is a menuitemradio with aria-checked (rowRole), the checked
 * one focused on open. Escape and a tap outside close it; Tab stays inside. The caller puts focus back on its control
 * in `onClose`.
 */
export function GlassMenu({
  from,
  label,
  groups,
  kind = 'menu',
  align = 'left',
  width = DEFAULT_WIDTH,
  onPick,
  onClose,
  dataAttr,
}: {
  from: Box;
  label: string;
  groups: GlassMenuItem[][];
  kind?: 'radio' | 'menu';
  align?: 'left' | 'right' | 'centre';
  /** Menu width, px: a menu whose rows can carry a check and a long detail is wider than the usual one. */
  width?: number;
  onPick: (id: string) => void;
  onClose: () => void;
  dataAttr?: Record<string, string>;
}) {
  const { progress, present } = usePresenceSpring(MORPH);
  useDepthLayer(progress, (p) => MENU_DEPTH * Math.min(1, Math.max(0, p)));
  const live = useRef(present);
  live.current = present;
  const { slug } = useGym();
  // On the setter side (/setter/...) the tick keeps the setter's indigo (setter.css).
  const accent = menuAccent(slug, /^\/setter(\/|$)/.test(window.location.pathname));
  const root = useRef<HTMLDivElement>(null);
  const rows = groups.reduce((n, g) => n + g.length, 0);
  const to = menuPlace(from, rows, groups.length, align, window.innerWidth, window.innerHeight, width);
  const armed = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    const first = root.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? root.current?.querySelector<HTMLElement>('[data-menu-row]');
    first?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!live.current) return; // closing: keys go to what is under it
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      const list = [...(root.current?.querySelectorAll<HTMLElement>('[data-menu-row]') ?? [])];
      if (!list.length) return;
      const at = list.indexOf(document.activeElement as HTMLElement);
      // Tab steps as the arrows do: a radio menu's unpicked rows are out of the tab order, so the browser's Tab would leave it.
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Tab') {
        e.preventDefault();
        const down = e.key === 'Tab' ? !e.shiftKey : e.key === 'ArrowDown';
        list[(at + (down ? 1 : -1) + list.length) % list.length]?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const place = useGrowFrom(root, progress, from, to);
  return createPortal(
    <>
      {/* Clear, but it takes the tap: a tap outside closes the menu and does nothing else. Only a tap that starts on it:
          a phone sends the click of the hold that opened the menu to whatever is under the finger, which is this. */}
      <div
        data-menu-scrim={present ? '' : undefined}
        aria-hidden="true"
        className="fixed inset-0 z-50"
        style={{ pointerEvents: present ? 'auto' : 'none' }}
        onPointerDown={() => (armed.current = true)}
        onClick={() => armed.current && onClose()}
        onContextMenu={(e) => e.preventDefault()}
      />
      <div
        ref={root}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        {...dataAttr}
        data-closing={present ? undefined : ''}
        className="vekt-glass-menu fixed z-50 overflow-hidden rounded-[20px] font-normal will-change-transform"
        style={{ '--menu-accent': accent, ...place, pointerEvents: present ? 'auto' : 'none' } as CSSProperties}
      >
        <div role={kind === 'radio' ? 'radiogroup' : 'menu'} aria-label={label} style={{ width, paddingBlock: PAD, ...(to.height < menuHeight(rows, groups.length) && { maxHeight: '100%', overflowY: 'auto' }) }}>
          {groups.map((g, gi) => {
            const gutter = g.some((it) => it.on);
            return (
              <div key={gi} role="presentation" className={gi ? 'vekt-glass-group' : undefined}>
                {g.map((it, ri) => (
                  <div key={it.id} role="presentation" className={ri ? 'vekt-glass-sep' : undefined}>
                    <Row it={it} kind={kind} gutter={gutter} onPick={onPick} />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </>,
    document.body,
  );
}

function Row({ it, kind, gutter, onPick }: { it: GlassMenuItem; kind: 'radio' | 'menu'; gutter: boolean; onPick: (id: string) => void }) {
  const lift = (e: React.PointerEvent<HTMLButtonElement>) => delete e.currentTarget.dataset.pressed;
  const { role, checked } = rowRole(kind, it);
  return (
    <button
      type="button"
      role={role}
      aria-checked={checked}
      tabIndex={kind === 'radio' && !it.on ? -1 : 0}
      data-menu-row={it.id}
      className="vekt-glass-row flex h-11 w-full cursor-pointer items-center gap-3 pr-4 text-left text-[16px]"
      style={{ paddingLeft: gutter ? 12 : 16 }}
      onPointerDown={(e) => {
        // The light's place (--px / --py) and the lean are design/tilt.ts's.
        e.currentTarget.dataset.pressed = '1';
      }}
      onPointerUp={lift}
      onPointerLeave={lift}
      onPointerCancel={lift}
      onClick={() => {
        haptics.selectionChanged();
        onPick(it.id);
      }}
    >
      {gutter && <span className="grid w-[18px] shrink-0 place-items-center">{it.on && <RemixIcon name="check" className="size-[17px] text-[var(--menu-accent)]" />}</span>}
      <span className={`min-w-0 flex-1 truncate ${it.danger ? 'text-ink-vermilion-text' : it.on ? 'font-semibold text-fg' : 'text-fg/90'}`}>{it.label}</span>
      {it.detail !== undefined && <span className="shrink-0 text-[14px] text-fg-muted tabular-nums">{it.detail}</span>}
      {it.icon && (
        <span aria-hidden="true" className={`shrink-0 ${it.on ? 'text-[var(--menu-accent)]' : 'text-[var(--gk-icon)]'}`}>
          <RemixIcon name={it.icon} className="size-[19px]" />
        </span>
      )}
    </button>
  );
}
