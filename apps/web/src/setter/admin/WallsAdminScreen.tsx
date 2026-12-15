// /setter/$gym/walls (admins): the gym's walls in their order. Rename, move up and down, retire and bring back, delete a
// wall that was never set, add a new one, and change a wall's live set (put an older set back up).
import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import type { AdminWall } from '@vekt/shared';
import { SetterError, day, useRefreshSetter, useSetterGym } from '../api';
import { deleteWall, moved, renameWall, reorderWalls, restoreWall, retireWall, setSlowWall, useAdminWalls, wallLabel } from '../apiAdmin';
import { GlassButton } from '../../design/GlassButton';
import { RemixIcon } from '../../design/remixIcons';
import { Btn, Field, input, rowLight, rows, switchInput } from '../fields';
import { nClimbs } from '../grades';
import { Note, SetterShell } from '../SetterShell';
import { Sheet } from '../Sheet';
import { ChangeLiveSetSheet, canChangeLiveSet } from './ChangeLiveSetSheet';

/** One action in a wall's sheet: a row with its label (red for Delete) and a chevron. */
const actionRow = 'vekt-glass-row flex min-h-[50px] w-full cursor-pointer items-center gap-3 px-4 text-left text-[16px] disabled:cursor-default disabled:opacity-40';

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
      <h2 className="type-title">Rename {wall.shown}</h2>
      <p className="text-[15px] text-fg-muted">The setter app shows the new name, except Today’s board, the plan and Home, which still say “{wallLabel(slug, wall.name)}” for now. Climbers keep seeing “{wallLabel(slug, wall.name)}” on the map.</p>
      <Field label="Name">
        <input className={input} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      {wall.label && (
        <Btn disabled={busy} onClick={() => void save(null)}>
          Go back to the usual name
        </Btn>
      )}
      <div className="flex gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="fill" className="flex-1" disabled={busy || !name.trim()} onClick={() => void save(name.trim())}>
          Save name
        </Btn>
      </div>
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
  const [acting, setActing] = useState<string | null>(null); // the wall whose actions sheet is open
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
    setActing(null);
    const what = w.climbsUp > 0 ? `Its ${nClimbs(w.climbsUp)} come off the climber map and the set is banked. ` : '';
    if (!window.confirm(`Retire ${w.shown}? ${what}It leaves Targets, the calendar and the task wall list. Home and the plan still list it for now. You can bring it back.`)) return;
    void run(() => retireWall(w.id, w.climbsUp));
  };
  const remove = (w: AdminWall) => {
    setActing(null);
    if (!window.confirm(`Delete ${w.shown}? It has never been set, so nothing else goes with it.`)) return;
    void run(() => deleteWall(w.id));
  };

  return (
    <SetterShell
      gym={shell}
      title="Walls"
      action={
        vekt ? (
          <Link to="/setter/$gym/walls/new" params={{ gym: slug }} className="vekt-glass vekt-glass-fill inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold active:!bg-[#8fd3c6]">
            <RemixIcon name="add" className="size-5" />
            Add a wall
          </Link>
        ) : undefined
      }
    >
      {!vekt && <Note>This gym is still run in Plastic: you can rename and reorder walls here, but adding, retiring and deleting wait until VEKT runs it.</Note>}
      {error && <p className="px-4 pt-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">{error}</p>}
      <ol className={`mx-4 mt-3 lg:mx-8 ${rows}`} aria-label="Walls in order">
        {list.map((w, i) => (
          <li key={w.id} className="flex min-h-[64px] items-center gap-2 py-2 pr-2 pl-3">
            <div className="flex shrink-0 gap-1">
              <GlassButton lens={false} className="size-9 disabled:pointer-events-none disabled:opacity-30" aria-label={`Move ${w.shown} up`} disabled={busy || i === 0} onClick={() => void move(i, -1)}>
                <RemixIcon name="arrowUp" className="size-[18px]" />
              </GlassButton>
              <GlassButton lens={false} className="size-9 disabled:pointer-events-none disabled:opacity-30" aria-label={`Move ${w.shown} down`} disabled={busy || i === list.length - 1} onClick={() => void move(i, 1)}>
                <RemixIcon name="arrowDown" className="size-[18px]" />
              </GlassButton>
            </div>
            <button type="button" aria-label={`${w.shown}: actions`} disabled={busy} onClick={() => setActing(w.id)} {...rowLight} className="vekt-glass-row flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[10px] px-2 text-left disabled:cursor-default">
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-[16px] ${w.retiredAt != null ? 'text-fg-muted' : 'text-fg'}`}>
                  {w.shown}
                  {w.retiredAt != null && <span className="ml-2 rounded-full bg-white/[0.1] px-2 py-0.5 text-[12px] font-semibold text-fg-muted">Retired</span>}
                </span>
                <span className="block text-[13px] text-fg-muted">{wallFacts(w, slug)}</span>
              </span>
              <RemixIcon name="moreVertical" className="size-5 shrink-0 text-fg-muted" />
            </button>
          </li>
        ))}
      </ol>
      {(() => {
        const w = list.find((x) => x.id === acting);
        if (!w) return null;
        return (
          <Sheet label={w.shown} onClose={() => setActing(null)}>
            <div>
              <h2 className="type-title">{w.shown}</h2>
              <p className="mt-1 text-[13px] text-fg-muted">{wallFacts(w, slug)}</p>
            </div>
            <div className={rows}>
              <button type="button" {...rowLight} className={actionRow} disabled={busy} onClick={() => { setActing(null); setRenaming(w); }}>
                <span className="flex-1">Rename</span>
                <RemixIcon name="arrowRightS" className="size-5 text-[#6F6E76]" />
              </button>
              {canChangeLiveSet(w, vekt) && (
                <button type="button" {...rowLight} className={actionRow} disabled={busy} onClick={() => { setActing(null); setChanging(w); }}>
                  <span className="flex-1">Change live set</span>
                  <RemixIcon name="arrowRightS" className="size-5 text-[#6F6E76]" />
                </button>
              )}
              {vekt && w.editable && w.retiredAt == null && (
                <Link to="/setter/$gym/walls/$wall/line" params={{ gym: slug, wall: w.id }} {...rowLight} className={actionRow}>
                  <span className="flex-1">Edit line</span>
                  <RemixIcon name="arrowRightS" className="size-5 text-[#6F6E76]" />
                </Link>
              )}
              {w.retiredAt == null && (
                <label className="flex min-h-[50px] cursor-pointer items-center gap-3 px-4 text-[16px]">
                  <span className="min-w-0 flex-1">
                    Slow wall
                    <span className="block text-[13px] text-fg-muted">No rotation, no age colour</span>
                  </span>
                  <input type="checkbox" role="switch" className={switchInput} checked={w.rotationWeeks === 0} disabled={busy} onChange={(e) => void run(() => setSlowWall(w, e.target.checked))} />
                </label>
              )}
            </div>
            {(w.retiredAt != null || vekt) && (
              <div className={rows}>
                {w.retiredAt == null ? (
                  vekt && (
                    <button type="button" {...rowLight} className={`${actionRow} text-ink-vermilion-text`} disabled={busy} onClick={() => retire(w)}>
                      Retire
                    </button>
                  )
                ) : (
                  <button type="button" {...rowLight} className={actionRow} disabled={busy} onClick={() => { setActing(null); void run(() => restoreWall(w.id)); }}>
                    Bring back
                  </button>
                )}
                {vekt && !w.everSet && (
                  <button type="button" {...rowLight} className={`${actionRow} text-ink-vermilion-text`} disabled={busy} onClick={() => remove(w)}>
                    Delete
                  </button>
                )}
              </div>
            )}
          </Sheet>
        );
      })()}
      {renaming && <RenameSheet slug={slug} wall={renaming} onDone={refresh} onClose={() => setRenaming(null)} />}
      {changing && <ChangeLiveSetSheet wall={changing} onDone={refresh} onClose={() => setChanging(null)} />}
    </SetterShell>
  );
}
