import { holdName, type GymClimb, type GymWall, type Pads } from '@vekt/shared';
import { useEffect, useMemo, useRef } from 'react';
import { GradeSquircle } from '../design/GradeSquircle';
import { RemixIcon } from '../design/remixIcons';
import type { ClimbFilter } from '../filters/climbFilter';
import { mapFirstOn } from '../map/mapFirst';
import { zoneShapes } from '../map/zoneOutlines';
import { ordinal } from './TickRows';
import type { Stake } from './wallStake';

/** The share of a phone's height the list sheet takes; the map frames walls and climbs in what is left above it. */
export const LOG_SHEET_FRAC = 0.5;

export type LogRow = { climb: GymClimb; wall: GymWall; place: number };

const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** Every climb's row, wall by wall in name order and left to right on each wall; `place` counts every climb on the wall. */
export function logRows(walls: GymWall[], byWall: Map<string, GymClimb[]>): LogRow[] {
  return [...walls]
    .sort((a, b) => natural(a.name, b.name))
    .flatMap((wall) =>
      (byWall.get(wall.id) ?? [])
        .filter((c) => !c.isFeature)
        .sort((a, b) => a.spatialIndex - b.spatialIndex)
        .map((climb, i) => ({ climb, wall, place: i + 1 })),
    );
}

/** The zone a wall belongs to, by the zone outlines' names; a wall outside any zone is its own. */
export function zoneNames(walls: GymWall[], pads?: Pads): Map<string, string> {
  return new Map(zoneShapes(walls, pads).map((z) => [z.id, z.name]));
}

const gradeOf = (c: GymClimb) => (/^V\d+$/.test(c.grade) ? c.grade : `V${c.gradeNumeric ?? '?'}`);

/** "Green V6": the hold colour first, the way climbers say it. */
export const climbTitle = (c: Pick<GymClimb, 'grade' | 'holdColor'>) => [holdName(c.holdColor), c.grade].filter(Boolean).join(' ');

function Chip({ on, label, onClick, data }: { on?: boolean; label: string; onClick: () => void; data: string }) {
  return (
    <button
      type="button"
      data-log-chip={data}
      aria-pressed={on}
      onClick={onClick}
      className={`vekt-press min-h-9 shrink-0 rounded-full px-3.5 text-[14px] font-medium whitespace-nowrap ${on ? 'bg-fg text-bg' : 'border border-hair-strong text-fg'}`}
    >
      {label}
    </button>
  );
}

/**
 * The Log screen's list (owner 2026-12-11, a close copy of Kaya's gym log): the map stays on top and this sheet lists
 * the gym's climbs below it. A zone or wall tapped on the map narrows the list to it; a climb tapped on the map is lit
 * here. A row opens the climb's page, where it is logged.
 */
