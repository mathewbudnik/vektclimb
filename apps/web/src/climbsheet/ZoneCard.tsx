// The zone card (map-first, 2026-12-14): held out of a zone's label on the map. The halftone-map mock-up's ZoneCard
// (lab/halftone-map/R7.tsx, round 8 "v8": the zone's colour dot, climbs, grades, set date and "Show its climbs") on the
// app's real data. It grows out of the label as GlassMenu does, portalled to <body> with position: fixed (the anchor is in
// window coordinates). "Show its climbs" closes the card and glides the camera to that wall, where its climbs are drawn
// (the mock-up's `onClick={() => (onClose(), onZone?.(w.id))}`). Escape, a tap off it and Back close it.
// One spring opens it out of the label and folds it back in (design/interruptible.ts), so a close mid-open turns round
// where it is; while it closes it takes no taps or keys. It dims and pushes back the map as a menu does (design/depth.ts).
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion, useTransform, type MotionStyle } from 'motion/react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { fetchGym, noRetryIfMissing } from '../gym/fetchGym';
import { useGym } from '../gym/GymContext';
import { MENU_DEPTH, useDepthLayer } from '../design/depth';
import { usePresenceSpring, type Spring } from '../design/interruptible';
import { RemixIcon } from '../design/remixIcons';
import { graded } from '../map/model';
import { gradeRange, gradeText } from './climbFacts';
import { zoneAccent } from './zoneTint';
import '../design/glass.css';

const W = 256;
const H = 152;
const EDGE = 12;
const MORPH: Spring = { stiffness: 420, damping: 32 };

/** Where the card sits: over the label when there is room, else under it; kept 12 px inside the window. */
export function cardPlace(anchor: { left: number; top: number; width: number; height: number }, height: number, vw: number, vh: number) {
  const left = Math.max(EDGE, Math.min(vw - W - EDGE, anchor.left + anchor.width / 2 - W / 2));
  const above = anchor.top > H + 70;
  const top = above ? anchor.top - height - 8 : anchor.top + anchor.height + 8;
  return { left, top: Math.max(EDGE, Math.min(vh - height - EDGE, top)) };
}

/**
 * `onZone`: glide the map to this wall (the host's camera); the card has closed by then.
 */
export function ZoneCard({
  wallId,
  anchor,
  onClose,
  onZone,
}: {
  wallId: string;
  anchor: DOMRect;
  onClose: () => void;
  onZone?: (wallId: string) => void;
}) {
  const still = useReducedMotion() ?? false;
  const { progress, present } = usePresenceSpring(MORPH);
  useDepthLayer(progress, (p) => MENU_DEPTH * Math.min(1, Math.max(0, p)));
  const live = useRef(present);
  live.current = present;
  const { slug } = useGym();
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug), retry: noRetryIfMissing, staleTime: 60_000 });
  const armed = useRef(false);
  const first = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => first.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !live.current) return;
      e.preventDefault();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const wall = gym.data?.walls.find((w) => w.id === wallId);
  const list = (gym.data?.climbs ?? []).filter((c) => c.wallId === wallId && !c.isFeature && graded(c));
  const byGrade = [...list].sort((a, b) => (a.gradeNumeric ?? 0) - (b.gradeNumeric ?? 0));
  const lo = byGrade[0];
  const hi = byGrade.at(-1);
  const range = lo && hi ? gradeRange(gradeText(lo.grade, lo.gradeNumeric), gradeText(hi.grade, hi.gradeNumeric)) : '—';
  const set = wall?.setStartedAt ? new Date(wall.setStartedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
  const dot = wall ? zoneAccent(slug, wall.name) : null;

  const at = cardPlace(anchor, H, window.innerWidth, window.innerHeight);
  // Shut is the label's box; shown is the card. Both ends of one progress, so it can turn round anywhere.
  const lerp = (a: number, b: number) => (p: number) => a + (b - a) * p;
  const left = useTransform(progress, lerp(anchor.left, at.left));
  const top = useTransform(progress, lerp(anchor.top, at.top));
  const width = useTransform(progress, lerp(anchor.width, W));
  const height = useTransform(progress, lerp(anchor.height, H));
  const borderRadius = useTransform(progress, lerp(8, 20));
  const opacity = useTransform(progress, [0, 0.25, 1], [0, 0.8, 1]);

  return createPortal(
    <>
      {/* Clear, but it takes the tap: only a tap that starts on it closes the card (a phone sends the click of the hold
          that opened it to whatever is under the finger, which is this). */}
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
        role="dialog"
        aria-label={wall?.name ?? 'Zone'}
        data-zone-card={present ? wallId : undefined}
        data-closing={present ? undefined : ''}
        className="vekt-glass-menu fixed z-50 overflow-hidden"
        style={{ left, top, width, height, borderRadius, opacity, pointerEvents: present ? 'auto' : 'none' } as MotionStyle}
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
                  <div className="type-caption mt-1 text-fg-muted">{k}</div>
                </div>
              ))}
            </div>
          </div>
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
            onClick={() => (onClose(), onZone?.(wallId))}
          >
            <span className="flex-1">Show its climbs</span>
            <RemixIcon name="arrowRightS" className="size-5 text-fg-muted" />
          </button>
        </motion.div>
      </motion.div>
    </>,
    document.body,
  );
}
