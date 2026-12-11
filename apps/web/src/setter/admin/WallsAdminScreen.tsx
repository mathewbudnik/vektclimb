// /setter/$gym/walls (admins): the gym's walls in their order. Rename, move up and down, retire and bring back, delete a
// wall that was never set, add a new one, and change a wall's live set (put an older set back up).
import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import type { AdminWall } from '@vekt/shared';
import { SetterError, day, useRefreshSetter, useSetterGym } from '../api';
import { deleteWall, moved, renameWall, reorderWalls, restoreWall, retireWall, setSlowWall, useAdminWalls, wallLabel } from '../apiAdmin';
import { input } from '../fields';
import { nClimbs } from '../grades';
import { Note, SetterShell, primary } from '../SetterShell';
import { Sheet } from '../Sheet';
import { ChangeLiveSetSheet, canChangeLiveSet } from './ChangeLiveSetSheet';

const pill = 'inline-flex min-h-11 items-center rounded-full border border-hair-strong px-4 text-[15px] font-semibold disabled:opacity-40';
const UP = 'M13 7.828V20h-2V7.828l-5.364 5.364-1.414-1.414L12 4l7.778 7.778-1.414 1.414L13 7.828z';
const DOWN = 'M13 16.172l5.364-5.364 1.414 1.414L12 20l-7.778-7.778 1.414-1.414L11 16.172V4h2v12.172z';

/** What the row says under the name: what's up, or that it's retired. */
export function wallFacts(w: AdminWall, slug: string): string {
  if (w.retiredAt != null) return `Retired ${day(w.retiredAt)}`;
  const parts = [w.climbsUp > 0 ? `${nClimbs(w.climbsUp)} up${w.setDate ? ` since ${day(w.setDate)}` : ''}` : 'Nothing up'];
  if (w.pending) parts.push('planned set');
  if (w.rotationWeeks === 0) parts.push('slow wall');
  if (w.label) parts.push(`climbers see ${wallLabel(slug, w.name)}`);
  if (w.madeHere) parts.push('added in VEKT');
  return parts.join(' · ');
}

const message = (e: unknown): string => {
  const code = e instanceof SetterError ? e.code : '';
  if (code === 'pending_exists') return 'This wall has a planned set. Delete the plan on the wall screen first.';
  if (code === 'count_changed') return 'The climbs on this wall changed while you looked. Check the count and try again.';
  if (code === 'has_sets') return 'This wall has been set before, so it can only be retired, not deleted.';
  if (code === 'in_use') return 'Something in the game still points at this wall, so it can’t be deleted. Retire it instead.';
  if (code === 'not_run_by_vekt') return 'This gym is still run in Plastic. Take it over first.';
  if (code === 'invalid') return 'Names are 1 to 40 characters.';
  if (code === 'zone_name') return 'That is another wall’s Plastic zone name. Pick a different name.';
  return 'That didn’t go through. Try again.';
};

