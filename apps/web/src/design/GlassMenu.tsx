// The glass kit's menu (owner, 2026-12-14; ported from lab/halftone-map/R7.tsx GlassMenu8, round 8 at g=2).
// It grows out of the control that opened it: it starts at that control's box and shape and springs open to the menu.
// Rows: a check when picked, the label, a quiet detail, a trailing Remix icon; inset hairlines between rows, a darker
// band between groups; each row brightens under the finger and the rows come in one after another.
// Portalled to <body> with position: fixed, so nothing the map draws can paint over it.
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useGym } from '../gym/GymContext';
import { haptics } from './haptics';
import { RemixIcon, type RemixName } from './remixIcons';
import { menuAccent } from './wallAccent';
import './glass.css';

export type GlassMenuItem = { id: string; label: string; on?: boolean; detail?: ReactNode; icon?: RemixName };
export type Box = { left: number; top: number; width: number; height: number };

const DEFAULT_WIDTH = 272;
const ROW = 44;
const GROUP_GAP = 9;
const PAD = 5;
const EDGE = 10;
const MORPH = { type: 'spring', stiffness: 420, damping: 32 } as const;

export const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/**
 * Where the menu lands: under its control when the control is in the top half of the screen, over it otherwise;
 * lined up with the control's left edge, right edge or middle, and kept 10 px inside the screen.
 */
export function menuPlace(from: Box, rows: number, groups: number, align: 'left' | 'right' | 'centre', vw: number, vh: number, width = DEFAULT_WIDTH): Box {
  const height = rows * ROW + (groups - 1) * GROUP_GAP + PAD * 2;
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
  const still = useReducedMotion() ?? false;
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
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      const list = [...(root.current?.querySelectorAll<HTMLElement>('[data-menu-row]') ?? [])];
      if (!list.length) return;
      const at = list.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        list[(at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
      }
      if (e.key === 'Tab') {
        const first = list[0]!;
        const last = list[list.length - 1]!;
        if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
        else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const shut = { left: from.left, top: from.top, width: from.width, height: from.height, borderRadius: Math.min(from.height / 2, 22), opacity: 0.6 };
  const open = { left: to.left, top: to.top, width: to.width, height: to.height, borderRadius: 20, opacity: 1 };
  let n = 0;
  return createPortal(
    <>
      {/* Clear, but it takes the tap: a tap outside closes the menu and does nothing else. Only a tap that starts on it:
          a phone sends the click of the hold that opened the menu to whatever is under the finger, which is this. */}
      <div
        data-menu-scrim
        aria-hidden="true"
        className="fixed inset-0 z-50"
        onPointerDown={() => (armed.current = true)}
        onClick={() => armed.current && onClose()}
        onContextMenu={(e) => e.preventDefault()}
      />
      <motion.div
        ref={root}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        {...dataAttr}
        className="vekt-glass-menu fixed z-50 overflow-hidden font-normal"
        style={{ '--menu-accent': accent } as React.CSSProperties}
        initial={still ? { ...open, opacity: 0 } : shut}
        animate={open}
        exit={still ? { opacity: 0, transition: { duration: 0.12 } } : { ...shut, opacity: 0, transition: { duration: 0.18 } }}
        transition={still ? { duration: 0.12 } : MORPH}
      >
        <div role={kind === 'radio' ? 'radiogroup' : 'menu'} aria-label={label} style={{ width, paddingBlock: PAD }}>
          {groups.map((g, gi) => {
            const gutter = g.some((it) => it.on);
            return (
              <div key={gi} role="presentation" className={gi ? 'vekt-glass-group' : undefined}>
                {g.map((it, ri) => (
                  <div key={it.id} role="presentation" className={ri ? 'vekt-glass-sep' : undefined}>
                    <Row it={it} kind={kind} gutter={gutter} i={n++} onPick={onPick} />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </motion.div>
    </>,
    document.body,
  );
}

function Row({ it, kind, gutter, i, onPick }: { it: GlassMenuItem; kind: 'radio' | 'menu'; gutter: boolean; i: number; onPick: (id: string) => void }) {
  const lift = (e: React.PointerEvent<HTMLButtonElement>) => delete e.currentTarget.dataset.pressed;
  const { role, checked } = rowRole(kind, it);
  return (
    <button
      type="button"
      role={role}
      aria-checked={checked}
      tabIndex={kind === 'radio' && !it.on ? -1 : 0}
      data-menu-row={it.id}
      className="vekt-glass-row vekt-glass-in flex h-11 w-full cursor-pointer items-center gap-3 pr-4 text-left text-[16px]"
      style={{ paddingLeft: gutter ? 12 : 16, animationDelay: `${70 + i * 22}ms` }}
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
      <span className={`min-w-0 flex-1 truncate ${it.on ? 'font-semibold text-fg' : 'text-fg/90'}`}>{it.label}</span>
      {it.detail !== undefined && <span className="shrink-0 text-[14px] text-fg-muted tabular-nums">{it.detail}</span>}
      {it.icon && (
        <span aria-hidden="true" className={`shrink-0 ${it.on ? 'text-[var(--menu-accent)]' : 'text-[var(--gk-icon)]'}`}>
          <RemixIcon name={it.icon} className="size-[19px]" />
        </span>
      )}
    </button>
  );
}
