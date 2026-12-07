// /setter/$gym/wall/$wall: the wall drawing above its climb list, like Plastic's wall page. Switch between the
// current set, a pending one and past ones; tap a dot or a row to open the climb.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { STATUS_NAMES, type SetterClimb, type SetterColor, type SetterSet } from '@vekt/shared';
import { day, useSetterGym, useSetterWall } from './api';
import { gradeLabel } from './grades';
import { Note, SetterShell } from './SetterShell';
import { WallDrawing } from './WallDrawing';

type Sort = 'grade' | 'colour' | 'status';

const sorters: Record<Sort, (colors: Map<string, SetterColor>) => (a: SetterClimb, b: SetterClimb) => number> = {
  grade: () => (a, b) => (a.grade ?? 99) - (b.grade ?? 99),
  colour: (colors) => (a, b) => (colors.get(a.colorId ?? '')?.sort ?? 99) - (colors.get(b.colorId ?? '')?.sort ?? 99) || (a.grade ?? 99) - (b.grade ?? 99),
  status: () => (a, b) => a.status - b.status || (a.grade ?? 99) - (b.grade ?? 99),
};

export function Swatch({ color }: { color: SetterColor | undefined }) {
  return (
    <span
      className="inline-block size-5 shrink-0 rounded-full border border-hair-strong"
      style={{ background: color ? (color.hex2 ? `linear-gradient(135deg, ${color.hex} 50%, ${color.hex2} 50%)` : color.hex) : 'transparent' }}
      aria-label={color?.name ?? 'No colour'}
      role="img"
    />
  );
}

function SetPicker({ wall, shown, onPick }: { wall: { current: SetterSet | null; pending: SetterSet | null; past: { id: string; name: string; setDate: number }[] }; shown: string | undefined; onPick: (id: string | undefined) => void }) {
  const options = [
    ...(wall.current ? [{ id: '', label: `Current · ${day(wall.current.setDate)}` }] : []),
    ...(wall.pending ? [{ id: wall.pending.id, label: `Pending · ${day(wall.pending.setDate)}` }] : []),
    ...wall.past.map((p) => ({ id: p.id, label: `Past · ${day(p.setDate)}` })),
  ];
  if (options.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-[15px] font-semibold">
      Set
      <select className="min-h-11 rounded-lg border border-hair-strong bg-bg px-2 text-[15px]" value={shown ?? ''} onChange={(e) => onPick(e.target.value || undefined)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

export function WallScreen() {
  const { gym: slug, wall: wallId } = useParams({ strict: false }) as { gym: string; wall: string };
  const { set } = useSearch({ strict: false }) as { set?: string };
  const navigate = useNavigate();
  const gym = useSetterGym(slug);
  const wall = useSetterWall(wallId, set);
  const [sort, setSort] = useState<Sort>('grade');

  const back = { to: `/setter/${slug}`, label: 'Walls' };
  if (gym.isPending || wall.isPending) return <SetterShell title="Wall" back={back}><Note>Loading…</Note></SetterShell>;
  if (gym.isError || wall.isError || !gym.data || !wall.data) return <SetterShell title="Wall" back={back}><Note>This wall couldn’t be loaded.</Note></SetterShell>;

  const g = gym.data;
  const w = wall.data;
  const colors = new Map(g.colors.map((c) => [c.id, c]));
  const staff = new Map(g.staff.map((s) => [s.id, s.name]));
  const shown = set && w.pending?.id === set ? w.pending : w.current;
  const climbs = (shown?.climbs ?? []).filter((c) => !c.stripped).sort(sorters[sort](colors));
  const stripped = (shown?.climbs ?? []).filter((c) => c.stripped);
  const open = (id: string) => void navigate({ to: '/setter/$gym/climb/$climb', params: { gym: slug, climb: id } });

  return (
    <SetterShell gym={{ slug: g.slug, name: g.name, role: g.role }} title={w.name} back={back}>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:px-8 lg:py-6">
        <div>
          <WallDrawing
            polyline={w.polyline}
            zone={w.zone}
            pads={w.pads}
            climbs={climbs.map((c) => ({ id: c.id, pin: c.pin, hex: colors.get(c.colorId ?? '')?.hex ?? '#888888', hex2: colors.get(c.colorId ?? '')?.hex2 ?? null, label: gradeLabel(c.grade) }))}
            onSelect={open}
          />
          {climbs.some((c) => !c.pin) && <p className="px-4 pt-2 text-[13px] text-fg-muted lg:px-0">{climbs.filter((c) => !c.pin).length} climbs have no spot on the drawing yet.</p>}
        </div>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-0 lg:pt-0">
            <p className="text-[15px]">
              <span className="font-semibold">{shown?.name ?? 'No set'}</span>
              {shown && <span className="text-fg-muted"> · {day(shown.setDate)} · {climbs.length} climbs</span>}
            </p>
            <SetPicker wall={w} shown={set} onPick={(id) => void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: wallId }, search: id ? { set: id } : {} })} />
          </div>
          {shown?.notes && <p className="px-4 pb-3 text-[15px] text-fg-muted lg:px-0">{shown.notes}</p>}
          {!g.runByVekt && <Note>Read only: this gym’s climbs still come from Plastic.</Note>}
          {climbs.length > 0 && (
            <div className="flex items-center gap-2 border-y border-hair px-4 py-2 text-[13px] lg:px-0" role="group" aria-label="Sort climbs">
              <span className="text-fg-muted">Sort</span>
              {(['grade', 'colour', 'status'] as const).map((s) => (
                <button key={s} type="button" aria-pressed={sort === s} onClick={() => setSort(s)} className="min-h-9 rounded-full px-3 font-semibold capitalize text-fg-muted aria-pressed:bg-tile aria-pressed:text-fg">
                  {s}
                </button>
              ))}
            </div>
          )}
          <ul className="divide-y divide-hair">
            {climbs.map((c) => (
              <li key={c.id}>
                <Link to="/setter/$gym/climb/$climb" params={{ gym: slug, climb: c.id }} className="grid min-h-14 grid-cols-[auto_3rem_1fr_auto] items-center gap-3 px-4 lg:px-0" disabled={!g.runByVekt}>
                  <Swatch color={colors.get(c.colorId ?? '')} />
                  <span className="text-[17px] font-semibold tabular-nums">{gradeLabel(c.grade)}</span>
                  <span className="truncate text-[15px] text-fg-muted">
                    {[c.name, c.setterIds.map((id) => staff.get(id)).filter(Boolean).join(', ')].filter(Boolean).join(' · ') || colors.get(c.colorId ?? '')?.name || ''}
                  </span>
                  <span className="text-[13px] text-fg-muted">{STATUS_NAMES[c.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
          {shown && climbs.length === 0 && <Note>No climbs in this set.</Note>}
          {stripped.length > 0 && <p className="px-4 py-3 text-[13px] text-fg-muted lg:px-0">{stripped.length} stripped</p>}
        </div>
      </div>
    </SetterShell>
  );
}
