// The sheet kit (2026-12-14): the halftone-map mock-up's sheet chrome, header buttons, grouped rows, glass tiles and
// rating, promoted from lab/halftone-map/R7.tsx (round 9, glass strength g=2) for app-wide use. Code as in R7, minus the
// lab's data and stills props. The surfaces are the glass kit's (design/glass.css and the --gk-* tokens, R7's g=2 look
// already flattened); design/sheet.css adds the filled tile. The press is design/press.ts (R7's usePress, ported: the
// tap is the element's click, so keyboards work). Detent maths from design/sheetDetents.ts.
//
// Exports and props
//   GlassSheet       { name, detent, setDetent, onClose, header, accent?, children }
//                    A bottom sheet at three heights ('small' | 'half' | 'full'). Drag the grabber or header; it springs
//                    to the height nearest where the release speed would carry it (design/release.ts), and a fling down
//                    past the smallest height closes it (onClose). One spring moves it everywhere and turns round
//                    mid-flight (design/interruptible.ts); it dims and pushes back the map by its height (design/depth.ts). The content works like Apple Maps' (design/sheetGestures.ts):
//                    below full a drag or wheel on it grows the sheet before anything scrolls, at full it scrolls, and
//                    a pull down at its top shrinks the sheet, then closes it (onClose). An owner that keeps the sheet
//                    open from onClose (a setter sheet asks "Close without saving?" first) gets it back at the height
//                    it had, as an iOS sheet that refuses to close springs back. Content that keeps its own
//                    vertical drags: touch-action without pan-y, or data-sheet-nodrag. Keep the content's scroller this
//                    one (overflow-y auto at every height). position: fixed (its height is a share of the window),
//                    so render it at the screen's root, never inside a transformed or backdrop-filtered element (that
//                    includes another sheet: stack sheets as siblings). A 400 px left panel on a wide screen.
//                    Render it inside <AnimatePresence> so it slides out.
//                    Gives its children useSheet() = { inSheet: true, close: onClose } (design/sheetContext.ts).
//                    `accent` tints the grabber (a wall's colour). DOM: data-sheet={name}, data-detent, data-sheet-handle,
//                    data-sheet-body (the scroller).
//   SheetHeadButton  { name, icon: RemixName, label, onTap?(el), onHold?(el), forced?: 'down' }
//                    A 44 px round glass button for a sheet's header (close, more). `forced` keeps it lit while its menu is open.
//   SheetRows        { children, className? }  A rounded group of rows with hairlines between (one group per topic).
//                    `className` is added after the group's own classes. Tailwind orders utilities by property and
//                    value, not by class order, so to undo the group's mx-4 / mt-5 use the important form (mx-0!).
//   SheetRow         { title, value?, sub?, checked?, onTap?, chevron? = true, data?, leading?, attrs? }
//                    A 50 px row: title, quiet value, chevron. `sub` (text, or a node such as a line with a chip)
//                    adds a second line (60 px). `checked` (true/false) puts a check circle at the end instead of the
//                    chevron: a pick list, one row per choice. data-row={data}. `leading` is drawn before the title,
//                    centred and never shrunk (a grade chip, an avatar); null, undefined or false draw nothing, so
//                    `leading={cond && <Chip />}` works. `attrs` ({ 'data-x': …, 'aria-label': …,
//                    role }) is spread onto the row's <button>: it may replace data-row, aria-pressed and type, never
//                    the row's class or its handlers. Type RowAttrs.
//   GlassTile        { name, onTap?(el), onHold?(el), fill?, label?, forced?, className?, style?, children }
//                    A glass control with the kit's press (tips toward the finger, design/tilt.ts; held 1.14 at 350 ms). Size, radius
//                    and layout come from className. `fill` = the one filled action in a sheet; colour it with style.
//                    DOM: data-control={name}, data-pressed while down.
//   AvatarChip       { name: string | null, photoUrl?, size: 'sm' | 'md' | 'lg' }
//                    The one avatar: R7's You sheet avatar (a round chip, the name's first letter at 600). lg 44 px /
//                    17 px (a person's header), md 36 / 14 (a post, a person row), sm 32 / 12 (a comment). A photo
//                    fills the circle; null (nobody signed in) draws the Remix person icon; '' an empty chip (loading).
//                    Its fill is white at 8 %, not R7's solid #2E2E35: on the sheet that is the same colour (measured
//                    in the kit preview), and in a SheetRows group it stays a step lighter than the group's fill,
//                    where #2E2E35 would vanish. aria-hidden (the name beside it is the label). DOM: data-avatar={size}.
//                    The map dock's avatar is the dock's own look (R7: 34 px, white 14 % on the glass pill), not this.
//   GradeChip        { grade, colour, size: 'sm' | 'md' | 'lg', named?, className? }
//                    The one grade chip: the climb sheet header's, in the hold's colour from map/holdLook (the marks'
//                    palette, vivid) with a hairline edge on black. `colour` is the hold's hex (#rrggbb or rrggbb);
//                    null or anything else draws a quiet chip (convert colour names first, e.g. feed's holdHex).
//                    lg 26 px / 14 (a title), md 24 / 13 (a climb row), sm 22 / 12 (a strip of grades). `named` also
//                    says the colour to screen readers (", teal") where no colour word is beside the chip. `className`
//                    places it (the header's mr-2 -translate-y-[3px] align-middle). DOM: data-grade-chip={grade}.
//                    design/GradeSquircle.tsx stays the old map's chip (switch off).
//   SHEET_PAGE_SPRING  the house spring (design/spring.ts)
//                    The one spring for a page pushed inside a sheet. As the climb sheet uses it: the page comes in
//                    28 px from the side it is pushed from with a fade and leaves the other way; with reduced motion,
//                    a fade over 0.12 s and no slide.
//   RatingStars      { kind: 'a' | 'b', value, count, colour }
//                    (a) one star, the number and a quiet count; (b) five stars filled to the value. Renders nothing
//                    below RATING_MIN ratings (owner rule: the average shows once 3 people have rated).
//   StarIcon         { filled?, className?, style? }  Remix star, line or fill.
//   RATING_MIN       3
//
// Type (styles/tokens.css, all Bricolage Grotesque):
//   .type-title    22/1.15, 800, -0.015em   sheet and screen titles
//   .type-number   44/1, 800, -0.03em, tabular   big numbers
//   .type-body     16/1.375, 400            rows, paragraphs
//   .type-label    13/1.25, 600             tile and button labels
//   .type-caption  12/1.3, 400              stat keys, small notes
import { useMotionValue, usePresence, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { FootContext } from './foot';
import { haptics } from './haptics';
import { pressedAttr, usePress } from './press';
import { holdLook } from '../map/holdLook';
import { REMIX, REMIX_FILL, RemixIcon, type RemixName } from './remixIcons';
import { SheetContext, SheetLanded } from './sheetContext';
import { sheetDepthNow, useDepthLayer } from './depth';
import { HOUSE_CURVE } from './curves';
import { HOUSE_SPRING, springTo, stopSpring, usePaint } from './interruptible';
import { addSample, releaseVelocity } from './release';
import { detentOffset, DETENT_FRACTION, flingCloses, snapDetent, type Detent } from './sheetDetents';
import { bindContentGestures } from './sheetGestures';
import './glass.css';
import './sheet.css';

export type { Detent };

/** A sheet coming up, going down or snapping to a height: the house spring (design/spring.ts), about 340 ms with no bounce
 * (owner 2026-12-19: "soft but smooth and responsive"; it was 200 / 26, about 450 ms, from 2026-12-16). */
const SHEET = HOUSE_SPRING;

// ----- glass tile: a control with the kit's press -----

export type GlassTileProps = {
  name: string;
  onTap?: (el: HTMLElement) => void;
  onHold?: (el: HTMLElement) => void;
  fill?: boolean;
  label?: string;
  forced?: 'down' | 'held';
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
};

export function GlassTile({ name, onTap, onHold, fill, label, forced, className, style, children }: GlassTileProps) {
  const p = usePress(onHold);
  const state = forced ?? p.state;
  return (
    <button
      type="button"
      data-control={name}
      data-pressed={pressedAttr(state)}
      aria-label={label}
      className={`vekt-glass ${fill ? 'vekt-glass-fill' : ''} pointer-events-auto cursor-pointer ${className ?? ''}`}
      style={style}
      {...p.handlers}
      onPointerDown={(e) => {
        // The press is this control's: not the map's pan, not the sheet's drag.
        e.stopPropagation();
        p.handlers.onPointerDown(e);
      }}
      onClick={p.guardClick((e) => onTap?.(e.currentTarget))}
    >
      {children}
    </button>
  );
}

// ----- sheets: grabber, three detents -----

const slide = (y: number) => ({ transform: `translateY(${y}px)` });

/** The window's height, kept up to date as the window is resized or the phone turned (844 in a static render). */
const onResize = (then: () => void) => {
  window.addEventListener('resize', then);
  return () => window.removeEventListener('resize', then);
};
const windowHeight = () => window.innerHeight;

/** The sheet's title: its header's data-sheet-title, else the header's h2. */
const sheetTitle = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-sheet-handle] [data-sheet-title], [data-sheet-handle] h2');

