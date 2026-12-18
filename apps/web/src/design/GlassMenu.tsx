// The glass kit's menu (owner, 2026-12-14; ported from lab/halftone-map/R7.tsx GlassMenu8, round 8 at g=2).
// It grows out of the control that opened it: it starts at that control's box and shape and springs open to the menu.
// Rows: a check when picked, the label, a quiet detail, a trailing Remix icon; inset hairlines between rows, a darker
// band between groups; each row brightens under the finger and the rows come in one after another.
// Portalled to <body> with position: fixed, so nothing the map draws can paint over it.
// Rule 1 (docs/plan/apple-motion-rules.md): one spring opens and closes it (design/interruptible.ts usePresenceSpring),
// so a close mid-open turns round from where it is, and a reopen mid-close turns it back; while it closes it takes no
// taps and no keys, so the next tap reaches what is under it. Rule 3: it dims and pushes back the map (design/depth.ts).
import { motion, useTransform, type MotionStyle } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useGym } from '../gym/GymContext';
import { MENU_DEPTH, useDepthLayer } from './depth';
import { haptics } from './haptics';
import { usePresenceSpring, type Spring } from './interruptible';
import { createLens, type Lens, type Rect } from './lens';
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
const MORPH: Spring = { stiffness: 420, damping: 32 };

/**
 * The pointers down right now, so a menu that a hold opened knows the finger that is still on the glass: that finger can
 * slide onto a row and let go to pick it (press, hold, slide, let go; owner 2026-12-17). One capture listener per window.
 */
const down = new Set<number>();
let tracking = false;
function trackPointers() {
  if (tracking || typeof window === 'undefined') return;
  tracking = true;
  window.addEventListener('pointerdown', (e) => down.add(e.pointerId), { capture: true, passive: true });
  for (const t of ['pointerup', 'pointercancel'] as const) window.addEventListener(t, (e) => down.delete(e.pointerId), { capture: true, passive: true });
}
trackPointers();

/** The menu row under a point, if it belongs to `root`. */
export function rowUnder(root: Element | null, x: number, y: number): HTMLElement | null {
  const el = document.elementFromPoint?.(x, y)?.closest<HTMLElement>('[data-menu-row]') ?? null;
  return el && root?.contains(el) ? el : null;
}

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

  // Press, hold, slide, let go. The finger that opened the menu (still down) or one put down on it: a glass pill rides
  // it from row to row (design/lens.ts), and letting go on a row picks that row. A tap is the same press and release.
  // The row's own click is the keyboard's (Enter, Space); a pointer's pick is here.
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const hl = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const held = new Set(down);
    const box = list.current;
    const rowEls = () => [...(box?.querySelectorAll<HTMLElement>('[data-menu-row]') ?? [])];
    const rects = (): Rect[] => {
      const b = box?.getBoundingClientRect();
      return rowEls().map((r) => {
        const q = r.getBoundingClientRect();
        return { x: q.left - (b?.left ?? 0) + 6, y: q.top - (b?.top ?? 0), w: q.width - 12, h: q.height };
      });
    };
    const lens: Lens | null = hl.current ? createLens({ lens: hl.current, rects, radius: 12, grow: [8, 6], magnify: 1, reduced: () => matchMedia('(prefers-reduced-motion: reduce)').matches }) : null;
    lens?.snap(-1);
    let over = -1;
    const at = (e: PointerEvent) => {
      // Where the finger is (a touch stays aimed at what it first pressed), else what the event names (no layout: tests).
      const named = (e.target as Element | null)?.closest?.<HTMLElement>('[data-menu-row]') ?? null;
      const row = typeof document.elementFromPoint === 'function' ? rowUnder(root.current, e.clientX, e.clientY) : named && root.current?.contains(named) ? named : null;
      return row ? rowEls().indexOf(row) : -1;
    };
    const move = (e: PointerEvent) => {
      if (!held.has(e.pointerId) || !live.current) return;
      const i = at(e);
      if (i !== over) {
        if (i >= 0 && over < 0) {
          lens?.snap(i);
          lens?.press(i);
        }
        if (i < 0) lens?.snap(-1);
        else haptics.selectionChanged();
        over = i;
      }
      const b = box?.getBoundingClientRect();
      if (i >= 0 && b) lens?.follow(e.clientX - b.left, e.clientY - b.top);
    };
    const start = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) return;
      held.add(e.pointerId);
      move(e);
    };
    const up = (e: PointerEvent) => {
      if (!held.delete(e.pointerId)) return;
      const i = at(e);
      over = -1;
      if (!live.current || i < 0) return lens?.snap(-1);
      lens?.release(i);
      const id = rowEls()[i]?.dataset.menuRow;
      if (id === undefined) return;
      haptics.selectionChanged();
      pickRef.current(id);
    };
    const cancel = (e: PointerEvent) => {
      if (held.delete(e.pointerId)) lens?.snap(-1);
    };
    window.addEventListener('pointerdown', start, { capture: true });
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      lens?.destroy();
      window.removeEventListener('pointerdown', start, { capture: true });
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, []);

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

  // Shut is the control's own box and shape; open is the menu. Both ends of one progress, so it can turn round anywhere.
  const lerp = (a: number, b: number) => (p: number) => a + (b - a) * p;
  const left = useTransform(progress, lerp(from.left, to.left));
  const top = useTransform(progress, lerp(from.top, to.top));
  const w = useTransform(progress, lerp(from.width, to.width));
  const h = useTransform(progress, lerp(from.height, to.height));
  const borderRadius = useTransform(progress, lerp(Math.min(from.height / 2, 22), 20));
  const opacity = useTransform(progress, [0, 0.25, 1], [0, 0.85, 1]);
  let n = 0;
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
      <motion.div
        ref={root}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        {...dataAttr}
        data-closing={present ? undefined : ''}
        className="vekt-glass-menu fixed z-50 overflow-hidden font-normal"
        style={{ '--menu-accent': accent, left, top, width: w, height: h, borderRadius, opacity, pointerEvents: present ? 'auto' : 'none' } as MotionStyle}
      >
        <div ref={list} role={kind === 'radio' ? 'radiogroup' : 'menu'} aria-label={label} className="relative" style={{ width, paddingBlock: PAD }}>
          <div ref={hl} aria-hidden="true" className="vekt-lens vekt-menu-lens" />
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
      onClick={(e) => {
        // A pointer's pick is the menu's (on release, above); this is Enter and Space.
        if (e.detail !== 0) return;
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