export function LogList({
  gymName,
  walls,
  pads,
  byWall,
  sent,
  zoneId,
  wallId,
  picked,
  filter,
  filterCount,
  signedIn,
  onFilter,
  onFilters,
  onClear,
  onRow,
  stakes,
  race,
}: {
  gymName: string;
  walls: GymWall[];
  pads?: Pads;
  /** The climbs the filter leaves, by wall. */
  byWall: Map<string, GymClimb[]>;
  sent?: ReadonlySet<string>;
  zoneId: string | null;
  wallId: string | null;
  picked: string | null;
  filter: ClimbFilter;
  filterCount: number;
  signedIn: boolean;
  onFilter: (f: ClimbFilter) => void;
  onFilters: () => void;
  /** Let go of the wall or zone: the whole gym again. */
  onClear: () => void;
  onRow: (c: GymClimb) => void;
  /** Game on and signed in: what each wall's race needs from you ("Yours", "2 to take"), by wall id. */
  stakes?: ReadonlyMap<string, Stake>;
  /** Game on, a wall picked: its race in one sentence, under the title. */
  race?: string | null;
}) {
  const names = useMemo(() => zoneNames(walls, pads), [walls, pads]);
  const wall = wallId ? walls.find((w) => w.id === wallId) : undefined;
  const scope = wall ? [wall] : zoneId ? walls.filter((w) => w.regionId === zoneId) : walls;
  const rows = useMemo(() => logRows(scope, byWall), [scope.map((w) => w.id).join(), byWall]);
  const title = wall?.name ?? (zoneId && names.get(zoneId)) ?? gymName;
  const listRef = useRef<HTMLUListElement>(null);
  // Map-first (only at a typed `?log=true` there): the title at 800 and Remix icons, the glass build's rules. Off, as before.
  const glass = mapFirstOn();
  // A climb picked on the map scrolls into view here.
  useEffect(() => {
    if (picked) listRef.current?.querySelector(`[data-log-row="${CSS.escape(picked)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [picked]);

  return (
    <div
      data-log-list
      className="absolute inset-x-0 bottom-0 flex h-1/2 flex-col rounded-t-[18px] border-t border-hair-strong bg-bg lg:inset-y-0 lg:right-0 lg:left-auto lg:w-[440px] lg:rounded-none lg:border-t-0 lg:h-auto lg:border-l"
    >
      <div aria-hidden="true" className="mx-auto mt-2 mb-1 h-1 w-9 shrink-0 rounded-full bg-hair-strong lg:hidden" />
      <div className="flex shrink-0 items-center gap-2 px-4 pt-2 lg:pt-5">
        <h2 data-log-title className={`min-w-0 truncate text-[20px] leading-tight ${glass ? 'font-[800]' : 'font-semibold'}`}>
          {title}
        </h2>
        {(wall || zoneId) && (
          <button type="button" data-log-clear aria-label="Show the whole gym" onClick={onClear} className="vekt-press -my-2 grid size-11 shrink-0 place-items-center text-fg-muted">
            {glass ? (
              <RemixIcon name="closeSmall" className="size-5" />
            ) : (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5">
                <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" />
              </svg>
            )}
          </button>
        )}
        <span className="ml-auto shrink-0 text-[13px] text-fg-muted tabular-nums">
          {rows.length} {rows.length === 1 ? 'climb' : 'climbs'}
        </span>
      </div>
      {race && (
        <p data-log-race className="shrink-0 px-4 pt-1 text-[13px] leading-[1.35] text-fg-muted tabular-nums">
          {race}
        </p>
      )}
      <div className="flex shrink-0 gap-2 overflow-x-auto px-4 pt-3 pb-2 [scrollbar-width:none]">
        <Chip data="filters" on={filterCount > 0} label={filterCount > 0 ? `Filters · ${filterCount}` : 'Filters'} onClick={onFilters} />
        <Chip data="new" on={filter.newOnly} label="New" onClick={() => onFilter({ ...filter, newOnly: !filter.newOnly })} />
        <Chip data="grades" on={filter.gradeMin !== null || filter.gradeMax !== null} label="Grades" onClick={onFilters} />
        <Chip data="colour" on={filter.colors.length > 0} label="Colour" onClick={onFilters} />
        {signedIn && <Chip data="unsent" on={filter.unsent} label="Not sent" onClick={() => onFilter({ ...filter, unsent: !filter.unsent })} />}
      </div>
      <ul ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(env(safe-area-inset-bottom),1rem)]">
        {rows.length === 0 && <li className="px-4 py-6 text-[15px] text-fg-muted">{filterCount > 0 ? 'No climbs match the filters here.' : 'No climbs here yet.'}</li>}
        {rows.map(({ climb: c, wall: w, place }) => {
          const on = c.id === picked;
          const done = sent?.has(c.id);
          // One wall picked: the race line under the title says it once, so the rows don't repeat it.
          const stake = wall ? undefined : stakes?.get(w.id);
          return (
            <li key={c.id} className="border-b border-hair">
              <button
                type="button"
                data-log-row={c.id}
                aria-current={on || undefined}
                onClick={() => onRow(c)}
                className={`vekt-press flex min-h-[72px] w-full items-center gap-3 px-4 py-2 text-left ${on ? 'bg-yours/10 shadow-[inset_3px_0_0_var(--color-yours)]' : ''}`}
              >
                <GradeSquircle grade={gradeOf(c)} hold={c.holdColor} hold2={c.holdColor2} className="!h-12 !min-w-12 !rounded-[12px] !text-[16px]" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[16px] font-semibold">{climbTitle(c)}</span>
                  <span className="truncate text-[13px] text-fg-muted">
                    {w.name} · {ordinal(place)} from left
                  </span>
                  {done && <span className="text-[13px] font-semibold text-yours">Sent</span>}
                </span>
                {stake && (
                  <span data-log-stake={stake.yours ? 'yours' : ''} className={`shrink-0 text-[13px] tabular-nums ${stake.yours ? 'font-semibold text-yours' : 'text-fg-muted'}`}>
                    {stake.text}
                  </span>
                )}
                {glass ? (
                  <RemixIcon name="arrowRightS" className="size-5 shrink-0 text-fg-muted" />
                ) : (
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 text-fg-muted">
                    <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
