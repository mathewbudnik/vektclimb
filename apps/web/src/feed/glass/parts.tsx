// Pieces the glass feed and projects sheets share (map-first, 2026-12-14), each taken from the halftone-map mock-up
// (lab/halftone-map/R7.tsx): the round initial of its You sheet, the grade chip of its climb sheet header (the climb's
// hold colour from map/holdLook, the marks' palette), its three-column stat strip, and climb rows on the kit's SheetRow
// in its SheetRows. Controls, rows and surfaces are the kit's (design/sheetKit.tsx); nothing here draws its own glass.
import { accentFor } from '@vekt/shared';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { boxOf, GlassMenu, type Box, type GlassMenuItem } from '../../design/GlassMenu';
import { RemixIcon, type RemixName } from '../../design/remixIcons';
import { GlassTile, SheetHeadButton, SheetRow } from '../../design/sheetKit';
import { holdLook, type Family } from '../../map/holdLook';
import { initials } from '../cards/parts';
import { holdHex } from './feedItems';

/** The map's own accent (the mock-up's turquoise): a sheet that is not about one wall uses it. */
export const ACCENT = accentFor('turquoise', 'medium');

const FAMILY_NAME: Record<Family, string> = {
  red: 'Red',
  salmon: 'Salmon',
  orange: 'Orange',
  yellow: 'Yellow',
  green: 'Green',
  teal: 'Teal',
  blue: 'Blue',
  purple: 'Purple',
  pink: 'Pink',
  black: 'Black',
  grey: 'Grey',
  white: 'White',
};

/** A climb's colour in a word, as the climb sheet titles it ("Teal"); null with no colour. */
export function colourName(colour: string | null | undefined): string | null {
  const hex = holdHex(colour);
  return hex ? FAMILY_NAME[holdLook(hex).family] : null;
}

/**
 * The round initial (the mock-up's You sheet header, #2E2E35 on the sheet). Inside a row group it sits a step lighter,
 * solid, so it still reads on the group's fill and stacked initials don't show through each other.
 */
export function GlassAvatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-full bg-[#3C3C43] font-semibold text-[#E4E3E8]"
      style={{ width: size, height: size, fontSize: size >= 36 ? 14 : 12 }}
    >
      {initials(name)}
    </span>
  );
}

/** A grade in its hold's colour (the climb sheet's chip); `small` for a row of them. A climb with no colour gets a quiet chip. */
export function GradeChip({ grade, colour, small = false }: { grade: string; colour: string | null | undefined; small?: boolean }) {
  const hex = holdHex(colour);
  const look = hex ? holdLook(hex) : null;
  const style = look
    ? { background: look.background, color: look.color, boxShadow: look.family === 'black' ? `inset 0 0 0 1px ${look.edge}` : undefined }
    : { background: 'rgb(255 255 255 / 0.12)', color: '#E4E3E8' };
  const name = colourName(colour);
  return (
    <span
      data-grade-chip={grade}
      className={`inline-grid shrink-0 place-items-center font-semibold tabular-nums ${small ? 'h-[22px] min-w-[32px] rounded-[7px] px-1 text-[12px]' : 'h-[26px] min-w-[38px] rounded-[9px] px-1.5 text-[14px]'}`}
      style={style}
    >
      {grade}
      {name && <span className="sr-only">, {name.toLowerCase()}</span>}
    </span>
  );
}

/** A quiet title over a group of rows (an inset grouped list's header); `first` right under a section's title. */
export function Caption({ children, first = false }: { children: ReactNode; first?: boolean }) {
  return <h3 className={`-mb-3 flex items-center gap-2 px-8 text-[13px] font-normal text-[#9A99A2] ${first ? 'pt-2' : 'pt-6'}`}>{children}</h3>;
}

/**
 * One climb in a group: its grade chip, a title, a quiet second line and value. One that opens is the kit's SheetRow
 * (the chip leading, its chevron). One that doesn't (a spray problem, a list's retired climb) is drawn in the same
 * row's layout: the kit has no read-only row.
 */
