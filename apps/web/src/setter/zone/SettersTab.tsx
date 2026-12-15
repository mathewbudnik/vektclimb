// The Setters tab: one card per setter on this set, as Plastic's SetterCard: their climbs, the grade they set most, the
// colour they set most, gems, and a small climbs-per-grade chart.
import type { WallKind } from '@vekt/shared';
import { SpreadChart } from '../SpreadChart';
import { gradeLabel, nClimbs } from '../grades';
import type { SetterCard } from './tabData';

export function SettersView({ cards, kind }: { cards: SetterCard[]; kind: WallKind }) {
  if (cards.length === 0) return <p className="px-4 py-6 text-[15px] text-fg-muted lg:px-0">No climbs on this set.</p>;
  return (
    <ul className="grid grid-cols-1 gap-3 px-4 pb-2 md:grid-cols-2 lg:px-0 xl:grid-cols-3">
      {cards.map((c) => (
        <li key={c.id ?? 'none'} className="flex flex-col gap-2 rounded-[16px] bg-white/[0.06] p-3">
          <p className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-[15px] font-semibold ${c.id === null ? 'text-fg-muted' : ''}`}>{c.name}</span>
            <span className="shrink-0 text-[15px] tabular-nums text-fg-muted">{nClimbs(c.count)}</span>
          </p>
          <p className="flex flex-wrap gap-x-4 text-[13px] text-fg-muted">
            {c.topGrade !== null && <span>Most set: {gradeLabel(c.topGrade, kind)}</span>}
            {c.topColour && <span>Most used colour: {c.topColour}</span>}
            {c.gems > 0 && <span>{c.gems} {c.gems === 1 ? 'gem' : 'gems'}</span>}
          </p>
          <SpreadChart planned={c.spread} compact kind={kind} />
        </li>
      ))}
    </ul>
  );
}
