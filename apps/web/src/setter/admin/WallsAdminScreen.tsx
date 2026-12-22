// /setter/$gym/walls (admins): the gym's walls in their order. Rename, move up and down, retire and bring back, delete a
// wall that was never set, add a new one, and change a wall's live set (put an older set back up).
import { useNavigate, useParams } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import type { AdminWall } from '@vekt/shared';
import { SetterError, day, useRefreshSetter, useSetterGym } from '../api';
import { deleteWall, moved, renameWall, reorderWalls, restoreWall, retireWall, setSlowWall, useAdminWalls, wallLabel } from '../apiAdmin';
import { GlassButton } from '../../design/GlassButton';
import { GlassMenu, boxOf, type GlassMenuItem } from '../../design/GlassMenu';
import { RemixIcon } from '../../design/remixIcons';
import { Btn, Field, Rows, input, rowLight } from '../fields';
import { nClimbs } from '../grades';
import { BottomAction } from '../../design/foot';
import { AddButton } from '../frame';
import { Note, SetterShell } from '../SetterShell';
import { Sheet } from '../Sheet';
import { ChangeLiveSetSheet, canChangeLiveSet } from './ChangeLiveSetSheet';
import { ask } from '../../design/confirm';

/** The wall sheet's Edit line row, a link, in the kit's row look (SheetRow draws buttons only). */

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
      <BottomAction>
        <Btn kind="fill" className="w-full" disabled={busy || !name.trim()} onClick={() => void save(name.trim())}>
          Save name
        </Btn>
      </BottomAction>
    </Sheet>
  );
}

/** A wall's ⋮: what can be done to it, the ones that take it away last. */
export function wallActions(w: AdminWall, vekt: boolean): GlassMenuItem[][] {
  const up = w.retiredAt == null;
  const change: GlassMenuItem[] = [{ id: 'rename', label: 'Rename', icon: 'edit' }];
  if (canChangeLiveSet(w, vekt)) change.push({ id: 'liveSet', label: 'Change live set', icon: 'refresh' });
  if (vekt && w.editable && up) change.push({ id: 'line', label: 'Edit line', icon: 'arrowRightS' });
  if (up) change.push({ id: 'slow', label: 'Slow wall (no rotation)', on: w.rotationWeeks === 0 });
  const away: GlassMenuItem[] = [];
  if (!up) away.push({ id: 'restore', label: 'Bring back', icon: 'arrowGoBack' });
  else if (vekt) away.push({ id: 'retire', label: 'Retire', icon: 'forbid', danger: true });
  if (vekt && !w.everSet) away.push({ id: 'delete', label: 'Delete', icon: 'deleteBin', danger: true });
  return [change, away].filter((g) => g.length > 0);
}

export function WallsAdminScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const isAdmin = gym.data?.role === 'admin';
  const walls = useAdminWalls(slug, isAdmin);
  const refresh = useRefreshSetter();
  const [renaming, setRenaming] = useState<AdminWall | null>(null);
  const [changing, setChanging] = useState<AdminWall | null>(null);
  const navigate = useNavigate();
  const [acting, setActing] = useState<{ id: string; at: HTMLElement } | null>(null); // the wall whose ⋮ is open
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
  const target = list.find((w) => w.id === acting?.id);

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
  const retire = async (w: AdminWall) => {
    const what = w.climbsUp > 0 ? `Its ${nClimbs(w.climbsUp)} come off the climber map and the set is banked. ` : '';
    if (!(await ask(`Retire ${w.shown}? ${what}It leaves Targets, the calendar and the task wall list. Home and the plan still list it for now. You can bring it back.`, { yes: 'Retire', no: 'Cancel', destructive: true }))) return;
    void run(() => retireWall(w.id, w.climbsUp));
  };
  const remove = async (w: AdminWall) => {
    if (!(await ask(`Delete ${w.shown}? It has never been set, so nothing else goes with it.`, { yes: 'Delete', no: 'Cancel', destructive: true }))) return;
    void run(() => deleteWall(w.id));
  };

  return (
    <SetterShell
      gym={shell}
      title="Walls"
      action={vekt ? <AddButton label="Add a wall" onClick={() => void navigate({ to: '/setter/$gym/walls/new', params: { gym: slug } })} /> : undefined}
    >
      {!vekt && <Note>This gym is still run in Plastic: you can rename and reorder walls here, but adding, retiring and deleting wait until VEKT runs it.</Note>}
      {error && <p className="px-4 pt-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">{error}</p>}
      <div className="mx-4 mt-3 lg:mx-8"><Rows name="Walls in order">
        {list.map((w, i) => (
          <div key={w.id} className="flex min-h-[64px] items-center gap-3 px-4 py-2">
            <div className="flex shrink-0 gap-1">
              <GlassButton lens={false} className="size-9 disabled:pointer-events-none disabled:opacity-30" aria-label={`Move ${w.shown} up`} disabled={busy || i === 0} onClick={() => void move(i, -1)}>
                <RemixIcon name="arrowUp" className="size-[18px]" />
              </GlassButton>
              <GlassButton lens={false} className="size-9 disabled:pointer-events-none disabled:opacity-30" aria-label={`Move ${w.shown} down`} disabled={busy || i === list.length - 1} onClick={() => void move(i, 1)}>
                <RemixIcon name="arrowDown" className="size-[18px]" />
              </GlassButton>
            </div>
            <button type="button" aria-label={`${w.shown}: actions`} disabled={busy} aria-haspopup="menu" onClick={(e) => setActing({ id: w.id, at: e.currentTarget })} {...rowLight} className="vekt-glass-row flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[10px] px-2 text-left disabled:cursor-default">
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-[16px] ${w.retiredAt != null ? 'text-fg-muted' : 'text-fg'}`}>
                  {w.shown}
                  {w.retiredAt != null && <span className="ml-2 rounded-full bg-white/[0.1] px-2 py-0.5 text-[12px] font-semibold text-fg-muted">Retired</span>}
                </span>
                <span className="block text-[13px] text-fg-muted">{wallFacts(w, slug)}</span>
              </span>
              <RemixIcon name="moreVertical" className="size-5 shrink-0 text-fg-muted" />
            </button>
          </div>
        ))}
      </Rows></div>
      <AnimatePresence>
        {acting && target && (
          <GlassMenu
            from={boxOf(acting.at)}
            align="right"
            label={`Actions for ${target.shown}`}
            groups={wallActions(target, vekt)}
            onPick={(id) => {
              setActing(null);
              if (id === 'rename') setRenaming(target);
              else if (id === 'liveSet') setChanging(target);
              else if (id === 'line') void navigate({ to: '/setter/$gym/walls/$wall/line', params: { gym: slug, wall: target.id } });
              else if (id === 'slow') void run(() => setSlowWall(target, target.rotationWeeks !== 0));
              else if (id === 'retire') retire(target);
              else if (id === 'restore') void run(() => restoreWall(target.id));
              else if (id === 'delete') remove(target);
            }}
            onClose={() => {
              setActing(null);
              acting.at.focus();
            }}
          />
        )}
      </AnimatePresence>
      {renaming && <RenameSheet slug={slug} wall={renaming} onDone={refresh} onClose={() => setRenaming(null)} />}
      {changing && <ChangeLiveSetSheet wall={changing} onDone={refresh} onClose={() => setChanging(null)} />}
    </SetterShell>
  );
}