export function ClimbRow({
  grade,
  colour,
  title,
  sub,
  value,
  onTap,
  label,
  dataAttr,
}: {
  grade: string;
  colour: string | null | undefined;
  title: string;
  sub?: ReactNode;
  value?: ReactNode;
  onTap?: () => void;
  label?: string;
  dataAttr?: Record<`data-${string}`, string | boolean | undefined>;
}) {
  const shown = value === null ? undefined : value;
  const chip = <GradeChip grade={grade} colour={colour} />;
  if (onTap) return <SheetRow title={title} sub={sub || undefined} value={shown} leading={chip} onTap={onTap} attrs={{ 'aria-label': label, ...dataAttr }} />;
  return (
    <div {...dataAttr} className={`flex w-full items-center gap-3 px-4 ${sub ? 'min-h-[60px] py-2' : 'h-[50px]'}`}>
      {chip}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px]">{title}</span>
        {sub && <span className="block text-[13px] text-[#9A99A2]">{sub}</span>}
      </span>
      {shown !== undefined && <span className="shrink-0 text-[15px] text-[#9A99A2] tabular-nums">{shown}</span>}
    </div>
  );
}

/** The mock-up climb sheet's stat strip: a quiet key over a 17 px number, hairlines between. */
export function StatStrip({ items }: { items: [string, ReactNode][] }) {
  return (
    <div data-stat-strip className="mt-4 grid px-5" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map(([k, v], i) => (
        <div key={k} className={`px-3 first:pl-0 ${i ? 'border-l border-white/[0.1]' : ''}`}>
          <div className="type-caption text-[#8E8D95]">{k}</div>
          <div className="mt-0.5 text-[17px] font-semibold tabular-nums">{v}</div>
        </div>
      ))}
    </div>
  );
}

/** A plain line in a sheet: loading, an empty state, a note. */
export function Quiet({ children, busy, dataAttr }: { children: ReactNode; busy?: boolean; dataAttr?: Record<`data-${string}`, string> }) {
  return (
    <p {...dataAttr} aria-busy={busy || undefined} className="px-5 pt-5 text-[15px] leading-[1.4] text-[#9A99A2]">
      {children}
    </p>
  );
}

/**
 * A small glass action: an icon and a word or count (a pill under a row, a sheet's Try again). `colour` tints the icon
 * and word (glass sets its own text colour, so it goes on them). `dataAttr` lands on a wrapper that takes no space.
 */
export function SmallTile({
  name,
  icon,
  filled,
  children,
  colour,
  label,
  onTap,
  dataAttr,
}: {
  name: string;
  icon: RemixName;
  filled?: boolean;
  children?: ReactNode;
  colour?: string;
  label?: string;
  onTap: () => void;
  dataAttr?: Record<`data-${string}`, string | undefined>;
}) {
  return (
    <span className="contents" {...dataAttr}>
      <GlassTile name={name} label={label} onTap={() => onTap()} className="type-label flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 tabular-nums">
        <span className="flex items-center gap-1.5" style={colour ? { color: colour } : undefined}>
          <RemixIcon name={icon} filled={filled} className="size-[17px]" />
          {children}
        </span>
      </GlassTile>
    </span>
  );
}

/** A sheet's error line with Try again. */
export function Retry({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 px-5 pt-5">
      <p className="text-[16px]">{text}</p>
      <SmallTile name="retry" icon="refresh" onTap={onRetry}>
        Try again
      </SmallTile>
    </div>
  );
}

/** How far the list scrolls before a header tucks its quiet line away. */
const TUCK_PX = 12;

/**
 * The sheet's scroller, read from `anchor` (put it on the root of what you pass to GlassSheet as children: its parent is
 * the kit's scroller). `tucked` is true once the list has scrolled, so the header can fold its quiet line away (adaptive
 * chrome). `path` names the views pushed inside the sheet, joined with "/" ("" for its first view, "s1" for a session,
 * "s1/report" for a report pushed from it): a push starts the new view at the top, and Back returns to where the view
 * under it was scrolled.
 */
