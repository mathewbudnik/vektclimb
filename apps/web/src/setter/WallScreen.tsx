// /setter/$gym/wall/$wall: the wall drawing above its climb list, like Plastic's wall page. Switch between the
// current set, a pending one and past ones; tap a dot or a row to open the climb. Reset, fill in, publish a pending
// set, and strip or delete climbs (picked one by one, or every climb of some colours or tags).
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { SETTER_STATUS, STATUS_NAMES, type SetterClimb, type SetterColor, type SetterSet } from '@vekt/shared';
import { pill } from '../design/pill';
import { SetterError, call, day, myStaffId, tagClimbs, wallLabel, useRefreshSetter, useSetterGym, useSetterMe, useSetterWall } from './api';
import { EntrySheet } from './EntrySheet';
import { statusEdit, tagNotice } from './entry';
import { notReadyLine, publishWall } from './apiPublish';
import { sendOrQueue } from './live/offlineQueue';
import { dayOfMs } from './calendar';
import { tagLabel } from './tags';
import { holdersLine, listed, notYoursLine, othersRemoved, setTitle, readHideFinished, setEditBody, setEditMessage, statusChoices, statusMessage, writeHideFinished } from './wallList';
import { Sheet } from './Sheet';
import { Field, input, toDay } from './fields';
import { gradeLabel, nClimbs } from './grades';
import { useWallKind } from './apiRopes';
import { Note, SetterShell, primary } from './SetterShell';
import { TagSheet } from './TagSheet';
import { ColorBar, Swatch } from './Swatch';
import { openingAngle } from '../map/camera';
import { WallView3D } from './WallView3D';
import { WallHeaderActions } from './admin/WallHeaderActions';
import { WallSelectionActions } from './admin/WallSelectionActions';
import { WallRopeControls } from './ropes/WallRopeControls';
import { SetPhotos } from './media/SetPhotos';
import { RowThumb } from './media/RowThumb';
import { AgeChip } from './age/AgeChip';

type Sort = 'grade' | 'colour' | 'status';

const sorters: Record<Sort, (colors: Map<string, SetterColor>) => (a: SetterClimb, b: SetterClimb) => number> = {
  grade: () => (a, b) => (a.grade ?? 99) - (b.grade ?? 99),
  colour: (colors) => (a, b) => (colors.get(a.colorId ?? '')?.sort ?? 99) - (colors.get(b.colorId ?? '')?.sort ?? 99) || (a.grade ?? 99) - (b.grade ?? 99),
  status: () => (a, b) => a.status - b.status || (a.grade ?? 99) - (b.grade ?? 99),
};