export type GlassSheetProps = {
  name: string;
  detent: Detent;
  setDetent: (d: Detent) => void;
  onClose: () => void;
  header: ReactNode;
  accent?: string;
  children: ReactNode;
};

export function GlassSheet({ name, detent, setDetent, onClose, header, accent, children }: GlassSheetProps) {
  const vh = useSyncExternalStore(onResize, windowHeight, () => 844);
  const full = vh * DETENT_FRACTION.full;
  const y = useMotionValue(full);
  const root = useRef<HTMLElement>(null);
  const target = detentOffset(detent, vh);
  // Rule 1 (docs/plan/apple-motion-rules.md): one spring moves the sheet up, between heights and away, and any new
  // target turns it from where it is at the speed it has. Closed, it slides away on the same spring and is removed once
  // it is gone; brought back before that (the same sheet opened again), it turns round. While it leaves it takes no
  // taps, so the map under it answers at once.
  // Reduced motion: it is just there, and just gone.
  const [present, safeToRemove] = usePresence();
  const reduced = useReducedMotion() ?? false;
  const [landed, setLanded] = useState(false);
  const land = useCallback(() => setLanded(true), []);
  const removed = useRef(safeToRemove);
  removed.current = safeToRemove;
  useEffect(() => {
    springTo(y, present ? target : full, { spring: SHEET, reduced, clamp: [Math.min(0, y.get()), full], onDone: present ? land : () => removed.current?.() });
  }, [present, target, full, y, reduced]);
  useEffect(() => () => stopSpring(y), [y]);
  // Drawn by the browser's compositor while it springs (usePaint), so building the content can't stutter the slide.
  usePaint(root, y, slide);
  // Rule 3: the map behind is dimmed and pushed back by how much of the screen the sheet covers (design/depth.ts).
  useDepthLayer(y, sheetDepthNow);
  // The content's own drags, wheel and focus (design/sheetGestures.ts): below full height they move the sheet first.
  const body = useRef<HTMLDivElement>(null);
  const live = useRef({ detent, setDetent, onClose, present, reduced });
  live.current = { detent, setDetent, onClose, present, reduced };
  /** Let go after a drag (the grabber's or the content's): spring to `to` at the finger's speed (px per ms), and close
   * too when `close`. Rule 2: the speed carries into the spring, so a flick keeps moving as the finger left it. */
  const settle = useRef((to: Detent, close: boolean, v: number) => {
    const h = window.innerHeight;
    // Closed from elsewhere while the finger held it: the release finishes the exit (this spring replaces the exit's
    // onDone), so the sheet is still removed.
    if (!live.current.present) {
      springTo(y, h * DETENT_FRACTION.full, { spring: SHEET, reduced: live.current.reduced, velocity: v * 1000, onDone: () => removed.current?.() });
      return;
    }
    if (to !== live.current.detent) haptics.selectionChanged();
    // After a pull that closes: if the owner keeps the sheet (a question first), it springs back to the height it had
    // once this settle has ended. A closing sheet's exit retargets the spring, which drops this onDone; so does any
    // other move of the sheet.
    const back = () => {
      if (live.current.present) springTo(y, detentOffset(live.current.detent, window.innerHeight), { spring: SHEET, reduced: live.current.reduced, onDone: land });
    };
    // Never past fully open (no bounce off the top), but from an overdrag above it the sheet eases down, not snaps.
    springTo(y, detentOffset(to, h), { spring: SHEET, reduced: live.current.reduced, velocity: v * 1000, clamp: [Math.min(0, y.get()), h * DETENT_FRACTION.full], onDone: close ? back : land });
    if (close) live.current.onClose();
    else live.current.setDetent(to);
  }).current;
  useEffect(() => {
    if (!body.current || !root.current) return;
    const unbind = bindContentGestures(body.current, root.current, y, () => ({
      detent: live.current.detent,
      settle,
      step: (to) => {
        haptics.selectionChanged();
        live.current.setDetent(to);
      },
    }));
    return unbind;
  }, [y, settle]);
  // The grabber and header: the sheet follows the finger; the release speed (its last 100 ms, not the drag's average)
  // picks the height and closes the sheet on a fling down past the smallest one (design/release.ts).
  const start = useRef<{ y0: number; p0: number; id: number; samples: { t: number; y: number }[] } | null>(null);
  if (!present) start.current = null; // closing: a finger still on the grabber no longer moves it
  const drag = {
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      // A press that starts on a header button stays that button's: capturing it here would take its click away.
      if ((e.target as Element).closest('button, a, input, select, textarea, [role="button"]')) return;
      stopSpring(y);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      start.current = { y0: y.get(), p0: e.clientY, id: e.pointerId, samples: [{ t: e.timeStamp, y: e.clientY }] };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = start.current;
      if (!s || e.pointerId !== s.id) return;
      y.set(Math.max(-12, s.y0 + e.clientY - s.p0));
      addSample(s.samples, e.timeStamp, e.clientY);
    },
    onPointerUp: (e: React.PointerEvent) => {
      const s = start.current;
      if (!s || e.pointerId !== s.id) return;
      start.current = null;
      const v = e.type === 'pointerup' ? releaseVelocity(s.samples, e.timeStamp) : 0;
      const at = y.get();
      settle(snapDetent(at, v, window.innerHeight), e.type === 'pointerup' && flingCloses(at, v, window.innerHeight), v);
    },
  };
  // A screen reader hears a dialog named by its title; focus moves to the title on open and goes back to what had it once
  // the sheet goes. Not where the owner is already the dialog and moves focus itself (setter/Sheet.tsx, spray/SpraySheet.tsx).
  // No aria-modal: on a wide screen the sheet is a side panel beside the map.
  const titleId = useId();
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || el.parentElement?.closest('[role="dialog"]')) return;
    el.setAttribute('role', 'dialog');
    const t = sheetTitle(el);
    if (!t) return;
    t.id ||= titleId;
    t.tabIndex = -1;
    el.setAttribute('aria-labelledby', t.id);
  });
  const giveBack = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || el.parentElement?.closest('[role="dialog"]')) return;
    const had = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!had || !el.contains(had)) sheetTitle(el)?.focus({ preventScroll: true });
    const back = () => {
      const now = document.activeElement;
      if ((!now || now === document.body || el.contains(now)) && had?.isConnected) had.focus({ preventScroll: true });
    };
    giveBack.current = back;
    return back;
  }, []);
  useEffect(() => {
    if (!present) giveBack.current?.();
  }, [present]);
  const ctx = useMemo(() => ({ inSheet: true, close: onClose }), [onClose]);
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  return (
    <SheetContext.Provider value={ctx}>
      <section
        ref={root}
        data-sheet={name}
        data-detent={detent}
        data-closing={present ? undefined : ''}
        className="vekt-glass-sheet fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-[480px] flex-col overflow-hidden rounded-t-[34px] lg:inset-x-auto lg:bottom-4 lg:left-4 lg:w-[400px] lg:rounded-[30px]"
        style={{ height: full, pointerEvents: present ? 'auto' : 'none' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 touch-none select-none" {...drag} onPointerCancel={drag.onPointerUp} data-sheet-handle>
          <span className="vekt-glass-grabber" style={accent ? { background: accent, opacity: 0.55 } : undefined} aria-hidden />
          {header}
        </div>
        <div ref={body} data-sheet-body className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10">
          <FootContext.Provider value={foot}>
            <SheetLanded.Provider value={landed}>{children}</SheetLanded.Provider>
          </FootContext.Provider>
        </div>
        {/* The main button (design/foot.tsx). Below full height it is lifted by what hangs under the screen's edge. */}
        <div ref={setFoot} data-sheet-action style={{ marginBottom: target }} className="shrink-0 border-t border-white/[0.08] px-5 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] empty:hidden" />
      </section>
    </SheetContext.Provider>
  );
}

/** A round glass button in a sheet header (Apple's share / close). */
export function SheetHeadButton({ name, icon, onTap, onHold, label, forced }: { name: string; icon: RemixName; onTap?: (el: HTMLElement) => void; onHold?: (el: HTMLElement) => void; label: string; forced?: 'down' }) {
  return (
    <GlassTile name={name} label={label} onTap={onTap} onHold={onHold} forced={forced} className="grid size-11 place-items-center rounded-full">
      <RemixIcon name={icon} className="size-5 text-[#D9D8DE]" />
    </GlassTile>
  );
}

// ----- grouped rows -----

export function SheetRows({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`mx-4 mt-5 overflow-hidden rounded-[14px] bg-white/[0.06] [&>*+*]:border-t [&>*+*]:border-white/[0.08]${className ? ` ${className}` : ''}`}>{children}</div>;
}

/** A row's press (glass.css .vekt-glass-row reads data-pressed; the light's place and the lean are design/tilt.ts's). */
export const rowLight = {
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
    e.currentTarget.dataset.pressed = '1';
  },
  onPointerUp: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
  onPointerLeave: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
  onPointerCancel: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
};

