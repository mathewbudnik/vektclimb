// /setter/$gym/colors: the gym's hold colours, like Plastic's Settings → Colours: name, colour, an optional second
// colour for two-tone holds, the grade range the colour usually covers, and the order they're listed in.
import { useParams } from '@tanstack/react-router';
import { useState } from 'react';
import type { SetterColor } from '@vekt/shared';
import { call, useRefreshSetter, useSetterGym } from './api';
import { GRADES, gradeLabel } from './grades';
import { Note, SetterShell, primary } from './SetterShell';
import { Swatch } from './WallScreen';

const input = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-2 text-[16px] outline-none focus:border-fg';

type Draft = { name: string; hex: string; hex2: string | null; gradeStart: number | null; gradeEnd: number | null; sort: number };
const draftOf = (c: SetterColor): Draft => ({ name: c.name, hex: c.hex, hex2: c.hex2, gradeStart: c.gradeStart, gradeEnd: c.gradeEnd, sort: c.sort });

function GradeSelect({ label, value, onChange }: { label: string; value: number | null; onChange: (n: number | null) => void }) {
  return (
    <label className="flex flex-col gap-1 text-[13px] font-semibold text-fg-muted">
      {label}
      <select className={input} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
        <option value="">—</option>
        {GRADES.map((n) => (
          <option key={n} value={n}>{gradeLabel(n)}</option>
        ))}
      </select>
    </label>
  );
}

function ColorForm({ start, onSave, onCancel, label }: { start: Draft; onSave: (d: Draft) => Promise<void>; onCancel?: () => void; label: string }) {
  const [d, setD] = useState(start);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onSave(d);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid grid-cols-[3rem_1fr] gap-x-3 gap-y-2 lg:grid-cols-[3rem_minmax(8rem,1fr)_6rem_6rem_6rem_5rem_auto] lg:items-end">
      <div className="row-span-3 flex flex-col gap-1 lg:row-span-1">
        <input aria-label="Colour" type="color" className="h-11 w-12 rounded-lg border border-hair-strong bg-bg" value={d.hex} onChange={(e) => setD({ ...d, hex: e.target.value })} />
        <label className="flex items-center gap-1 text-[11px] text-fg-muted">
          <input type="checkbox" checked={d.hex2 != null} onChange={(e) => setD({ ...d, hex2: e.target.checked ? '#000000' : null })} />
          2nd
        </label>
        {d.hex2 != null && (
          <input aria-label="Second colour" type="color" className="h-8 w-12 rounded-lg border border-hair-strong bg-bg" value={d.hex2} onChange={(e) => setD({ ...d, hex2: e.target.value })} />
        )}
      </div>
      <label className="flex flex-col gap-1 text-[13px] font-semibold text-fg-muted">
        Name
        <input className={input} maxLength={30} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      </label>
      <div className="grid grid-cols-3 gap-2 lg:contents">
        <GradeSelect label="From" value={d.gradeStart} onChange={(n) => setD({ ...d, gradeStart: n })} />
        <GradeSelect label="To" value={d.gradeEnd} onChange={(n) => setD({ ...d, gradeEnd: n })} />
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-fg-muted">
          Order
          <input className={input} inputMode="numeric" value={d.sort} onChange={(e) => setD({ ...d, sort: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
        </label>
      </div>
      <div className="col-start-2 flex items-center gap-3 lg:col-start-auto">
        <button type="button" className={`${primary} min-h-10 px-4`} disabled={busy || !d.name.trim()} onClick={save}>
          {label}
        </button>
        {onCancel && (
          <button type="button" className="min-h-10 rounded-full px-3 text-[15px] font-semibold text-fg-muted" onClick={onCancel}>
            Cancel
          </button>
        )}
        {failed && <span className="text-[13px] text-ink-vermilion-text" role="alert">Didn’t save</span>}
      </div>
    </div>
  );
}

export function ColorsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const refresh = useRefreshSetter();
  const [adding, setAdding] = useState(false);

  if (gym.isPending) return <SetterShell title="Colours"><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title="Colours"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (g.role !== 'admin') return <SetterShell gym={shell} title="Colours"><Note>Only admins can change the colours.</Note></SetterShell>;

  return (
    <SetterShell
      gym={shell}
      title="Colours"
      action={
        !adding && (
          <button type="button" className={`${primary} min-h-9 px-4`} onClick={() => setAdding(true)}>
            Add
          </button>
        )
      }
    >
      {adding && (
        <div className="border-b border-hair bg-tile px-4 py-4 lg:px-8">
          <ColorForm
            label="Add colour"
            onCancel={() => setAdding(false)}
            start={{ name: '', hex: '#376bfb', hex2: null, gradeStart: null, gradeEnd: null, sort: g.colors.length }}
            onSave={async (d) => {
              await call('POST', `/gyms/${slug}/colors`, d);
              await refresh();
              setAdding(false);
            }}
          />
        </div>
      )}
      <ul className="divide-y divide-hair">
        {g.colors.map((c) => (
          <li key={`${c.id}:${c.name}:${c.hex}:${c.hex2}:${c.gradeStart}:${c.gradeEnd}:${c.sort}`} className="px-4 py-4 lg:px-8">
            <p className="mb-2 flex items-center gap-2 text-[15px] font-semibold">
              <Swatch color={c} />
              {c.name}
              {c.gradeStart != null && <span className="font-normal text-fg-muted">{gradeLabel(c.gradeStart)}–{gradeLabel(c.gradeEnd)}</span>}
            </p>
            <ColorForm
              label="Save"
              start={draftOf(c)}
              onSave={async (d) => {
                await call('PUT', `/gyms/${slug}/colors/${c.id}`, d);
                await refresh();
              }}
            />
          </li>
        ))}
      </ul>
      {g.colors.length === 0 && !adding && <Note>No colours yet. Running the gym in VEKT copies Plastic’s colours over.</Note>}
    </SetterShell>
  );
}
