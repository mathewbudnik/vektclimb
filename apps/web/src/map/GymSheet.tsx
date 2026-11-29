import { holdName, type Bounty, type CrewMapDTO, type GymClimb, type GymWall, type LayerStateDTO, Territory, TerritoryState } from '@vekt/shared';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { climbFlag, holdLine } from './bountyCopy';
import { sectionName } from './areaName';
import { OfflineNotice, OfflineSlot } from './OfflineNotice';
import type { Box, TierName } from './model';
import { readableInk, type MapView, type Viewer } from './print';
import { crewHeader, sectionInk } from './crewMapView';
import { PANEL_W, useWide } from './WallSheet';
import { ReportMenu } from '../safety/PersonMenu';
import { useNameFor } from '../safety/useNameFor';
import { sectionStats } from './sectionStats';
import { areaRow, areaSentence, bandHeldLine, contestedLine, crewGymLine, crewSectionRow, gymSentence, monthName, sectionContributions, sectionLine, sectionStandings, subject, type CrewSection, type Part, type Sides, type Who } from './territoryCopy';

/** Share of a phone's height the gym and area sheets take: less than the wall sheet, so the map stays in view. */
export const GYM_SHEET_FRAC = 0.4;

const isWide = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;

/** Where the sheet sits over a map of `size`: right panel on desktop, bottom sheet on phones. */
export function gymSheetRect([w, h]: [number, number]): Box {
  return isWide() ? [w - PANEL_W, 0, w, h] : [0, h * (1 - GYM_SHEET_FRAC), w, h];
}

/** The part of the map the gym and area sheets leave visible (minus the tier selector strip). */
export function gymFreeRect([w, h]: [number, number], top = 64): Box {
  return isWide() ? [0, top, w - PANEL_W, h - 40] : [0, top, w, h * (1 - GYM_SHEET_FRAC)];
}

/** Walls held and walls in all, across areas: the numbers behind the Individual Map's band line. */
const heldOf = (areas: { counts: Record<string, number>; open: number }[]): [number, number] => {
  const held = areas.reduce((n, a) => n + Object.values(a.counts).reduce((m, c) => m + c, 0), 0);
  return [held, held + areas.reduce((n, a) => n + a.open, 0)];
};

const INK = { c: 'text-cobalt', v: 'text-[var(--ink-vermilion-text)]', k: '' } as const;
const TEXT_ACTION = 'vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4';

function Parts({ parts }: { parts: Part[] }) {
  return (
    <>
      {parts.map((p, i) => (
        <span key={i} className={p.ink ? `${INK[p.ink]} font-semibold` : p.hex ? 'font-semibold' : undefined} style={p.hex ? { color: p.hex } : undefined}>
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
  /** The viewer's tier's bounties, only when this sheet shows that tier; and the climbs they point at. */
  bounties?: Bounty[];
  climbs?: GymClimb[];
  layerFor: (w: GymWall) => LayerStateDTO | undefined;
  perSend: number;
  /** The area being looked at; null is the gym. */
  areaId: string | null;
  onArea: (id: string | null) => void;
  onWall: (id: string) => void;
  /** No connection: the sheet says when this map is from and offers a retry, in place of the territory. */
  offline?: { since: number | null; onRetry: () => void };
  /** The first of the month with nothing held: the sheet says so, then lists the newest sets. */
  firstDay?: { month: string; band: string; fresh: { wall: GymWall; n: number }[] };
  /** The map's load-in is still running: the sheet's text waits, then follows with a slower stagger. */
  hold?: boolean;
  /** Closes the sheet so the whole map shows; the screen offers a button to bring it back. */
  onClose?: () => void;
  /** The Crew Map (the default) or the Individual Map: the Crew Map's section view adds crew standings and what your crew added. */
  view?: MapView;
  crewMap?: CrewMapDTO;
};

/** The sheet's X, the same mark as the wall sheet's. */
function CloseSheet({ onClose }: { onClose?: () => void }) {
  if (!onClose) return null;
  return (
    <button type="button" aria-label="Close sections" data-close-zones onClick={onClose} className="vekt-press -mr-3 grid size-11 shrink-0 place-items-center text-fg">
      <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
        <path d="M1 1l14 14M15 1L1 15" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </button>
  );
}

/** The first reveal after the load-in uses the load-in's timing (250 ms, 60 ms apart). */
const Slow = createContext(false);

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
  // A sheet that mounts while the walls are still printing reveals itself once, at the load-in's pace.
  const slow = useRef(Boolean(p.hold));
  useEffect(() => {
    if (areaId) slow.current = false;
  }, [areaId]);

  return (
    <motion.section
      aria-label={areaId ? 'Section' : 'Gym territory'}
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
          animate={p.hold ? 'hidden' : 'show'}
          exit={{ opacity: 0, y: reduced ? 0 : -4, transition: { duration: reduced ? 0.15 : 0.12, ease: reduced ? 'linear' : 'easeIn' } }}
          variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: reduced ? { duration: 0.15, ease: 'linear' } : { duration: 0.12, ease: 'easeOut', staggerChildren: slow.current ? 0.06 : 0.03 } } }}
        >
          <Slow.Provider value={slow.current}>{areaId ? <AreaView {...p} areaId={areaId} reduced={reduced} /> : <GymView {...p} reduced={reduced} />}</Slow.Provider>
        </motion.div>
      </AnimatePresence>
    </motion.section>
  );
}

