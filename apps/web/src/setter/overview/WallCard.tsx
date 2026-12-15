// One wall on the Gym overview, as Plastic's wall card: its name, how many climbs are up, the date the set went up, the
// wall itself in 3D, and how long the set has been up in the age colours. The card opens the wall's page.
import { Link } from '@tanstack/react-router';
import { ageStanding, ageTone, type SetterDue } from '@vekt/shared';
import { RemixIcon } from '../../design/remixIcons';
import { day, wallLabel } from '../api';
import { dayOfMs } from '../calendar';
import { ageLabel } from '../due';
import { chip } from '../fields';
import { ageLine } from '../GymFloorMap';
import { nClimbs } from '../grades';
import { WallThumb } from '../WallThumb';
import type { Part } from '@vekt/geometry';

type Pt = [number, number];
export type OverviewWall = SetterDue['walls'][number];

const AGE = { none: 'text-fg-muted', orange: 'font-semibold text-age-orange-text', red: 'font-semibold text-age-red-text' } as const;

export function WallCard({ slug, wall, polyline, parts, onEdit }: { slug: string; wall: OverviewWall; polyline: Pt[]; parts?: Part[] | null; onEdit?: () => void }) {
  const name = wallLabel(slug, wall.name);
  const tone = ageTone(wall.ageDays, wall.rotationWeeks, wall.limitWeeks);
  return (
    <li className="flex flex-col rounded-[16px] bg-white/[0.06]">
      <Link to="/setter/$gym/wall/$wall" params={{ gym: slug, wall: wall.id }} className="vekt-press flex flex-1 items-center gap-3 rounded-[16px] p-4">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[17px] font-semibold">{name}</span>
          <span className="text-[15px]">{nClimbs(wall.climbs)}</span>
          {wall.setDate != null && <span className="text-[15px] text-fg-muted">Set {day(wall.setDate)}</span>}
          <span className={`text-[13px] ${AGE[tone]}`} data-age={tone} title={ageStanding(wall.ageDays, wall.rotationWeeks, wall.limitWeeks) ?? undefined}>
            {/* The map's wording ("9+ weeks old"), so a wall's age reads the same on its card and on the map. */}
            {wall.ageDays == null ? ageLabel(wall).text : `${ageLine(0, wall.ageDays * 86_400_000)}${wall.rotationWeeks > 0 ? '' : ', no rotation'}`}
          </span>
        </span>
        {(polyline.length >= 2 || !!parts?.length) && (
          <span className="grid h-20 w-28 shrink-0 place-items-center rounded-[10px] bg-black/25 p-2">
            <WallThumb polyline={polyline} parts={parts} className="h-full w-full" />
          </span>
        )}
      </Link>
      {(wall.pendingDate != null || onEdit) && (
        // Quiet glass pills: a tertiary action is a quiet glass pill (owner decision, wave 2).
        <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] px-3 py-2">
          {wall.pendingDate != null ? (
            <Link to="/setter/$gym/day/$date" params={{ gym: slug, date: dayOfMs(wall.pendingDate) }} className={`${chip} gap-0.5 pr-2`} aria-label={`Board for ${day(wall.pendingDate)}`}>
              Planned {day(wall.pendingDate)}
              <RemixIcon name="arrowRightS" className="size-4 text-[#9A99A2]" />
            </Link>
          ) : (
            <span />
          )}
          {onEdit && (
            <button type="button" className={chip} onClick={onEdit} aria-label={`Edit ${name} settings`}>
              Edit
            </button>
          )}
        </div>
      )}
    </li>
  );
}
