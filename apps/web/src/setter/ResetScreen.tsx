// /setter/$gym/wall/$wall/reset: Plastic's wall reset. A full reset plans a new set from a colour × grade count grid,
// kept pending or put up straight away; a fill-in adds climbs from the same grid to the pending or current set.
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import type { Distribution, SetterSet } from '@vekt/shared';
import { pill } from '../design/pill';
import { SetterError, call, day, useRefreshSetter, useSetterGym, useSetterWall } from './api';
import { gradeLabel, nClimbs } from './grades';
import { Note, SetterShell, primary } from './SetterShell';
import { Swatch } from './WallScreen';

/** The grid's columns: V0–V10, then no grade. */
const COLS = [...Array.from({ length: 11 }, (_, g) => String(g)), 'none'] as const;
type Counts = Record<string, Record<string, number>>;

const input = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-3 text-[16px] outline-none focus:border-fg';
// The setter's own calendar day (toISOString would give tomorrow's date on a Houston evening).
const today = () => new Date().toLocaleDateString('en-CA');

/** Counts per colour and grade in a set, for "Use current set counts". */
function countsOf(set: SetterSet | null): Counts {
  const out: Counts = {};
  for (const c of set?.climbs ?? []) {
    if (c.stripped || !c.colorId) continue;
    const key = c.grade == null ? 'none' : String(Math.min(c.grade, 10));
    out[c.colorId] = { ...out[c.colorId], [key]: (out[c.colorId]?.[key] ?? 0) + 1 };
  }
  return out;
}

const total = (row: Record<string, number> | undefined) => Object.values(row ?? {}).reduce((a, b) => a + b, 0);