/** Attributes a row passes through to its element: data-* and aria-* (and role) that tests and screen readers need. */
export type RowAttrs = Record<string, string | number | boolean | undefined>;

export type SheetRowProps = {
  title: string;
  value?: ReactNode;
  sub?: ReactNode;
  checked?: boolean;
  onTap?: () => void;
  chevron?: boolean;
  data?: string;
  leading?: ReactNode;
  attrs?: RowAttrs;
};

export function SheetRow({ title, value, sub, checked, onTap, chevron = true, data, leading, attrs }: SheetRowProps) {
  const pick = checked !== undefined;
  return (
    <button
      type="button"
      data-row={data}
      aria-pressed={pick ? checked : undefined}
      {...attrs}
      onClick={onTap}
      {...rowLight}
      className={`vekt-glass-row flex w-full cursor-pointer items-center gap-3 px-4 text-left active:bg-white/[0.05] ${sub ? 'min-h-[60px] py-2' : 'h-[50px]'}`}
    >
      {leading != null && leading !== false && <span className="flex shrink-0 items-center">{leading}</span>}
      {sub ? (
        <span className="min-w-0 flex-1">
          <span className="block text-[16px]">{title}</span>
          <span className="block text-[13px] text-fg-muted">{sub}</span>
        </span>
      ) : (
        <span className="min-w-0 flex-1 truncate text-[16px]">{title}</span>
      )}
      {value !== undefined && <span className="text-[15px] text-fg-muted tabular-nums">{value}</span>}
      {pick ? (
        <span className={`grid size-[22px] place-items-center rounded-full ${checked ? 'bg-fg text-[#121214]' : 'border border-white/25'}`}>{checked && <RemixIcon name="check" className="size-4" />}</span>
      ) : (
        chevron && <RemixIcon name="arrowRightS" className="size-5 text-fg-muted" />
      )}
    </button>
  );
}

