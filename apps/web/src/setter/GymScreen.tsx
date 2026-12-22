// /setter/$gym: Plastic's Map page. The gym map fills the screen under the corner controls (owner 2026-12-17, corner
// buttons): the first tap on a wall picks it (its grade dots float above it, its name sits in the chip under the gym chip
// with × to let it go, and its climbs show as cards under the map behind a Sort / Hide Completed row); a second tap on the
// same wall, or a tap on its chip, opens its page. The Filter button, top right, opens Plastic's map filter, which narrows
// the walls drawn as picked, the dots and the cards, and stays on until it's cleared; the strip by colour or tag across
// the walls the filter covers sits at the foot of that sheet. Planning a day lives in the Assignment tab.
// With `?view=list` it is the Gym overview: the notices, today's setting day, then the gym's stats and a card
// per wall (overview/GymOverview), oldest against its rotation first. Admins set a wall's rotation and stretch size from its card.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { STATUS_NAMES, ageTone, type SetterClimb, type SetterDue, type SetterGym } from '@vekt/shared';
import { RemixIcon } from '../design/remixIcons';
import { call, wallLabel, useRefreshSetter, useSetterDue, useSetterFloor, useSetterGym, useSetterWall, useTasks } from './api';
import { useMediaEnabled, useSetMedia } from './apiMedia';
import { kindOf, useSetterRopes } from './apiRopes';
import { useGymTags } from './apiTags';
import { ClimbCard } from './ClimbCard';
import { Btn, switchInput } from './fields';
import { GymFloorMap } from './GymFloorMap';
import { BELT } from './day/DayBoard';
import { DayScreen } from './day/DayScreen';
import { gradeLabel } from './grades';
import { Corner, CornerStack, WallChip, useCornerTop } from './Corners';
import { Notices } from './live/NoticesSheet';
import { Note, SetterShell, primary } from './SetterShell';
import { Sheet } from './Sheet';
import { GymOverview } from './overview/GymOverview';
import { FixListLink } from './publishing/FixListLink';
import { listed, readHideFinished, writeHideFinished } from './wallList';
import { MapFilterSheet, MapStripSheet } from './zone/MapParts';
import {
  SORTS,
  chunked,
  coveredWalls,
  leftToRight,
  mapFilterCount,
  mapFilterLabel,
  narrowFloor,
  passesMapFilter,
  readMapFilter,
  stripTargets,
  withPicked,
  writeMapFilter,
  type MapContext,
  type MapFilter,
  type Sort,
} from './zone/zoneList';

/** What a tap on a wall does, as on Plastic's map: the first tap picks the wall, a second tap on the picked wall opens it. */
export const tapWall = (selected: string | null | undefined, tapped: string): { kind: 'select' | 'open'; wallId: string } =>
  selected === tapped ? { kind: 'open', wallId: tapped } : { kind: 'select', wallId: tapped };

export type CardSort = Sort;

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
    if (sort === 'status') return c.status;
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
    <div className="mx-4 mb-3 flex flex-col gap-3 rounded-[16px] bg-white/[0.06] p-4 lg:mx-8">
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

const field = 'min-h-11 w-full rounded-[12px] bg-white/[0.08] px-3 text-[16px] font-normal tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--setter-accent)]/70';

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
      <Btn kind="fill" className="w-full" disabled={busy || !valid} onClick={save}>
        Save
      </Btn>
    </Sheet>
  );
}

