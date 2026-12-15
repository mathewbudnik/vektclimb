// Round 7 (owner 2026-12-14): controls, sheets and You rebuilt from pictures (docs/reference/taste): Apple Maps for the
// controls, glass, press, hold menus and sheets; Strava for You. The map is r6 medium, unchanged.
// Every control grows under the finger and brightens; held ~350 ms it grows further and opens its menu out of itself.
// `?v=r7&s=` opens a state for the stills (rest, press, hold, zone, climb, sheet, menu, you, heat).
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { RemixIcon } from '../../design/remixIcons';
import { graded } from '../../map/model';
import { BY_WALL, CLIMB, CREW, ME, MINE, PROJECTS, STRUCTURE, WALL, WEEK, gradeOf, type Mine } from './data';
import { LiquidGlass } from './aceternity/liquid-glass';
import { tintOf } from './colour6';
import { familyOf, holdLook } from './palette4';
import type { Layer, Panel } from './R3';

export type R7State = { s: string; v8: boolean; g: 1 | 2 | 3; id: string | null; rate: 'a' | 'b' | null };
/** Round 8 (`?v=r8`): the detail pass, `&g=1|2|3` the glass strength (1 = round 7's). */
export const readR7 = (q: URLSearchParams): R7State => {
  const v8 = q.get('v') === 'r8' || q.get('v') === 'r9';
  const g = Number(q.get('g') ?? (v8 ? 2 : 1));
  // Round 9 (`?v=r9`): the rating as a visual, `&rate=a` one star + 4.2 (18), `&rate=b` five stars filled to 4.2.
  const rate = q.get('v') === 'r9' ? (q.get('rate') === 'b' ? 'b' : 'a') : null;
  return { s: q.get('s') ?? 'rest', v8, g: g === 3 ? 3 : g === 2 ? 2 : 1, id: q.get('id'), rate };
};

/**
 * Haptics, named after Capacitor Haptics so the native calls drop in: impact({ style: Light }) on press, selectionChanged
 * on a hold opening or a menu row passing under the finger. On the web only Android Chrome vibrates.
 */
export const haptic = {
  impactLight: () => navigator.vibrate?.(8),
  selectionChanged: () => navigator.vibrate?.(4),
};

const HOLD_MS = 350;
const ACCENT = '#79C1B4'; // r6 medium turquoise, the map's own accent
const PRESS = { type: 'spring', stiffness: 520, damping: 17, mass: 0.8 } as const; // springs back past 1, then settles
const SHEET = { type: 'spring', stiffness: 380, damping: 36 } as const;
const MORPH = { type: 'spring', stiffness: 420, damping: 32 } as const;

type Rect = { left: number; top: number; width: number; height: number };
const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

// ----- press: grow, brighten, light under the finger; hold grows further and opens a menu -----

function usePress(onTap?: (el: HTMLElement) => void, onHold?: (el: HTMLElement) => void) {
  const [state, setState] = useState<'up' | 'down' | 'held'>('up');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fired = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.stopPropagation();
      const el = e.currentTarget;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--px', `${e.clientX - r.left}px`);
      el.style.setProperty('--py', `${e.clientY - r.top}px`);
      fired.current = false;
      setState('down');
      haptic.impactLight();
      if (onHold)
        timer.current = setTimeout(() => {
          fired.current = true;
          setState('held');
          haptic.selectionChanged();
          onHold(el);
        }, HOLD_MS);
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      e.stopPropagation();
      clearTimeout(timer.current);
      setState('up');
      if (!fired.current) onTap?.(e.currentTarget);
    },
    onPointerLeave: () => {
      clearTimeout(timer.current);
      setState('up');
    },
    onPointerCancel: () => {
      clearTimeout(timer.current);
      setState('up');
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
  return { state, handlers };
}

/** A glass control. `pressed` forces the down state (for stills taken while a finger is down). */
function Control({ name, onTap, onHold, className, style, children, label, forced, lens }: { lens?: number; name: string; onTap?: (el: HTMLElement) => void; onHold?: (el: HTMLElement) => void; className?: string; style?: CSSProperties; children: ReactNode; label?: string; forced?: 'down' | 'held' }) {
  const { state: live, handlers } = usePress(onTap, onHold);
  const state = forced ?? live;
  const still = useReducedMotion();
  const scale = still ? 1 : state === 'held' ? 1.14 : state === 'down' ? 1.08 : 1;
  const lensLook = LENS[useContext(GlassLevel)];
  return (
    <motion.button
      type="button"
      data-control={name}
      data-pressed={state !== 'up' || undefined}
      aria-label={label}
      className={`r7-glass ${lens ? 'r7-lens' : ''} pointer-events-auto relative cursor-pointer touch-none select-none ${className ?? ''}`}
      style={style}
      animate={{ scale }}
      transition={state === 'up' ? PRESS : { type: 'spring', stiffness: 700, damping: 30 }}
      {...handlers}
    >
      {lens ? (
        <>
          {/* Aceternity Liquid Glass as the control's body: refracts the map in Chromium, frosted in WebKit. */}
          <LiquidGlass aria-hidden className="pointer-events-none !absolute inset-0" radius={lens} bevelDepth={10} scale={26} aberration={2} frost={lensLook.frost} tint={state === 'up' ? lensLook.up : lensLook.down} />
          <span className="relative z-[1] flex size-full items-center justify-center gap-[inherit]">{children}</span>
        </>
      ) : (
        children
      )}
    </motion.button>
  );
}

