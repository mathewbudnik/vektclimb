// /setter/$gym/colors: the gym's hold colours, like Plastic's Settings → Colours: name, colour, an optional second
// colour for two-tone holds, the grade range the colour usually covers, and the order they're listed in.
import { useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { familyOfName, type Clash, type ColorFamily, type SetterColor } from '@vekt/shared';
import { call, useRefreshSetter, useSetterGym } from './api';
import { retireAsk, retireMessage } from './colors';
import { GRADES, gradeLabel } from './grades';
import { RemixIcon } from '../design/remixIcons';
import { Btn, Field, Rows, Segmented, caption, input, rowLight, sectionTitle, select, switchInput } from './fields';
import { Note, SetterShell } from './SetterShell';
import { Sheet } from './Sheet';
import { Swatch } from './Swatch';

type Draft = { name: string; hex: string; hex2: string | null; gradeStart: number | null; gradeEnd: number | null; sort: number; family: ColorFamily | null };
const draftOf = (c: SetterColor): Draft => ({ name: c.name, hex: c.hex, hex2: c.hex2, gradeStart: c.gradeStart, gradeEnd: c.gradeEnd, sort: c.sort, family: c.family });
/** A native colour well dressed as the kit's inset field. */
const well = 'h-11 w-14 shrink-0 cursor-pointer rounded-[12px] bg-white/[0.06] p-1 ring-1 ring-white/[0.1] ring-inset';

function GradeSelect({ label, value, onChange }: { label: string; value: number | null; onChange: (n: number | null) => void }) {
  return (
    <Field label={label}>
      <select className={select} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
        <option value="">—</option>
        {GRADES.map((n) => (
          <option key={n} value={n}>{gradeLabel(n)}</option>
        ))}
      </select>
    </Field>
  );
}

const FAMILIES: ColorFamily[] = ['warm', 'cool', 'neutral'];
const FAMILY_NAMES: Record<ColorFamily, string> = { warm: 'Warm', cool: 'Cool', neutral: 'Neutral' };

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
    <div className="flex flex-col gap-4">
      <div className="flex items-end gap-3">
        <input aria-label="Colour" type="color" className={well} value={d.hex} onChange={(e) => setD({ ...d, hex: e.target.value })} />
        <div className="min-w-0 flex-1">
          <Field label="Name">
            <input className={input} maxLength={30} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
          </Field>
        </div>
      </div>
      <div className="flex min-h-[50px] items-center gap-3 rounded-[14px] bg-white/[0.06] px-4">
        <label className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 text-[16px]">
          Two colours
          <input type="checkbox" className={switchInput} checked={d.hex2 != null} onChange={(e) => setD({ ...d, hex2: e.target.checked ? '#000000' : null })} />
        </label>
        {d.hex2 != null && <input aria-label="Second colour" type="color" className={well} value={d.hex2} onChange={(e) => setD({ ...d, hex2: e.target.value })} />}
      </div>
      <fieldset className="flex min-w-0 flex-col">
        <legend className={`pb-1.5 ${caption}`}>Family</legend>
        <Segmented label="Family" value={d.family ?? familyOfName(d.name)} options={FAMILIES.map((f) => ({ value: f, label: FAMILY_NAMES[f] }))} onChange={(family) => setD({ ...d, family })} />
      </fieldset>
      <div className="grid grid-cols-3 gap-2">
        <GradeSelect label="From" value={d.gradeStart} onChange={(n) => setD({ ...d, gradeStart: n })} />
        <GradeSelect label="To" value={d.gradeEnd} onChange={(n) => setD({ ...d, gradeEnd: n })} />
        <Field label="Order">
          <input className={input} inputMode="numeric" value={d.sort} onChange={(e) => setD({ ...d, sort: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
        </Field>
      </div>
      {failed && <p className="text-[13px] text-ink-vermilion-text" role="alert">Didn’t save</p>}
      <div className="flex gap-2">
        {onCancel && <Btn onClick={onCancel}>Cancel</Btn>}
        <Btn kind="fill" className="flex-1" disabled={busy || !d.name.trim()} onClick={save}>
          {label}
        </Btn>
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
    <Field label={label}>
      <select className={select} value={value} onChange={(e) => set(e.target.value)}>
        <option value="">—</option>
        {colors.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
    </Field>
  );
  const pairs = clashes.data ?? [];
  return (
    <section className="flex flex-col gap-3 px-4 pt-8 pb-4 lg:px-8" aria-labelledby="clash-title">
      <div>
        <h2 id="clash-title" className={sectionTitle}>Hard to tell apart</h2>
        <p className="mt-1 text-[13px] text-fg-muted">Setting these two on one wall raises a warning.</p>
      </div>
      {pairs.length > 0 && (
        <Rows>
          {pairs.map((p) => (
            <div key={`${p.a}:${p.b}`} className="flex min-h-[50px] items-center justify-between gap-3 px-4 text-[16px]">
              <span className="min-w-0 truncate">{nameOf(p.a)} and {nameOf(p.b)}</span>
              {!readOnly && (
                <button type="button" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-fg-muted active:bg-white/10" aria-label={`Remove ${nameOf(p.a)} and ${nameOf(p.b)}`} onClick={() => write('DELETE', p)}>
                  <RemixIcon name="close" className="size-5" />
                </button>
              )}
            </div>
          ))}
        </Rows>
      )}
      {clashes.isError && <p className="text-[15px] text-ink-vermilion-text" role="alert">The pairs didn’t load.</p>}
      {clashes.data?.length === 0 && <p className="text-[15px] text-fg-muted">No pairs yet.</p>}
      {!readOnly && (
        <div className="grid grid-cols-2 gap-2 lg:max-w-xl lg:grid-cols-[1fr_1fr_auto] lg:items-end">
          {pick('First colour', a, setA)}
          {pick('Second colour', b, setB)}
          <Btn
            className="col-span-2 lg:col-span-1"
            disabled={!a || !b || a === b}
            onClick={async () => {
              if (await write('POST', { a, b })) {
                setA('');
                setB('');
              }
            }}
          >
            <RemixIcon name="add" className="size-5" />
            Add pair
          </Btn>
        </div>
      )}
      {failed && <p className="text-[13px] text-ink-vermilion-text" role="alert">Didn’t save</p>}
    </section>
  );
}

/** The Retire button of a colour's sheet; asks in place before it calls the worker. */
function RetireColor({ slug, color, onDone }: { slug: string; color: SetterColor; onDone: () => void }) {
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
      onDone();
    } catch (e) {
      setProblem(retireMessage(e, color.name));
      setAsking(false);
      setBusy(false);
    }
  };
  if (!asking)
    return (
      <div className="flex flex-col gap-2">
        <div>
          <Btn kind="danger" aria-label={`Retire ${color.name}`} onClick={() => { setProblem(null); setAsking(true); }}>
            Retire
          </Btn>
        </div>
        {problem && <p className="text-[15px] text-ink-vermilion-text" role="alert">{problem}</p>}
      </div>
    );
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={`Retire ${color.name}`}>
      <p className="text-[15px]">{retireAsk(color.name)}</p>
      <div className="flex gap-2">
        <Btn kind="danger" disabled={busy} onClick={() => void retire()}>
          Retire {color.name.toLowerCase()}
        </Btn>
        <Btn disabled={busy} onClick={() => setAsking(false)}>
          Keep it
        </Btn>
      </div>
    </div>
  );
}

