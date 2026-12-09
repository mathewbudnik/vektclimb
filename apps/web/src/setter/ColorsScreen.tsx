// /setter/$gym/colors: the gym's hold colours, like Plastic's Settings → Colours: name, colour, an optional second
// colour for two-tone holds, the grade range the colour usually covers, and the order they're listed in.
import { useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { familyOfName, type Clash, type ColorFamily, type SetterColor } from '@vekt/shared';
import { call, useRefreshSetter, useSetterGym } from './api';
import { retireAsk, retireMessage } from './colors';
import { GRADES, gradeLabel } from './grades';
import { pill } from '../design/pill';
import { Note, SetterShell, primary } from './SetterShell';
import { Swatch } from './Swatch';

const input = 'min-h-11 w-full rounded-lg border border-hair-strong bg-bg px-2 text-[16px] outline-none focus:border-fg';

type Draft = { name: string; hex: string; hex2: string | null; gradeStart: number | null; gradeEnd: number | null; sort: number; family: ColorFamily | null };
const draftOf = (c: SetterColor): Draft => ({ name: c.name, hex: c.hex, hex2: c.hex2, gradeStart: c.gradeStart, gradeEnd: c.gradeEnd, sort: c.sort, family: c.family });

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

const FAMILIES: ColorFamily[] = ['warm', 'cool', 'neutral'];

function FamilyControl({ value, onChange }: { value: ColorFamily; onChange: (f: ColorFamily) => void }) {
  return (
    <fieldset className="flex flex-col gap-1 text-[13px] font-semibold text-fg-muted">
      <legend className="mb-1">Family</legend>
      <div className="flex gap-1">
        {FAMILIES.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={value === f}
            className={`min-h-11 flex-1 rounded-lg border px-2 text-[15px] capitalize ${value === f ? 'border-fg bg-tile text-fg' : 'border-hair-strong text-fg-muted'}`}
            onClick={() => onChange(f)}
          >
            {f}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function ColorForm({ start, onSave, onCancel, label }: { start: Draft; onSave: (d: Omit<Draft, 'family'> & { family?: ColorFamily }) => Promise<void>; onCancel?: () => void; label: string }) {
  const [d, setD] = useState(start);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onSave({ ...d, family: d.family ?? undefined });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid grid-cols-[3rem_1fr] gap-x-3 gap-y-2 lg:grid-cols-[3rem_minmax(8rem,1fr)_14rem_6rem_6rem_6rem_5rem_auto] lg:items-end">
      <div className="row-span-4 flex flex-col gap-1 lg:row-span-1">
        <input aria-label="Colour" type="color" className="h-11 w-12 rounded-lg border border-hair-strong bg-bg" value={d.hex} onChange={(e) => setD({ ...d, hex: e.target.value })} />
        <label className="flex min-h-11 items-center gap-1.5 text-[13px] text-fg-muted">
          <input type="checkbox" className="size-5" checked={d.hex2 != null} onChange={(e) => setD({ ...d, hex2: e.target.checked ? '#000000' : null })} />
          2nd
        </label>
        {d.hex2 != null && (
          <input aria-label="Second colour" type="color" className="h-11 w-12 rounded-lg border border-hair-strong bg-bg" value={d.hex2} onChange={(e) => setD({ ...d, hex2: e.target.value })} />
        )}
      </div>
      <label className="flex flex-col gap-1 text-[13px] font-semibold text-fg-muted">
        Name
        <input className={input} maxLength={30} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      </label>
      <div className="col-start-2 lg:col-start-auto">
        <FamilyControl value={d.family ?? familyOfName(d.name)} onChange={(family) => setD({ ...d, family })} />
      </div>
      <div className="grid grid-cols-3 gap-2 lg:contents">
        <GradeSelect label="From" value={d.gradeStart} onChange={(n) => setD({ ...d, gradeStart: n })} />
        <GradeSelect label="To" value={d.gradeEnd} onChange={(n) => setD({ ...d, gradeEnd: n })} />
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-fg-muted">
          Order
          <input className={input} inputMode="numeric" value={d.sort} onChange={(e) => setD({ ...d, sort: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
        </label>
      </div>
      <div className="col-start-2 flex items-center gap-3 lg:col-start-auto">
        <button type="button" className={`${primary} min-h-11 px-4`} disabled={busy || !d.name.trim()} onClick={save}>
          {label}
        </button>
        {onCancel && (
          <button type="button" className="min-h-11 rounded-full px-3 text-[15px] font-semibold text-fg-muted" onClick={onCancel}>
            Cancel
          </button>
        )}
        {failed && <span className="text-[13px] text-ink-vermilion-text" role="alert">Didn’t save</span>}
      </div>
    </div>
  );
}

function ClashSection({ slug, colors, readOnly = false }: { slug: string; colors: SetterColor[]; readOnly?: boolean }) {
  const refresh = useRefreshSetter();
  const clashes = useQuery({ queryKey: ['setter', 'clashes', slug], queryFn: () => call<Clash[]>('GET', `/gyms/${slug}/clashes`), retry: false });
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [failed, setFailed] = useState(false);
  const nameOf = (id: string) => colors.find((c) => c.id === id)?.name ?? 'Retired colour';
  const write = async (method: 'POST' | 'DELETE', pair: { a: string; b: string }) => {
    setFailed(false);
    try {
      await call(method, `/gyms/${slug}/clashes`, pair);
      await refresh();
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  };
  const pick = (label: string, value: string, set: (v: string) => void) => (
    <label className="flex flex-col gap-1 text-[13px] font-semibold text-fg-muted">
      {label}
      <select className={input} value={value} onChange={(e) => set(e.target.value)}>
        <option value="">—</option>
        {colors.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
    </label>
  );
  return (
    <section className="border-t border-hair px-4 py-4 lg:px-8" aria-labelledby="clash-title">
      <h2 id="clash-title" className="mb-1 text-[17px] font-semibold">Hard to tell apart</h2>
      <p className="mb-3 text-[13px] text-fg-muted">Setting these two on one wall raises a warning.</p>
      <ul className="mb-3 divide-y divide-hair">
        {(clashes.data ?? []).map((p) => (
          <li key={`${p.a}:${p.b}`} className="flex items-center justify-between gap-3 py-2 text-[15px]">
            <span>{nameOf(p.a)} and {nameOf(p.b)}</span>
            {!readOnly && (
              <button type="button" className="min-h-11 rounded-full px-3 text-[15px] font-semibold text-fg-muted" aria-label={`Remove ${nameOf(p.a)} and ${nameOf(p.b)}`} onClick={() => write('DELETE', p)}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      {clashes.isError && <p className="mb-3 text-[15px] text-ink-vermilion-text" role="alert">The pairs didn’t load.</p>}
      {clashes.data?.length === 0 && <p className="mb-3 text-[15px] text-fg-muted">No pairs yet.</p>}
      {!readOnly && (
        <div className="grid grid-cols-2 gap-2 lg:max-w-xl lg:grid-cols-[1fr_1fr_auto] lg:items-end">
          {pick('First colour', a, setA)}
          {pick('Second colour', b, setB)}
          <button
            type="button"
            className={`${primary} col-span-2 min-h-11 px-4 lg:col-span-1`}
            disabled={!a || !b || a === b}
            onClick={async () => {
              if (await write('POST', { a, b })) {
                setA('');
                setB('');
              }
            }}
          >
            Add pair
          </button>
        </div>
      )}
      {failed && <p className="mt-2 text-[13px] text-ink-vermilion-text" role="alert">Didn’t save</p>}
    </section>
  );
}

/** The Retire button of a colour's row; asks in place before it calls the worker. */
function RetireColor({ slug, color }: { slug: string; color: SetterColor }) {
  const refresh = useRefreshSetter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const retire = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await call('DELETE', `/gyms/${slug}/colors/${color.id}`);
      await refresh();
    } catch (e) {
      setProblem(retireMessage(e, color.name));
      setAsking(false);
      setBusy(false);
    }
  };
  if (!asking)
    return (
      <div className="mt-3 flex flex-col gap-2">
        <div>
          <button type="button" className={pill} aria-label={`Retire ${color.name}`} onClick={() => { setProblem(null); setAsking(true); }}>
            Retire
          </button>
        </div>
        {problem && <p className="text-[15px] text-ink-vermilion-text" role="alert">{problem}</p>}
      </div>
    );
  return (
    <div className="mt-3 flex flex-col gap-2" role="group" aria-label={`Retire ${color.name}`}>
      <p className="text-[15px]">{retireAsk(color.name)}</p>
      <div className="flex gap-2">
        <button type="button" className={`${pill} text-ink-vermilion-text`} disabled={busy} onClick={() => void retire()}>
          Retire {color.name.toLowerCase()}
        </button>
        <button type="button" className={pill} disabled={busy} onClick={() => setAsking(false)}>
          Keep it
        </button>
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
  if (g.role !== 'admin') {
    return (
      <SetterShell gym={shell} title="Colours">
        <p className="px-4 py-3 text-[15px] text-fg-muted lg:px-8">Only a head setter can change these.</p>
        <ul className="divide-y divide-hair">
          {g.colors.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-[15px] lg:px-8">
              <Swatch color={c} />
              <span className="font-semibold">{c.name}</span>
              <span className="capitalize text-fg-muted">{c.family}</span>
              {c.gradeStart != null && <span className="text-fg-muted">{gradeLabel(c.gradeStart)}–{gradeLabel(c.gradeEnd)}</span>}
            </li>
          ))}
        </ul>
        {g.colors.length > 1 && <ClashSection slug={slug} colors={g.colors} readOnly />}
      </SetterShell>
    );
  }

  return (
    <SetterShell
      gym={shell}
      title="Colours"
      action={
        !adding && (
          <button type="button" className={`${primary} px-4`} onClick={() => setAdding(true)}>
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
            start={{ name: '', hex: '#376bfb', hex2: null, gradeStart: null, gradeEnd: null, sort: g.colors.length, family: null }}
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
            <RetireColor slug={slug} color={c} />
          </li>
        ))}
      </ul>
      {g.colors.length > 1 && <ClashSection slug={slug} colors={g.colors} />}
      {g.colors.length === 0 && !adding && <Note>No colours yet. Running the gym in VEKT copies Plastic’s colours over.</Note>}
    </SetterShell>
  );
}