function RenameSheet({ slug, wall, onDone, onClose }: { slug: string; wall: AdminWall; onDone: () => Promise<unknown>; onClose: () => void }) {
  const [name, setName] = useState(wall.shown);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (label: string | null) => {
    setBusy(true);
    setError(null);
    try {
      await renameWall(wall.id, label);
      await onDone();
      onClose();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };
  return (
    <Sheet label={`Rename ${wall.shown}`} onClose={onClose}>
      <h2 className="text-[17px] font-semibold">Rename {wall.shown}</h2>
      <p className="text-[15px] text-fg-muted">The setter app shows the new name, except Today’s board, the plan and Home, which still say “{wallLabel(slug, wall.name)}” for now. Climbers keep seeing “{wallLabel(slug, wall.name)}” on the map.</p>
      <label className="flex flex-col gap-1 text-[15px] font-semibold">
        Name
        <input className={input} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      <button type="button" className={primary} disabled={busy || !name.trim()} onClick={() => void save(name.trim())}>
        Save name
      </button>
      {wall.label && (
        <button type="button" className={pill} disabled={busy} onClick={() => void save(null)}>
          Go back to the usual name
        </button>
      )}
      <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}

export function WallsAdminScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const isAdmin = gym.data?.role === 'admin';
  const walls = useAdminWalls(slug, isAdmin);
  const refresh = useRefreshSetter();
  const [renaming, setRenaming] = useState<AdminWall | null>(null);
  const [changing, setChanging] = useState<AdminWall | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (gym.isPending) return <SetterShell title="Walls"><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title="Walls"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!isAdmin) return <SetterShell gym={shell} title="Walls"><Note>Only admins can change the gym’s walls.</Note></SetterShell>;
  if (walls.isPending) return <SetterShell gym={shell} title="Walls"><Note>Loading…</Note></SetterShell>;
  if (!walls.data) return <SetterShell gym={shell} title="Walls"><Note>The walls didn’t load. Try again.</Note></SetterShell>;
  const list = walls.data.walls;
  const vekt = walls.data.runByVekt;

  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      await refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  const move = (i: number, by: -1 | 1) => run(() => reorderWalls(slug, moved(list, i, by).map((w) => w.id)));
  const retire = (w: AdminWall) => {
    const what = w.climbsUp > 0 ? `Its ${nClimbs(w.climbsUp)} come off the climber map and the set is banked. ` : '';
    if (!window.confirm(`Retire ${w.shown}? ${what}It leaves Targets, the calendar and the task wall list. Home and the plan still list it for now. You can bring it back.`)) return;
    void run(() => retireWall(w.id, w.climbsUp));
  };
  const remove = (w: AdminWall) => {
    if (!window.confirm(`Delete ${w.shown}? It has never been set, so nothing else goes with it.`)) return;
    void run(() => deleteWall(w.id));
  };

  return (
    <SetterShell
      gym={shell}
      title="Walls"
      action={vekt ? <Link to="/setter/$gym/walls/new" params={{ gym: slug }} className={`${primary} min-h-10 px-4 text-[14px]`}>Add a wall</Link> : undefined}
    >
      {!vekt && <Note>This gym is still run in Plastic: you can rename and reorder walls here, but adding, retiring and deleting wait until VEKT runs it.</Note>}
      {error && <p className="px-4 pt-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">{error}</p>}
      <ol className="divide-y divide-hair" aria-label="Walls in order">
        {list.map((w, i) => (
          <li key={w.id} className={`flex flex-col gap-2 px-4 py-3 lg:flex-row lg:items-center lg:px-8`}>
            <div className="flex min-w-0 flex-1 items-center gap-2 lg:min-w-48">
              <div className="flex shrink-0 flex-col">
                <button type="button" className="grid size-9 place-items-center rounded-full hover:bg-tile disabled:opacity-30" aria-label={`Move ${w.shown} up`} disabled={busy || i === 0} onClick={() => void move(i, -1)}>
                  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true"><path d={UP} /></svg>
                </button>
                <button type="button" className="grid size-9 place-items-center rounded-full hover:bg-tile disabled:opacity-30" aria-label={`Move ${w.shown} down`} disabled={busy || i === list.length - 1} onClick={() => void move(i, 1)}>
                  <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true"><path d={DOWN} /></svg>
                </button>
              </div>
              <div className="min-w-0">
                <p className={`truncate text-[15px] font-semibold ${w.retiredAt != null ? 'text-fg-muted' : 'text-fg'}`}>
                  {w.shown}
                  {w.retiredAt != null && <span className="ml-2 rounded-full bg-tile px-2 py-0.5 text-[12px] font-semibold text-fg-muted">Retired</span>}
                </p>
                <p className="text-[13px] text-fg-muted">{wallFacts(w, slug)}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pl-11 lg:pl-0">
              <button type="button" className={pill} disabled={busy} onClick={() => setRenaming(w)}>Rename</button>
              {canChangeLiveSet(w, vekt) && <button type="button" className={pill} disabled={busy} onClick={() => setChanging(w)}>Change live set</button>}
              {w.retiredAt == null ? (
                vekt && <button type="button" className={pill} disabled={busy} onClick={() => retire(w)}>Retire</button>
              ) : (
                <button type="button" className={pill} disabled={busy} onClick={() => void run(() => restoreWall(w.id))}>Bring back</button>
              )}
              {vekt && w.editable && w.retiredAt == null && (
                <Link to="/setter/$gym/walls/$wall/line" params={{ gym: slug, wall: w.id }} className={pill}>Edit line</Link>
              )}
              {vekt && !w.everSet && (
                <button type="button" className={`${pill} text-ink-vermilion-text`} disabled={busy} onClick={() => remove(w)}>Delete</button>
              )}
            </div>
            {w.retiredAt == null && (
              <label className="flex min-h-11 items-center gap-3 pl-11 text-[15px] lg:pl-0">
                <input type="checkbox" role="switch" className="size-5 accent-fg" checked={w.rotationWeeks === 0} disabled={busy} onChange={(e) => void run(() => setSlowWall(w, e.target.checked))} />
                Slow wall: no rotation, no age colour
              </label>
            )}
          </li>
        ))}
      </ol>
      {renaming && <RenameSheet slug={slug} wall={renaming} onDone={refresh} onClose={() => setRenaming(null)} />}
      {changing && <ChangeLiveSetSheet wall={changing} onDone={refresh} onClose={() => setChanging(null)} />}
    </SetterShell>
  );
}