function TodayCard({ slug, today }: { slug: string; today: NonNullable<SetterDue['day']> }) {
  return (
    <Link to="/setter/$gym/day/$date" params={{ gym: slug, date: today.date }} className="vekt-press mx-4 mt-4 block rounded-[16px] bg-white/[0.06] p-4 lg:mx-8">
      <h2 className="flex items-center text-[15px] font-semibold">
        <span className="flex-1">Today</span>
        <RemixIcon name="arrowRightS" className="size-5 text-fg-muted" />
      </h2>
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

const barLabel = 'text-[13px] font-semibold text-fg-muted';

/** Plastic's bar over the cards: Sort with Asc, Hide Completed, and the count. The picked wall and its × are the corner chip. */
function CardBar({ sort, onSort, asc, onAsc, hide, onHide, count }: {
  sort: CardSort;
  onSort: (s: CardSort) => void;
  asc: boolean;
  onAsc: () => void;
  hide: boolean;
  onHide: (on: boolean) => void;
  count: number | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-3 pb-1 lg:px-8">
      <span className="flex items-center gap-1">
        <label className="sr-only" htmlFor="card-sort">Sort</label>
        <select id="card-sort" value={sort} onChange={(e) => onSort(e.target.value as CardSort)} className="h-11 min-h-11 rounded-full bg-white/[0.08] px-3 text-[16px] font-semibold">
          {SORTS.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
        <button type="button" onClick={onAsc} aria-label={asc ? 'Ascending, tap for descending' : 'Descending, tap for ascending'} className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[15px] font-semibold">
          <RemixIcon name={asc ? 'sortAsc' : 'sortDesc'} className="size-5" />
          <span aria-hidden="true">{asc ? 'Asc' : 'Desc'}</span>
        </button>
      </span>
      <label className="flex min-h-11 items-center gap-2">
        <span className={barLabel}>Hide completed</span>
        <input type="checkbox" role="switch" aria-label="Hide completed" className={switchInput} checked={hide} onChange={(e) => onHide(e.target.checked)} />
      </label>
      {count != null && (
        <span className="ml-auto text-[15px] text-fg-muted tabular-nums">
          <span className="font-semibold text-fg">{count}</span> {count === 1 ? 'climb' : 'climbs'}
        </span>
      )}
    </div>
  );
}

/** The picked wall's climbs (its set that's up) as Plastic's cards: one column on a phone, more on a wider screen. */
function WallCards({ g, wallId, kind, filter, ctx }: { g: SetterGym; wallId: string; kind: 'boulder' | 'rope'; filter: MapFilter; ctx: MapContext }) {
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
  // The map filter narrows the cards just as it narrows the dots; a climb with no date reads as its set's date.
  const filtering = mapFilterCount(filter) > 0;
  const fits = (c: SetterClimb) => passesMapFilter({ ...c, wallId, dateSet: c.dateSet ?? set?.setDate ?? null }, filter, ctx);
  const cards = set ? cardOrder(set.climbs.filter(fits), sort, asc, hide, (id) => (id ? colors.get(id)?.name ?? '' : '')) : [];
  const name = wallLabel(g.slug, g.walls.find((w) => w.id === wallId)?.name ?? wall.data?.name ?? '');
  // A gym Plastic still runs is read only: its cards have no buttons, as on the wall page.
  const open = (id: string) => void navigate({ to: '/setter/$gym/climb/$climb', params: { gym: g.slug, climb: id } });
  return (
    <section aria-label={`${name} climbs`}>
      <CardBar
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
      {set && cards.length === 0 && (filtering ? <Note>No climb on {name} fits the filter.</Note> : <Note>Every climb on {name} is complete.</Note>)}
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
                  onOpen={g.runByVekt ? () => open(c.id) : undefined}
                  // The climb page holds the status and the rest for now; the climb sheet (step 2) takes these over.
                  onStatus={g.runByVekt ? () => open(c.id) : undefined}
                  onMenu={g.runByVekt ? () => open(c.id) : undefined}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/**
 * The Gym overview's links to the gym-wide screens Plastic keeps under Gym, as one plain list (rows and hairlines, as
 * Strava lists settings), with the open tasks first when there are any.
 */
function GymLinks({ slug }: { slug: string }) {
  const tasks = useTasks(slug, true);
  const open = tasks.data?.tasks.length ?? 0;
  const links = [
    ...(open > 0 ? [{ to: `/setter/${slug}/tasks`, label: 'Open tasks', count: open }] : []),
    { to: `/setter/${slug}/calendar`, label: 'Calendar' },
    { to: `/setter/${slug}/reports`, label: 'Reports' },
    { to: `/setter/${slug}/cards`, label: 'Print tags' },
    { to: `/setter/${slug}/manage`, label: 'Settings' },
  ];
  return (
    <nav aria-label="Gym" className="mx-4 mt-1 overflow-hidden rounded-[14px] bg-white/[0.06] lg:mx-8">
      <ul className="[&>*+*]:border-t [&>*+*]:border-white/[0.08]">
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="flex h-[50px] items-center gap-3 px-4 text-[16px] active:bg-white/[0.05]">
              <span className="flex-1">{l.label}</span>
              {'count' in l && <span className="text-[15px] text-fg-muted tabular-nums">{l.count}</span>}
              <RemixIcon name="arrowRightS" className="size-5 text-fg-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function GymScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const { view } = useSearch({ strict: false }) as { view?: string };
  const gym = useSetterGym(slug);
  const due = useSetterDue(slug);
  // The live and app builds set VITE_BELT (staging turns it on with ?belt=1): there Silver Street's Map tab is the setting map with the card belt. The
  // other gyms keep the map below until it has been tried on them (Katy has no climber map to draw).
  // Today is the gym's (its zone), not the phone's; the phone's only if that read fails.
  // While either read is out on that path it says Loading, so the old map never draws for a moment before the swap.
  const belt = BELT && slug === 'sst' && view !== 'list';
  if (belt && (gym.isPending || due.isPending)) return <SetterShell title="Map"><Note>Loading…</Note></SetterShell>;
  if (belt && gym.data) return <DayScreen slug={slug} date={due.data?.today ?? new Date().toLocaleDateString('en-CA')} shell={{ slug, name: gym.data.name, role: gym.data.role }} />;
  return <OldGymScreen />;
}
function OldGymScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const due = useSetterDue(slug);
  const [editing, setEditing] = useState<DueWall | null>(null);
  const floor = useSetterFloor(slug);
  const ropes = useSetterRopes(slug);
  const gymTags = useGymTags(slug).data ?? [];
  const navigate = useNavigate();
  const { view, wall: picked } = useSearch({ strict: false }) as { view?: string; wall?: string };
  const [filter, setFilterRaw] = useState<MapFilter>(() => readMapFilter(slug));
  const setFilter = (f: MapFilter) => {
    writeMapFilter(slug, f);
    setFilterRaw(f);
  };
  const [filtering, setFiltering] = useState(false);
  const [stripBy, setStripBy] = useState<{ by: 'colour' | 'tag'; picked: string[] } | null>(null);
  const [stripping, setStripping] = useState(false);
  const [stripFailed, setStripFailed] = useState(false);
  const refresh = useRefreshSetter();
  const cornerTop = useCornerTop();
  const dueWalls = due.data?.walls;
  const ctx: MapContext = useMemo(() => {
    const dueOf = new Map((dueWalls ?? []).map((w) => [w.id, w]));
    return {
      kindOf: (wallId) => kindOf(ropes.data, wallId),
      ageToneOf: (wallId, ageDays) => {
        const w = dueOf.get(wallId);
        return w ? ageTone(ageDays, w.rotationWeeks, w.limitWeeks) : 'none';
      },
      now: Date.now(),
    };
  }, [dueWalls, ropes.data]);
  const narrowed = useMemo(() => (floor.data ? narrowFloor(floor.data, filter, ctx) : undefined), [floor.data, filter, ctx]);
  const list = view === 'list';
  const title = list ? 'Gym' : 'Map';
  if (gym.isPending) return <SetterShell title={title}><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  // A wall picked on the map stays in the address, so coming back from a climb finds the same wall and cards.
  const selected = !list && picked && g.walls.some((w) => w.id === picked) ? picked : null;
  const select = (wallId: string | null) => void navigate({ to: '/setter/$gym', params: { gym: g.slug }, search: wallId ? { wall: wallId } : {}, replace: true });
  const onWall = (id: string) => {
    const tap = tapWall(selected, id);
    if (tap.kind === 'open') void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: g.slug, wall: tap.wallId } });
    else select(tap.wallId);
  };
  const ageToneOf = ctx.ageToneOf;
  const filterOn = mapFilterCount(filter) > 0;
  const shownClimbs = narrowed?.walls.reduce((n, w) => n + w.climbs.length, 0) ?? 0;
  // What the filter sheet offers: every wall, and the colours, setters and tags the gym's climbs use, plus anything picked.
  const allClimbs = floor.data?.walls.flatMap((w) => w.climbs) ?? [];
  const staffName = new Map(g.staff.map((p) => [p.id, p.name]));
  const filterSetters = withPicked(allClimbs.flatMap((c) => c.setterIds ?? []), filter.setterIds)
    .map((id) => ({ id, name: staffName.get(id) ?? 'Unknown' }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const filterTags = withPicked(allClimbs.flatMap((c) => c.tags ?? []), filter.tags);
  const kinds = [...new Set((floor.data?.walls ?? []).map((w) => kindOf(ropes.data, w.id)))];
  // Strip from the map covers the walls the filter covers (the tinted ones), or every wall while the filter is off.
  const covered = narrowed ? coveredWalls(narrowed, filter) : undefined;
  const coveredIds = covered ? [...covered] : [];
  const stripScope = !covered
    ? 'every wall'
    : coveredIds.length === 0
      ? 'the walls the filter covers (none right now)'
      : coveredIds.length === 1
      ? wallLabel(g.slug, g.walls.find((w) => w.id === coveredIds[0])?.name ?? '')
      : `the ${coveredIds.length} walls the filter covers`;
  const inScope = (floor.data?.walls ?? []).filter((w) => !covered || covered.has(w.id)).flatMap((w) => w.climbs);
  const colorById = new Map(g.colors.map((c) => [c.id, c]));
  const filterColors = withPicked(allClimbs.map((c) => c.colorId).filter((x): x is string => !!x), filter.colorIds)
    .map((id) => ({ id, name: colorById.get(id)?.name ?? 'Unknown' }))
    .sort((a, b) => (colorById.get(a.id)?.sort ?? 99) - (colorById.get(b.id)?.sort ?? 99));
  const stripColorIds = [...new Set(inScope.map((c) => c.colorId).filter((x): x is string => !!x))].sort((a, b) => (colorById.get(a)?.sort ?? 99) - (colorById.get(b)?.sort ?? 99));
  const stripTags = [...new Set(inScope.flatMap((c) => c.tags ?? []))].sort();
  const targets = stripBy && floor.data ? stripTargets(floor.data, covered, stripBy.by, stripBy.picked) : { ids: [], walls: 0 };
  const strip = async () => {
    const n = targets.ids.length;
    if (!window.confirm(`Strip ${n} climb${n === 1 ? '' : 's'} on ${targets.walls} wall${targets.walls === 1 ? '' : 's'}? They come off the climber map.`)) return;
    setStripping(true);
    setStripFailed(false);
    try {
      for (const ids of chunked(targets.ids, 100)) await call('POST', '/climbs/strip', { ids });
      setStripBy(null);
    } catch {
      setStripFailed(true);
    } finally {
      setStripping(false);
      await refresh();
    }
  };
  return (
    <SetterShell gym={shell} title={title} bare={!list}>
      {/* With a wall picked the map stops short of the bottom, so the bar and the first card show and the page can be
          dragged up from them: the map itself takes every drag for panning. */}
      <div className={`flex flex-col ${list ? '' : selected ? 'h-[62dvh] min-h-[360px] lg:h-[68dvh]' : 'h-full'}`}>
        {!g.runByVekt && (g.role === 'admin' ? <Adopt slug={g.slug} name={g.name} /> : <Note>{g.name}’s climbs still come from Plastic. An admin can move the gym to VEKT.</Note>)}
        {/* Top right on the map: Filter, pink with a count while it is on (owner 2026-12-17, corner buttons). */}
        {!list && floor.data && (
          <Corner slot="side">
            <CornerStack kind="tools" label="Map tools" items={[{ id: 'filter', label: mapFilterLabel(filter), icon: 'filter', on: filterOn, count: mapFilterCount(filter) }]} onPick={() => setFiltering(true)} />
          </Corner>
        )}
        {selected && (
          <Corner slot="under">
            <WallChip
              title={wallLabel(g.slug, g.walls.find((w) => w.id === selected)?.name ?? '')}
              sub="Open the wall"
              caret={false}
              onClick={() => onWall(selected)}
              clear={{ label: 'Let go of the wall', onClear: () => select(null) }}
            />
          </Corner>
        )}
        {!list && (
          <>
            {narrowed && (
              <GymFloorMap
                floor={narrowed}
                slug={g.slug}
                picked={covered}
                colors={new Map(g.colors.map((c) => [c.id, c]))}
                label={(wallId, grade) => gradeLabel(grade, kindOf(ropes.data, wallId))}
                nameOf={(name) => wallLabel(g.slug, name)}
                onWall={onWall}
                selectedWallId={selected}
                ageToneOf={ageToneOf}
                cornerTop={cornerTop + 56}
                // A picked wall framed clear of the gym chip and its own chip, top left, and of the Filter stack.
                wallInset={[16, cornerTop + 106, 72, 24]}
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
            <Notices slug={g.slug} />
            <GymLinks slug={g.slug} />
            {due.isPending && <Note>Loading…</Note>}
            {due.isError && <Note>The list didn’t load. Reload and try again.</Note>}
            {due.data?.day && <TodayCard slug={g.slug} today={due.data.day} />}
            {due.data?.day && <FixListLink slug={g.slug} date={due.data.day.date} />}
            {due.data && (
              <GymOverview slug={g.slug} walls={due.data.walls} floor={floor.data} floorFailed={floor.isError} colors={g.colors} kindOf={(id) => kindOf(ropes.data, id)} onEdit={g.role === 'admin' ? setEditing : undefined} />
            )}
          </>
        )}
      </div>
      {selected && <WallCards key={selected} g={g} wallId={selected} kind={kindOf(ropes.data, selected)} filter={filter} ctx={ctx} />}
      {filtering && (
        <MapFilterSheet
          filter={filter}
          onChange={setFilter}
          onClose={() => setFiltering(false)}
          kinds={kinds}
          walls={g.walls.map((w) => ({ id: w.id, name: wallLabel(g.slug, w.name) }))}
          colors={filterColors}
          setters={filterSetters}
          tags={filterTags}
          gymTags={gymTags}
          shown={shownClimbs}
          strip={
            g.runByVekt
              ? {
                  scope: stripScope,
                  onPick: (by) => {
                    setFiltering(false);
                    setStripFailed(false);
                    setStripBy({ by, picked: [] });
                  },
                }
              : undefined
          }
        />
      )}
      {stripBy && (
        <MapStripSheet
          by={stripBy.by}
          scope={stripScope}
          picked={stripBy.picked}
          onToggle={(v) => setStripBy({ ...stripBy, picked: stripBy.picked.includes(v) ? stripBy.picked.filter((x) => x !== v) : [...stripBy.picked, v] })}
          count={targets.ids.length}
          walls={targets.walls}
          busy={stripping}
          failed={stripFailed}
          onStrip={() => void strip()}
          onClose={() => setStripBy(null)}
          colorIds={stripColorIds}
          colors={colorById}
          tags={stripTags}
          gymTags={gymTags}
        />
      )}
      {editing && <SettingsSheet slug={g.slug} wall={editing} gymDefault={g.staleWeeks} onClose={() => setEditing(null)} />}
    </SetterShell>
  );
}