// ----- menus that grow out of the control that opened them -----

/** Round 8 glass strength for the Liquid Glass controls: frost (blur inside the lens) and the white body, idle / pressed. */
const GlassLevel = createContext<1 | 2 | 3>(1);
const LENS = { 1: { frost: 0.6, up: 0.05, down: 0.14 }, 2: { frost: 2.2, up: 0.11, down: 0.2 }, 3: { frost: 1.8, up: 0.17, down: 0.26 } } as const;

// Remix Icon star (Apache 2.0), line and fill, as apps/web/src/climb/RatingPanel.tsx already carries them; the shared icon set has none.
const STAR_LINE = 'M12.0006 18.26L4.94715 22.2082L6.52248 14.2799L0.587891 8.7918L8.61493 7.84006L12.0006 0.5L15.3862 7.84006L23.4132 8.7918L17.4787 14.2799L19.054 22.2082L12.0006 18.26ZM12.0006 15.968L16.2473 18.3451L15.2988 13.5717L18.8719 10.2674L14.039 9.69434L12.0006 5.27502L9.96214 9.69434L5.12921 10.2674L8.70231 13.5717L7.75383 18.3451L12.0006 15.968Z';
const STAR_FILL = 'M12.0006 18.26L4.94715 22.2082L6.52248 14.2799L0.587891 8.7918L8.61493 7.84006L12.0006 0.5L15.3862 7.84006L23.4132 8.7918L17.4787 14.2799L19.054 22.2082L12.0006 18.26Z';
const RATING = { value: 4.2, count: 18 };
const StarIcon = ({ d, className, style }: { d: string; className?: string; style?: CSSProperties }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className} style={style}>
    <path d={d} />
  </svg>
);