export function ResetScreen() {
  const { gym: slug, wall: wallId } = useParams({ strict: false }) as { gym: string; wall: string };
  const { mode } = useSearch({ strict: false }) as { mode?: 'fill' };
  const navigate = useNavigate();
  const refresh = useRefreshSetter();
  const gym = useSetterGym(slug);
  const wall = useSetterWall(wallId);
  const fill = mode === 'fill';
  const [name, setName] = useState<string | null>(null);
  const [date, setDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [counts, setCounts] = useState<Counts>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = { to: `/setter/${slug}/wall/${wallId}`, label: 'Back to the wall' };
  const title = fill ? 'Fill-in' : 'Reset';
  if (gym.isPending || wall.isPending) return <SetterShell title={title} back={back}><Note>Loading…</Note></SetterShell>;
  if (!gym.data || !wall.data) return <SetterShell title={title} back={back}><Note>This wall couldn’t be loaded.</Note></SetterShell>;
  const g = gym.data;
  const w = wall.data;
  const target = w.pending ?? w.current;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!g.runByVekt) return <SetterShell gym={shell} title={title} back={back}><Note>This gym’s climbs still come from Plastic. An admin can move it to VEKT on the Walls page.</Note></SetterShell>;
  if (!fill && w.pending) return <SetterShell gym={shell} title={title} back={back}><Note>{w.name} already has a pending set ({w.pending.name}). Publish or fill in that one first.</Note></SetterShell>;
  if (fill && !target) return <SetterShell gym={shell} title={title} back={back}><Note>{w.name} has no set to fill in. Plan a reset instead.</Note></SetterShell>;

  const set = (colorId: string, col: string, n: number) =>
    setCounts({ ...counts, [colorId]: { ...counts[colorId], [col]: Math.max(0, Math.min(40, n)) } });
  const grand = Object.values(counts).reduce((a, r) => a + total(r), 0);
  const distribution: Distribution = Object.entries(counts)
    .map(([colorId, row]) => ({ colorId, counts: Object.fromEntries(Object.entries(row).filter(([, n]) => n > 0)) }))
    .filter((d) => Object.keys(d.counts).length > 0);

  const submit = async (setNow: boolean) => {
    if (setNow && w.current && !window.confirm(`Set ${w.name} now? The ${nClimbs(w.current.climbs.filter((c) => !c.stripped).length)} up now come off the climber map.`)) return;
    setBusy(true);
    setError(null);
    try {
      let shown: string | undefined;
      if (fill) await call('POST', `/sets/${target!.id}/fill`, { distribution });
      else {
        const made = await call<SetterSet>('POST', `/walls/${wallId}/sets`, {
          name: (name ?? w.name).trim() || w.name,
          setDate: Date.parse(`${date}T12:00:00Z`),
          notes: notes.trim() || null,
          distribution,
          setNow,
        });
        if (made.status === 'pending') shown = made.id;
      }
      await refresh();
      void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: wallId }, search: shown ? { set: shown } : {} });
    } catch (e) {
      setError(e instanceof SetterError && e.code === 'pending_exists' ? 'Someone already planned a pending set on this wall.' : 'That didn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SetterShell gym={shell} title={`${title}: ${w.name}`} back={back}>
      <div className="flex flex-col gap-5 px-4 py-5 lg:max-w-[980px] lg:px-8">
        {fill ? (
          <p className="text-[15px]">
            Adds climbs to {target === w.pending ? 'the pending set' : 'the set that’s up now'}: <span className="font-semibold">{target!.name}</span>, {day(target!.setDate)}.
            {target === w.current && ' They go on the climber map straight away.'}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <label className="flex flex-col gap-1 text-[15px] font-semibold">
              Set name
              <input className={input} maxLength={60} value={name ?? w.name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-[15px] font-semibold">
              Set date
              <input className={input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-[15px] font-semibold sm:col-span-2">
              Notes
              <textarea className={`${input} min-h-20 py-2`} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] font-semibold">Climbs by colour and grade</p>
          {!fill && w.current && (
            <button type="button" className={pill} onClick={() => setCounts(countsOf(w.current))}>
              Use current set counts
            </button>
          )}
        </div>

        <ul className="flex flex-col divide-y divide-hair border-y border-hair">
          {g.colors.map((k) => (
            <li key={k.id} className="py-3">
              <p className="mb-2 flex items-center gap-2 text-[15px] font-semibold">
                <Swatch color={k} />
                {k.name}
                <span className="ml-auto text-[13px] font-normal text-fg-muted tabular-nums">{nClimbs(total(counts[k.id]))}</span>
              </p>
              <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                {COLS.map((col) => (
                  <label key={col} className="flex flex-col items-center gap-0.5 text-[12px] text-fg-muted">
                    {col === 'none' ? 'V?' : gradeLabel(Number(col))}
                    <input
                      aria-label={`${k.name} ${col === 'none' ? 'no grade' : gradeLabel(Number(col))}`}
                      className="h-10 w-full rounded-lg border border-hair-strong bg-bg text-center text-[16px] tabular-nums text-fg outline-none focus:border-fg"
                      inputMode="numeric"
                      value={counts[k.id]?.[col] || ''}
                      placeholder="0"
                      onChange={(e) => set(k.id, col, Number(e.target.value.replace(/\D/g, '')) || 0)}
                    />
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center gap-3">
          <p className="w-full text-[15px]">
            <span className="font-semibold tabular-nums">{nClimbs(grand)}</span>
            {fill && target && <span className="text-fg-muted"> · {target.climbs.filter((c) => !c.stripped).length + grand} on the set after this</span>}
          </p>
          {error && <p className="w-full text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
          {fill ? (
            <button type="button" className={primary} disabled={busy || grand === 0} onClick={() => submit(false)}>
              Add {nClimbs(grand)}
            </button>
          ) : (
            <>
              <button type="button" className={pill} disabled={busy || grand === 0} onClick={() => submit(false)}>
                Create pending set
              </button>
              <button type="button" className={primary} disabled={busy || grand === 0} onClick={() => submit(true)}>
                Set wall now
              </button>
            </>
          )}
        </div>
      </div>
    </SetterShell>
  );
}
