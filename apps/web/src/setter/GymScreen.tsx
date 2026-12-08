// /setter/$gym: home, Plastic's Map page: the gym map on top (tap a wall to open it), then today's setting day, then every wall with how long its set has been up, oldest against its rotation first.
// Admins set each wall's rotation and stretch size from the row.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import type { SetterDue } from '@vekt/shared';
import { call, day, wallLabel, useRefreshSetter, useSetterDue, useSetterFloor, useSetterGym, useTasks } from './api';
import { kindOf, useSetterRopes } from './apiRopes';
import { GymFloorMap } from './GymFloorMap';
import { gradeLabel } from './grades';
import { openingAngle } from '../map/camera';
import { dayOfMs } from './calendar';
import { ageLabel, type AgeTone } from './due';
import { Note, SetterShell, primary } from './SetterShell';
import { ViewSwitch } from './fields';
import { Sheet } from './Sheet';
import { AgeChip } from './age/AgeChip';
import { FixListLink } from './publishing/FixListLink';

function Adopt({ slug, name }: { slug: string; name: string }) {
  const refresh = useRefreshSetter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const adopt = async () => {
    if (!window.confirm(`Run ${name} in VEKT? Plastic stops updating this gym's climbs in VEKT, and setters edit them here instead.`)) return;
    setBusy(true);
    setFailed(false);
    try {
      await call('POST', `/gyms/${slug}/adopt`, {});
      await refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-3 border-b border-hair px-4 py-4 lg:px-8">
      <p className="text-[15px]">
        {name}’s climbs come from Plastic. Running the gym in VEKT copies today’s climbs over and stops the Plastic sync for this gym.
      </p>
      <button type="button" className={`${primary} self-start`} disabled={busy} onClick={adopt}>
        Run this gym in VEKT
      </button>
      {failed && <p className="text-[15px] text-ink-vermilion-text" role="alert">That didn’t go through. Reload and try again.</p>}
    </div>
  );
}

type DueWall = SetterDue['walls'][number];

const TONE: Record<AgeTone, string> = { strong: 'font-semibold text-fg', muted: 'text-fg-muted' };

const field = 'min-h-11 w-full rounded-lg border border-hair bg-bg px-3 text-[15px] tabular-nums';

function SettingsSheet({ slug, wall, gymDefault, onClose }: { slug: string; wall: DueWall; gymDefault: number; onClose: () => void }) {
  const refresh = useRefreshSetter();
  const [rotation, setRotation] = useState(wall.ownRotation == null ? '' : String(wall.ownRotation));
  const [stretch, setStretch] = useState(String(wall.stretchSize));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const rotationWeeks = rotation.trim() === '' ? null : Number(rotation);
  const stretchSize = Number(stretch);
  const valid =
    (rotationWeeks == null || (Number.isInteger(rotationWeeks) && rotationWeeks >= 0 && rotationWeeks <= 520)) &&
    Number.isInteger(stretchSize) &&
    stretchSize >= 1 &&
    stretchSize <= 12;
  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await call('PUT', `/walls/${wall.id}/settings`, { rotationWeeks, stretchSize });
      await refresh();
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  return (
    <Sheet label={`${wallLabel(slug, wall.name)} settings`} onClose={onClose}>
      <h2 className="text-[17px] font-semibold">{wallLabel(slug, wall.name)}</h2>
      <label className="flex flex-col gap-1 text-[15px] font-semibold">
        Rotation in weeks
        <input className={field} inputMode="numeric" value={rotation} placeholder={String(gymDefault)} onChange={(e) => setRotation(e.target.value)} />
        <span className="text-[13px] font-normal text-fg-muted">Empty uses the gym’s {gymDefault} weeks. 0 means this wall isn’t rotated.</span>
      </label>
      <label className="flex flex-col gap-1 text-[15px] font-semibold">
        Stretch size
        <input className={field} inputMode="numeric" value={stretch} onChange={(e) => setStretch(e.target.value)} />
        <span className="text-[13px] font-normal text-fg-muted">Climbs reset in one go, 1 to 12.</span>
      </label>
      {failed && <p className="text-[15px] text-ink-vermilion-text" role="alert">That didn’t save. Try again.</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="min-h-11 rounded-full px-5 text-[15px] font-semibold text-fg-muted" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className={primary} disabled={busy || !valid} onClick={save}>
          Save
        </button>
      </div>
    </Sheet>
  );
}

function TodayCard({ slug, today }: { slug: string; today: NonNullable<SetterDue['day']> }) {
  return (
    <Link to="/setter/$gym/day/$date" params={{ gym: slug, date: today.date }} className="mx-4 mt-4 block rounded-xl border border-hair p-4 lg:mx-8">
      <h2 className="text-[15px] font-semibold">Today</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {today.walls.map((w) => (
          <li key={w.id} className="flex flex-col text-[15px]">
            <span className="font-semibold">
              {wallLabel(slug, w.name)} <span className="font-normal text-fg-muted">· {w.done} of {w.slots} finished</span>
            </span>
            {w.setters.length > 0 && <span className="text-[13px] text-fg-muted">{w.setters.join(', ')}</span>}
          </li>
        ))}
      </ul>
    </Link>
  );
}

function TasksLine({ slug }: { slug: string }) {
  const tasks = useTasks(slug, true);
  if (!tasks.data || tasks.data.tasks.length === 0) return null;
  const open = tasks.data.tasks.length;
  return (
    <Link to="/setter/$gym/tasks" params={{ gym: slug }} className="mx-4 mt-3 flex min-h-11 items-center justify-between rounded-xl border border-hair px-4 text-[15px] lg:mx-8">
      <span className="font-semibold">{open} open {open === 1 ? 'task' : 'tasks'}</span>
      <span aria-hidden="true" className="text-fg-muted">›</span>
    </Link>
  );
}

function DueRow({ slug, w, admin, onEdit }: { slug: string; w: DueWall; admin: boolean; onEdit: () => void }) {
  const label = ageLabel(w);
  return (
    <li className="flex items-center border-b border-hair pr-4 lg:pr-8">
      <div className="flex min-w-0 flex-1 flex-col py-2 pl-4 lg:pl-8">
        <Link to="/setter/$gym/wall/$wall" params={{ gym: slug, wall: w.id }} className="flex min-h-11 min-w-0 items-center gap-3">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-semibold">{wallLabel(slug, w.name)}</span>
            <span className="text-[13px] text-fg-muted">
              {w.setDate != null && `Set ${day(w.setDate)} · `}{w.climbs} {w.climbs === 1 ? 'climb' : 'climbs'}
            </span>
          </span>
          <span className={`shrink-0 text-right text-[15px] ${TONE[label.tone]}`}>{label.text}</span>
          <AgeChip ageDays={w.ageDays} rotationWeeks={w.rotationWeeks} limitWeeks={w.limitWeeks} where="due" />
        </Link>
        {w.pendingDate != null && (
          <Link to="/setter/$gym/day/$date" params={{ gym: slug, date: dayOfMs(w.pendingDate) }} className="inline-flex min-h-11 items-center self-start" aria-label={`Board for ${day(w.pendingDate)}`}>
            <span className="rounded-full bg-tile px-2 text-[12px] font-semibold">Planned {day(w.pendingDate)}</span>
          </Link>
        )}
      </div>
      {admin && (
        <button type="button" className="ml-2 min-h-11 shrink-0 rounded-full px-3 text-[13px] font-semibold text-fg-muted hover:bg-tile" onClick={onEdit} aria-label={`Edit ${wallLabel(slug, w.name)} settings`}>
          Edit
        </button>
      )}
    </li>
  );
}

export function GymScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const due = useSetterDue(slug);
  const [editing, setEditing] = useState<DueWall | null>(null);
  const floor = useSetterFloor(slug);
  const ropes = useSetterRopes(slug);
  const navigate = useNavigate();
  const { view } = useSearch({ strict: false }) as { view?: string };
  const title = 'Map';
  if (gym.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  const list = view === 'list';
  const setView = (v: 'map' | 'list') => void navigate({ to: '/setter/$gym', params: { gym: g.slug }, search: v === 'list' ? { view: 'list' } : {}, replace: true });
  return (
    <SetterShell gym={shell} title={title}>
      <div className={`flex flex-col ${list ? '' : 'h-full'}`}>
        {!g.runByVekt && (g.role === 'admin' ? <Adopt slug={g.slug} name={g.name} /> : <Note>{g.name}’s climbs still come from Plastic. An admin can move the gym to VEKT.</Note>)}
        <div className="flex items-center gap-3 border-b border-hair px-4 py-2 lg:px-8">
          <div className="w-44">
            <ViewSwitch label="Show" value={list ? 'list' : 'map'} options={[{ value: 'map', label: 'Map' }, { value: 'list', label: 'Walls' }]} onChange={setView} />
          </div>
          {g.runByVekt && (
            <Link to="/setter/$gym/plan" params={{ gym: g.slug }} className={`${primary} ml-auto`}>
              Plan a day
            </Link>
          )}
        </div>
        {!list && (
          <>
            {floor.data && (
              <GymFloorMap
                floor={floor.data}
                colors={new Map(g.colors.map((c) => [c.id, c]))}
                label={(wallId, grade) => gradeLabel(grade, kindOf(ropes.data, wallId))}
                nameOf={(name) => wallLabel(g.slug, name)}
                angle={openingAngle(g.slug)}
                onWall={(id) => void navigate({ to: `/setter/${g.slug}/wall/${id}` })}
                className="min-h-[320px] flex-1"
              />
            )}
            {floor.isPending && <Note>Loading the map…</Note>}
            {floor.isError && <Note>The map didn’t load. Reload and try again.</Note>}
          </>
        )}
        {list && (
          <>
            {due.isPending && <Note>Loading…</Note>}
            {due.isError && <Note>The list didn’t load. Reload and try again.</Note>}
            {due.data?.day && <TodayCard slug={g.slug} today={due.data.day} />}
            {due.data?.day && <FixListLink slug={g.slug} date={due.data.day.date} />}
            {due.data && <TasksLine slug={g.slug} />}
            {due.data && (
              <ul className="mt-2">
                {due.data.walls.map((w) => (
                  <DueRow key={w.id} slug={g.slug} w={w} admin={g.role === 'admin'} onEdit={() => setEditing(w)} />
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      {editing && <SettingsSheet slug={g.slug} wall={editing} gymDefault={g.staleWeeks} onClose={() => setEditing(null)} />}
    </SetterShell>
  );
}