/** A colour's row: its swatch, name, family and grade range. */
function ColorFace({ c }: { c: SetterColor }) {
  return (
    <>
      <Swatch color={c} />
      <span className="min-w-0 flex-1 truncate text-[16px]">{c.name}</span>
      <span className="shrink-0 text-[13px] text-fg-muted">
        {FAMILY_NAMES[c.family]}
        {c.gradeStart != null && ` · ${gradeLabel(c.gradeStart)}–${gradeLabel(c.gradeEnd)}`}
      </span>
    </>
  );
}

export function ColorsScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const refresh = useRefreshSetter();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null); // the colour open in a sheet

  if (gym.isPending) return <SetterShell title="Colours"><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title="Colours"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  const open = editing ? g.colors.find((c) => c.id === editing) : undefined;
  if (g.role !== 'admin') {
    return (
      <SetterShell gym={shell} title="Colours">
        <p className="px-4 py-3 text-[15px] text-fg-muted lg:px-8">Only a head setter can change these.</p>
        <div className="mx-4 lg:mx-8"><Rows>
          {g.colors.map((c) => (
            <div key={c.id} className="flex min-h-[50px] items-center gap-3 px-4">
              <ColorFace c={c} />
            </div>
          ))}
        </Rows></div>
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
          <Btn kind="fill" className="px-4" onClick={() => setAdding(true)}>
            <RemixIcon name="add" className="size-5" />
            Add
          </Btn>
        )
      }
    >
      {adding && (
        <Sheet label="New colour" onClose={() => setAdding(false)}>
          <h2 className="type-title">New colour</h2>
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
        </Sheet>
      )}
      <div className="mx-4 mt-3 lg:mx-8"><Rows>
        {g.colors.map((c) => (
          <div key={c.id}>
            <button type="button" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c.id)} {...rowLight} className="vekt-glass-row flex min-h-[50px] w-full cursor-pointer items-center gap-3 px-4 text-left">
              <ColorFace c={c} />
              <RemixIcon name="arrowRightS" className="size-5 shrink-0 text-[#6F6E76]" />
            </button>
          </div>
        ))}
      </Rows></div>
      {open && (
        <Sheet label={`Edit ${open.name}`} onClose={() => setEditing(null)}>
          <h2 className="flex items-center gap-3 type-title">
            <Swatch color={open} />
            {open.name}
          </h2>
          <ColorForm
            key={`${open.id}:${open.name}:${open.hex}:${open.hex2}:${open.gradeStart}:${open.gradeEnd}:${open.sort}`}
            label="Save"
            onCancel={() => setEditing(null)}
            start={draftOf(open)}
            onSave={async (d) => {
              await call('PUT', `/gyms/${slug}/colors/${open.id}`, d);
              await refresh();
              setEditing(null);
            }}
          />
          <RetireColor slug={slug} color={open} onDone={() => setEditing(null)} />
        </Sheet>
      )}
      {g.colors.length > 1 && <ClashSection slug={slug} colors={g.colors} />}
      {g.colors.length === 0 && !adding && <Note>No colours yet. Running the gym in VEKT copies Plastic’s colours over.</Note>}
    </SetterShell>
  );
}
