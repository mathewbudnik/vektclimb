// One setter's card, as on Plastic's Setters page: how many climbs, the grade they set most, the colour they set most,
// their climbs per grade split by hold colour (the Gym overview's chart), and their gems per colour.
import type { ReactNode } from 'react';
import { gradeLabelOf, type WallKind } from '@vekt/shared';
import { GradeChart, fill } from '../overview/StatsCharts';
import type { SetterCardView, SetterStats } from './setterCards';

const NOUN: Record<WallKind, [string, string]> = { boulder: ['Boulder', 'Boulders'], rope: ['Route', 'Routes'] };
// The ring keeps black and white holds apart from the card in both themes.
const dot = 'shrink-0 rounded-full ring-1 ring-hair-strong';

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dd className="flex min-h-8 items-center gap-2 text-[22px] font-semibold leading-none tabular-nums">{children}</dd>
      <dt className="text-[13px] text-fg-muted">{label}</dt>
    </div>
  );
}

function Gems({ gems }: { gems: SetterStats['gems'] }) {
  const total = gems.reduce((n, g) => n + g.count, 0);
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]" data-gems={total}>
      <span className="text-fg-muted">Gems</span>
      {total === 0 && <span className="tabular-nums">0</span>}
      {gems.map((g) => (
        <span key={g.paint.key} className="inline-flex items-center gap-1.5 tabular-nums" title={`${g.paint.name}: ${g.count}`}>
          {/* The dot carries the colour's name itself: a visually hidden span here is positioned against the page, not the
              scrolling list, and makes the whole page scroll. */}
          <span role="img" aria-label={g.paint.name} className={`size-2.5 ${dot} ${g.paint.hex == null ? 'bg-tile' : ''}`} style={{ background: fill(g.paint) }} />
          {g.count}
        </span>
      ))}
    </p>
  );
}

export function SetterCard({ setter }: { setter: SetterCardView }) {
  const s = setter.stats;
  return (
    <li className="flex min-w-0 flex-col gap-4 rounded-2xl border border-hair p-4" data-setter={setter.staffId}>
      <div>
        <h2 className="truncate text-[17px] font-semibold">{setter.name}</h2>
        {!setter.onTeam && <p className="text-[13px] text-fg-muted">No longer on the team</p>}
      </div>
      <dl className="grid grid-cols-3 gap-3">
        <Figure label={NOUN[setter.kind][setter.total === 1 ? 0 : 1]}>{setter.total}</Figure>
        {s && (
          <>
            <Figure label="Most-set grade">{s.topGrade == null ? '–' : gradeLabelOf(s.topGrade, s.kind)}</Figure>
            <Figure label="Most-set colour">
              {s.topColour ? (
                <>
                  <span aria-hidden="true" className={`size-5 ${dot}`} style={{ background: fill(s.topColour) }} />
                  <span className="truncate text-[15px] font-semibold">{s.topColour.name}</span>
                </>
              ) : (
                '–'
              )}
            </Figure>
          </>
        )}
      </dl>
      {s && <GradeChart bars={s.bars} kind={s.kind} />}
      {s && <Gems gems={s.gems} />}
    </li>
  );
}
