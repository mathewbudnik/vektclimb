// "Maya took Wave Wall 5": the panel over a wall I held and lost, opened from the alert or the inbox (owner's pick 2026-12-29,
// "lose B"; layout from Stryde's "Take it back" sheet). The score, and the climbs that would win it back, as they look on the wall.
import { theIfNamed, tint, type GymPayload, type GymSlug, type GymWall, type LayerStateDTO } from '@vekt/shared';
import { useQuery } from '@tanstack/react-query';
import { useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { gradeText } from '../../climbsheet/climbFacts';
import { springTo, stopSpring, usePaint, usePresenceSpring } from '../../design/interruptible';
import { addSample, project, releaseVelocity } from '../../design/release';
import { SheetHeadButton, rowLight } from '../../design/sheetKit';
import { CLOSE_PAST } from '../../design/sheetDetents';
import { fetchReplay } from '../../replay/lastVisit';
import { holdLook } from '../holdLook';
import { readableInk } from '../print';
import { markWidth } from '../rowLayout';
import type { Eyes } from '../territoryView';
import { pointsOn, type Scorer } from '../wallLook';
import type { Target } from './predict';

/** Climbs named in the panel; the wall itself lights every one that would do it. */
const SHOWN = 3;
/** A mark's height here: the map's own mark (ClimbRows.tsx), at a size a finger can hit with its points under it. */
const MARK = 32;

export type Lost = { wallId: string; wall: string; holder: Scorer; mine: Scorer; sends: number; ways: { id: string; grade: string; hex: string; adds: number }[]; /** Every climb that helps, for the wall to keep bright. */ lit: ReadonlySet<string> };

/** What the panel says about a wall, or null when it has nothing true to say: I hold it, nobody does, or my points there are not known. */
export function lostOn(payload: GymPayload, layer: LayerStateDTO | undefined, eyes: Eyes, target: Target | null): Lost | null {
  const wall = payload.walls.find((w) => w.id === layer?.unit);
  const all = pointsOn(layer, eyes);
  const holder = all.find((p) => p.id === layer?.holder?.userId);
  const mine = all.find((p) => p.own);
  if (!wall || !holder || !mine || holder.own) return null;
  const ways = (target?.ways ?? []).flatMap((w) => {
    const c = payload.climbs.find((x) => x.id === w.climbId);
    return c ? [{ id: c.id, grade: gradeText(c.grade, c.gradeNumeric), hex: c.holdColor, adds: w.adds }] : [];
  });
  // Two climbers can have the same ink: mine is then a lighter one, as in the score over the wall.
  return { wallId: wall.id, wall: wall.name, holder, mine: mine.hex === holder.hex ? { ...mine, hex: tint(mine.hex) } : mine, sends: target?.sends ?? 0, ways, lit: new Set(ways.map((w) => w.id)) };
}

/**
 * Whether the last thing that happened between me and a wall, on the set that is up now, is that I lost it; undefined
 * until that is known. `ask` numbers the alert that asked: each one asks the server again, and its answer then stays.
 */
export function useLostIt(gym: GymSlug, wall: GymWall | undefined, ask: number): boolean | undefined {
  return useQuery({
    queryKey: ['lost-wall', gym, wall?.id, wall?.setId, ask],
    enabled: wall !== undefined,
    queryFn: async () => (await fetchReplay(gym, wall!.setStartedAt ?? 0, wall!.id))[0]?.type === 'lost',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  }).data;
}

/** The glass sheet's own grey over the map, so names are readable on it and not only on the page. */
const SHEET = '#1F1F23';

const ASK = ['', 'Send one to', 'Send both to', 'Send all three to'];

export function LostWall({ lost: { wall, holder, mine, sends, ways }, onClose, onClimb }: { lost: Lost; onClose: () => void; onClimb: (climbId: string) => void }) {
  const root = useRef<HTMLElement>(null);
  const reduced = useReducedMotion() ?? false;
  const { progress, present } = usePresenceSpring();
  usePaint(root, progress, (p) => ({ transform: `translateY(${(1 - p) * 100}%)` }));
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && document.querySelectorAll('[data-sheet]').length === 1 && !document.querySelector('[data-menu-scrim], [data-zone-card]')) onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  // Opened from an alert: the keyboard and a screen reader start here, not at the top of the page.
  useEffect(() => root.current?.focus({ preventScroll: true }), []);

  // It follows the finger down, and closes when let go past the kit's line or flung there; else it springs back.
  const drag = useRef<{ id: number; from: number; y: number; h: number; samples: { t: number; y: number }[] } | null>(null);
  if (!present) drag.current = null; // closing: a finger still on it no longer moves it, or it would come back dead
  const move = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.stopPropagation();
      if (!present || drag.current || (e.target as Element).closest('button')) return;
      stopSpring(progress);
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, from: progress.get(), y: e.clientY, h: e.currentTarget.offsetHeight, samples: [{ t: e.timeStamp, y: e.clientY }] };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      progress.set(Math.min(1, d.from - (e.clientY - d.y) / d.h));
      addSample(d.samples, e.timeStamp, e.clientY);
    },
    onPointerUp: (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      drag.current = null;
      const v = e.type === 'pointerup' ? releaseVelocity(d.samples, e.timeStamp) : 0;
      // How far this finger pulled it, so a tap while it is still coming up lets it come up.
      const close = (d.from - progress.get()) * d.h + project(v) > d.h * CLOSE_PAST;
      springTo(progress, close ? 0 : 1, { reduced, velocity: (-v * 1000) / d.h, clamp: [0, 1] });
      if (close) onClose();
    },
  };

  const side = (p: Scorer, right = false) => (
    <span className={`flex min-w-0 items-baseline gap-1.5 ${right ? 'flex-row-reverse' : ''}`}>
      <span className={right ? '' : 'max-w-[96px] truncate'} style={{ color: readableInk(p.hex, SHEET) }}>{p.name}</span>
      <span className="tabular-nums">{p.points}</span>
    </span>
  );
  return (
    <section
      ref={root}
      data-sheet="lost-wall"
      tabIndex={-1}
      aria-label={`${holder.name} took ${theIfNamed(wall)}`}
      className="vekt-glass-sheet fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px] touch-none rounded-t-[34px] outline-none pb-[max(28px,env(safe-area-inset-bottom))] select-none lg:inset-x-auto lg:bottom-4 lg:left-4 lg:w-[400px] lg:rounded-[30px]"
      style={{ transform: 'translateY(100%)', pointerEvents: present ? 'auto' : 'none' }}
      {...move}
      onPointerCancel={move.onPointerUp}
    >
      <span className="vekt-glass-grabber" aria-hidden />
      <div className="flex items-center gap-3 px-5 pt-3 pb-1">
        {/* A long name is cut short, never the wall's; the wall's name stays on one line. */}
        <h2 className="type-title min-w-0 flex-1" data-sheet-title><span className="inline-block max-w-full truncate align-bottom">{holder.name}</span> took <span className="inline-block">{theIfNamed(wall)}</span></h2>
        <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
      </div>
      <div data-lost-score className="mt-2 flex items-center gap-3 px-5 text-[17px] leading-tight font-bold">
        {side(holder)}
        <span className="flex h-2 min-w-10 flex-1 overflow-hidden rounded-full" aria-hidden>
          <span style={{ width: `${(100 * holder.points) / (holder.points + mine.points)}%`, background: holder.hex }} />
          <span className="w-0.5 shrink-0 bg-white" />
          <span className="flex-1" style={{ background: mine.hex }} />
        </span>
        {side(mine, true)}
      </div>
      {ways.length > 0 && (
        <div data-lost-ways={sends} className="mt-5 flex flex-wrap items-center justify-between gap-3 px-5">
          <p className="text-[15px] leading-5 text-fg-muted">{ASK[sends]}<br />take it back</p>
          <div className="flex gap-3">
            {ways.slice(0, SHOWN).map((w) => {
              const look = holdLook(w.hex);
              return (
                <button key={w.id} type="button" data-lost-climb={w.id} onClick={() => onClimb(w.id)} aria-label={`${w.grade}, ${look.family}, adds ${w.adds}`} className="vekt-glass-row flex cursor-pointer flex-col items-center gap-1.5 after:!inset-x-0 after:!top-0 after:!bottom-auto after:!h-8 after:!rounded-[11px] focus-visible:after:shadow-[0_0_0_3px_#1F1F23,0_0_0_5px_var(--fg)]" {...rowLight}>
                  <span className="grid place-items-center text-[15px] leading-none font-semibold tabular-nums" style={{ width: markWidth(MARK), height: MARK, borderRadius: MARK * 0.34, background: look.background, color: look.color, boxShadow: `inset 0 0 0 1px ${look.edge}` }}>{w.grade}</span>
                  <span className="text-[13px] leading-4 font-normal text-fg-muted tabular-nums">+{w.adds}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
