import type { GymWall, LayerStateDTO, Territory, TerritoryState } from '@vekt/shared';
import { TIERS } from '@vekt/shared/tiers';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { areaName } from './areaName';
import type { Box, TierName } from './model';
import type { Viewer } from './print';
import { PANEL_W, useWide } from './WallSheet';
import { areaRow, areaSentence, contestedLine, gymSentence, monthName, type Part, type Who } from './territoryCopy';

/** Share of a phone's height the gym and area sheets take: less than the wall sheet, so the map stays in view. */
export const GYM_SHEET_FRAC = 0.4;

const isWide = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;

/** Where the sheet sits over a map of `size`: right panel on desktop, bottom sheet on phones. */
export function gymSheetRect([w, h]: [number, number]): Box {
  return isWide() ? [w - PANEL_W, 0, w, h] : [0, h * (1 - GYM_SHEET_FRAC), w, h];
}

/** The part of the map the gym and area sheets leave visible (minus the tier selector strip). */
export function gymFreeRect([w, h]: [number, number]): Box {
  return isWide() ? [0, 64, w - PANEL_W, h - 40] : [0, 64, w, h * (1 - GYM_SHEET_FRAC)];
}

const INK = { c: 'text-[#2B59C3]', v: 'text-[#E84A27]', k: '' } as const;
const TEXT_ACTION = 'vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4';

function Parts({ parts }: { parts: Part[] }) {
  return (
    <>
      {parts.map((p, i) => (
        <span key={i} className={p.ink ? `${INK[p.ink]} font-semibold` : undefined}>
          {p.t}
        </span>
      ))}
    </>
  );
}

type Props = {
  gymName: string;
  tier: TierName;
  /** This tier's summary; null until the server has sent one. */
  territory: Territory | null;
  sides: TerritoryState['sides'];
  timeZone?: string;
  viewer: Viewer;
  walls: GymWall[];
  layerFor: (w: GymWall) => LayerStateDTO | undefined;
  perSend: number;
  /** The area being looked at; null is the gym. */
  areaId: string | null;
  onArea: (id: string | null) => void;
  onWall: (id: string) => void;
};

/**
 * The sheet for the map with no wall selected. The gym: its name, one sentence on who holds it, and a
 * row per area. Tapping an area swaps the content (the old one leaves in 120 ms, 4 px up; the new one
 * comes in with its rows 30 ms apart) and the map glides to it. Reduced motion: a 150 ms cross-fade.
 */
export function GymSheet(p: Props) {
  const wide = useWide();
  const reduced = useReducedMotion() ?? false;
  const motionProps = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.15, ease: 'linear' as const } }
    : {
        initial: wide ? { x: '100%' } : { y: '100%' },
        animate: { x: 0, y: 0 },
        exit: { ...(wide ? { x: '100%' } : { y: '100%' }), transition: { duration: 0.18, ease: [0.4, 0, 1, 1] as const } },
        transition: { type: 'spring' as const, visualDuration: 0.28, bounce: 0.12 },
      };
  const { areaId } = p;

  return (
    <motion.section
      aria-label={areaId ? 'Area' : 'Gym territory'}
      data-gym-sheet
      {...motionProps}
      className="absolute inset-x-0 bottom-0 z-10 flex h-[40%] flex-col border-t border-hair-strong bg-bg lg:inset-y-0 lg:right-0 lg:left-auto lg:h-auto lg:w-[440px] lg:border-t-0 lg:border-l"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={areaId ?? 'gym'}
          data-sheet-view={areaId ? 'area' : 'gym'}
          className="flex min-h-0 flex-1 flex-col"
          initial="hidden"
          animate="show"
          exit={{ opacity: 0, y: reduced ? 0 : -4, transition: { duration: reduced ? 0.15 : 0.12, ease: reduced ? 'linear' : 'easeIn' } }}
          variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: reduced ? { duration: 0.15, ease: 'linear' } : { duration: 0.12, ease: 'easeOut', staggerChildren: 0.03 } } }}
        >
          {areaId ? <AreaView {...p} areaId={areaId} reduced={reduced} /> : <GymView {...p} reduced={reduced} />}
        </motion.div>
      </AnimatePresence>
    </motion.section>
  );
}

/** A block that comes in with the stagger: 4 px up into place. Under reduced motion it just shows. */
function Enter({ reduced, className, children, as = 'div' }: { reduced: boolean; className?: string; children: React.ReactNode; as?: 'div' | 'li' }) {
  const v = reduced ? undefined : { hidden: { opacity: 0, y: 4 }, show: { opacity: 1, y: 0, transition: { duration: 0.2, ease: 'easeOut' as const } } };
  const C = as === 'li' ? motion.li : motion.div;
  return (
    <C variants={v} className={className}>
      {children}
    </C>
  );
}

