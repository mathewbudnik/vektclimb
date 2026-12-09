// One setter's card, as on Plastic's Setters page: how many climbs, the grade they set most, the colour they set most,
// and their climbs per grade split by hold colour (the Gym overview's chart). A setter with boulders and routes gets
// the three figures and a chart for each.
import { gradeLabelOf, type WallKind } from '@vekt/shared';
import { GradeChart, fill } from '../overview/StatsCharts';
import type { SetterCardView, SetterKind } from './setterCards';

const NOUN: Record<WallKind, [string, string]> = { boulder: ['Boulder', 'Boulders'], rope: ['Route', 'Routes'] };

function Figure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dd className="flex min-h-8 items-center gap-2 text-[22px] font-semibold leading-none tabular-nums">{children}</dd>
      <dt className="text-[13px] text-fg-muted">{label}</dt>
    </div>
  );
}

function KindBlock({ k }: { k: SetterKind }) {
  return (
    <div className="flex flex-col gap-3" data-kind={k.kind}>
      <dl className="grid grid-cols-3 gap-3">
        <Figure label={NOUN[k.kind][k.total === 1 ? 0 : 1]}>{k.total}</Figure>
        <Figure label="Most-set grade">{k.topGrade == null ? '–' : gradeLabelOf(k.topGrade, k.kind)}</Figure>
        <Figure label="Most-set colour">
          {k.topColour ? (
            <>
              {/* The ring keeps black and white holds apart from the card in both themes. */}
              <span aria-hidden="true" className="size-5 shrink-0 rounded-full ring-1 ring-hair-strong" style={{ background: fill(k.topColour) }} />
              <span className="truncate text-[15px] font-semibold">{k.topColour.name}</span>
            </>
          ) : (
            '–'
          )}
        </Figure>
      </dl>
      <GradeChart bars={k.bars} kind={k.kind} />
    </div>
  );
}

export function SetterCard({ setter }: { setter: SetterCardView }) {
  return (
    <li className="flex min-w-0 flex-col gap-4 rounded-2xl border border-hair p-4" data-setter={setter.staffId}>
      <div>
        <h2 className="truncate text-[17px] font-semibold">{setter.name}</h2>
        {!setter.onTeam && <p className="text-[13px] text-fg-muted">No longer on the team</p>}
      </div>
      {setter.kinds.length === 0 && (
        <dl>
          <Figure label="Climbs">0</Figure>
        </dl>
      )}
      {setter.kinds.map((k) => (
        <KindBlock key={k.kind} k={k} />
      ))}
    </li>
  );
}