function SetPicker({ wall, shown, onPick }: { wall: { current: SetterSet | null; pending: SetterSet | null; past: { id: string; name: string; setDate: number }[] }; shown: string | undefined; onPick: (id: string | undefined) => void }) {
  const options = [
    ...(wall.current ? [{ id: '', label: `Current · ${day(wall.current.setDate)}` }] : []),
    ...(wall.pending ? [{ id: wall.pending.id, label: `Planned · ${day(wall.pending.setDate)}` }] : []),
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
  const me = useSetterMe();
  const [sort, setSort] = useState<Sort>('grade');
  const [selecting, setSelecting] = useState(false);
  const [picked, setPickedRaw] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const setPicked = (ids: string[]) => {
    setNotice(null);
    setPickedRaw(ids);
  };
  const [bulk, setBulk] = useState<{ open: boolean; colorIds: string[]; tags: string[] }>({ open: false, colorIds: [], tags: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entry, setEntry] = useState<string | null>(null);
  const [tagging, setTagging] = useState(false);
  const [editingSet, setEditingSet] = useState(false);
  const [statusFor, setStatusFor] = useState<string | null>(null);
  const [hideFinished, setHideFinishedRaw] = useState(readHideFinished);
  const setHideFinished = (on: boolean) => {
    writeHideFinished(on);
    setHideFinishedRaw(on);
  };
  // The wall is re-read every 10 seconds, except while something is open or being picked: the list mustn't move under a tap.
  const wallKind = useWallKind(slug, wallId);
  const wall = useSetterWall(wallId, set, { poll: entry === null && !tagging && !selecting && !bulk.open && !editingSet && statusFor === null });

  const back = { to: `/setter/${slug}`, label: 'Map' };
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
  // Finished climbs can be hidden from the list of a planned set; the drawing and the bulk tools still see every climb.
  const hideOn = hideFinished && kind === 'pending';
  const rows = listed(climbs, hideOn);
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

  const act = async (run: () => Promise<unknown>, failure: (e: unknown) => string | null = notYoursLine) => {
    setBusy(true);
    setError(null);
    try {
      await run();
      await refresh();
      setSelecting(false);
      setPicked([]);
      setBulk({ open: false, colorIds: [], tags: [] });
    } catch (e) {
      setError(failure(e) ?? 'That didn’t go through. Reload and try again.');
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
      setNotice(tagNotice(res));
      setTagging(false);
      setSelecting(false);
      setPickedRaw([]);
      await refresh().catch(() => undefined); // the tags are saved; a failed re-read is not "didn't go through"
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
      ? `Publish the ${finished} finished ${finished === 1 ? 'climb' : 'climbs'}? ${othersRemoved(cut)}`
      : up
        ? `Publish ${w.pending.name}? The ${nClimbs(up)} up now come off the climber map.`
        : `Publish ${w.pending.name}?`;
    if (!window.confirm(finishedOnly && up ? `${ask} The ${nClimbs(up)} up now come off the climber map.` : ask)) return;
    void act(
      async () => {
        await publishWall(w.pending!.id, finishedOnly);
        void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: wallId }, search: {} });
      },
      (e) => {
        if (!(e instanceof SetterError)) return notReadyLine(e);
        if (e.code === 'nothing_finished') return 'Nothing is finished yet.';
        if (e.code === 'not_yours') return holdersLine(e.holders);
        return null;
      },
    );
  };
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const usedColors = [...new Set(climbs.map((c) => c.colorId).filter((x): x is string => !!x))];
  const usedTags = [...new Set(climbs.flatMap((c) => c.tags))].sort();
  const chip = 'min-h-9 rounded-full border border-hair-strong px-3 text-[14px] font-semibold capitalize aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg';

  const named = !shown || wallLabel(slug, setTitle(shown.name)) !== wallLabel(slug, w.name);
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
            climbs={climbs.map((c) => ({ id: c.id, pin: c.pin, hex: colors.get(c.colorId ?? '')?.hex ?? '#888888', hex2: colors.get(c.colorId ?? '')?.hex2 ?? null, label: gradeLabel(c.grade, wallKind) }))}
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
              {/* A set named after its wall (Plastic's "Zone 11") would repeat the title, so only other names show. */}
              {named && <span className="font-semibold">{shown ? setTitle(shown.name) : 'No set up'}</span>}
              {shown && (
                <span className="text-fg-muted">
                  {named && ' · '}
                  {kind === 'pending' ? (
                    <>
                      Planned for{' '}
                      <Link to="/setter/$gym/day/$date" params={{ gym: slug, date: dayOfMs(shown.setDate) }} className="font-semibold text-fg underline underline-offset-2">
                        {new Date(shown.setDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      </Link>
                    </>
                  ) : (
                    <>{kind === 'past' ? 'Past' : 'Up now'} · {day(shown.setDate)}</>
                  )}
                  {' · '}{nClimbs(climbs.length)}
                </span>
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {g.runByVekt && shown && (
                <button type="button" className={pill} onClick={() => setEditingSet(true)}>
                  Edit
                </button>
              )}
              <SetPicker wall={w} shown={set ?? (kind === 'pending' ? w.pending?.id : undefined)} onPick={(id) => void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: wallId }, search: id ? { set: id } : {} })} />
              <WallHeaderActions slug={slug} role={g.role} wall={w} set={shown} refresh={() => void refresh()} part="add" />
              {kind === 'current' && <AgeChip ageDays={w.ageDays} rotationWeeks={w.rotationWeeks} limitWeeks={w.limitWeeks} where="wall" />}
            </div>
          </div>
          {shown?.notes && <p className="px-4 pb-3 text-[15px] text-fg-muted lg:px-0">{shown.notes}</p>}
          <WallRopeControls slug={slug} role={g.role} wall={w} set={shown} refresh={() => void refresh()} />
          <SetPhotos slug={slug} wall={w} set={shown} role={g.role} />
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
                  Planned: {w.pending.name}
                </Link>
              )}
              {editable && shown && (
                <>
                  <Link to="/setter/$gym/wall/$wall/reset" params={{ gym: slug, wall: wallId }} search={{ mode: 'fill' }} className={pill}>
                    Fill-in
                  </Link>
                  {climbs.length > 0 && (
                    <>
                      <button type="button" className={pill} onClick={() => { setNotice(null); setSelecting(true); }}>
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
                    {colors.get(id)?.name.toLowerCase()}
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
              {picked.length > 0 && <WallSelectionActions slug={slug} role={g.role} wall={w} set={shown} selectedIds={picked} clearSelection={() => setPicked([])} refresh={() => void refresh()} />}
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
                <button key={s} type="button" aria-pressed={sort === s} onClick={() => setSort(s)} className="min-h-11 rounded-full px-3 font-semibold capitalize text-fg-muted aria-pressed:bg-tile aria-pressed:text-fg">
                  {s}
                </button>
              ))}
            </div>
          )}
          {kind === 'pending' && !selecting && pendingClimbs.some((c) => c.status >= SETTER_STATUS.COMPLETE) && (
            <label className="flex min-h-11 items-center gap-3 border-b border-hair px-4 text-[15px] font-semibold lg:px-0">
              <input type="checkbox" className="size-5 accent-fg" checked={hideFinished} onChange={(e) => setHideFinished(e.target.checked)} />
              Hide finished
              {hideOn && rows.length < climbs.length && <span className="font-normal text-fg-muted">{climbs.length - rows.length} hidden</span>}
            </label>
          )}
          <ul className="divide-y divide-hair">
            {rows.map((c) => {
              const row = (
                <>
                  <RowThumb slug={slug} climb={c} />
                  <ColorBar color={colors.get(c.colorId ?? '')} />
                  <span className="text-[17px] font-semibold tabular-nums">{gradeLabel(c.grade, wallKind)}</span>
                  <span className="truncate text-[15px] text-fg-muted">
                    {[colors.get(c.colorId ?? '')?.name.toLowerCase() ?? 'no colour', c.name, c.setterIds.map((id) => staff.get(id)).filter(Boolean).join(', '), c.tags.map(tagLabel).join(', ')].filter(Boolean).join(' · ')}
                  </span>
                </>
              );
              const grid = 'grid min-h-14 min-w-0 flex-1 grid-cols-[auto_3rem_1fr] items-center gap-3 pl-4 text-left lg:pl-0';
              const state = STATUS_NAMES[c.status] ?? `Status ${c.status}`;
              return (
                <li key={c.id} className="flex items-center">
                  {selecting ? (
                    <label className={`${grid} grid-cols-[auto_auto_3rem_1fr]`}>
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
                  {editable && !selecting ? (
                    <button type="button" className="min-h-14 shrink-0 px-4 text-right text-[13px] font-semibold text-fg-muted underline decoration-hair-strong underline-offset-4 lg:pr-0" aria-label={`${gradeLabel(c.grade, wallKind)} ${colors.get(c.colorId ?? '')?.name.toLowerCase() ?? 'no colour'}: ${state}. Change status`} onClick={() => setStatusFor(c.id)}>
                      {state}
                    </button>
                  ) : (
                    <span className="shrink-0 px-4 text-[13px] text-fg-muted lg:pr-0">{state}</span>
                  )}
                </li>
              );
            })}
          </ul>
          {shown && climbs.length === 0 && <Note>No climbs on this set.</Note>}
          {shown && climbs.length > 0 && rows.length === 0 && <Note>Every climb on this set is finished. Turn off Hide finished to see them.</Note>}
          {!shown && <Note>Nothing is up on this wall. Plan a reset to set it.</Note>}
          {stripped.length > 0 && <p className="px-4 py-3 text-[13px] text-fg-muted lg:px-0">{stripped.length} stripped</p>}
          {!selecting && (
            <div className="flex flex-wrap gap-2 border-t border-hair px-4 py-4 lg:px-0">
              <WallHeaderActions slug={slug} role={g.role} wall={w} set={shown} refresh={() => void refresh()} part="delete" />
            </div>
          )}
        </div>
      </div>
      {entry && <EntrySheet slug={slug} climbId={entry} onClose={() => setEntry(null)} />}
      {editingSet && shown && <SetEditSheet set={shown} onClose={() => setEditingSet(false)} onSaved={() => void refresh()} />}
      {statusFor && climbs.find((c) => c.id === statusFor) && (
        <StatusSheet
          climb={climbs.find((c) => c.id === statusFor)!}
          onClose={() => setStatusFor(null)}
          // Resolves to the refusal's line, or null once saved (the sheet then closes). The list is re-read either way.
          onPick={async (status) => {
            const c = climbs.find((x) => x.id === statusFor)!;
            let line: string | null = null;
            try {
              // with no signal the change is kept on this phone and sent when the connection is back (track B)
              await sendOrQueue({
                method: 'PUT',
                path: `/climbs/${c.id}`,
                body: statusEdit(c, status, myStaffId(me.data?.email, g.staff)),
                what: `Status: ${STATUS_NAMES[status] ?? status}`,
                climb: `${colors.get(c.colorId ?? '')?.name.toLowerCase() ?? 'unpainted'} ${gradeLabel(c.grade, wallKind)} on ${wallLabel(slug, w.name)}`,
                climbId: c.id,
                slug,
              });
            } catch (e) {
              line = statusMessage(e);
            }
            await refresh().catch(() => undefined);
            return line;
          }}
        />
      )}
      {tagging && <TagSheet count={picked.length} busy={busy} onApply={(add, remove) => void tag(add, remove)} onClose={() => setTagging(false)} />}
    </SetterShell>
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

function StatusSheet({ climb, onPick, onClose }: { climb: SetterClimb; onPick: (status: number) => Promise<string | null>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const pick = async (status: number) => {
    setBusy(true);
    setProblem(null);
    const line = await onPick(status);
    if (line === null) onClose();
    else {
      setProblem(line);
      setBusy(false);
    }
  };
  return (
    <Sheet label="Change status" onClose={onClose}>
      <h2 className="text-[17px] font-semibold">Status</h2>
      {problem && <p className="text-[15px] text-ink-vermilion-text" role="alert">{problem}</p>}
      <ul className="flex flex-col gap-2">
        {statusChoices(climb.status).map((o) => (
          <li key={o.status}>
            <button type="button" className={`${pill} w-full justify-start`} disabled={busy} aria-pressed={o.status === climb.status} onClick={() => (o.status === climb.status ? onClose() : void pick(o.status))}>
              {o.name}
              {o.status === climb.status && <span className="ml-2 font-normal text-fg-muted">now</span>}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function SetEditSheet({ set, onSaved, onClose }: { set: SetterSet; onSaved: () => void; onClose: () => void }) {
  const was = toDay(set.setDate);
  const [name, setName] = useState(set.name);
  const [notes, setNotes] = useState(set.notes ?? '');
  const [date, setDate] = useState(was);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await call('PUT', `/sets/${set.id}`, setEditBody(set, { name, notes, date, was }));
    } catch (e) {
      setProblem(setEditMessage(e));
      setBusy(false);
      return;
    }
    onSaved();
    onClose();
  };
  return (
    <Sheet
      label="Edit set"
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" className={pill} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={`${primary} flex-1`} disabled={busy || !name.trim()} onClick={() => void save()}>
            Save
          </button>
        </div>
      }
    >
      <h2 className="text-[17px] font-semibold">Edit set</h2>
      <Field label="Name">
        <input className={input} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Notes">
        <textarea className={`${input} min-h-24 py-2`} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {set.status === 'pending' && (
        <Field label="Date">
          <input className={input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      )}
      {problem && <p className="text-[15px] text-ink-vermilion-text" role="alert">{problem}</p>}
    </Sheet>
  );
}
