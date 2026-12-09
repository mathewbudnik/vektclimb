// /setter/$gym: Plastic's Map page. The gym map fills the screen; the first tap on a wall picks it (its grade dots float
// above it, and its climbs show as cards under the map, behind a Filter / Sort / Hide Completed bar); a second tap on the
// same wall opens its page. With `?view=list` it is the Gym overview: today's setting day, then every wall with how long
// its set has been up, oldest against its rotation first. Admins set each wall's rotation and stretch size from the row.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { STATUS_NAMES, ageTone, type SetterClimb, type SetterDue, type SetterGym } from '@vekt/shared';
import { RemixIcon } from '../design/remixIcons';
import { call, day, wallLabel, useRefreshSetter, useSetterDue, useSetterFloor, useSetterGym, useSetterWall, useTasks } from './api';
import { useMediaEnabled, useSetMedia } from './apiMedia';
import { kindOf, useSetterRopes } from './apiRopes';
import { ClimbCard } from './ClimbCard';
import { GymFloorMap } from './GymFloorMap';
import { gradeLabel } from './grades';
import { dayOfMs } from './calendar';
import { ageLabel, type AgeTone } from './due';
import { Note, SetterShell, primary } from './SetterShell';
import { ViewSwitch } from './fields';
import { Sheet } from './Sheet';
import { AgeChip } from './age/AgeChip';
import { GymOverview } from './overview/GymOverview';
import { FixListLink } from './publishing/FixListLink';
import { listed, readHideFinished, writeHideFinished } from './wallList';

/** What a tap on a wall does, as on Plastic's map: the first tap picks the wall, a second tap on the picked wall opens it. */
export const tapWall = (selected: string | null | undefined, tapped: string): { kind: 'select' | 'open'; wallId: string } =>
  selected === tapped ? { kind: 'open', wallId: tapped } : { kind: 'select', wallId: tapped };

export type CardSort = 'wall' | 'date' | 'grade' | 'colour';
export const CARD_SORTS: { value: CardSort; label: string }[] = [
  { value: 'wall', label: 'Left to right' },
  { value: 'date', label: 'Date set' },
  { value: 'grade', label: 'Grade' },
  { value: 'colour', label: 'Colour' },
];

const leftToRight = (c: SetterClimb) => c.pos ?? c.pin?.[0] ?? Number.POSITIVE_INFINITY;

/**
 * The cards under the map, in the bar's order: stripped climbs never (the map leaves them off too), finished ones only
 * while Hide Completed is off. Ties keep the wall's own order. No grade or no date sorts last either way.
 */
export function cardOrder(climbs: SetterClimb[], sort: CardSort, asc: boolean, hideCompleted: boolean, colourName: (id: string | null) => string): SetterClimb[] {
  const shown = listed(climbs.filter((c) => !c.stripped), hideCompleted);
  const last = asc ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
  const key = (c: SetterClimb): number | string => {
    if (sort === 'date') return c.dateSet ?? last;
    if (sort === 'grade') return c.grade ?? last;
    if (sort === 'colour') return colourName(c.colorId);
    return leftToRight(c);
  };
  const dir = asc ? 1 : -1;
  return shown
    .map((c, i) => ({ c, i, k: key(c) }))
    .sort((a, b) => {
      const d = typeof a.k === 'string' || typeof b.k === 'string' ? String(a.k).localeCompare(String(b.k)) : a.k - b.k;
      return d === 0 || Number.isNaN(d) ? a.i - b.i : d * dir;
    })
    .map((x) => x.c);
}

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

const barLabel = 'text-[13px] font-semibold text-fg-muted';

