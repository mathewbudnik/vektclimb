// Your division on You, in the Strava pass: one plain row like the Divisions header (crest, league,
// rank and gym), then the same goal line and bar. The whole row opens Divisions.
import { Link } from '@tanstack/react-router';
import { DIVISION_META, gymInfo, type DivisionProfile } from '@vekt/shared';
import { Icon } from '../design/icons';
import { useGym } from '../gym/GymContext';
import { DivisionCrest } from '../stack/DivisionCrest';
import { goalLine, ordinal, reachToNext, type Reach } from '../stack/model';
import { useLeague } from '../stack/useLeague';

const NAMES = DIVISION_META.map((d) => d.name);

export function DivisionRow({ div, meId }: { div: DivisionProfile; meId: string }) {
  const { slug } = useGym();
  const { data: board } = useLeague(null, 'this');
  const floors = board?.floors ?? NAMES;
  const name = floors[div.floor] ?? 'Bronze';
  const peak = div.maxFloor > div.floor ? floors[div.maxFloor] : undefined;
  // The live board wins once it has loaded, so the rank matches what Divisions shows.
  const own = board && board.floor === div.floor ? board : undefined;
  const mine = own?.rows.find((r) => r.userId === meId);
  const rank = mine?.rank ?? div.rank;
  const of = own?.rows.length ?? div.floorPlayers;
  const meta = [rank != null ? `${ordinal(rank)} of ${of}` : null, gymInfo(slug).name, peak ? `Peak ${peak}` : null].filter(Boolean).join(' · ');

  // As on the Divisions board: numbers only once you have a row on it, else the rule.
  const next = floors[div.floor + 1];
  const reach: Reach = mine ? reachToNext(board, meId, div.floor, floors) : next ? { kind: 'rule', next, up: board?.up ?? 0 } : { kind: 'top' };
  const goal = goalLine(reach, board?.up ?? 0, mine?.veks ?? 0);

  return (
    <Link to="/stack" data-you-division className="vekt-press block px-4 pt-3.5 pb-4 text-fg">
      <span className="flex items-center gap-3">
        <DivisionCrest floor={div.floor} size={44} animated={false} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] leading-tight font-semibold">{name} League</span>
          <span className="mt-0.5 block truncate text-[13px] text-fg-muted tabular-nums">{meta}</span>
        </span>
        <Icon name="caretDown" className="size-5 shrink-0 -rotate-90 text-fg-muted" />
      </span>
      <span data-goal className="mt-2.5 flex justify-between gap-3 text-[14px] tabular-nums">
        <span className="min-w-0 truncate font-semibold">{goal.lead}</span>
        {goal.aside && <span className="shrink-0 truncate text-fg-muted">{goal.aside}</span>}
      </span>
      {goal.bar != null && (
        <span className="mt-2 block h-1 overflow-hidden rounded-sm bg-hair">
          <span data-goal-bar className="block h-full rounded-sm bg-bar" style={{ width: `${goal.bar * 100}%` }} />
        </span>
      )}
    </Link>
  );
}
