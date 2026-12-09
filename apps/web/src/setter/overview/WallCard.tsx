// One wall on the Gym overview, as Plastic's wall card: its name, how many climbs are up, the date the set went up, the
// wall's outline from above, and how long the set has been up in the age colours. The card opens the wall's page.
import { Link } from '@tanstack/react-router';
import { ageStanding, ageTone, type SetterDue } from '@vekt/shared';
import { day, wallLabel } from '../api';
import { dayOfMs } from '../calendar';
import { ageLabel } from '../due';
import { ageLine } from '../GymFloorMap';
import { nClimbs } from '../grades';

type Pt = [number, number];
export type OverviewWall = SetterDue['walls'][number];

const AGE = { none: 'text-fg-muted', orange: 'font-semibold text-age-orange-text', red: 'font-semibold text-age-red-text' } as const;

/** The wall's line as the gym map has it from above, fitted to a small box. Nothing with fewer than two points. */
export function WallOutline({ polyline }: { polyline: Pt[] }) {
  if (polyline.length < 2) return null;
  const xs = polyline.map((p) => p[0]);
  const ys = polyline.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  // A dead-straight wall has no height (or width) of its own; the floor of 1 keeps the box real.
  const w = Math.max(1, Math.max(...xs) - x);
  const h = Math.max(1, Math.max(...ys) - y);
  const m = Math.max(w, h) * 0.12;
  return (
    <svg viewBox={`${x - m} ${y - m} ${w + 2 * m} ${h + 2 * m}`} className="h-16 w-24 shrink-0" aria-hidden="true" data-outline>
      <path d={polyline.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ')} fill="none" className="stroke-fg-muted" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity={0.55} />
    </svg>
  );
}

export function WallCard({ slug, wall, polyline, onEdit }: { slug: string; wall: OverviewWall; polyline: Pt[]; onEdit?: () => void }) {
  const name = wallLabel(slug, wall.name);
  const tone = ageTone(wall.ageDays, wall.rotationWeeks, wall.limitWeeks);
  return (
    <li className="flex flex-col rounded-xl border border-hair">
      <Link to="/setter/$gym/wall/$wall" params={{ gym: slug, wall: wall.id }} className="flex flex-1 items-center gap-2 rounded-xl p-4">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[17px] font-semibold">{name}</span>
          <span className="text-[15px]">{nClimbs(wall.climbs)}</span>
          {wall.setDate != null && <span className="text-[15px] text-fg-muted">Set {day(wall.setDate)}</span>}
          <span className={`text-[13px] ${AGE[tone]}`} data-age={tone} title={ageStanding(wall.ageDays, wall.rotationWeeks, wall.limitWeeks) ?? undefined}>
            {/* The map's wording ("9+ weeks old"), so a wall's age reads the same on its card and on the map. */}
            {wall.ageDays == null ? ageLabel(wall).text : `${ageLine(0, wall.ageDays * 86_400_000)}${wall.rotationWeeks > 0 ? '' : ', no rotation'}`}
          </span>
        </span>
        <WallOutline polyline={polyline} />
        <span aria-hidden="true" className="shrink-0 text-fg-muted">›</span>
      </Link>
      {(wall.pendingDate != null || onEdit) && (
        <div className="flex items-center justify-between gap-2 border-t border-hair px-2">
          {wall.pendingDate != null ? (
            <Link to="/setter/$gym/day/$date" params={{ gym: slug, date: dayOfMs(wall.pendingDate) }} className="inline-flex min-h-11 items-center px-2 text-[13px] font-semibold" aria-label={`Board for ${day(wall.pendingDate)}`}>
              Planned {day(wall.pendingDate)}
            </Link>
          ) : (
            <span />
          )}
          {onEdit && (
            <button type="button" className="min-h-11 rounded-full px-3 text-[13px] font-semibold text-fg-muted hover:bg-tile" onClick={onEdit} aria-label={`Edit ${name} settings`}>
              Edit
            </button>
          )}
        </div>
      )}
    </li>
  );
}