/** Round 9 rating: (a) one star, the number and a quiet count; (b) five stars filled to the value. */
function Rating({ kind, value, count, colour }: { kind: 'a' | 'b'; value: number; count: number; colour: string }) {
  if (kind === 'a')
    return (
      <span data-rating="a" className="inline-flex items-center gap-1" aria-label={`${value} of 5 from ${count} ratings`}>
        <StarIcon d={STAR_FILL} className="size-[15px]" style={{ color: colour }} />
        {value.toFixed(1)}
        <span className="text-[13px] font-normal text-[#8E8D95]">({count})</span>
      </span>
    );
  return (
    <span data-rating="b" className="flex h-[25px] items-center gap-[2px]" aria-label={`${value} of 5 from ${count} ratings`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <span key={i} className="relative size-[15px]">
            <StarIcon d={STAR_LINE} className="absolute inset-0 size-full text-white/25" />
            <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <StarIcon d={STAR_FILL} className="size-[15px] max-w-none" style={{ color: colour }} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

export type MenuItem = { id: string; label: string; icon?: string; on?: boolean; sub?: string; detail?: ReactNode };

/** Round 8 menu row: brightens under the finger like the buttons. */
function MenuRow({ it, gutter, onPick, i }: { it: MenuItem; gutter: boolean; onPick: (id: string) => void; i: number }) {
  return (
    <button
      type="button"
      data-menu-item={it.id}
      data-on={it.on || undefined}
      className="r8-row r8-in relative flex h-11 w-full cursor-pointer items-center gap-3 pr-4 text-left text-[16px]"
      style={{ paddingLeft: gutter ? 12 : 16, animationDelay: `${70 + i * 22}ms` }}
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--px', `${e.clientX - r.left}px`);
        e.currentTarget.style.setProperty('--py', `${e.clientY - r.top}px`);
        e.currentTarget.dataset.pressed = '1';
      }}
      onPointerUp={(e) => delete e.currentTarget.dataset.pressed}
      onPointerLeave={(e) => delete e.currentTarget.dataset.pressed}
      onClick={() => (haptic.selectionChanged(), onPick(it.id))}
    >
      {gutter && <span className="grid w-[18px] shrink-0 place-items-center">{it.on && <RemixIcon name="check" className="size-[17px]" />}</span>}
      <span className={`min-w-0 flex-1 truncate ${it.on ? 'font-semibold text-white' : 'text-[#E4E3E8]'}`}>{it.label}</span>
      {it.detail !== undefined && <span className="text-[14px] text-[#9A99A2] tabular-nums">{it.detail}</span>}
      {it.icon && <RemixIcon name={it.icon as never} className="size-[19px] text-[#C9C8CE]" />}
    </button>
  );
}

function GlassMenu8({ from, items, onPick, onClose, align, name }: { from: Rect; items: MenuItem[][]; onPick: (id: string) => void; onClose: () => void; align: 'left' | 'right' | 'centre'; name: string }) {
  const W = 272;
  const rows = items.reduce((n, g) => n + g.length, 0);
  const H = rows * 44 + (items.length - 1) * 9 + 10;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = Math.max(10, Math.min(vw - W - 10, align === 'left' ? from.left : align === 'right' ? from.left + from.width - W : from.left + from.width / 2 - W / 2));
  const below = from.top + from.height / 2 < vh / 2;
  const top = below ? from.top + from.height + 8 : from.top - H - 8;
  let n = 0;
  return (
    <>
      <div className="pointer-events-auto absolute inset-0 z-50" onPointerDown={onClose} data-menu-scrim />
      <motion.div
        data-r7-menu={name}
        className="r7-menu r8-menu pointer-events-auto absolute z-50 overflow-hidden"
        initial={{ left: from.left, top: from.top, width: from.width, height: from.height, borderRadius: from.height / 2, opacity: 0.6 }}
        animate={{ left, top, width: W, height: H, borderRadius: 20, opacity: 1 }}
        exit={{ left: from.left, top: from.top, width: from.width, height: from.height, borderRadius: from.height / 2, opacity: 0, transition: { duration: 0.18 } }}
        transition={MORPH}
      >
        <div className="py-[5px]" style={{ width: W }}>
          {items.map((g, gi) => {
            const gutter = g.some((x) => x.on);
            return (
              <div key={gi} className={gi ? 'r8-group' : ''}>
                {g.map((it, ri) => (
                  <div key={it.id} className={ri ? 'r8-sep' : ''}>
                    <MenuRow it={it} gutter={gutter} onPick={onPick} i={n++} />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </motion.div>
    </>
  );
}

function GlassMenu({ from, items, onPick, onClose, align, name }: { from: Rect; items: MenuItem[][]; onPick: (id: string) => void; onClose: () => void; align: 'left' | 'right' | 'centre'; name: string }) {
  const W = 248;
  const rows = items.reduce((n, g) => n + g.length, 0);
  const H = rows * 44 + (items.length - 1) * 8 + 8;
  const vw = typeof window === 'undefined' ? 390 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 844 : window.innerHeight;
  const left = Math.max(10, Math.min(vw - W - 10, align === 'left' ? from.left : align === 'right' ? from.left + from.width - W : from.left + from.width / 2 - W / 2));
  const below = from.top + from.height / 2 < vh / 2;
  const top = below ? from.top + from.height + 8 : from.top - H - 8;
  return (
    <>
      <div className="pointer-events-auto absolute inset-0 z-50" onPointerDown={onClose} data-menu-scrim />
      <motion.div
        data-r7-menu={name}
        className="r7-menu pointer-events-auto absolute z-50 overflow-hidden"
        initial={{ left: from.left, top: from.top, width: from.width, height: from.height, borderRadius: from.height / 2, opacity: 0.6 }}
        animate={{ left, top, width: W, height: H, borderRadius: 18, opacity: 1 }}
        exit={{ left: from.left, top: from.top, width: from.width, height: from.height, borderRadius: from.height / 2, opacity: 0, transition: { duration: 0.18 } }}
        transition={MORPH}
      >
        <motion.div className="py-1" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.08, duration: 0.16 } }} exit={{ opacity: 0, transition: { duration: 0.06 } }} style={{ width: W }}>
          {items.map((g, gi) => (
            <div key={gi} className={gi ? 'mt-1 border-t-[6px] border-black/20' : ''}>
              {g.map((it) => (
                <button key={it.id} type="button" data-menu-item={it.id} onClick={() => (haptic.selectionChanged(), onPick(it.id))} className="flex h-11 w-full cursor-pointer items-center gap-3 px-4 text-left text-[16px] text-[#F2F2F3] active:bg-white/10">
                  {g.some((x) => x.on !== undefined) && <span className="w-4 shrink-0">{it.on && <RemixIcon name="check" className="size-4" />}</span>}
                  <span className="min-w-0 flex-1 truncate">{it.label}</span>
                  {it.sub && <span className="text-[13px] text-[#9A99A2]">{it.sub}</span>}
                  {it.icon && <RemixIcon name={it.icon as never} className="size-[18px] text-[#C9C8CE]" />}
                </button>
              ))}
            </div>
          ))}
        </motion.div>
      </motion.div>
    </>
  );
}

// ----- sheets: grabber, three detents -----

export type Detent = 'small' | 'half' | 'full';
const FRACTION: Record<Detent, number> = { small: 0.26, half: 0.52, full: 0.93 };

function Sheet({ name, detent, setDetent, children, header, accent }: { name: string; detent: Detent; setDetent: (d: Detent) => void; children: ReactNode; header: ReactNode; accent?: string }) {
  const vh = typeof window === 'undefined' ? 844 : window.innerHeight;
  const full = vh * FRACTION.full;
  const y = useMotionValue(full);
  const target = full - vh * FRACTION[detent];
  useEffect(() => {
    const a = animate(y, target, SHEET);
    return () => a.stop();
  }, [target, y]);
  const start = useRef<{ y0: number; p0: number; t0: number } | null>(null);
  const drag = {
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      start.current = { y0: y.get(), p0: e.clientY, t0: performance.now() };
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!start.current) return;
      y.set(Math.max(-12, start.current.y0 + e.clientY - start.current.p0));
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (!start.current) return;
      const v = (e.clientY - start.current.p0) / Math.max(1, performance.now() - start.current.t0);
      const at = y.get() + v * 180;
      start.current = null;
      const best = (Object.keys(FRACTION) as Detent[]).reduce((b, d) => (Math.abs(full - vh * FRACTION[d] - at) < Math.abs(full - vh * FRACTION[b] - at) ? d : b), 'small');
      if (best !== detent) haptic.selectionChanged();
      setDetent(best);
      animate(y, full - vh * FRACTION[best], SHEET);
    },
  };
  return (
    <motion.section
      data-r7-sheet={name}
      data-detent={detent}
      className="r7-sheet pointer-events-auto absolute inset-x-0 bottom-0 z-40 mx-auto flex max-w-[480px] flex-col overflow-hidden rounded-t-[34px] text-[#F2F2F3] lg:inset-x-auto lg:bottom-4 lg:left-4 lg:w-[400px] lg:rounded-[30px]"
      style={{ height: full, y }}
      initial={{ y: full }}
      exit={{ y: full, transition: { duration: 0.22 } }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="shrink-0 touch-none select-none" {...drag} data-sheet-handle>
        <span className="mx-auto mt-[6px] block h-[5px] w-9 rounded-full bg-white/25" style={accent ? { background: accent, opacity: 0.55 } : undefined} aria-hidden />
        {header}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10">{children}</div>
    </motion.section>
  );
}

/** A round glass button in a sheet header (Apple's share / close). */
function HeadButton({ name, icon, onTap, onHold, label, forced }: { name: string; icon: string; onTap?: (el: HTMLElement) => void; onHold?: (el: HTMLElement) => void; label: string; forced?: 'down' }) {
  return (
    <Control name={name} label={label} onTap={onTap} onHold={onHold} forced={forced} className="grid size-[34px] place-items-center rounded-full text-[#D9D8DE]">
      <RemixIcon name={icon as never} className="size-[18px]" />
    </Control>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <div className="mx-4 mt-5 overflow-hidden rounded-[14px] bg-white/[0.06] [&>*+*]:border-t [&>*+*]:border-white/[0.08]">{children}</div>;
}
function PlainRow({ title, value, onTap, chevron = true, data }: { title: string; value?: string; onTap?: () => void; chevron?: boolean; data?: string }) {
  return (
    <button type="button" data-row={data} onClick={onTap} className="flex h-[50px] w-full cursor-pointer items-center gap-3 px-4 text-left active:bg-white/[0.05]">
      <span className="flex-1 text-[16px]">{title}</span>
      {value && <span className="text-[15px] text-[#9A99A2] tabular-nums">{value}</span>}
      {chevron && <RemixIcon name="arrowRightS" className="size-5 text-[#6F6E76]" />}
    </button>
  );
}

// ----- climb sheet -----

const COLOUR_NAME: Record<string, string> = { red: 'Red', salmon: 'Salmon', orange: 'Orange', yellow: 'Yellow', green: 'Green', teal: 'Teal', blue: 'Blue', purple: 'Purple', pink: 'Pink', black: 'Black', grey: 'Grey', white: 'White' };
const wallOf = (id: string) => [...BY_WALL].find(([, l]) => l.some((x) => x.id === id))?.[0] ?? '';
const daysAgo = (ms: number | null | undefined) => (ms ? Math.max(1, Math.round((Date.now() - ms) / 864e5)) : null);
const statusText = (m: Mine | undefined) => (m === 'flashed' ? 'Flashed' : m === 'sent' ? 'Sent' : m === 'tried' ? 'Tried' : 'Not yet');

function ClimbSheet({ id, log, extra, detent, setDetent, onClose, onLog, menuOpen, setMenu, v8, rate }: { v8?: boolean; rate?: 'a' | 'b' | null; id: string; log: Mine | undefined; extra: Record<string, number>; detent: Detent; setDetent: (d: Detent) => void; onClose: () => void; onLog: () => void; menuOpen: Rect | null; setMenu: (r: Rect | null) => void }) {
  const c = CLIMB.get(id)!;
  const wall = WALL.get(wallOf(id));
  const look = holdLook('rich', c.holdColor, true);
  const sends = Math.round(((WEEK.get(id) ?? 0) + (extra[id] ?? 0)) * 0.35);
  const set = daysAgo(wall?.setStartedAt);
  const accent = tintOf(wall?.id ?? '', 'medium').edge;
  const header = (
    <div className="flex items-start gap-3 px-5 pt-3 pb-1">
      <div className="min-w-0 flex-1">
        <h2 className="text-[28px] leading-[1.12] font-semibold tracking-[-0.015em]">
          <span className="mr-2 inline-grid h-[26px] min-w-[38px] -translate-y-[3px] place-items-center rounded-[9px] px-1.5 align-middle text-[14px] font-semibold tabular-nums" style={{ background: look.background, color: look.color }}>
            {gradeOf(c)}
          </span>
          {COLOUR_NAME[familyOf(c.holdColor)]}
        </h2>
        <p className="mt-1 text-[15px] text-[#9A99A2]">{wall?.name}{set ? ` · set ${set} days ago` : ''}</p>
      </div>
      <div className="flex gap-2 pt-1">
        <HeadButton name="more" icon="dotsThree" label="More" onTap={(el) => setMenu(rectOf(el))} onHold={(el) => setMenu(rectOf(el))} forced={menuOpen ? 'down' : undefined} />
        <HeadButton name="close" icon="close" label="Close" onTap={onClose} />
      </div>
    </div>
  );
  return (
    <Sheet name="climb" detent={detent} setDetent={setDetent} header={header} accent={v8 ? accent : undefined}>
      {v8 ? (
        // Round 8: Apple's equal action tiles, icon over label; only the first is filled, in the wall's own colour.
        <div className="mt-4 grid grid-cols-3 gap-2 px-5" data-accent={accent}>
          <Control name="log" onTap={onLog} className="r7-fill flex h-[60px] flex-col items-center justify-center gap-1 rounded-[16px] text-[13px] font-semibold" style={{ background: accent, color: '#101113' }}>
            <RemixIcon name="check" className="size-[22px]" />
            {log === 'sent' || log === 'flashed' ? 'Sent' : 'Log a send'}
          </Control>
          <Control name="project" className="flex h-[60px] flex-col items-center justify-center gap-1 rounded-[16px] text-[13px] font-semibold" style={{ color: accent }}>
            <RemixIcon name="flag" className="size-[21px]" />
            Project
          </Control>
          <Control name="beta" className="flex h-[60px] flex-col items-center justify-center gap-1 rounded-[16px] text-[13px] font-semibold" style={{ color: accent }}>
            <RemixIcon name="playCircle" className="size-[21px]" />
            Beta
          </Control>
        </div>
      ) : (
      <div className="mt-4 flex gap-2 px-5">
        <Control name="log" onTap={onLog} className="r7-fill flex h-[50px] flex-[1.4] items-center justify-center gap-2 rounded-full text-[16px] font-semibold">
          <RemixIcon name="check" className="size-5" />
          {log === 'sent' || log === 'flashed' ? 'Sent' : 'Log a send'}
        </Control>
        <Control name="project" className="flex h-[50px] flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-[#E6E5EA]">
          <RemixIcon name="add" className="size-[18px]" />
          Project
        </Control>
      </div>
      )}
      <div className="mt-5 grid grid-cols-3 px-5">
        {[
          ['This week', `${sends} ${sends === 1 ? 'send' : 'sends'}`],
          ['You', statusText(log)],
          ['Rating', rate ? <Rating kind={rate} value={RATING.value} count={RATING.count} colour={accent} /> : '4.2 of 5'],
        ].map(([k, v], i) => (
          <div key={k as string} className={`px-3 first:pl-0 ${i ? 'border-l border-white/[0.1]' : ''}`}>
            <div className="text-[12px] text-[#8E8D95]">{k}</div>
            <div className="mt-0.5 text-[17px] font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      <Rows>
        <PlainRow title="Your attempts" value={log ? '3' : '0'} />
        <PlainRow title="Comments" value="4" />
        <PlainRow title="Beta video" value="1" />
      </Rows>
      <Rows>
        <PlainRow title="Other climbs on this wall" value={String((BY_WALL.get(wall?.id ?? '') ?? []).filter(graded).length - 1)} />
      </Rows>
    </Sheet>
  );
}

// ----- layers sheet -----

const IR_BAR = 'linear-gradient(90deg, rgb(58 36 150), rgb(128 44 160), rgb(214 70 110), rgb(236 132 62), rgb(250 232 178))';
const sentCount = [...MINE.values()].filter((m) => m !== 'tried').length;
const LAYERS: { id: Exclude<Layer, 'none'>; name: string; sub: string }[] = [
  { id: 'heat', name: 'Heat', sub: 'Where people climbed this week' },
  { id: 'crew', name: 'Crew tonight', sub: `${CREW.length} sends by friends since 6 pm` },
  { id: 'mine', name: 'Mine', sub: `${sentCount} sends here` },
  { id: 'projects', name: 'Projects', sub: `${PROJECTS.length} climbs you are working on` },
];

function LayersSheet({ layer, pick, detent, setDetent, onClose }: { layer: Layer; pick: (l: Layer) => void; detent: Detent; setDetent: (d: Detent) => void; onClose: () => void }) {
  const header = (
    <div className="flex items-center px-5 pt-3 pb-1">
      <h2 className="flex-1 text-[26px] font-semibold tracking-[-0.01em]">Map layers</h2>
      <HeadButton name="close" icon="close" label="Close" onTap={onClose} />
    </div>
  );
  return (
    <Sheet name="layers" detent={detent} setDetent={setDetent} header={header}>
      <p className="px-5 text-[15px] text-[#9A99A2]">One at a time, over the walls.</p>
      <Rows>
        {LAYERS.map((l) => (
          <button key={l.id} type="button" data-row={`layer-${l.id}`} onClick={() => pick(l.id)} className="flex min-h-[60px] w-full cursor-pointer items-center gap-3 px-4 py-2 text-left active:bg-white/[0.05]">
            <span className="min-w-0 flex-1">
              <span className="block text-[16px]">{l.name}</span>
              <span className="block text-[13px] text-[#9A99A2]">{l.sub}</span>
            </span>
            {l.id === 'heat' && <span className="h-[6px] w-8 rounded-full" style={{ background: IR_BAR }} />}
            <span className={`grid size-[22px] place-items-center rounded-full ${layer === l.id ? 'bg-[#F2F2F3] text-[#121214]' : 'border border-white/25'}`}>{layer === l.id && <RemixIcon name="check" className="size-4" />}</span>
          </button>
        ))}
      </Rows>
    </Sheet>
  );
}

// ----- You (Strava's profile and Progress, translated) -----

function YouSheet({ detent, setDetent, onClose }: { detent: Detent; setDetent: (d: Detent) => void; onClose: () => void }) {
  const top = Math.max(...ME.weeks);
  const header = (
    <div className="flex items-center gap-3 px-5 pt-3 pb-1">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#2E2E35] text-[17px] font-semibold">{ME.initial}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[20px] leading-tight font-semibold">{ME.name}</span>
        <span className="block text-[14px] text-[#9A99A2]">Silver Street</span>
      </span>
      <HeadButton name="close" icon="close" label="Close" onTap={onClose} />
    </div>
  );
  return (
    <Sheet name="you" detent={detent} setDetent={setDetent} header={header}>
      <div data-you-numbers className="mt-5 grid grid-cols-3 px-5">
        {[
          [String(ME.sendsThisMonth), 'Sends this month'],
          [ME.hardest, 'Hardest'],
          [String(ME.walls), 'Walls climbed'],
        ].map(([n, k]) => (
          <div key={k}>
            <div className="text-[44px] leading-none font-semibold tracking-[-0.03em] tabular-nums">{n}</div>
            <div className="mt-1.5 text-[13px] text-[#9A99A2]">{k}</div>
          </div>
        ))}
      </div>
      <div className="mt-7 px-5">
        <div className="flex items-baseline justify-between">
          <span className="text-[17px] font-semibold">Last 8 weeks</span>
          <span className="text-[14px] text-[#9A99A2] tabular-nums">{ME.weeks.at(-1)} this week</span>
        </div>
        <div data-you-chart className="mt-3 flex h-[96px] items-end gap-[7px] border-b border-white/[0.12]">
          {ME.weeks.map((n, i) => (
            <div key={i} className="flex-1 rounded-t-[4px]" style={{ height: `${(n / top) * 100}%`, background: i === ME.weeks.length - 1 ? ACCENT : 'rgb(255 255 255 / 0.22)' }} />
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-[12px] text-[#77767E]">
          <span>8 weeks ago</span>
          <span>This week</span>
        </div>
      </div>
      <div data-helix-frame className="mx-5 mt-6 grid h-[110px] place-items-center rounded-[16px] bg-white/[0.04] text-center text-[13px] text-[#77767E]">
        Climber DNA
      </div>
      <Rows>
        <PlainRow title="Projects" value={String(PROJECTS.length)} data="you-projects" />
        <PlainRow title="Lists" value="3" />
        <PlainRow title="Inbox" value="2" />
        <PlainRow title="Crew" value="5" />
      </Rows>
      <Rows>
        <PlainRow title="Settings" />
      </Rows>
    </Sheet>
  );
}

// ----- zone info card, out of a zone's label -----

export type ZoneHold = { wallId: string; from: Rect };

function ZoneCard({ hold, onClose, v8, onZone }: { hold: ZoneHold; onClose: () => void; v8?: boolean; onZone?: (wallId: string) => void }) {
  const w = WALL.get(hold.wallId)!;
  const list = (BY_WALL.get(w.id) ?? []).filter(graded);
  const nums = list.map((c) => c.gradeNumeric ?? 0);
  const set = w.setStartedAt ? new Date(w.setStartedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
  const W = 256;
  const H = v8 ? 152 : 104;
  const vw = window.innerWidth;
  const left = Math.max(12, Math.min(vw - W - 12, hold.from.left + hold.from.width / 2 - W / 2));
  const top = hold.from.top > H + 70 ? hold.from.top - H - 8 : hold.from.top + hold.from.height + 8;
  return (
    <>
      <div className="pointer-events-auto absolute inset-0 z-50" onPointerDown={onClose} data-menu-scrim />
      <motion.div
        data-zone-card={w.id}
        className="r7-menu pointer-events-auto absolute z-50 overflow-hidden"
        initial={{ left: hold.from.left, top: hold.from.top, width: hold.from.width, height: hold.from.height, borderRadius: 8, opacity: 0.5 }}
        animate={{ left, top, width: W, height: H, borderRadius: 20, opacity: 1 }}
        exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
        transition={MORPH}
      >
        <motion.div className="px-4 pt-3.5" style={{ width: W }} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.08 } }}>
          <div className="flex items-center gap-2 text-[17px] font-semibold">
            {v8 && <span className="size-2.5 rounded-full" style={{ background: tintOf(w.id, 'medium').edge }} />}
            {w.name}
          </div>
          <div className="mt-3 grid grid-cols-3">
            {[
              [String(list.length), 'climbs'],
              [nums.length ? `V${Math.min(...nums)}–${Math.max(...nums)}` : '—', 'grades'],
              [set, 'set'],
            ].map(([n, k]) => (
              <div key={k}>
                <div className="text-[19px] leading-none font-semibold whitespace-nowrap tabular-nums">{n}</div>
                <div className="mt-1 text-[12px] text-[#9A99A2]">{k}</div>
              </div>
            ))}
          </div>
          {v8 && (
            <button type="button" data-zone-open className="r8-row r8-sep -mx-4 mt-3 flex h-11 w-[calc(100%+32px)] cursor-pointer items-center px-4 text-left text-[15px] text-[#E4E3E8]" onClick={() => (onClose(), onZone?.(w.id))}>
              <span className="flex-1">Show its climbs</span>
              <RemixIcon name="arrowRightS" className="size-5 text-[#9A99A2]" />
            </button>
          )}
        </motion.div>
      </motion.div>
    </>
  );
}

// ----- the HUD -----

export type R7HudProps = {
  st: R7State;
  calm: boolean;
  away: boolean;
  layer: Layer;
  setLayer: (l: Layer) => void;
  panel: Panel;
  setPanel: (p: Panel) => void;
  onHome: () => void;
  selected: string | null;
  setSelected: (id: string | null) => void;
  logs: Record<string, Mine>;
  extra: Record<string, number>;
  onLog: (id: string) => void;
  zoneHold: ZoneHold | null;
  setZoneHold: (z: ZoneHold | null) => void;
  onZone?: (wallId: string) => void;
};

type Open = { id: 'gym' | 'layers' | 'you' | 'more'; from: Rect } | null;

export function R7Hud(p: R7HudProps) {
  const { st, calm, away, layer, setLayer, panel, setPanel, onHome, selected, setSelected, logs, extra } = p;
  const [open, setOpen] = useState<Open>(null);
  const [detent, setDetent] = useState<Detent>(st.s === 'you' ? 'full' : 'half');
  const [youDetent, setYouDetent] = useState<Detent>('full');
  const [layersDetent, setLayersDetent] = useState<Detent>('half');
  const sheetUp = panel === 'you' || panel === 'layers' || selected !== null;
  const show = calm && !sheetUp;
  const forcedPress = st.s === 'press' ? 'down' : undefined;

  // States for the stills.
  useEffect(() => {
    const t = setTimeout(() => {
      const el = (n: string) => document.querySelector(`[data-control="${n}"]`);
      if (st.s === 'hold' && el('layers')) setOpen({ id: 'layers', from: rectOf(el('layers')!) });
      if (st.s === 'menu' && el('more')) setOpen({ id: 'more', from: rectOf(el('more')!) });
    }, 1200);
    return () => clearTimeout(t);
  }, [st.s]);

  const menus: Record<NonNullable<Open>['id'], { items: MenuItem[][]; align: 'left' | 'right' | 'centre' }> = {
    gym: { align: 'left', items: [[{ id: 'sst', label: 'Silver Street', on: true }, { id: 'mem', label: 'Memorial' }, { id: 'katy', label: 'Katy', sub: 'Ropes' }]] },
    layers: { align: 'centre', items: [LAYERS.map((l) => ({ id: l.id, label: l.name, on: layer === l.id }) as MenuItem), [{ id: 'all', label: 'All layers', icon: 'arrowRightS' }]] },
    you: { align: 'centre', items: [[{ id: 'projects', label: 'Projects', sub: String(PROJECTS.length) }, { id: 'lists', label: 'Lists' }, { id: 'inbox', label: 'Inbox', sub: '2' }], [{ id: 'settings', label: 'Settings' }]] },
    more: { align: 'right', items: [[{ id: 'list', label: 'Add to a list', icon: 'add' }, { id: 'share', label: 'Share', icon: 'share' }], [{ id: 'report', label: 'Report a problem', icon: 'flag' }]] },
  };
  const crewN = CREW.length;
  const menus8: typeof menus = {
    gym: { align: 'left', items: [[{ id: 'sst', label: 'Silver Street', on: true, icon: 'gym' }, { id: 'mem', label: 'Memorial', icon: 'gym' }, { id: 'katy', label: 'Katy', detail: 'Ropes', icon: 'gym' }]] },
    layers: {
      align: 'centre',
      items: [
        [
          { id: 'heat', label: 'Heat', on: layer === 'heat', detail: <span className="inline-block h-[5px] w-6 rounded-full align-middle" style={{ background: IR_BAR }} />, icon: 'flash' },
          { id: 'crew', label: 'Crew tonight', on: layer === 'crew', detail: `${crewN} sends`, icon: 'crew' },
          { id: 'mine', label: 'Mine', on: layer === 'mine', detail: String(sentCount), icon: 'you' },
          { id: 'projects', label: 'Projects', on: layer === 'projects', detail: String(PROJECTS.length), icon: 'flag' },
        ],
        [{ id: 'all', label: 'All layers', icon: 'sections' }],
      ],
    },
    you: { align: 'centre', items: [[{ id: 'projects', label: 'Projects', detail: String(PROJECTS.length), icon: 'flag' }, { id: 'lists', label: 'Lists', detail: '3', icon: 'tag' }, { id: 'inbox', label: 'Inbox', detail: '2', icon: 'bell' }], [{ id: 'settings', label: 'Settings', icon: 'settings' }]] },
    more: { align: 'right', items: [[{ id: 'list', label: 'Add to a list', icon: 'add' }, { id: 'share', label: 'Share', icon: 'share' }], [{ id: 'report', label: 'Report a problem', icon: 'flag' }]] },
  };
  const M = st.v8 ? menus8 : menus;
  const pick = (id: string) => {
    if (open?.id === 'layers') {
      if (id === 'all') setPanel('layers');
      else setLayer(layer === id ? 'none' : (id as Layer));
    }
    if (open?.id === 'you' && id) setPanel('you');
    setOpen(null);
  };
  const hold = (id: NonNullable<Open>['id']) => (el: HTMLElement) => setOpen({ id, from: rectOf(el) });

  return (
    <GlassLevel.Provider value={st.g}>
    <div data-hud data-r7 data-glass={st.g} className="pointer-events-none absolute inset-0 z-30">
      <AnimatePresence>
        {show && (
          <motion.div key="gym" className="absolute top-[max(14px,env(safe-area-inset-top))] left-4" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.12 } }}>
            <Control name="gym" lens={22} onTap={(el) => setOpen({ id: 'gym', from: rectOf(el) })} onHold={hold('gym')} className="flex h-11 items-center gap-1 rounded-full pr-3 pl-4 text-[16px] font-semibold text-[#F2F2F3]">
              Silver Street
              <RemixIcon name="caretDown" className="size-4 text-[#A9A8B0]" />
            </Control>
          </motion.div>
        )}
        {show && away && (
          <motion.div key="fit" className="absolute top-[max(14px,env(safe-area-inset-top))] right-4" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.12 } }}>
            <Control name="back" lens={22} label="Whole gym" onTap={onHome} className="grid size-11 place-items-center rounded-full text-[#F2F2F3]">
              <RemixIcon name="fit" className="size-5" />
            </Control>
          </motion.div>
        )}
        {show && (
          <motion.div key="dock" data-dock-bar className="absolute bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 items-center gap-2" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20, transition: { duration: 0.12 } }}>
            <Control name="layers" lens={25} forced={forcedPress} onTap={() => setPanel('layers')} onHold={hold('layers')} className={`flex h-[50px] items-center gap-2 rounded-full pr-5 pl-4 text-[15px] font-semibold whitespace-nowrap text-[#F2F2F3] ${layer !== 'none' ? 'r7-on' : ''}`}>
              {layer === 'heat' ? <span className="h-[6px] w-6 rounded-full" style={{ background: IR_BAR }} /> : <RemixIcon name="sections" className="size-5" />}
              {layer === 'none' ? 'Map layers' : LAYERS.find((l) => l.id === layer)?.name}
            </Control>
            <Control name="you" lens={25} onTap={() => setPanel('you')} onHold={hold('you')} className="flex h-[50px] items-center gap-2 rounded-full pr-5 pl-2 text-[15px] font-semibold text-[#F2F2F3]">
              <span className="grid size-[34px] place-items-center rounded-full bg-white/[0.14] text-[13px]">{ME.initial}</span>
              You
            </Control>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selected && <ClimbSheet key={`c${selected}`} v8={st.v8} rate={st.rate} id={selected} log={logs[selected]} extra={extra} detent={detent} setDetent={setDetent} onClose={() => setSelected(null)} onLog={() => p.onLog(selected)} menuOpen={open?.id === 'more' ? open.from : null} setMenu={(r) => setOpen(r ? { id: 'more', from: r } : null)} />}
        {panel === 'layers' && !selected && <LayersSheet key="layers" layer={layer} pick={(l) => setLayer(layer === l ? 'none' : l)} detent={layersDetent} setDetent={setLayersDetent} onClose={() => setPanel('none')} />}
        {panel === 'you' && !selected && <YouSheet key="you" detent={youDetent} setDetent={setYouDetent} onClose={() => setPanel('none')} />}
      </AnimatePresence>

      <AnimatePresence>{open && (st.v8 ? <GlassMenu8 key={open.id} name={open.id} from={open.from} items={M[open.id].items} align={M[open.id].align} onPick={pick} onClose={() => setOpen(null)} /> : <GlassMenu key={open.id} name={open.id} from={open.from} items={M[open.id].items} align={M[open.id].align} onPick={pick} onClose={() => setOpen(null)} />)}</AnimatePresence>
      <AnimatePresence>{p.zoneHold && <ZoneCard key={p.zoneHold.wallId} v8={st.v8} onZone={p.onZone} hold={p.zoneHold} onClose={() => p.setZoneHold(null)} />}</AnimatePresence>
    </div>
    </GlassLevel.Provider>
  );
}

/** Press-and-hold on a zone's label (used by the map's zone layer). */
export function useZoneHold(onHold: (wallId: string, el: HTMLElement) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef<[number, number]>([0, 0]);
  // pass: let the press reach the map too (zone names in round 8), so a drag that starts on a name still pans; moving cancels the hold.
  return (wallId: string, pass = false) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!pass) e.stopPropagation();
      start.current = [e.clientX, e.clientY];
      const el = e.currentTarget;
      el.dataset.pressed = '1';
      haptic.impactLight();
      timer.current = setTimeout(() => {
        haptic.selectionChanged();
        onHold(wallId, el);
      }, HOLD_MS);
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      delete e.currentTarget.dataset.pressed;
      clearTimeout(timer.current);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (Math.hypot(e.clientX - start.current[0], e.clientY - start.current[1]) < 8) return;
      delete e.currentTarget.dataset.pressed;
      clearTimeout(timer.current);
    },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
      delete e.currentTarget.dataset.pressed;
      clearTimeout(timer.current);
    },
  });
}
export { rectOf };
