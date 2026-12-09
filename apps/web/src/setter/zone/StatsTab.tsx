// The Wall and Gym tabs: Plastic's grade chart split by hold colour, the count per colour, and where the climbs are off
// the targets. Wall counts this set; Gym counts every climb up in the gym of the same kind (boulders or routes).
import type { GradeTargets, SetterClimb, SetterColor, WallKind } from '@vekt/shared';
import { useSetterFloor, useTargets } from '../api';
import { useSetterRopes, kindOf } from '../apiRopes';
import { GapLines } from '../SpreadChart';
import { gymStats, type KindStats } from '../overview/stats';
import { ColourChart, GradeChart } from '../overview/StatsCharts';
import { targetsFor } from '../targets';
import { wallStats } from './tabData';

const note = 'px-4 py-6 text-[15px] text-fg-muted lg:px-0';

/** Climbs per grade, as the GapLines read them ("none" for no grade). */
const plannedOf = (stats: KindStats) => Object.fromEntries(stats.bars.filter((b) => b.total > 0).map((b) => [b.grade == null ? 'none' : String(b.grade), b.total]));

export function StatsView({ stats, kind, targets, empty, label }: { stats: KindStats | null; kind: WallKind; targets: GradeTargets | null; empty: string; label?: string }) {
  if (!stats) return <p className={note}>{empty}</p>;
  return (
    <div className="flex flex-col gap-4 px-4 pb-2 lg:px-0">
      <p className="flex items-baseline gap-2">
        {label && <span className="text-[15px] font-semibold">{label}</span>}
        <span className="text-[15px] tabular-nums text-fg-muted">
          {stats.total} {stats.total === 1 ? 'climb' : 'climbs'}
        </span>
      </p>
      <div className="flex min-w-0 flex-col gap-6 lg:flex-row lg:items-end lg:gap-12">
        <div className="min-w-0 lg:flex-[3]">
          <GradeChart bars={stats.bars} kind={kind} />
        </div>
        <div className="min-w-0 lg:flex-[2]">
          <ColourChart colours={stats.colours} />
        </div>
      </div>
      {/* GapLines read boulder grades only; a route wall's targets are left to the Reset screen. */}
      {kind === 'boulder' && <GapLines targets={targets} planned={plannedOf(stats)} />}
    </div>
  );
}

export function WallTab({ slug, wallId, climbs, colors, kind }: { slug: string; wallId: string; climbs: SetterClimb[]; colors: SetterColor[]; kind: WallKind }) {
  const t = useTargets(slug).data;
  const targets = t ? targetsFor(t.walls.find((w) => w.id === wallId)?.targets ?? null, t.gym) : null;
  return <StatsView stats={wallStats(climbs, colors, kind)} kind={kind} targets={targets} empty="No climbs on this set." label="This set" />;
}

export function GymTab({ slug, colors, kind }: { slug: string; colors: SetterColor[]; kind: WallKind }) {
  const floor = useSetterFloor(slug);
  const ropes = useSetterRopes(slug);
  const t = useTargets(slug).data;
  if (floor.isError) return <p className={note}>The gym’s numbers didn’t load. Reload and try again.</p>;
  if (!floor.data) return <p className={note}>Loading the gym’s numbers…</p>;
  const stats = gymStats(floor.data, colors, (id) => kindOf(ropes.data, id)).find((s) => s.kind === kind) ?? null;
  return <StatsView stats={stats} kind={kind} targets={t?.gym ?? null} empty={`No ${kind === 'rope' ? 'routes' : 'boulders'} set in VEKT are up in the gym.`} label={kind === 'rope' ? 'Routes in the gym' : 'Boulders in the gym'} />;
}