/** A block that comes in with the stagger: 4 px up into place. Under reduced motion it just shows. */
function Enter({ reduced, className, children, as = 'div' }: { reduced: boolean; className?: string; children: React.ReactNode; as?: 'div' | 'li' }) {
  const slow = useContext(Slow);
  const v = reduced ? undefined : { hidden: { opacity: 0, y: 4 }, show: { opacity: 1, y: 0, transition: { duration: slow ? 0.25 : 0.2, ease: 'easeOut' as const } } };
  const C = as === 'li' ? motion.li : motion.div;
  return (
    <C variants={v} className={className}>
      {children}
    </C>
  );
}

function GymView({ gymName, tier, territory, sides, timeZone, viewer, walls, bounties = [], climbs = [], onArea, onWall, offline, firstDay, reduced, onClose, view = 'crew', crewMap }: Props & { reduced: boolean }) {
  const [bountiesOpen, setBountiesOpen] = useState(false);
  const who: Who = { sides, mine: viewer.sideId ?? null, crewed: viewer.crewed };
  const now = Date.now();
  const tierName = tier.charAt(0) + tier.slice(1).toLowerCase(); // BASE → Base, as on the map's chips
  // The Crew Map's gym sheet reads the whole-gym sections, with no tier; an older payload without `crewMap` keeps the tier view.
  if (view === 'crew' && crewMap) {
    return (
      <>
        <header className="shrink-0 px-4 pt-3 pb-2 lg:px-6 lg:pt-6">
          <div className="flex items-start justify-between gap-3">
            <h2 title={gymName} className="min-w-0 truncate text-[28px] leading-[1.15] font-semibold tracking-[-0.01em]">{gymName}</h2>
            <div className="flex shrink-0 items-start">
              <p data-month className="pt-2.5 text-right whitespace-nowrap text-[13px] text-fg-muted">{monthName(crewMap.gym.endsAt, timeZone)}</p>
              <CloseSheet onClose={onClose} />
            </div>
          </div>
          <OfflineSlot>
            {offline && (
              <Enter reduced={reduced}>
                <OfflineNotice since={offline.since} onRetry={offline.onRetry} />
              </Enter>
            )}
          </OfflineSlot>
          {offline ? null : (
            <Enter reduced={reduced} className="mt-1 max-w-[46ch]">
              <p data-crew-header className="text-[15px] leading-[1.4] font-semibold tabular-nums">{crewHeader(crewMap, viewer.sideId ?? null, sides)}</p>
              <p data-gym-line className="text-[15px] leading-[1.4] tabular-nums">
                <Parts parts={crewGymLine(crewMap.gym, who, now, timeZone)} />
              </p>
            </Enter>
          )}
        </header>
        {offline ? null : (
          <ul aria-label="Sections" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 lg:px-6">
            {crewMap.sections.map((sec) => {
              const r = crewSectionRow(sec, who);
              return (
                <Enter as="li" reduced={reduced} key={r.regionId} className="border-t border-hair">
                  <button type="button" data-area-row={r.regionId} onClick={() => onArea(r.regionId)} className="vekt-press flex min-h-[52px] w-full flex-col justify-center py-2 text-left">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-[16px] font-medium">{r.name}</span>
                      <span data-holder className={`text-[14px] font-semibold ${r.hex ? '' : 'font-normal text-fg-muted'}`} style={r.hex ? { color: readableInk(r.hex) } : undefined}>
                        {r.holder}
                      </span>
                    </span>
                    {r.contested && <span data-contested className="text-[13px] text-fg-muted">Contested</span>}
                  </button>
                </Enter>
              );
            })}
          </ul>
        )}
      </>
    );
  }
  return (
    <>
      <header className="shrink-0 px-4 pt-3 pb-2 lg:px-6 lg:pt-6">
        <div className="flex items-start justify-between gap-3">
          <h2 title={gymName} className="min-w-0 truncate text-[28px] leading-[1.15] font-semibold tracking-[-0.01em]">{gymName}</h2>
          <div className="flex shrink-0 items-start">
            {territory && (
              <p data-month className="pt-2.5 text-right whitespace-nowrap text-[13px] text-fg-muted">
                {tierName}, {monthName(territory.gym.endsAt, timeZone)}
              </p>
            )}
            <CloseSheet onClose={onClose} />
          </div>
        </div>
        <OfflineSlot>
          {offline && (
            <Enter reduced={reduced}>
              <OfflineNotice since={offline.since} onRetry={offline.onRetry} />
            </Enter>
          )}
        </OfflineSlot>
        {offline ? null : (
          territory && (
            <Enter reduced={reduced} className="mt-1 max-w-[46ch]">
              <p data-gym-line className="text-[15px] leading-[1.4] tabular-nums">
                {firstDay ? `${firstDay.month} starts today, so every wall in ${tierName} is open. Send any ${firstDay.band} to take its wall.` : view === 'individual' ? bandHeldLine(...heldOf(territory.areas)) : <Parts parts={gymSentence(territory.gym, who, now, timeZone)} />}
              </p>
            </Enter>
          )
        )}
      </header>
      {offline ? null : firstDay && firstDay.fresh.length > 0 ? (
        <ul aria-label="New this week" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 lg:px-6">
          {firstDay.fresh.map(({ wall, n }) => (
            <Enter as="li" reduced={reduced} key={wall.id} className="border-t border-hair">
              <button type="button" data-new-wall={wall.id} onClick={() => onWall(wall.id)} className="vekt-press flex min-h-[52px] w-full flex-col justify-center py-2 text-left">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[16px] font-medium">{wall.name}</span>
                  <span className="text-[14px] text-fg-muted tabular-nums">{n} new this week</span>
                </span>
              </button>
            </Enter>
          ))}
        </ul>
      ) : (
      <ul aria-label="Sections" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 lg:px-6">
        {(territory?.areas ?? []).map((a) => {
          // The Individual Map has no section holder: name and counts only, the same for everyone.
          const individual = view === 'individual';
          const r = areaRow(a, individual ? { sides, mine: null } : who);
          const crew = !individual && a.holder !== null && sides[a.holder]?.crew ? { id: a.holder, name: sides[a.holder]!.name } : null;
          return (
            <Enter as="li" reduced={reduced} key={a.regionId} className="flex items-start border-t border-hair">
              <button type="button" data-area-row={a.regionId} onClick={() => onArea(a.regionId)} className="vekt-press flex min-h-[52px] min-w-0 flex-1 flex-col justify-center py-2 text-left">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[16px] font-medium">{r.name}</span>
                  {!individual && (
                    <span data-holder className={`text-[14px] font-semibold ${INK[r.ink]}`}>
                      {r.holder}
                    </span>
                  )}
                </span>
                <span className="text-[13px] text-fg-muted tabular-nums">{r.counts}</span>
                {!individual && r.tied && <span data-tied className="text-[13px] text-fg-muted">{r.tied}</span>}
              </button>
              {/* Its own 44 px target beside the row's button, level with the holder's name. */}
              {crew && <ReportMenu target={{ type: 'crew', id: crew.id }} name={crew.name} className="-mr-3 -mt-0.5" />}
            </Enter>
          );
        })}
        {bounties.length > 0 && (
          <Enter as="li" reduced={reduced} className="border-t border-hair">
            <button type="button" data-bounties-row aria-expanded={bountiesOpen} onClick={() => setBountiesOpen((o) => !o)} className="vekt-press flex min-h-[52px] w-full items-baseline justify-between gap-3 py-2 text-left">
              <span className="text-[16px] font-medium">Bounties</span>
              <span className="text-[14px] text-fg-muted tabular-nums">{bounties.length} this week</span>
            </button>
            {bountiesOpen && (
              <ul aria-label="Bounties" data-bounties-list className="pb-2">
                {bounties.map((b) => {
                  const wall = walls.find((w) => w.id === b.wallId);
                  const climb = b.climbId ? climbs.find((c) => c.id === b.climbId) : undefined;
                  return (
                    <li key={b.id}>
                      <button type="button" data-bounty-row={b.id} onClick={() => onWall(b.wallId)} className="vekt-press flex min-h-11 w-full flex-col justify-center py-1 text-left">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="text-[15px] font-medium">{wall?.name ?? 'Wall'}</span>
                          {b.kind === 'climb' && <span data-bounty-flag className="text-[14px] font-semibold text-indigo">{climbFlag(b)}</span>}
                        </span>
                        <span className="text-[13px] text-fg-muted tabular-nums">{b.kind === 'hold' ? holdLine(b) : climb ? `${climb.grade} ${holdName(climb.holdColor)}`.trim() : 'Bounty climb'}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Enter>
        )}
      </ul>
      )}
    </>
  );
}

/** The top of a crew section's sheet: the state, the two scores, a bar at the share, and what it takes to win. */
function SectionStats({ stats, section, who, viewerSide, sides }: { stats: ReturnType<typeof sectionStats>; section: CrewSection; who: Who; viewerSide: string | null; sides: Sides }) {
  const { holder, runnerUp, share, sentence } = stats;
  const inkOf = (side: string) => sectionInk(side, viewerSide, sides) ?? '#8C8A84';
  const score = (e: { side: string; score: number }) => (
    <span style={{ color: readableInk(inkOf(e.side)) }} className="font-semibold">
      {subject(e.side, who)} {e.score}
    </span>
  );
  return (
    <div data-section-stats className="text-[15px] leading-[1.4] tabular-nums">
      <p className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-semibold">{sectionName(section.name)}</span>
        <span className="shrink-0 text-[13px] text-fg-muted">{holder === null ? 'Open' : section.contested ? 'Contested' : 'Held'}</span>
      </p>
      {holder && (
        <p data-section-scores className="mt-0.5">
          {score(holder)}
          {runnerUp && (
            <>
              {' \u00b7 '}
              {score(runnerUp)}
            </>
          )}
        </p>
      )}
      {holder && (
        <div data-section-bar aria-hidden="true" className="mt-1.5 flex h-2 overflow-hidden rounded-full" style={{ background: runnerUp ? inkOf(runnerUp.side) : inkOf(holder.side) }}>
          <span style={{ width: `${share * 100}%`, background: inkOf(holder.side) }} />
        </div>
      )}
      {sentence && (
        <p data-section-sentence className="mt-1.5">
          <Parts parts={sentence} />
        </p>
      )}
    </div>
  );
}

function AreaView({ territory, sides, viewer, walls, layerFor, perSend, areaId, onArea, onWall, offline, reduced, onClose, view = 'crew', crewMap }: Props & { areaId: string; reduced: boolean }) {
  const nameFor = useNameFor();
  const area = territory?.areas.find((a) => a.regionId === areaId);
  const who: Who = { sides, mine: viewer.sideId ?? null, crewed: viewer.crewed };
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const members = walls.filter((w) => w.regionId === areaId);
  // The Crew Map's section view; an older payload without `crewMap` falls back to the area view.
  const section = view === 'crew' ? crewMap?.sections.find((x) => x.regionId === areaId) : undefined;
  const standings = section ? sectionStandings(section, who) : [];
  const stats = section && crewMap ? sectionStats(crewMap, section.regionId, who, perSend) : null;
  const added = section && viewer.crewed ? sectionContributions(section, viewer.sideId ?? null, viewer.userId, nameFor) : null;
  const name = section?.name ?? area?.name;
  return (
    <div className={section ? 'flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain' : 'contents'}>
      <header className="shrink-0 px-4 pt-1 pb-2 lg:px-6 lg:pt-4">
        <OfflineSlot>{offline && <OfflineNotice short since={offline.since} onRetry={offline.onRetry} />}</OfflineSlot>
        <div className="flex items-center justify-between">
          <button type="button" data-all-areas onClick={() => onArea(null)} className={`${TEXT_ACTION} -ml-2`}>
            All sections
          </button>
          <CloseSheet onClose={onClose} />
        </div>
        <h2 ref={heading} tabIndex={-1} className="text-[28px] leading-[1.15] font-semibold tracking-[-0.01em] outline-none">
          {name ? `${sectionName(name)}, ${members.length} ${members.length === 1 ? 'wall' : 'walls'}` : 'Section'}
        </h2>
        {section ? (
          <Enter reduced={reduced} className="mt-1 max-w-[46ch]">
            <p data-area-line className="text-[15px] leading-[1.4] tabular-nums">
              <Parts parts={sectionLine(section, who)} />
            </p>
          </Enter>
        ) : (
          area && (
            <Enter reduced={reduced} className="mt-1 max-w-[46ch]">
              <p data-area-line className="text-[15px] leading-[1.4] tabular-nums">
                {view === 'individual' ? bandHeldLine(...heldOf([area])) : <Parts parts={areaSentence(area, who)} />}
              </p>
            </Enter>
          )
        )}
        {section && stats && (
          <Enter reduced={reduced} className="mt-3 max-w-[46ch]">
            <SectionStats stats={stats} section={section} who={who} viewerSide={viewer.sideId ?? null} sides={sides} />
          </Enter>
        )}
        {standings.length > 0 && (
          <Enter reduced={reduced} className="mt-3 max-w-[46ch]">
            <ol data-section-standings aria-label="Crew standings" className="text-[15px] leading-[1.4] tabular-nums">
              <li aria-hidden="true" className="flex justify-between gap-3 text-[12px] text-fg-muted">
                <span>Crew</span>
                <span>Score</span>
              </li>
              {standings.map((r) => {
                const ink = sectionInk(r.side, viewer.sideId ?? null, sides) ?? '#8C8A84';
                return (
                <li key={r.side} data-standing-row={r.side} data-ink={ink} style={{ color: readableInk(ink) }} className="flex items-baseline justify-between gap-3 py-0.5 font-semibold">
                  <span className="min-w-0 truncate">{r.name}</span>
                  {/* The adjusted score is the one that decides; raw points and held counts were formula, not something to act on. */}
                  <span className="shrink-0">{r.adjusted}</span>
                </li>
                );
              })}
            </ol>
            <p data-standing-note className="mt-1 text-[13px] leading-[1.4] text-fg-muted">Highest score takes the section. Each section a crew already holds lowers its score here, so a small crew can still win one.</p>
          </Enter>
        )}
        {added && (
          <Enter reduced={reduced} className="mt-3 max-w-[46ch]">
            <h3 className="text-[13px] font-semibold text-fg-muted">What your crew added this set</h3>
            {added.length === 0 ? (
              <p data-section-added className="text-[15px] leading-[1.4]">Nothing yet. Send here to add to it.</p>
            ) : (
              <ul data-section-added className="text-[15px] leading-[1.4] tabular-nums">
                {added.map((c) => (
                  <li key={c.userId} className={`flex items-baseline justify-between gap-3 py-0.5 font-semibold ${INK.c}`}>
                    <span className="min-w-0 truncate">{c.name}</span>
                    <span className="shrink-0">+{c.points}</span>
                  </li>
                ))}
              </ul>
            )}
          </Enter>
        )}
      </header>
      <ul aria-label="Walls in this section" className={section ? 'shrink-0 px-4 pb-3 lg:px-6' : 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 lg:px-6'}>
        {members.map((w) => {
          const layer = w.setStatus === 'turf' ? layerFor(w) : undefined;
          const holder = layer?.holder;
          const mine = holder && (holder.userId === viewer.userId || viewer.crewUserIds.has(holder.userId));
          const name = holder ? (viewer.userId !== null && holder.userId === viewer.userId ? 'You' : nameFor(holder.userId, holder.displayName).trim() || 'Someone') : null;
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
                {layer?.contested && <span data-contested className="text-[13px] text-fg-muted tabular-nums">{contestedLine(layer, viewer.userId, perSend, nameFor)}</span>}
              </button>
            </Enter>
          );
        })}
      </ul>
    </div>
  );
}