function GymView({ gymName, tier, territory, sides, timeZone, viewer, onArea, reduced }: Props & { reduced: boolean }) {
  const who: Who = { sides, mine: viewer.sideId ?? null, crewed: viewer.crewed };
  const now = Date.now();
  const tierNo = TIERS.indexOf(tier) + 1;
  return (
    <>
      <header className="shrink-0 px-4 pt-3 pb-2 lg:px-6 lg:pt-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-[28px] leading-[1.15] font-semibold tracking-[-0.01em]">{gymName}</h2>
          {territory && (
            <p data-month className="shrink-0 pt-2.5 text-right whitespace-nowrap text-[13px] text-fg-muted">
              Tier {tierNo}, {monthName(territory.gym.endsAt, timeZone)}
            </p>
          )}
        </div>
        {territory && (
          <Enter reduced={reduced} className="mt-1 max-w-[46ch]">
            <p data-gym-line className="text-[15px] leading-[1.4] tabular-nums">
              <Parts parts={gymSentence(territory.gym, who, now, timeZone)} />
            </p>
          </Enter>
        )}
      </header>
      <ul aria-label="Areas" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 lg:px-6">
        {(territory?.areas ?? []).map((a) => {
          const r = areaRow(a, who);
          return (
            <Enter as="li" reduced={reduced} key={a.regionId} className="border-t border-hair">
              <button type="button" data-area-row={a.regionId} onClick={() => onArea(a.regionId)} className="vekt-press flex min-h-[52px] w-full flex-col justify-center py-2 text-left">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[16px] font-medium">{r.name}</span>
                  <span data-holder className={`text-[14px] font-semibold ${INK[r.ink]}`}>
                    {r.holder}
                  </span>
                </span>
                <span className="text-[13px] text-fg-muted tabular-nums">{r.counts}</span>
                {r.tied && <span data-tied className="text-[13px] text-fg-muted">{r.tied}</span>}
              </button>
            </Enter>
          );
        })}
      </ul>
    </>
  );
}

function AreaView({ territory, sides, viewer, walls, layerFor, perSend, areaId, onArea, onWall, reduced }: Props & { areaId: string; reduced: boolean }) {
  const area = territory?.areas.find((a) => a.regionId === areaId);
  const who: Who = { sides, mine: viewer.sideId ?? null, crewed: viewer.crewed };
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const members = walls.filter((w) => w.regionId === areaId);
  return (
    <>
      <header className="shrink-0 px-4 pt-1 pb-2 lg:px-6 lg:pt-4">
        <button type="button" data-all-areas onClick={() => onArea(null)} className={`${TEXT_ACTION} -ml-2`}>
          All areas
        </button>
        <h2 ref={heading} tabIndex={-1} className="text-[28px] leading-[1.15] font-semibold tracking-[-0.01em] outline-none">
          {area ? areaName(area.name) : 'Area'}
        </h2>
        {area && (
          <Enter reduced={reduced} className="mt-1 max-w-[46ch]">
            <p data-area-line className="text-[15px] leading-[1.4] tabular-nums">
              <Parts parts={areaSentence(area, who)} />
            </p>
          </Enter>
        )}
      </header>
      <ul aria-label="Walls in this area" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 lg:px-6">
        {members.map((w) => {
          const layer = w.setStatus === 'turf' ? layerFor(w) : undefined;
          const holder = layer?.holder;
          const mine = holder && (holder.userId === viewer.userId || viewer.crewUserIds.has(holder.userId));
          const name = holder ? (viewer.userId !== null && holder.userId === viewer.userId ? 'You' : holder.displayName.trim() || 'Someone') : null;
          const status = w.setStatus === 'fresh' ? 'Fresh set' : w.setStatus === 'stripped' ? 'Stripped' : null;
          return (
            <Enter as="li" reduced={reduced} key={w.id} className="border-t border-hair">
              <button type="button" data-area-wall={w.id} onClick={() => onWall(w.id)} className="vekt-press flex min-h-[52px] w-full flex-col justify-center py-2 text-left">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[16px] font-medium">{w.name}</span>
                  <span data-holder className={`text-[14px] font-semibold ${name ? (mine ? INK.c : INK.v) : status ? 'font-normal text-fg-muted' : ''}`}>
                    {name ?? status ?? 'Open'}
                  </span>
                </span>
                {layer?.contested && <span data-contested className="text-[13px] text-fg-muted tabular-nums">{contestedLine(layer, viewer.userId, perSend)}</span>}
              </button>
            </Enter>
          );
        })}
      </ul>
    </>
  );
}
