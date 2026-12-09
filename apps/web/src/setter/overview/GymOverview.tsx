// The Gym overview, in Plastic's order: the gym's stats (how many climbs are up, a grade chart split by hold colour, a
// count per colour), then one card per wall. Plastic's KAYA banner and star ratings are left out: VEKT has neither.
// Everything comes from reads the Gym screen already makes: the gym map (climbs and outlines) and the walls' ages.
import type { SetterColor, SetterDue, SetterFloor, WallKind } from '@vekt/shared';
import { Note } from '../SetterShell';
import { gymStats, type KindStats } from './stats';
import { ColourChart, GradeChart } from './StatsCharts';
import { WallCard, type OverviewWall } from './WallCard';

const heading = 'px-4 text-[13px] font-semibold uppercase tracking-wide text-fg-muted lg:px-8';
const KIND_NAME: Record<WallKind, string> = { boulder: 'Boulders', rope: 'Routes' };

function KindBlock({ stats, named }: { stats: KindStats; named: boolean }) {
  return (
    <div className="mx-4 flex flex-col gap-4 rounded-xl border border-hair p-4 sm:flex-row sm:items-center sm:gap-6 lg:mx-8" data-kind={stats.kind}>
      <p className="flex shrink-0 flex-col sm:w-24 sm:text-center">
        {named && <span className="text-[13px] font-semibold text-fg-muted">{KIND_NAME[stats.kind]}</span>}
        <span className="text-[34px] font-semibold leading-none tabular-nums">{stats.total}</span>
        <span className="text-[15px] text-fg-muted">{stats.total === 1 ? 'Climb' : 'Climbs'}</span>
      </p>
      {/* Side by side, as Plastic has them, only where both charts fit; under each other before that. */}
      <div className="flex min-w-0 flex-1 flex-col gap-4 xl:flex-row xl:gap-8">
        <div className="min-w-0 xl:flex-1">
          <GradeChart bars={stats.bars} kind={stats.kind} />
        </div>
        <div className="min-w-0 xl:flex-1">
          <ColourChart colours={stats.colours} />
        </div>
      </div>
    </div>
  );
}

type Props = {
  slug: string;
  /** The walls and their ages, in the order to show them (the age read's: oldest against its rotation first). */
  walls: OverviewWall[];
  /** The gym map's read; the stats and outlines wait for it. */
  floor: SetterFloor | undefined;
  floorFailed?: boolean;
  colors: SetterColor[];
  kindOf: (wallId: string) => WallKind;
  /** Admins: opens a wall's rotation and stretch settings. */
  onEdit?: (wall: SetterDue['walls'][number]) => void;
};

export function GymOverview({ slug, walls, floor, floorFailed = false, colors, kindOf, onEdit }: Props) {
  const stats = floor ? gymStats(floor, colors, kindOf) : [];
  const lineOf = new Map((floor?.walls ?? []).map((w) => [w.id, w.polyline]));
  return (
    <>
      <section aria-labelledby="overview-stats" className="mt-6 flex flex-col gap-3">
        <h2 id="overview-stats" className={heading}>Stats</h2>
        {!floor && !floorFailed && <Note>Loading the stats…</Note>}
        {floorFailed && <Note>The stats didn’t load. Reload and try again.</Note>}
        {floor && stats.length === 0 && (
          // A gym whose climbs still come from Plastic has none in the map's read, while its cards still count them.
          <Note>{walls.some((w) => w.climbs > 0) ? 'The charts count climbs set in VEKT, and none of those are up.' : 'No climbs are up.'}</Note>
        )}
        {stats.map((s) => (
          <KindBlock key={s.kind} stats={s} named={stats.length > 1} />
        ))}
      </section>
      <section aria-labelledby="overview-walls" className="mt-6 flex flex-col gap-3 pb-8">
        <h2 id="overview-walls" className={heading}>Walls</h2>
        <ul className="grid grid-cols-1 gap-3 px-4 sm:grid-cols-2 lg:px-8 xl:grid-cols-3 2xl:grid-cols-4">
          {walls.map((w) => (
            <WallCard key={w.id} slug={slug} wall={w} polyline={lineOf.get(w.id) ?? []} onEdit={onEdit && (() => onEdit(w))} />
          ))}
        </ul>
      </section>
    </>
  );
}
