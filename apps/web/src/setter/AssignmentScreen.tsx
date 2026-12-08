// /setter/$gym/assignment: Plastic's Assignment page. Pick a set date; every set planned or put up that day, across
// walls, with each climb's colour, grade, setters and status.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { STATUS_NAMES } from '@vekt/shared';
import { useAssignment, wallLabel, useSetDates, useSetterGym } from './api';
import { dayLabel } from './calendar';
import { gradeLabel, nClimbs } from './grades';
import { kindOf, useSetterRopes } from './apiRopes';
import { Note, SetterShell } from './SetterShell';
import { Swatch } from './Swatch';

const STATE = { pending: 'Planned', current: 'Up now', past: 'Past' } as const;

export function AssignmentScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const { date: picked } = useSearch({ strict: false }) as { date?: string };
  const navigate = useNavigate();
  const gym = useSetterGym(slug);
  const dates = useSetDates(slug);
  const date = picked ?? dates.data?.[0] ?? '';
  const a = useAssignment(slug, date);
  const ropes = useSetterRopes(slug).data;

  if (gym.isPending || dates.isPending) return <SetterShell title="Assignment"><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title="Assignment"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const colors = new Map(g.colors.map((c) => [c.id, c]));
  const staff = new Map(g.staff.map((s) => [s.id, s.name]));

  return (
    <SetterShell gym={{ slug: g.slug, name: g.name, role: g.role }} title="Assignment">
      <div className="border-b border-hair px-4 py-3 lg:px-8">
        <label className="flex items-center gap-3 text-[15px] font-semibold">
          Set date
          <select
            className="min-h-11 rounded-lg border border-hair-strong bg-bg px-2 text-[15px]"
            value={date}
            onChange={(e) => void navigate({ to: '/setter/$gym/assignment', params: { gym: slug }, search: { date: e.target.value } })}
          >
            {(dates.data ?? []).map((d) => (
              <option key={d} value={d}>{dayLabel(d, 'long')}</option>
            ))}
          </select>
        </label>
      </div>
      {(dates.data ?? []).length === 0 && <Note>No sets planned or put up yet.</Note>}
      {a.data?.sets.length === 0 && <Note>No sets on this date.</Note>}
      <div className="lg:grid lg:grid-cols-2 lg:gap-x-8 lg:px-8">
        {a.data?.sets.map(({ wall, set }) => (
          <section key={set.id} className="border-b border-hair py-4">
            <header className="flex items-baseline gap-2 px-4 pb-2 lg:px-0">
              <Link to="/setter/$gym/wall/$wall" params={{ gym: slug, wall: wall.id }} search={set.status === 'current' ? {} : { set: set.id }} className="text-[17px] font-semibold underline-offset-4 hover:underline">
                {wallLabel(slug, wall.name)}
              </Link>
              <span className="text-[13px] text-fg-muted">{set.name} · {STATE[set.status]} · {nClimbs(set.climbs.filter((c) => !c.stripped).length)}</span>
            </header>
            {set.notes && <p className="px-4 pb-2 text-[13px] text-fg-muted lg:px-0">{set.notes}</p>}
            <ul className="divide-y divide-hair">
              {set.climbs.filter((c) => !c.stripped).map((c) => (
                <li key={c.id}>
                  <Link to="/setter/$gym/climb/$climb" params={{ gym: slug, climb: c.id }} className="grid min-h-12 grid-cols-[auto_3rem_1fr_auto] items-center gap-3 px-4 lg:px-0">
                    <Swatch color={colors.get(c.colorId ?? '')} />
                    <span className="text-[15px] font-semibold tabular-nums">{gradeLabel(c.grade, kindOf(ropes, wall.id))}</span>
                    <span className="truncate text-[15px] text-fg-muted">{c.setterIds.map((id) => staff.get(id)).filter(Boolean).join(', ') || 'No setter yet'}</span>
                    <span className="text-[13px] text-fg-muted">{STATUS_NAMES[c.status]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </SetterShell>
  );
}