export function useSheetScroll(path: string): { anchor: RefObject<HTMLDivElement | null>; tucked: boolean } {
  const anchor = useRef<HTMLDivElement | null>(null);
  const [tucked, setTucked] = useState(false);
  const saved = useRef(new Map<string, number>());
  const last = useRef(path);
  useEffect(() => {
    const scroller = anchor.current?.parentElement;
    if (!scroller) return;
    const onScroll = () => {
      // Where each view is, kept as it scrolls: by the time a push commits, the pushed view has already replaced it,
      // and a short one (still loading) has clamped scrollTop to 0.
      saved.current.set(last.current, scroller.scrollTop);
      setTucked(scroller.scrollTop > TUCK_PX);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, []);
  useLayoutEffect(() => {
    const scroller = anchor.current?.parentElement;
    if (!scroller || last.current === path) return;
    const deeper = (k: string) => k.length > path.length && (path === '' || k.startsWith(`${path}/`));
    const back = deeper(last.current);
    // The views Back leaves are done with: opened again later, they start at the top.
    if (back) for (const k of [...saved.current.keys()]) if (deeper(k)) saved.current.delete(k);
    scroller.scrollTop = back ? (saved.current.get(path) ?? 0) : 0;
    last.current = path;
    setTucked(scroller.scrollTop > TUCK_PX);
  }, [path]);
  return { anchor, tucked };
}

/**
 * The header of a view pushed inside a sheet (a session, a list, a report): Back, the title in the sheet title's type
 * (800), a quiet line, More when there is one, then Close. The other glass sheets' pushed pages have the same row. With
 * no `onBack` it heads a sheet's first page (a session opened at /session/$id): the same row without Back.
 */
export function PushedHead({
  title,
  sub,
  backLabel = 'Back',
  onBack,
  onClose,
  more,
  titleData,
}: {
  title: string;
  sub?: string;
  backLabel?: string;
  onBack?: () => void;
  onClose: () => void;
  more?: ReactNode;
  titleData?: Record<`data-${string}`, string>;
}) {
  return (
    <div className="flex items-center gap-3 px-5 pt-3 pb-1">
      {onBack && <SheetHeadButton name="back" icon="arrowLeftS" label={backLabel} onTap={onBack} />}
      <div className="min-w-0 flex-1">
        {/* A list's name runs to 40 characters: two lines before it cuts, rather than one. */}
        <h2 {...titleData} className="type-title line-clamp-2 break-words">
          {title}
        </h2>
        {/* Two lines before it cuts too: a session's gym, time and length beside Back, More and Close. */}
        {sub && <p className="mt-0.5 line-clamp-2 text-[15px] text-[#9A99A2]">{sub}</p>}
      </div>
      {more}
      <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
    </div>
  );
}

/**
 * A header's More: the kit's round button (lit while its menu is open; a tap or a hold opens it) and the glass menu.
 * The menu is portalled, but React still bubbles its pointer events to the sheet's drag handle around the header; they
 * stop here, so a tap on the menu's scrim closes the menu instead of starting a drag of the sheet.
 */
export function HeadMore({ label, items, onPick, dataAttr }: { label: string; items: GlassMenuItem[]; onPick: (id: string) => void; dataAttr?: Record<string, string> }) {
  const [menu, setMenu] = useState<{ from: Box; el: HTMLElement } | null>(null);
  if (items.length === 0) return null;
  const open = (el: HTMLElement) => setMenu({ from: boxOf(el), el });
  const close = () => {
    menu?.el.focus({ preventScroll: true });
    setMenu(null);
  };
  return (
    <>
      <SheetHeadButton name="more" icon="dotsThree" label={label} onTap={open} onHold={open} forced={menu ? 'down' : undefined} />
      {menu && (
        <span className="contents" onPointerDown={(e) => e.stopPropagation()}>
          <GlassMenu
            from={menu.from}
            label={label}
            groups={[items]}
            kind="menu"
            align="right"
            onPick={(id) => {
              close();
              onPick(id);
            }}
            onClose={close}
            dataAttr={dataAttr}
          />
        </span>
      )}
    </>
  );
}

/** A header's quiet line that folds away while the list is scrolled (and comes back at the top). */
export function TuckLine({ tucked, children }: { tucked: boolean; children: ReactNode }) {
  const still = useReducedMotion() ?? false;
  return (
    <motion.p
      className="overflow-hidden text-[15px] text-[#9A99A2]"
      initial={false}
      animate={tucked ? { height: 0, opacity: 0, marginTop: 0 } : { height: 'auto', opacity: 1, marginTop: 4 }}
      transition={still ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 38 }}
    >
      {children}
    </motion.p>
  );
}

/** Escape pops a pushed view, else closes the sheet. An open glass menu (its scrim is in the page) keeps it for itself. */
export function useEscape(onEscape: () => void) {
  const fn = useRef(onEscape);
  fn.current = onEscape;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[data-menu-scrim]')) return;
      e.preventDefault();
      fn.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}

/**
 * A view swapped in inside a sheet: a short slide from the side it comes from (a fade with reduced motion). `skip` for
 * the sheet's first view, which rides in with the sheet itself.
 */
export function PushIn({ dir, skip = false, children }: { dir: 1 | -1; skip?: boolean; children: ReactNode }) {
  const still = useReducedMotion() ?? false;
  return (
    <motion.div
      initial={skip ? false : still ? { opacity: 0 } : { opacity: 0, x: 28 * dir }}
      animate={{ opacity: 1, x: 0 }}
      transition={still ? { duration: 0.12 } : { type: 'spring', stiffness: 420, damping: 38 }}
    >
      {children}
    </motion.div>
  );
}