/** Plastic's bar over the cards: the wall filter with × to clear it, Sort with Asc, Hide Completed, and the count. */
function CardBar({ wallName, onClear, sort, onSort, asc, onAsc, hide, onHide, count }: {
  wallName: string;
  onClear: () => void;
  sort: CardSort;
  onSort: (s: CardSort) => void;
  asc: boolean;
  onAsc: () => void;
  hide: boolean;
  onHide: (on: boolean) => void;
  count: number | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-hair px-4 py-2 lg:px-8">
      <span className="inline-flex min-h-11 items-center gap-1 rounded-full bg-tile pl-3 text-[14px] font-semibold">
        <span className="sr-only">Filter: </span>
        {wallName}
        <button type="button" onClick={onClear} aria-label="Clear the filter" className="grid size-11 place-items-center rounded-full text-fg-muted hover:text-fg">
          <RemixIcon name="close" className="size-4" />
        </button>
      </span>
      <span className="flex items-center gap-1">
        <label className="sr-only" htmlFor="card-sort">Sort</label>
        <select id="card-sort" value={sort} onChange={(e) => onSort(e.target.value as CardSort)} className="min-h-11 rounded-lg border border-hair bg-bg px-2 text-[14px]">
          {CARD_SORTS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <button type="button" onClick={onAsc} aria-label={asc ? 'Ascending, tap for descending' : 'Descending, tap for ascending'} className="min-h-11 rounded-lg px-2 text-[14px] font-semibold">
          <span aria-hidden="true">{asc ? '↑ Asc' : '↓ Desc'}</span>
        </button>
      </span>
      <label className="flex min-h-11 items-center gap-2">
        <span className={barLabel}>Hide Completed</span>
        <button
          type="button"
          role="switch"
          aria-checked={hide}
          aria-label="Hide Completed"
          onClick={() => onHide(!hide)}
          className={`relative h-6 w-10 rounded-full transition-colors ${hide ? 'bg-indigo' : 'bg-hair-strong'}`}
        >
          <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${hide ? 'left-[18px]' : 'left-0.5'}`} />
        </button>
      </label>
      {count != null && (
        <span className="ml-auto text-[14px] tabular-nums">
          <span className="font-semibold">{count}</span> {count === 1 ? 'Climb' : 'Climbs'}
        </span>
      )}
    </div>
  );
}

/** The picked wall's climbs (its set that's up) as Plastic's cards: one column on a phone, more on a wider screen. */
function WallCards({ g, wallId, kind, onClear }: { g: SetterGym; wallId: string; kind: 'boulder' | 'rope'; onClear: () => void }) {
  const navigate = useNavigate();
  const wall = useSetterWall(wallId);
  const mediaOn = useMediaEnabled();
  const set = wall.data?.current ?? null;
  const media = useSetMedia(set?.id, mediaOn);
  const [sort, setSort] = useState<CardSort>('wall');
  const [asc, setAsc] = useState(true);
  const [hide, setHide] = useState(readHideFinished);
  const colors = new Map(g.colors.map((c) => [c.id, c]));
  const staff = new Map(g.staff.map((p) => [p.id, p]));
  const withMedia = new Set((media.data ?? []).map((m) => m.climbId).filter(Boolean));
  const cards = set ? cardOrder(set.climbs, sort, asc, hide, (id) => (id ? colors.get(id)?.name ?? '' : '')) : [];
  const name = wallLabel(g.slug, g.walls.find((w) => w.id === wallId)?.name ?? wall.data?.name ?? '');
  const open = (id: string) => void navigate({ to: '/setter/$gym/climb/$climb', params: { gym: g.slug, climb: id } });
  return (
    <section aria-label={`${name} climbs`}>
      <CardBar
        wallName={name}
        onClear={onClear}
        sort={sort}
        onSort={setSort}
        asc={asc}
        onAsc={() => setAsc((a) => !a)}
        hide={hide}
        onHide={(on) => {
          setHide(on);
          writeHideFinished(on);
        }}
        count={set ? cards.length : wall.data ? 0 : null}
      />
      {wall.isPending && <Note>Loading the climbs…</Note>}
      {wall.isError && <Note>The climbs didn’t load. Reload and try again.</Note>}
      {wall.data && !set && <Note>Nothing is up on {name}.</Note>}
      {set && cards.length === 0 && <Note>Every climb on {name} is complete.</Note>}
      {cards.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-2 lg:px-8 xl:grid-cols-3">
          {cards.map((c) => {
            const who = c.setterIds.length > 0 ? staff.get(c.setterIds[0]!) : undefined;
            const paint = c.colorId ? colors.get(c.colorId) : undefined;
            return (
              <li key={c.id}>
                <ClimbCard
                  climb={{
                    id: c.id,
                    grade: gradeLabel(c.grade, kind),
                    hex: paint?.hex ?? 'transparent',
                    hex2: paint?.hex2 ?? null,
                    setAt: c.dateSet ?? set?.setDate ?? null,
                    wallName: name,
                    setterName: who?.name ?? null,
                    hasTags: c.tags.length > 0,
                    hasMedia: withMedia.has(c.id),
                    placed: c.pin != null,
                    statusLabel: STATUS_NAMES[c.status] ?? `Status ${c.status}`,
                  }}
                  onOpen={() => open(c.id)}
                  // The climb page holds the status and the rest for now; the climb sheet (step 2) takes these over.
                  onStatus={() => open(c.id)}
                  onMenu={() => open(c.id)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** The Gym overview's links to the gym-wide screens Plastic keeps under Gym. */
function GymLinks({ slug }: { slug: string }) {
  const links = [
    { to: `/setter/${slug}/calendar`, label: 'Calendar' },
    { to: `/setter/${slug}/reports`, label: 'Reports' },
    { to: `/setter/${slug}/manage`, label: 'Settings' },
  ];
  return (
    <nav aria-label="Gym" className="mx-4 mt-4 flex flex-wrap gap-2 lg:mx-8">
      {links.map((l) => (
        <Link key={l.to} to={l.to} className="inline-flex min-h-11 items-center rounded-full border border-hair-strong px-4 text-[15px] font-semibold">
          {l.label}
        </Link>
      ))}
    </nav>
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
  const { view, wall: picked } = useSearch({ strict: false }) as { view?: string; wall?: string };
  const list = view === 'list';
  const title = list ? 'Gym' : 'Map';
  if (gym.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  // A wall picked on the map stays in the address, so coming back from a climb finds the same wall and cards.
  const selected = !list && picked && g.walls.some((w) => w.id === picked) ? picked : null;
  const setView = (v: 'map' | 'list') => void navigate({ to: '/setter/$gym', params: { gym: g.slug }, search: v === 'list' ? { view: 'list' } : {}, replace: true });
  const select = (wallId: string | null) => void navigate({ to: '/setter/$gym', params: { gym: g.slug }, search: wallId ? { wall: wallId } : {}, replace: true });
  const onWall = (id: string) => {
    const tap = tapWall(selected, id);
    if (tap.kind === 'open') void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: g.slug, wall: tap.wallId } });
    else select(tap.wallId);
  };
  const dueOf = new Map((due.data?.walls ?? []).map((w) => [w.id, w]));
  const ageToneOf = (wallId: string, ageDays: number) => {
    const w = dueOf.get(wallId);
    return w ? ageTone(ageDays, w.rotationWeeks, w.limitWeeks) : 'none';
  };
  return (
    <SetterShell gym={shell} title={title}>
      {/* With a wall picked the map stops short of the bottom, so the bar and the first card show and the page can be
          dragged up from them: the map itself takes every drag for panning. */}
      <div className={`flex flex-col ${list ? '' : selected ? 'h-[62dvh] min-h-[360px] lg:h-[68dvh]' : 'h-full'}`}>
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
                onWall={onWall}
                selectedWallId={selected}
                ageToneOf={ageToneOf}
                className="min-h-[320px] flex-1"
              />
            )}
            {floor.isPending && <Note>Loading the map…</Note>}
            {floor.isError && <Note>The map didn’t load. Reload and try again.</Note>}
            {floor.data && !selected && <p className="sr-only">Tap a wall to see its climbs. Tap it again to open it.</p>}
          </>
        )}
        {list && (
          <>
            <GymLinks slug={g.slug} />
            {due.isPending && <Note>Loading…</Note>}
            {due.isError && <Note>The list didn’t load. Reload and try again.</Note>}
            {due.data?.day && <TodayCard slug={g.slug} today={due.data.day} />}
            {due.data?.day && <FixListLink slug={g.slug} date={due.data.day.date} />}
            {due.data && <TasksLine slug={g.slug} />}
            {due.data && (
              <GymOverview slug={g.slug} walls={due.data.walls} floor={floor.data} floorFailed={floor.isError} colors={g.colors} kindOf={(id) => kindOf(ropes.data, id)} onEdit={g.role === 'admin' ? setEditing : undefined} />
            )}
          </>
        )}
      </div>
      {selected && <WallCards key={selected} g={g} wallId={selected} kind={kindOf(ropes.data, selected)} onClear={() => select(null)} />}
      {editing && <SettingsSheet slug={g.slug} wall={editing} gymDefault={g.staleWeeks} onClose={() => setEditing(null)} />}
    </SetterShell>
  );
}