// ----- one avatar, one grade chip, one page spring -----

/** What a page pushed inside a sheet moves on (settings/sheetStack.tsx): the house spring, as a curve the compositor plays. */
export const SHEET_PAGE_SPRING = HOUSE_CURVE;

export type ChipSize = 'sm' | 'md' | 'lg';

const AVATAR: Record<ChipSize, string> = {
  lg: 'size-11 text-[17px]', // 44 px: a person's header (R7's You sheet)
  md: 'size-9 text-[14px]', // 36 px: a post, a person row
  sm: 'size-8 text-[12px]', // 32 px: a comment
};
const AVATAR_ICON: Record<ChipSize, string> = { lg: 'size-5', md: 'size-[18px]', sm: 'size-4' };

/** A person: the photo, else the first letter of the name; the person icon for nobody (null). */
export function AvatarChip({ name, photoUrl, size }: { name: string | null; photoUrl?: string | null; size: ChipSize }) {
  return (
    <span aria-hidden="true" data-avatar={size} className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-white/[0.08] font-semibold text-fg ${AVATAR[size]}`}>
      {photoUrl ? (
        <img src={photoUrl} alt="" className="size-full object-cover" />
      ) : name === null ? (
        <RemixIcon name="you" className={`${AVATAR_ICON[size]} text-[#C9C8CE]`} />
      ) : (
        name.trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}

const GRADE: Record<ChipSize, string> = {
  lg: 'h-[26px] min-w-[38px] rounded-[9px] px-1.5 text-[14px]', // the climb sheet's header
  md: 'h-[24px] min-w-[36px] rounded-[8px] px-1.5 text-[13px]', // a climb row
  sm: 'h-[22px] min-w-[32px] rounded-[7px] px-1 text-[12px]', // a strip of grades
};

/** A grade in its hold's colour (the climb sheet header's chip): `colour` is the hold's hex; anything else, a quiet chip. */
export function GradeChip({ grade, colour, size, named = false, className }: { grade: string; colour: string | null | undefined; size: ChipSize; named?: boolean; className?: string }) {
  const hex = /^#?([0-9a-f]{6})$/i.exec(colour?.trim() ?? '')?.[1];
  const look = hex ? holdLook(`#${hex}`, true) : null;
  const style: CSSProperties = look
    ? { background: look.background, color: look.color, boxShadow: look.family === 'black' ? `inset 0 0 0 1px ${look.edge}` : undefined }
    : { background: 'rgb(255 255 255 / 0.12)', color: '#E4E3E8' };
  return (
    <span data-grade-chip={grade} className={`inline-grid shrink-0 place-items-center font-semibold tabular-nums ${GRADE[size]}${className ? ` ${className}` : ''}`} style={style}>
      {grade}
      {named && look && <span className="sr-only">, {look.family}</span>}
    </span>
  );
}

// ----- rating -----

/** Below this many ratings a climb's average is hidden (owner rule). */
export const RATING_MIN = 3;

export const StarIcon = ({ filled = false, className, style }: { filled?: boolean; className?: string; style?: CSSProperties }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className} style={style}>
    <path d={filled ? (REMIX_FILL.star ?? REMIX.star) : REMIX.star} />
  </svg>
);

/** (a) one star, the number and a quiet count; (b) five stars filled to the value. */
export function RatingStars({ kind, value, count, colour }: { kind: 'a' | 'b'; value: number; count: number; colour: string }) {
  if (count < RATING_MIN) return null;
  if (kind === 'a')
    return (
      <span data-rating="a" className="inline-flex items-center gap-1" aria-label={`${value} of 5 from ${count} ratings`}>
        <StarIcon filled className="size-[15px]" style={{ color: colour }} />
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
            <StarIcon className="absolute inset-0 size-full text-white/25" />
            <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <StarIcon filled className="size-[15px] max-w-none" style={{ color: colour }} />
            </span>
          </span>
        );
      })}
    </span>
  );
}
