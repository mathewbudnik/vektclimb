// /setter/$gym/wall/$wall: the wall drawing above its climb list, like Plastic's wall page. Switch between the
// current set, a pending one and past ones; tap a dot or a row to open the climb. Reset, fill in, publish a pending
// set, and strip or delete climbs (picked one by one, or every climb of some colours or tags).
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { SETTER_STATUS, STATUS_NAMES, type SetterClimb, type SetterColor, type SetterSet } from '@vekt/shared';
import { pill } from '../design/pill';
import { call, day, tagClimbs, wallLabel, useRefreshSetter, useSetterGym, useSetterWall } from './api';
import { EntrySheet } from './EntrySheet';
import { tagLabel } from './entry';
import { gradeLabel, nClimbs } from './grades';
import { Sheet } from './board/PoolSheet';
import { Note, SetterShell, primary } from './SetterShell';
import { StyleChips } from './StyleChips';
import { Swatch } from './Swatch';
import { openingAngle } from '../map/camera';
import { WallView3D } from './WallView3D';

type Sort = 'grade' | 'colour' | 'status';

const sorters: Record<Sort, (colors: Map<string, SetterColor>) => (a: SetterClimb, b: SetterClimb) => number> = {
  grade: () => (a, b) => (a.grade ?? 99) - (b.grade ?? 99),
  colour: (colors) => (a, b) => (colors.get(a.colorId ?? '')?.sort ?? 99) - (colors.get(b.colorId ?? '')?.sort ?? 99) || (a.grade ?? 99) - (b.grade ?? 99),
  status: () => (a, b) => a.status - b.status || (a.grade ?? 99) - (b.grade ?? 99),
};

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
  const refresh = useRefreshSetter();
  const gym = useSetterGym(slug);
  const wall = useSetterWall(wallId, set);
  const [sort, setSort] = useState<Sort>('grade');
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [bulk, setBulk] = useState<{ open: boolean; colorIds: string[]; tags: string[] }>({ open: false, colorIds: [], tags: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entry, setEntry] = useState<string | null>(null);
  const [tagging, setTagging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const back = { to: `/setter/${slug}`, label: 'Walls' };
  if (gym.isPending || wall.isPending) return <SetterShell title="Wall" back={back}><Note>Loading…</Note></SetterShell>;
  if (gym.isError || wall.isError || !gym.data || !wall.data) return <SetterShell title="Wall" back={back}><Note>This wall couldn’t be loaded.</Note></SetterShell>;

  const g = gym.data;
  const w = wall.data;
  const colors = new Map(g.colors.map((c) => [c.id, c]));
  const staff = new Map(g.staff.map((s) => [s.id, s.name]));
  // With nothing up, the wall opens on its pending set, if it has one.
  const kind: SetterSet['status'] = set && w.pending?.id === set ? 'pending' : set ? 'past' : !w.current && w.pending ? 'pending' : 'current';
  const shown = kind === 'pending' ? w.pending : w.current;
  const climbs = (shown?.climbs ?? []).filter((c) => !c.stripped).sort(sorters[sort](colors));
  const stripped = (shown?.climbs ?? []).filter((c) => c.stripped);
  const editable = g.runByVekt && kind !== 'past';
  // A slot not finished yet in a pending set opens the one-sheet entry; anything else opens the full editor.
  const quick = (c: SetterClimb) => editable && kind === 'pending' && c.status === SETTER_STATUS.NOT_SET;
  const open = (id: string) => {
    const c = climbs.find((x) => x.id === id);
    if (c && quick(c)) setEntry(id);
    else void navigate({ to: '/setter/$gym/climb/$climb', params: { gym: slug, climb: id } });
  };
  const pendingClimbs = (w.pending?.climbs ?? []).filter((c) => !c.stripped);
  const finished = pendingClimbs.filter((c) => c.status >= SETTER_STATUS.COMPLETE).length;
  const bulkCount = climbs.filter((c) => (c.colorId && bulk.colorIds.includes(c.colorId)) || c.tags.some((t) => bulk.tags.includes(t))).length;

  const act = async (run: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await run();
      await refresh();
      setSelecting(false);
      setPicked([]);
      setBulk({ open: false, colorIds: [], tags: [] });
    } catch {
      setError('That didn’t go through. Reload and try again.');
    } finally {
      setBusy(false);
    }
  };
  const tag = async (add: string[], remove: string[]) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await tagClimbs({ ids: picked, add, remove });
      await refresh();
      const skipped = res.skipped.length;
      setNotice(`${res.changed.length} tagged${skipped ? `, ${skipped} skipped${res.skipped.every((x) => x.reason === 'not_yours') ? ': they’re someone else’s.' : '.'}` : '.'}`);
      setTagging(false);
      setSelecting(false);
      setPicked([]);
    } catch {
      setError('That didn’t go through. Reload and try again.');
    } finally {
      setBusy(false);
    }
  };
  const strip = (ids: string[]) => {
    if (!window.confirm(`Strip ${ids.length} climb${ids.length === 1 ? '' : 's'}? They come off the climber map.`)) return;
    void act(() => call('POST', '/climbs/strip', { ids }));
  };
  const remove = (ids: string[]) => {
    if (!window.confirm(`Delete ${ids.length} climb${ids.length === 1 ? '' : 's'}? Deleted climbs leave the set and the climber map.`)) return;
    void act(async () => {
      for (const id of ids) await call('DELETE', `/climbs/${id}`);
    });
  };
  const stripBulk = () => {
    if (!shown || !window.confirm(`Strip ${nClimbs(bulkCount)}? They come off the climber map.`)) return;
    void act(async () => {
      if (bulk.colorIds.length) await call('POST', '/climbs/strip', { setId: shown.id, colorIds: bulk.colorIds });
      if (bulk.tags.length) await call('POST', '/climbs/strip', { setId: shown.id, tags: bulk.tags });
    });
  };
  const publish = (finishedOnly = false) => {
    if (!w.pending) return;
    const up = w.current?.climbs.filter((c) => !c.stripped).length ?? 0;
    const cut = pendingClimbs.length - finished;
    const ask = finishedOnly
      ? `Publish the ${nClimbs(finished)} finished? The other ${cut} are removed from the set.`
      : up
        ? `Publish ${w.pending.name}? The ${nClimbs(up)} up now come off the climber map.`
        : `Publish ${w.pending.name}?`;
    if (!window.confirm(finishedOnly && up ? `${ask} The ${nClimbs(up)} up now come off the climber map.` : ask)) return;
    void act(async () => {
      await call('POST', `/sets/${w.pending!.id}/publish`, finishedOnly ? { finishedOnly: true } : {});
      void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: wallId }, search: {} });
    });
  };
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const usedColors = [...new Set(climbs.map((c) => c.colorId).filter((x): x is string => !!x))];
  const usedTags = [...new Set(climbs.flatMap((c) => c.tags))].sort();
  const chip = 'min-h-9 rounded-full border border-hair-strong px-3 text-[14px] font-semibold capitalize aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg';

  return (
    <SetterShell gym={{ slug: g.slug, name: g.name, role: g.role }} title={wallLabel(slug, w.name)} back={back}>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:px-8 lg:py-6">
        <div>
          <WallView3D
            polyline={w.polyline}
            zone={w.zone}
            pads={w.pads}
            parts={w.parts}
            angle={openingAngle(slug)}
            climbs={climbs.map((c) => ({ id: c.id, pin: c.pin, hex: colors.get(c.colorId ?? '')?.hex ?? '#888888', hex2: colors.get(c.colorId ?? '')?.hex2 ?? null, label: gradeLabel(c.grade) }))}
            onSelect={selecting ? (id) => setPicked(toggle(picked, id)) : open}
          />
          {climbs.some((c) => !c.pin) && (
            <p className="px-4 pt-2 text-[13px] text-fg-muted lg:px-0">
              {nClimbs(climbs.filter((c) => !c.pin).length)} without a spot yet{kind === 'pending' ? '. Publishing spreads them along the wall until someone places them.' : '.'}
            </p>
          )}
        </div>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-0 lg:pt-0">
            <p className="text-[15px]">
              <span className="font-semibold">{shown?.name ?? 'No set up'}</span>
              {shown && <span className="text-fg-muted"> · {kind === 'pending' ? 'Pending' : kind === 'past' ? 'Past' : 'Up now'} · {day(shown.setDate)} · {nClimbs(climbs.length)}</span>}
            </p>
            <SetPicker wall={w} shown={set ?? (kind === 'pending' ? w.pending?.id : undefined)} onPick={(id) => void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: wallId }, search: id ? { set: id } : {} })} />
          </div>
          {shown?.notes && <p className="px-4 pb-3 text-[15px] text-fg-muted lg:px-0">{shown.notes}</p>}
          {!g.runByVekt && <Note>Read only: this gym’s climbs still come from Plastic.</Note>}

          {g.runByVekt && !selecting && (
            <div className="flex flex-wrap gap-2 px-4 pb-3 lg:px-0">
              {kind === 'pending' && (
                <>
                  <button type="button" className={primary} disabled={busy} onClick={() => publish()}>
                    {finished < pendingClimbs.length ? `Publish all ${pendingClimbs.length}` : 'Publish'}
                  </button>
                  {finished >= 1 && finished < pendingClimbs.length && (
                    <button type="button" className={pill} disabled={busy} onClick={() => publish(true)}>
                      Publish the {finished} finished
                    </button>
                  )}
                </>
              )}
              {!w.pending && kind !== 'past' && (
                <Link to="/setter/$gym/wall/$wall/reset" params={{ gym: slug, wall: wallId }} className={pill}>
                  Reset
                </Link>
              )}
              {w.pending && kind === 'current' && (
                <Link to="/setter/$gym/wall/$wall" params={{ gym: slug, wall: wallId }} search={{ set: w.pending.id }} className={pill}>
                  Pending: {w.pending.name}
                </Link>
              )}
              {editable && shown && (
                <>
                  <Link to="/setter/$gym/wall/$wall/reset" params={{ gym: slug, wall: wallId }} search={{ mode: 'fill' }} className={pill}>
                    Fill-in
                  </Link>
                  {climbs.length > 0 && (
                    <>
                      <button type="button" className={pill} onClick={() => setSelecting(true)}>
                        Select
                      </button>
                      <button type="button" className={pill} aria-expanded={bulk.open} onClick={() => setBulk({ ...bulk, open: !bulk.open })}>
                        Strip by colour or tag
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {bulk.open && !selecting && (
            <div className="flex flex-col gap-3 border-y border-hair bg-tile px-4 py-3 lg:px-4">
              <Chips label="Colours">
                {usedColors.map((id) => (
                  <button key={id} type="button" className={`${chip} inline-flex items-center gap-2`} aria-pressed={bulk.colorIds.includes(id)} onClick={() => setBulk({ ...bulk, colorIds: toggle(bulk.colorIds, id) })}>
                    <Swatch color={colors.get(id)} />
                    {colors.get(id)?.name}
                  </button>
                ))}
              </Chips>
              {usedTags.length > 0 && (
                <Chips label="Tags">
                  {usedTags.map((t) => (
                    <button key={t} type="button" className={chip} aria-pressed={bulk.tags.includes(t)} onClick={() => setBulk({ ...bulk, tags: toggle(bulk.tags, t) })}>
                      {t.split('-').slice(1).join(' ')}
                    </button>
                  ))}
                </Chips>
              )}
              <button type="button" className={`${primary} self-start`} disabled={busy || bulkCount === 0} onClick={stripBulk}>
                Strip {nClimbs(bulkCount)}
              </button>
            </div>
          )}

          {selecting && (
            <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-y border-hair bg-bg px-4 py-2 lg:px-0">
              <span className="mr-auto text-[15px] font-semibold">{picked.length} picked</span>
              <button type="button" className={pill} disabled={busy || picked.length === 0} onClick={() => setTagging(true)}>
                Tag
              </button>
              <button type="button" className={pill} disabled={busy || picked.length === 0} onClick={() => strip(picked)}>
                Strip
              </button>
              <button type="button" className={`${pill} text-ink-vermilion-text`} disabled={busy || picked.length === 0} onClick={() => remove(picked)}>
                Delete
              </button>
              <button type="button" className="min-h-11 px-3 text-[15px] font-semibold text-fg-muted" onClick={() => { setSelecting(false); setPicked([]); }}>
                Cancel
              </button>
            </div>
          )}
          {error && <p className="px-4 py-2 text-[15px] text-ink-vermilion-text lg:px-0" role="alert">{error}</p>}
          {notice && <p className="px-4 py-2 text-[15px] lg:px-0" role="status">{notice}</p>}

          {climbs.length > 0 && !selecting && (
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
            {climbs.map((c) => {
              const row = (
                <>
                  <Swatch color={colors.get(c.colorId ?? '')} />
                  <span className="text-[17px] font-semibold tabular-nums">{gradeLabel(c.grade)}</span>
                  <span className="truncate text-[15px] text-fg-muted">
                    {[c.name, c.setterIds.map((id) => staff.get(id)).filter(Boolean).join(', '), c.tags.map(tagLabel).join(', ')].filter(Boolean).join(' · ') || colors.get(c.colorId ?? '')?.name || ''}
                  </span>
                  <span className="text-[13px] text-fg-muted">{STATUS_NAMES[c.status]}</span>
                </>
              );
              const grid = 'grid min-h-14 w-full grid-cols-[auto_3rem_1fr_auto] items-center gap-3 px-4 text-left lg:px-0';
              return (
                <li key={c.id}>
                  {selecting ? (
                    <label className={`${grid} grid-cols-[auto_auto_3rem_1fr_auto]`}>
                      <input type="checkbox" className="size-5" checked={picked.includes(c.id)} onChange={() => setPicked(toggle(picked, c.id))} />
                      {row}
                    </label>
                  ) : quick(c) ? (
                    <button type="button" className={grid} onClick={() => setEntry(c.id)}>
                      {row}
                    </button>
                  ) : (
                    <Link to="/setter/$gym/climb/$climb" params={{ gym: slug, climb: c.id }} className={grid} disabled={!g.runByVekt}>
                      {row}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
          {shown && climbs.length === 0 && <Note>No climbs on this set.</Note>}
          {!shown && <Note>Nothing is up on this wall. Plan a reset to set it.</Note>}
          {stripped.length > 0 && <p className="px-4 py-3 text-[13px] text-fg-muted lg:px-0">{stripped.length} stripped</p>}
        </div>
      </div>
      {entry && <EntrySheet slug={slug} climbId={entry} onClose={() => setEntry(null)} />}
      {tagging && <TagSheet count={picked.length} busy={busy} onApply={(add, remove) => void tag(add, remove)} onClose={() => setTagging(false)} />}
    </SetterShell>
  );
}

/** Add or remove style tags on the picked climbs. */
function TagSheet({ count, busy, onApply, onClose }: { count: number; busy: boolean; onApply: (add: string[], remove: string[]) => void; onClose: () => void }) {
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [tags, setTags] = useState<string[]>([]);
  return (
    <Sheet label="Tag climbs" onClose={onClose}>
      <h2 className="text-[17px] font-semibold">Tag {nClimbs(count)}</h2>
      <div className="flex gap-2" role="group" aria-label="Add or remove">
        {(['add', 'remove'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className="min-h-11 flex-1 rounded-full border border-hair-strong px-4 text-[15px] font-semibold capitalize aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg">
            {m}
          </button>
        ))}
      </div>
      <StyleChips value={tags} onChange={setTags} />
      <button type="button" className={primary} disabled={busy || tags.length === 0} onClick={() => onApply(mode === 'add' ? tags : [], mode === 'remove' ? tags : [])}>
        {mode === 'add' ? 'Add' : 'Remove'} {tags.length} {tags.length === 1 ? 'tag' : 'tags'}
      </button>
      <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}

function Chips({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-1 text-[13px] font-semibold text-fg-muted">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}
