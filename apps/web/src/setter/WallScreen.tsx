// /setter/$gym/wall/$wall: the zone page, laid out like Plastic's (2026-12-08 baseline). Top to bottom: the progress bar
// (how much of the set is Complete), the set date with four icons (select, +, refresh, ⋮), Plastic's tabs (Map: the 3D
// wall with its grade dots; Wall, Gym, Setters, Tags, Photo: zone/ZoneTabs), the set's notes, a bar (Filter, Sort + Asc/Desc, Hide Completed, N Climbs), then the
// climbs as cards. Switch between the current set, a pending one and past
// ones; publish a pending set; reset, fill in, print cards, strip by color or tag from ⋮; tag, strip or delete picked
// climbs in select mode; in tag mode, pick one tag and tap the climbs that have it.
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SETTER_STATUS, STATUS_NAMES, type BulkTag, type SetterClimb, type SetterSet, type SetterWall } from '@vekt/shared';
import { RemixIcon } from '../design/remixIcons';
import { SetterError, call, day, myStaffId, tagClimbs, wallLabel, useRefreshSetter, useSetterGym, useSetterMe, useSetterWall } from './api';
import { tagName } from './tags';
import { EntrySheet } from './EntrySheet';
import { statusEdit, tagNotice } from './entry';
import { notReadyLine, publishWall } from './apiPublish';
import { sendOrQueue, useWithWaiting } from './live/offlineQueue';
import { afterStatus, seedClimbPage } from './zone/afterStatus';
import { dayOfMs } from './calendar';
import { shownSetName } from './assignment';
import { holdersLine, notYoursLine, othersRemoved, setTitle, readHideFinished, setEditBody, setEditMessage, statusChoices, statusMessage, writeHideFinished } from './wallList';
import { Sheet } from './Sheet';
import { Btn, CheckRow, Field, Rows, input, toDay } from './fields';
import { climbName, gradeLabel, nClimbs } from './grades';
import { useWallKind } from './apiRopes';
import { useGymTags } from './apiTags';
import { useMediaEnabled, useSetMedia } from './apiMedia';
import { BottomAction } from '../design/foot';
import { Note, SetterShell, primary, secondary } from './SetterShell';
import { TagSheet } from './TagSheet';
import { ClimbCard } from './ClimbCard';
import { WallSwipe } from './zone/WallSwipe';
import { faceSpots, inWallOrder, turnFor } from './zone/swipeView';
import { initialsOf } from './board/mapSpots';
import { PLASTIC_ANGLE } from './GymFloorMap';
import { WALL_HEIGHT, WallView3D, zoneAccent } from './WallView3D';
import { DeleteSheet, WallHeaderActions } from './admin/WallHeaderActions';
import { WallSelectionActions } from './admin/WallSelectionActions';
import { WallRopeControls } from './ropes/WallRopeControls';
import { AgeChip } from './age/AgeChip';
import { CardMenu, FilterSheet, IconButton, ListBar, ProgressBar, SelectBar, StripSheet, ZoneMenu } from './zone/ZoneParts';
import { ZoneTabs } from './zone/ZoneTabs';
import { GymTab, WallTab } from './zone/StatsTab';
import { SettersView } from './zone/SettersTab';
import { TagsView } from './zone/TagsTab';
import { PhotoTab } from './zone/PhotoTab';
import { readZoneTab, setterCards, tagCounts, writeZoneTab, type ZoneTab } from './zone/tabData';
import { TagModeBar } from './zone/TagModeBar';
import { bulkTagLine, createTapper, hasTag, pickTag, revert, sendTap, settle, tagModeLabel, tapFailLine, tapFullLine, writeSavedTags, type TagMode } from './zone/tagMode';
import { usePhone } from './usePhone';
import { NO_FILTER, filterClimbs, hideCompleted, menuItems, setProgress, sortClimbs, toggleId, withPicked, type Dir, type Filter, type MenuId, type Sort } from './zone/zoneList';

type Shown = { kind: SetterSet['status']; shown: SetterSet | null };

/** Which set the page shows: the one in ?set=, else the set up now, else (with nothing up) the pending one. */
function shownOf(w: Pick<SetterWall, 'current' | 'pending'> | undefined, set: string | undefined): Shown {
  if (!w) return { kind: 'current', shown: null };
  const kind: SetterSet['status'] = set && w.pending?.id === set ? 'pending' : set ? 'past' : !w.current && w.pending ? 'pending' : 'current';
  return { kind, shown: kind === 'pending' ? w.pending : w.current };
}

/** Plastic's "Sep 28 Set" over the zone name. */
const setDay = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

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
      <select className="min-h-11 rounded-full bg-white/[0.08] px-3 text-[16px] font-semibold" value={shown ?? ''} onChange={(e) => onPick(e.target.value || undefined)}>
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
  return <ZonePage slug={slug} wallId={wallId} set={set} />;
}

const Bare = ({ children }: { children: ReactNode }) => <>{children}</>;

/** The tabs the phone build moves into ⋮ (owner, 2026-12-16: the six didn't fit). */
const PHONE_HIDDEN_TABS = ['gym', 'photo'] as const;

