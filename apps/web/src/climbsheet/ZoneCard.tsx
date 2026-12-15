// The zone card (map-first, 2026-12-14): held out of a zone's label on the map. The halftone-map mock-up's ZoneCard
// (lab/halftone-map/R7.tsx, round 8 "v8": the zone's colour dot, climbs, grades, set date and "Show its climbs") on the
// app's real data. It grows out of the label as GlassMenu does, portalled to <body> with position: fixed (the anchor is in
// window coordinates). "Show its climbs" opens the zone's climbs as rows inside the card; a row opens that climb.
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchGym, noRetryIfMissing } from '../gym/fetchGym';
import { useGym } from '../gym/GymContext';
import { RemixIcon } from '../design/remixIcons';
import { graded } from '../map/model';
import { useSent } from '../sent/useSent';
import { useMe } from '../session';
import { gradeText } from './climbFacts';
import { ClimbRow } from './pages';
import { zoneAccent } from './zoneTint';
import '../design/glass.css';

const W = 256;
const H = 152;
/** The open list: its header part, one row, and how many rows show before it scrolls. */
const HEAD = 104;
const ROW = 50;
const ROWS_SHOWN = 5.5;
const EDGE = 12;
const MORPH = { type: 'spring', stiffness: 420, damping: 32 } as const;

/** Where the card sits: over the label when there is room, else under it; kept 12 px inside the window. */
export function cardPlace(anchor: { left: number; top: number; width: number; height: number }, height: number, vw: number, vh: number) {
  const left = Math.max(EDGE, Math.min(vw - W - EDGE, anchor.left + anchor.width / 2 - W / 2));
  const above = anchor.top > H + 70;
  const top = above ? anchor.top - height - 8 : anchor.top + anchor.height + 8;
  return { left, top: Math.max(EDGE, Math.min(vh - height - EDGE, top)) };
}

export function ZoneCard({ wallId, anchor, onClose, onOpenClimb }: { wallId: string; anchor: DOMRect; onClose: () => void; onOpenClimb: (climbId: string) => void }) {
  const still = useReducedMotion() ?? false;
  const { slug } = useGym();
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug), retry: noRetryIfMissing, staleTime: 60_000 });
  const me = useMe();
  const canLog = me.data?.profileComplete === true;
  const sent = useSent(slug, canLog);
  const [open, setOpen] = useState(false);
  const armed = useRef(false);
  const first = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => first.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const wall = gym.data?.walls.find((w) => w.id === wallId);
  const list = (gym.data?.climbs ?? []).filter((c) => c.wallId === wallId && !c.isFeature && graded(c)).sort((a, b) => a.spatialIndex - b.spatialIndex);
  const byGrade = [...list].sort((a, b) => (a.gradeNumeric ?? 0) - (b.gradeNumeric ?? 0));
  const lo = byGrade[0];
  const hi = byGrade.at(-1);
  const range = lo && hi ? (lo.gradeNumeric === hi.gradeNumeric ? gradeText(lo.grade, lo.gradeNumeric) : `${gradeText(lo.grade, lo.gradeNumeric)}–${gradeText(hi.grade, hi.gradeNumeric)}`) : '—';
  const set = wall?.setStartedAt ? new Date(wall.setStartedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
  const dot = wall ? zoneAccent(slug, wall.name) : null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const height = open ? Math.min(vh - EDGE * 2, HEAD + Math.min(list.length || 1, ROWS_SHOWN) * ROW + 6) : H;
  const at = cardPlace(anchor, height, vw, vh);
  const shut = { left: anchor.left, top: anchor.top, width: anchor.width, height: anchor.height, borderRadius: 8, opacity: 0.5 };
  const shown = { left: at.left, top: at.top, width: W, height, borderRadius: 20, opacity: 1 };

  const pick = (id: string) => {
    onClose();
    onOpenClimb(id);
  };

  return createPortal(
    <>
      {/* Clear, but it takes the tap: only a tap that starts on it closes the card (a phone sends the click of the hold
          that opened it to whatever is under the finger, which is this). */}
      <div
        data-menu-scrim
        aria-hidden="true"
        className="fixed inset-0 z-50"
        onPointerDown={() => (armed.current = true)}
        onClick={() => armed.current && onClose()}
        onContextMenu={(e) => e.preventDefault()}
      />
      <motion.div
        role="dialog"
        aria-label={wall?.name ?? 'Zone'}
        data-zone-card={wallId}
        data-zone-open-list={open || undefined}
        className="vekt-glass-menu fixed z-50 overflow-hidden"
        initial={still ? { ...shown, opacity: 0 } : shut}
        animate={shown}
        exit={still ? { opacity: 0, transition: { duration: 0.12 } } : { opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
        transition={still ? { duration: 0.12 } : MORPH}
      >
        <motion.div className="flex h-full flex-col pt-3.5" style={{ width: W }} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: still ? 0 : 0.08 } }}>
          <div className="px-4">
            <div className="flex items-center gap-2 text-[17px] font-semibold">
              {dot && <span data-zone-dot className="size-2.5 shrink-0 rounded-full" style={{ background: dot }} />}
              <span className="truncate">{wall?.name ?? ''}</span>
            </div>
            <div className="mt-3 grid grid-cols-3">
              {[
                [String(list.length), list.length === 1 ? 'climb' : 'climbs'],
                [range, 'grades'],
                [set, 'set'],
              ].map(([n, k]) => (
                <div key={k}>
                  <div className="text-[19px] leading-none font-semibold whitespace-nowrap tabular-nums">{n}</div>
                  <div className="type-caption mt-1 text-[#9A99A2]">{k}</div>
                </div>
              ))}
            </div>
          </div>
          {open ? (
            <div data-zone-climbs className="vekt-glass-sep mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {list.length === 0 ? (
                <p className="px-4 py-3 text-[15px] text-[#9A99A2]">No climbs on it right now.</p>
              ) : (
                list.map((c) => <ClimbRow key={c.id} climb={c} status={sent.flashed?.has(c.id) ? 'Flashed' : sent.data?.has(c.id) ? 'Sent' : undefined} onTap={() => pick(c.id)} data={`zone-climb-${c.id}`} />)
              )}
            </div>
          ) : (
            <button
              ref={first}
              type="button"
              data-zone-open
              className="vekt-glass-row vekt-glass-sep mt-3 flex h-11 w-full cursor-pointer items-center px-4 text-left text-[15px] text-[#E4E3E8]"
              onPointerDown={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.setProperty('--px', `${e.clientX - r.left}px`);
                e.currentTarget.style.setProperty('--py', `${e.clientY - r.top}px`);
                e.currentTarget.dataset.pressed = '1';
              }}
              onPointerUp={(e) => delete e.currentTarget.dataset.pressed}
              onPointerLeave={(e) => delete e.currentTarget.dataset.pressed}
              onClick={() => setOpen(true)}
            >
              <span className="flex-1">Show its climbs</span>
              <RemixIcon name="arrowRightS" className="size-5 text-[#9A99A2]" />
            </button>
          )}
        </motion.div>
      </motion.div>
    </>,
    document.body,
  );
}