/** The zone page itself. `embedded` is for the Assignment page, which shows one zone per tab inside its own frame: no
 *  shell around it and no set picker (the tab's day already says which set). `planDay` puts Plan a day in ⋮ on a phone.
 *  On a phone (below `lg`) the header is Publish, + and ⋮; select, tag, refresh and the second publish move into ⋮. */
export function ZonePage({ slug, wallId, set, embedded = false, planDay }: { slug: string; wallId: string; set?: string; embedded?: boolean; planDay?: () => void }) {
  const phone = usePhone();
  const Shell: typeof SetterShell = embedded ? Bare : SetterShell;
  const navigate = useNavigate();
  const refresh = useRefreshSetter();
  const gym = useSetterGym(slug);
  const gymTags = useGymTags(slug).data ?? [];
  const me = useSetterMe();
  const [sort, setSort] = useState<Sort>('wall');
  const [dir, setDir] = useState<Dir>('asc');
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const [filtering, setFiltering] = useState(false);
  const [menuAt, setMenuAt] = useState<HTMLElement | null>(null);
  const [stripBy, setStripBy] = useState<{ by: 'colour' | 'tag'; picked: string[] } | null>(null);
  const [cardMenu, setCardMenu] = useState<{ id: string; at: HTMLElement } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPickedRaw] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const setPicked = (ids: string[]) => {
    setNotice(null);
    setPickedRaw(ids);
  };
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entry, setEntry] = useState<string | null>(null);
  const [tagging, setTagging] = useState(false);
  const [editingSet, setEditingSet] = useState(false);
  const [statusFor, setStatusFor] = useState<string | null>(null);
  const [hide, setHideRaw] = useState(readHideFinished);
  const setHide = (on: boolean) => {
    writeHideFinished(on);
    setHideRaw(on);
  };
  // Plastic's overview tabs; the open one is remembered across walls and reloads.
  // A phone always opens on the wall and its climbs; a computer keeps the last tab picked.
  const [tab, setTabRaw] = useState<ZoneTab>(() => (phone ? 'map' : readZoneTab()));
  const setTab = (t: ZoneTab) => {
    writeZoneTab(t);
    setTabRaw(t);
  };
  const [swipeAt, setSwipeAt] = useState<string | null>(null);
  const [tagGroup, setTagGroup] = useState('all');
  // Tag mode: pick one tag, then tap the climbs that have it. The wall keeps polling; `pending` keeps a tap on screen
  // until a read agrees with it.
  const [tagModeOn, setTagMode] = useState<TagMode | null>(null);
  // A tap that didn't save, said in the tag mode bar (it stays on screen while the list scrolls).
  const [tapProblem, setTapProblem] = useState<string | null>(null);
  const qc = useQueryClient();
  // How the offline list names a tap; set each render, read when a tap is sent.
  const aboutTap = useRef<(body: BulkTag) => { what: string; climb: string; slug: string }>(() => ({ what: 'Tag', climb: 'a climb', slug }));
  // Each saved tap goes into the wall's cache at once: the status sheet builds its save from the cached version and tags.
  const [tapper] = useState(() => createTapper((body) => sendTap(body, aboutTap.current(body)), { onSaved: (res) => writeSavedTags(qc, res.saved) }));
  // The wall is re-read every 10 seconds, except while something is open or being picked: the list mustn't move under a tap.
  const wallKind = useWallKind(slug, wallId);
  const still = entry === null && !tagging && !selecting && !editingSet && statusFor === null && !menuAt !== null && !filtering && stripBy === null && cardMenu === null && !deleting;
  const wall = useSetterWall(wallId, set, { poll: still });
  const { kind, shown } = shownOf(wall.data, set);
  const shownClimbs = useWithWaiting(shown?.climbs ?? []);
  // One read of the set's media for every card's photo/video mark.
  const mediaOn = useMediaEnabled();
  const media = useSetMedia(shown?.id, mediaOn);
  // When the read before this one arrived. Reads never overlap, so this read was sent after that moment: a call that
  // finished before it is in this read.
  const lastRead = useRef(0);
  useEffect(() => {
    const sentAfter = lastRead.current;
    lastRead.current = wall.dataUpdatedAt;
    // A climb with a call still on its way is left alone: a read from before the call would undo the tap.
    const read = (shown?.climbs ?? []).filter((c) => !c.stripped && !tapper.busy(c.id));
    setTagMode((m) => {
      if (!m?.tag) return m;
      const pending = settle(m.pending, read, m.tag, { sentAfter, finishedAt: tapper.finishedAt });
      return pending === m.pending ? m : { ...m, pending };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on each read of the wall
  }, [wall.dataUpdatedAt]);
  // Another wall or set: tag mode and its taps don't carry over.
  useEffect(() => {
    setTagMode(null);
    setTapProblem(null);
  }, [wallId, shown?.id]);

  const back = { to: `/setter/${slug}`, label: 'Map' };
  if (gym.isPending || wall.isPending) return <Shell title="Wall" back={back}><Note>Loading…</Note></Shell>;
  if (gym.isError || wall.isError || !gym.data || !wall.data) return <Shell title="Wall" back={back}><Note>This wall couldn’t be loaded.</Note></Shell>;

  const g = gym.data;
  const w = wall.data;
  const colors = new Map(g.colors.map((c) => [c.id, c]));
  const staff = new Map(g.staff.map((s) => [s.id, s.name]));
  const climbs = sortClimbs(shownClimbs.filter((c) => !c.stripped), sort, dir, colors);
  // The drawing and the bulk tools see every climb; the cards follow the filter and Hide Completed.
  const filtered = filterClimbs(climbs, filter);
  const rows = hideCompleted(filtered, hide);
  const stripped = (shown?.climbs ?? []).filter((c) => c.stripped);
  const editable = g.runByVekt && kind !== 'past';
  // Switching to a past set (or one with no climbs) leaves tag mode.
  const tagMode = editable && climbs.length > 0 ? tagModeOn : null;
  const mediaIds = new Set((media.data ?? []).map((i) => i.climbId));
  const name = wallLabel(slug, w.name);
  // A slot not finished yet in a pending set opens the one-sheet entry; anything else opens the full editor.
  const quick = (c: SetterClimb) => editable && kind === 'pending' && c.status === SETTER_STATUS.NOT_SET;
  const open = (id: string) => {
    const c = climbs.find((x) => x.id === id);
    if (c && quick(c)) setEntry(id);
    else void navigate({ to: '/setter/$gym/climb/$climb', params: { gym: slug, climb: id } });
  };
  const pendingClimbs = (w.pending?.climbs ?? []).filter((c) => !c.stripped);
  const finished = pendingClimbs.filter((c) => c.status >= SETTER_STATUS.COMPLETE).length;
  const stripCount = stripBy ? climbs.filter((c) => (stripBy.by === 'colour' ? c.colorId !== null && stripBy.picked.includes(c.colorId) : c.tags.some((t) => stripBy.picked.includes(t)))).length : 0;

  const leaveSelect = () => {
    setSelecting(false);
    setPicked([]);
  };
  const enterTagMode = () => {
    leaveSelect();
    setNotice(null);
    setError(null);
    setTapProblem(null);
    setTagMode({ tag: null, pending: new Map() });
  };
  const leaveTagMode = () => {
    setTagMode(null);
    setTapProblem(null);
    void refresh().catch(() => undefined);
  };
  const shownIds = new Set(rows.map((c) => c.id));
  const climbLine = (c: Pick<SetterClimb, 'colorId' | 'grade'>) => climbName(c, colors, wallKind, name);
  aboutTap.current = (body) => {
    const key = body.add[0] ?? body.remove[0] ?? '';
    const c = climbs.find((x) => x.id === body.ids[0]);
    return { what: `${body.add.length ? 'Tag added' : 'Tag removed'}: ${tagName(gymTags, key)}`, climb: c ? climbLine(c) : name, slug };
  };
  const tapTag = (c: SetterClimb) => {
    if (!tagMode) return;
    const t = tapper.tap(tagMode, c, shownIds);
    if (!t) return;
    const tag = tagMode.tag!;
    setNotice(null);
    setError(null);
    setTagMode({ ...tagMode, pending: t.pending });
    void t.done.then((out) => {
      if (out.ok) {
        setTapProblem(null);
        return;
      }
      setTagMode((m) => (m && m.tag === tag ? { ...m, pending: revert(m.pending, c.id, t.on) } : m));
      setTapProblem(out.notice ?? (out.full ? tapFullLine(climbLine(c)) : tapFailLine(tagName(gymTags, tag), climbLine(c))));
      void refresh().catch(() => undefined);
    });
  };
  // On the map in tag mode, a tap on a climb brings its card into view (the card is where it's tagged).
  const showCard = (id: string) => document.getElementById(`climb-card-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const tagCount = tagMode?.tag ? climbs.filter((c) => hasTag(c, tagMode.tag!, tagMode.pending)).length : 0;
  const act = async (run: () => Promise<unknown>, failure: (e: unknown) => string | null = notYoursLine) => {
    setBusy(true);
    setError(null);
    try {
      await run();
      await refresh();
      leaveSelect();
      setStripBy(null);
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
    } catch (e) {
      const named = climbs.filter((c) => picked.includes(c.id)).map((c) => ({ name: climbLine(c), tags: c.tags.filter((t) => !remove.includes(t)) }));
      setError(bulkTagLine(e, named, add));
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
    if (!shown || !stripBy || !window.confirm(`Strip ${nClimbs(stripCount)}? They come off the climber map.`)) return;
    const body = stripBy.by === 'colour' ? { setId: shown.id, colorIds: stripBy.picked } : { setId: shown.id, tags: stripBy.picked };
    void act(() => call('POST', '/climbs/strip', body));
  };
  const publish = (finishedOnly = false) => {
    if (!w.pending) return;
    const up = w.current?.climbs.filter((c) => !c.stripped).length ?? 0;
    const cut = pendingClimbs.length - finished;
    const planName = shownSetName(w.pending.name, dayOfMs(w.pending.setDate));
    const ask = finishedOnly
      ? `Publish the ${finished} finished ${finished === 1 ? 'climb' : 'climbs'}? ${othersRemoved(cut)}`
      : up
        ? `Publish ${planName}? The ${nClimbs(up)} up now come off the climber map.`
        : `Publish ${planName}?`;
    if (!window.confirm(finishedOnly && up ? `${ask} The ${nClimbs(up)} up now come off the climber map.` : ask)) return;
    void act(
      async () => {
        await publishWall(w.pending!.id, finishedOnly);
        // On Assignment the setter stays on the day; the wall page drops its ?set= for the set now up.
        if (!embedded) void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: wallId }, search: {} });
      },
      (e) => {
        if (!(e instanceof SetterError)) return notReadyLine(e);
        if (e.code === 'nothing_finished') return 'Nothing is finished yet.';
        if (e.code === 'not_yours') return holdersLine(e.holders);
        return null;
      },
    );
  };
  const reread = async () => {
    setReading(true);
    await refresh().catch(() => undefined);
    setReading(false);
  };
  const pick = (id: MenuId) => {
    setMenuAt(null);
    if (id === 'delete') setDeleting(true);
    else if (id === 'print') void navigate({ to: '/setter/$gym/cards', params: { gym: slug }, search: { wall: wallId }, state: { from: `/setter/${slug}/wall/${wallId}` } });
    else if (id === 'stripColours') setStripBy({ by: 'colour', picked: [] });
    else if (id === 'stripTags') setStripBy({ by: 'tag', picked: [] });
    else if (id === 'reset') void navigate({ to: '/setter/$gym/wall/$wall/reset', params: { gym: slug, wall: wallId } });
    else if (id === 'fill') void navigate({ to: '/setter/$gym/wall/$wall/reset', params: { gym: slug, wall: wallId }, search: { mode: 'fill' } });
    else if (id === 'planned' && w.pending) void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: wallId }, search: { set: w.pending.id } });
    else if (id === 'editSet') setEditingSet(true);
    else if (id === 'select') selecting ? leaveSelect() : (tagMode && leaveTagMode(), setNotice(null), setSelecting(true));
    else if (id === 'tagMode') tagMode ? leaveTagMode() : enterTagMode();
    else if (id === 'refresh') void reread();
    else if (id === 'publishFinished') publish(true);
    else if (id === 'planDay') planDay?.();
    else if (id === 'wallTab') setTab('wall');
    else if (id === 'settersTab') setTab('setters');
    else if (id === 'tagsTab') setTab('tags');
    else if (id === 'gymTab') setTab('gym');
    else if (id === 'photoTab') setTab('photo');
  };
  const publishable = g.runByVekt && kind === 'pending' && !selecting;
  const publishLabel = finished < pendingClimbs.length ? `Publish all ${pendingClimbs.length}` : 'Publish';
  const usedColors = [...new Set(climbs.map((c) => c.colorId).filter((x): x is string => !!x))];
  const usedTags = [...new Set(climbs.flatMap((c) => c.tags))].sort();
  // Each filter group offers what this set uses plus anything already picked (a status just changed, or a pick carried
  // over from another wall), so a picked chip never vanishes while it still filters. Strip lists only what's on the set.
  const usedGrades = withPicked(climbs.map((c) => c.grade).filter((x): x is number => x !== null), filter.grades).map((v) => ({ value: v, label: gradeLabel(v, wallKind) }));
  const usedStatuses = withPicked(climbs.map((c) => c.status), filter.statuses).map((v) => ({ value: v, label: STATUS_NAMES[v] ?? `Status ${v}` }));
  const progress = setProgress(climbs);
  // On a phone the Map tab is the wall with its climbs to swipe along (zone/WallSwipe). Picking many climbs and tagging
  // them still use the cards and their filter.
  // Select mode stays on it too (owner 2026-12-20, "A"): the same wall and cards, picks ringed in pink, a bottom bar.
  // The Assignment page's embedded wall has no header of its own for × and Select all, so it keeps the cards there.
  const swiping = phone && tab === 'map' && !tagMode && climbs.length > 0 && !(selecting && embedded);
  const picking = swiping && selecting;
  const spots = swiping ? faceSpots(w, climbs, WALL_HEIGHT) : [];
  const walk = swiping ? inWallOrder(sortClimbs(climbs, 'wall', 'asc', colors), spots, w, turnFor(w, spots, WALL_HEIGHT, PLASTIC_ANGLE)) : [];
  const walkAt = walk.find((c) => c.id === swipeAt)?.id ?? walk[0]?.id;
  const pickedSet = new Set(picked);
  const pickOne = (id: string) => setPicked(toggleId(picked, id));
  const plain = 'inline-flex min-h-11 items-center px-3 text-[17px] font-semibold disabled:opacity-40';
  // Select mode's bottom bar on the phone wall page: one glass bar, four plain words, Delete in red.
  const pickBar = (
    <div role="toolbar" aria-label="Selected climbs" className="vekt-glass flex h-11 items-center justify-around rounded-full px-2">
      <button type="button" className={plain} disabled={busy || picked.length === 0} onClick={() => setTagging(true)}>
        Tag
      </button>
      <button type="button" className={plain} disabled={busy || picked.length === 0} onClick={() => strip(picked)}>
        Strip
      </button>
      <WallSelectionActions
        slug={slug}
        role={g.role}
        wall={w}
        set={shown}
        selectedIds={picked}
        clearSelection={() => setPicked([])}
        refresh={() => void refresh()}
        trigger={(openEdit, none) => (
          <button type="button" className={plain} disabled={busy || none} onClick={openEdit}>
            Edit
          </button>
        )}
      />
      <button type="button" className={`${plain} text-ink-vermilion-text`} disabled={busy || picked.length === 0} onClick={() => remove(picked)}>
        Delete
      </button>
    </div>
  );
  /** Saves a status. Resolves to the refusal's line, or null once saved. The list is re-read either way. */
  const saveStatus = async (c: SetterClimb, status: number): Promise<string | null> => {
    let line: string | null = null;
    try {
      // with no signal the change is kept on this phone and sent when the connection is back (track B)
      await sendOrQueue({
        method: 'PUT',
        path: `/climbs/${c.id}`,
        body: statusEdit(c, status, myStaffId(me.data?.email, g.staff)),
        what: `Status: ${STATUS_NAMES[status] ?? status}`,
        climb: climbLine(c),
        climbId: c.id,
        slug,
      });
    } catch (e) {
      line = statusMessage(e);
    }
    await refresh().catch(() => undefined);
    return line;
  };
  const complete = async (id: string) => {
    const c = climbs.find((x) => x.id === id)!;
    if (c.grade === null || c.colorId === null) return open(id);
    setBusy(true);
    setError(null);
    setError(await saveStatus(c, SETTER_STATUS.COMPLETE));
    setBusy(false);
  };
  const usedSetters = withPicked(climbs.flatMap((c) => c.setterIds), filter.setterIds).map((id) => ({ id, name: staff.get(id) ?? 'Unknown' })).sort((a, b) => a.name.localeCompare(b.name));
  const climbTitle = (c: SetterClimb) => `${colors.get(c.colorId ?? '')?.name ?? 'No color'} ${gradeLabel(c.grade, wallKind)}`;
  const menuFor = cardMenu ? climbs.find((c) => c.id === cardMenu.id) : undefined;

  const named = shown && wallLabel(slug, setTitle(shown.name)) !== name;
  // Beside the wall's name; on Assignment, which has its own frame, on the date's row.
  const actions = (
    <>
      <WallHeaderActions slug={slug} wall={w} set={shown} refresh={() => void refresh()} />
      <IconButton icon="more" label="More" onClick={setMenuAt} />
    </>
  );
  return (
    <Shell
      gym={{ slug: g.slug, name: g.name, role: g.role }}
      title={name}
      back={back}
      close={picking ? { label: 'Leave select mode', onTap: leaveSelect } : undefined}
      action={
        picking ? (
          <button type="button" className="min-h-11 px-1 text-[17px] font-semibold text-[var(--setter-accent)]" onClick={() => setPicked(picked.length === walk.length ? [] : walk.map((c) => c.id))}>
            {picked.length === walk.length ? 'Deselect all' : 'Select all'}
          </button>
        ) : (
          actions
        )
      }
    >
      {phone && publishable && !picking && (
        <BottomAction>
          {/* Pink once every boulder is finished; until then the swipe's own "Mark complete", just above, is the pink one. */}
          <button type="button" className={`${finished < pendingClimbs.length ? secondary : primary} w-full`} disabled={busy} onClick={() => publish()}>
            {publishLabel}
          </button>
        </BottomAction>
      )}
      <div className="mx-auto max-w-6xl lg:px-8 lg:py-4">
        {!swiping && <ProgressBar done={progress.done} total={progress.total} />}
        {/* Plastic's header: the set date small over the name (the name is the bar's title), then select, tag and refresh; + and ⋮ are beside the name. */}
        <div className="flex items-center gap-1 px-4 pt-1 max-lg:pb-2 lg:px-0">
          <div className={`mr-auto min-w-0 text-[13px] text-fg-muted ${embedded ? 'max-lg:hidden' : ''}`}>
            {!shown ? (
              'No set up'
            ) : kind === 'pending' ? (
              <>
                Planned for{' '}
                <Link
                  to="/setter/$gym/day/$date"
                  params={{ gym: slug, date: dayOfMs(shown.setDate) }}
                  className="vekt-glass ml-0.5 inline-flex min-h-9 items-center gap-0.5 rounded-full pr-2 pl-3 text-[13px] font-semibold active:!bg-[var(--gk-fill-press)]"
                >
                  {setDay(shown.setDate)}
                  <RemixIcon name="arrowRightS" className="size-4 text-fg-muted" />
                </Link>
              </>
            ) : (
              <>{kind === 'past' ? 'Past · ' : ''}{setDay(shown.setDate)} Set</>
            )}
            {named && <p className="truncate text-[15px] font-semibold text-fg">{setTitle(shown.name)}</p>}
          </div>
          {!phone && editable && shown && climbs.length > 0 && (
            <IconButton icon="select" label={selecting ? 'Leave select mode' : 'Select climbs'} pressed={selecting} onClick={() => (selecting ? leaveSelect() : (tagMode && leaveTagMode(), setNotice(null), setSelecting(true)))} />
          )}
          {!phone && editable && shown && climbs.length > 0 && (
            <IconButton icon="tag" label={tagMode ? 'Leave tag mode' : 'Tag climbs'} pressed={tagMode !== null} onClick={() => (tagMode ? leaveTagMode() : enterTagMode())} />
          )}
          {!phone && <IconButton icon="refresh" label="Refresh" disabled={reading} onClick={() => void reread()} />}
          {embedded && actions}
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 pb-2 empty:hidden lg:px-0">
          {!embedded && <SetPicker wall={w} shown={set ?? (kind === 'pending' ? w.pending?.id : undefined)} onPick={(id) => void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: wallId }, search: id ? { set: id } : {} })} />}
          {kind === 'current' && <AgeChip ageDays={w.ageDays} rotationWeeks={w.rotationWeeks} limitWeeks={w.limitWeeks} where="wall" />}
          {swiping && (
            <p className="ml-auto text-[15px] text-fg-muted" aria-live="polite">
              {picking ? `${picked.length} selected` : progress.done === progress.total ? `All ${progress.total} complete` : `${progress.done} of ${progress.total} complete`}
            </p>
          )}
        </div>
        {publishable && (
          <div className="flex flex-wrap gap-2 px-4 pb-3 max-lg:hidden lg:px-0">
            <button type="button" className={primary} disabled={busy} onClick={() => publish()}>
              {publishLabel}
            </button>
            {finished >= 1 && finished < pendingClimbs.length && (
              <button type="button" className={secondary} disabled={busy} onClick={() => publish(true)}>
                Publish the {finished} finished
              </button>
            )}
          </div>
        )}
        {!g.runByVekt && <Note>Read only: this gym’s climbs still come from Plastic.</Note>}

        {/* A phone picks on the swipe page; with every climb deleted there is nothing to pick, so no bar. */}
        {selecting && !picking && !(phone && climbs.length === 0) && (
          <SelectBar count={picked.length} total={rows.length} onAll={() => setPicked(rows.map((c) => c.id))} onNone={() => setPicked([])} onClose={leaveSelect}>
            <button type="button" className={secondary} disabled={busy || picked.length === 0} onClick={() => setTagging(true)}>
              Tag
            </button>
            <button type="button" className={secondary} disabled={busy || picked.length === 0} onClick={() => strip(picked)}>
              Strip
            </button>
            <button type="button" className={`${secondary} !text-ink-vermilion-text`} disabled={busy || picked.length === 0} onClick={() => remove(picked)}>
              Delete
            </button>
            {picked.length > 0 && <WallSelectionActions slug={slug} role={g.role} wall={w} set={shown} selectedIds={picked} clearSelection={() => setPicked([])} refresh={() => void refresh()} />}
          </SelectBar>
        )}
        {tagMode && (
          <TagModeBar tags={gymTags} picked={tagMode.tag} onPick={(tag) => setTagMode(pickTag(tagMode, tag))} count={tagCount} onDone={leaveTagMode} problem={tapProblem} />
        )}

        {/* Plastic's tabs over the notes: the drawing, this set's chart, the gym's, one card per setter, the tags, the photo. */}
        <ZoneTabs
          bare={swiping}
          tab={tab}
          onTab={setTab}
          hide={phone ? PHONE_HIDDEN_TABS : undefined}
          panels={{
            map: (
              <>
                <WallView3D
                  polyline={w.polyline}
                  zone={w.zone}
                  pads={w.pads}
                  parts={w.parts}
                  angle={swiping ? turnFor(w, spots, WALL_HEIGHT, PLASTIC_ANGLE, walkAt) : PLASTIC_ANGLE}
                  accent={zoneAccent(slug, w.name)}
                  climbs={climbs.map((c) => ({ id: c.id, pin: c.pin, hex: colors.get(c.colorId ?? '')?.hex ?? '#888888', hex2: colors.get(c.colorId ?? '')?.hex2 ?? null, label: gradeLabel(c.grade, wallKind) }))}
                  selectedId={swiping && !picking ? walkAt : undefined}
                  // While picking, the finished checks step aside so pink means picked and nothing else.
                  swipe={swiping ? { done: picking ? new Set() : new Set(climbs.filter((c) => c.status >= SETTER_STATUS.COMPLETE).map((c) => c.id)), spots, picked: picking ? pickedSet : undefined } : undefined}
                  onSelect={picking ? pickOne : swiping ? setSwipeAt : tagMode ? showCard : selecting ? (id) => setPicked(toggleId(picked, id)) : g.runByVekt ? open : undefined}
                />
                {swiping && walkAt && (
                  <WallSwipe
                    climbs={walk.map((c) => {
                      const color = colors.get(c.colorId ?? '');
                      const who = c.setterIds.map((id) => staff.get(id)).find((x) => !!x);
                      const at = c.dateSet ?? shown?.setDate;
                      return { id: c.id, grade: gradeLabel(c.grade, wallKind), hex: color?.hex ?? null, hex2: color?.hex2 ?? null, date: at ? setDay(at) : null, initials: who ? initialsOf(who) : null, done: c.status >= SETTER_STATUS.COMPLETE, blank: c.grade === null || c.colorId === null, name: climbTitle(c) };
                    })}
                    at={walkAt}
                    onAt={setSwipeAt}
                    onOpen={g.runByVekt ? open : undefined}
                    onComplete={editable ? (id) => void complete(id) : undefined}
                    onStatus={editable ? setStatusFor : undefined}
                    busy={busy}
                    picking={picking ? pickedSet : undefined}
                    onPick={pickOne}
                    bar={pickBar}
                  />
                )}
                {climbs.some((c) => !c.pin) && (
                  <p className="px-4 pt-2 text-[13px] text-fg-muted lg:px-0">
                    {nClimbs(climbs.filter((c) => !c.pin).length)} without a spot yet{kind === 'pending' ? '. Publishing spreads them along the wall until someone places them.' : '.'}
                  </p>
                )}
              </>
            ),
            wall: <WallTab slug={slug} wallId={w.id} climbs={climbs} colors={g.colors} kind={wallKind} />,
            gym: <GymTab slug={slug} colors={g.colors} kind={wallKind} />,
            setters: <SettersView cards={setterCards(climbs, staff, g.colors)} kind={wallKind} />,
            tags: <TagsView counts={tagCounts(climbs, gymTags)} group={tagGroup} onGroup={setTagGroup} />,
            photo: <PhotoTab slug={slug} wall={w} set={shown} role={g.role} />,
          }}
        />

        {/* The set's notes, in Plastic's grey box. Tapping it opens Edit set, where the notes are written. */}
        {/* An empty notes box is left off a phone; Edit set in ⋮ writes the notes. */}
        <div className={`px-4 py-3 lg:px-0 ${shown?.notes ? '' : 'max-lg:hidden'}`}>
          {g.runByVekt && shown ? (
            <button type="button" onClick={() => setEditingSet(true)} aria-label={shown.notes ? `Notes: ${shown.notes}. Edit` : 'Add notes'} className="block min-h-16 w-full whitespace-pre-wrap rounded-[14px] bg-white/[0.06] px-4 py-3 text-left text-[15px]">
              {shown.notes ?? <span className="text-fg-muted">Notes</span>}
            </button>
          ) : (
            <p className="min-h-16 whitespace-pre-wrap rounded-[14px] bg-white/[0.06] px-4 py-3 text-[15px]">{shown?.notes ?? <span className="text-fg-muted">Notes</span>}</p>
          )}
        </div>
        <WallRopeControls slug={slug} role={g.role} wall={w} set={shown} refresh={() => void refresh()} />

        {error && <p className="px-4 py-2 text-[15px] text-ink-vermilion-text lg:px-0" role="alert">{error}</p>}
        {notice && <p className="px-4 py-2 text-[15px] lg:px-0" role="status">{notice}</p>}

        {climbs.length > 0 && !swiping && (
          <ListBar filter={filter} onFilter={() => setFiltering(true)} sort={sort} onSort={setSort} dir={dir} onDir={() => setDir(dir === 'asc' ? 'desc' : 'asc')} hide={hide} onHide={setHide} count={rows.length} />
        )}
        {!swiping && <ul className="grid grid-cols-1 gap-3 px-4 py-4 md:grid-cols-2 lg:px-0 xl:grid-cols-3">
          {rows.map((c) => {
            const color = colors.get(c.colorId ?? '');
            const setters = c.setterIds.map((id) => staff.get(id)).filter((x): x is string => !!x);
            const pick = () => setPicked(toggleId(picked, c.id));
            // A gym Plastic still runs is read only: its cards' buttons do nothing.
            const idle = () => undefined;
            return (
              <li key={c.id} id={`climb-card-${c.id}`} className="scroll-mt-32">
                <ClimbCard
                  climb={{
                    id: c.id,
                    grade: gradeLabel(c.grade, wallKind),
                    hex: color?.hex ?? '#888888',
                    hex2: color?.hex2 ?? null,
                    setAt: c.dateSet,
                    wallName: name,
                    setterName: setters[0] ?? null, // the card's avatar is one person, as Plastic's is
                    hasTags: c.tags.length > 0,
                    hasMedia: mediaIds.has(c.id),
                    placed: c.pin !== null,
                    statusLabel: STATUS_NAMES[c.status] ?? `Status ${c.status}`,
                  }}
                  // In select mode a tap anywhere on the card picks it, as the checkbox does.
                  // In tag mode a tap puts the picked tag on or takes it off (before a tag is picked, it does nothing).
                  onOpen={tagMode ? () => tapTag(c) : selecting ? pick : g.runByVekt ? () => open(c.id) : idle}
                  onStatus={editable ? () => setStatusFor(c.id) : idle}
                  onMenu={g.runByVekt ? (at) => setCardMenu({ id: c.id, at }) : idle}
                  // Tag mode shows a checkbox only once a tag is picked.
                  // The avatar opens the climb page on its Setter row, only where a tap would open the full editor.
                  onSetter={g.runByVekt && !selecting && !tagMode && !quick(c) ? () => void navigate({ to: '/setter/$gym/climb/$climb', params: { gym: slug, climb: c.id }, search: { row: 'setter' } }) : undefined}
                  selectable={selecting || !!tagMode?.tag}
                  selected={tagMode?.tag ? hasTag(c, tagMode.tag, tagMode.pending) : picked.includes(c.id)}
                  onSelect={tagMode ? () => tapTag(c) : pick}
                  selectLabel={tagMode?.tag ? tagModeLabel(tagMode.tag, gymTags, climbLine(c)) : undefined}
                />
              </li>
            );
          })}
        </ul>}
        {shown && climbs.length === 0 && <Note>No climbs on this set.</Note>}
        {!swiping && shown && climbs.length > 0 && filtered.length === 0 && <Note>No climb matches the filter.</Note>}
        {!swiping && shown && filtered.length > 0 && rows.length === 0 && <Note>Every climb here is completed. Turn off Hide completed to see them.</Note>}
        {!shown && <Note>Nothing is up on this wall. Plan a reset to set it.</Note>}
        {stripped.length > 0 && <p className="px-4 pb-4 text-[13px] text-fg-muted lg:px-0">{stripped.length} stripped</p>}
      </div>

      <ZoneMenu
        at={menuAt}
        items={menuItems({
          runByVekt: g.runByVekt,
          kind,
          shown,
          pending: w.pending,
          hasClimbs: climbs.length > 0,
          phone: phone
            ? {
                selecting,
                tagging: tagMode !== null,
                canPick: editable && !!shown && climbs.length > 0,
                finished: publishable && finished >= 1 && finished < pendingClimbs.length ? finished : null,
                planDay: !!planDay,
              }
            : undefined,
          canDelete: g.role === 'admin',
        })}
        onPick={pick}
        onClose={() => setMenuAt(null)}
      />
      {deleting && shown && (
        <DeleteSheet
          set={shown}
          wallName={name}
          onClose={() => setDeleting(false)}
          onDone={() => {
            setDeleting(false);
            void refresh();
            if (!embedded) void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: w.id }, search: {} });
          }}
        />
      )}
      {filtering && <FilterSheet filter={filter} onChange={setFilter} onClose={() => setFiltering(false)} grades={usedGrades} statuses={usedStatuses} colorIds={[...new Set([...usedColors, ...filter.colorIds])]} colors={colors} setters={usedSetters} tags={withPicked(usedTags, filter.tags)} gymTags={gymTags} />}
      {stripBy && (
        <StripSheet
          by={stripBy.by}
          picked={stripBy.picked}
          onToggle={(v) => setStripBy({ ...stripBy, picked: toggleId(stripBy.picked, v) })}
          count={stripCount}
          busy={busy}
          onStrip={stripBulk}
          onClose={() => setStripBy(null)}
          colorIds={usedColors}
          colors={colors}
          tags={usedTags}
          gymTags={gymTags}
        />
      )}
      <CardMenu
        at={menuFor ? cardMenu!.at : null}
        title={menuFor ? climbTitle(menuFor) : ''}
        editable={editable}
        onPick={(what) => {
          const id = menuFor!.id;
          setCardMenu(null);
          if (what === 'open') open(id);
          else if (what === 'strip') strip([id]);
          else remove([id]);
        }}
        onClose={() => setCardMenu(null)}
      />
      {entry && <EntrySheet slug={slug} climbId={entry} onClose={() => setEntry(null)} />}
      {editingSet && shown && <SetEditSheet set={shown} onClose={() => setEditingSet(false)} onSaved={() => void refresh()} />}
      {statusFor && climbs.find((c) => c.id === statusFor) && (
        <StatusSheet
          climb={climbs.find((c) => c.id === statusFor)!}
          onClose={() => setStatusFor(null)}
          // Resolves to the refusal's line, or null once saved (the sheet then closes). The list is re-read either way.
          onPick={async (status) => {
            const c = climbs.find((x) => x.id === statusFor)!;
            const line = await saveStatus(c, status);
            // Saved or queued: an unplaced climb opens on Location, a finished untagged one on Tags. A refusal opens nothing.
            const row = line === null ? afterStatus(c, status) : null;
            if (row) {
              // offline the climb page can't fetch the climb, so it starts from the wall's copy with this change
              seedClimbPage(qc, c, { status, setterIds: statusEdit(c, status, myStaffId(me.data?.email, g.staff)).setterIds }, w);
              void navigate({ to: '/setter/$gym/climb/$climb', params: { gym: slug, climb: c.id }, search: { row } });
            }
            return line;
          }}
        />
      )}
      {tagging && <TagSheet count={picked.length} tags={gymTags} busy={busy} onApply={(add, remove) => void tag(add, remove)} onClose={() => setTagging(false)} />}
    </Shell>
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
      <Rows>
        {statusChoices(climb.status).map((o) => (
          <CheckRow key={o.status} title={o.name} checked={o.status === climb.status} disabled={busy} onTap={() => (o.status === climb.status ? onClose() : void pick(o.status))} />
        ))}
      </Rows>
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
        <Btn kind="fill" className="w-full" disabled={busy || !name.trim()} onClick={() => void save()}>
          Save
        </Btn>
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
