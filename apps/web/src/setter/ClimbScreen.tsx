// /setter/$gym/climb/$climb: every field of one climb, laid out as Plastic's climb dialog (Date set, status, ⋮, ×, then
// one row per field: ClimbRows). The Location row opens the wall in 3D with this climb's dot bright; a tap moves the spot. The Wall
// row moves the climb to another wall set the same day. A save carries the version it started from; if someone else saved first,
// nothing of theirs is overwritten: their climb comes back with this setter's changes put on top, to check and save again.
import { PLASTIC_ANGLE } from './GymFloorMap';
import { useBlocker, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { STATUS_NAMES, type ClimbEdit, type SetterClimb } from '@vekt/shared';
import { notYoursLine, statusChoices, wallBack } from './wallList';
import { SetterError, editOf, saveClimb, useMoveWalls, useRefreshSetter, useSetterClimb, useSetterGym, useSetterWall } from './api';
import { reapply } from './climb/reapply';
import { wallLabel } from './apiAdmin';
import { gradeLabel } from './grades';
import { useWallKind } from './apiRopes';
import { useGymTags } from './apiTags';
import { BottomAction } from '../design/foot';
import { ask } from '../design/confirm';
import { Note, SetterShell, primary, secondary } from './SetterShell';
import { ClimbRows, ClimbTop } from './climb/ClimbRows';
import { zoneAccent } from './WallView3D';
import { FeedbackRow } from './climb/FeedbackRow';
import { RouteFields } from './ropes/RouteFields';
import { ClimbMedia } from './media/ClimbMedia';
import { useWithWaiting } from './live/offlineQueue';
import { canFill } from './zone/afterStatus';

/** Leaving the climb page asks first: with changes not saved, not on the move a save makes, and only to another page. */
export const leaveAsks = (dirty: boolean, saved: boolean, from: string, to: string): boolean => dirty && !saved && from !== to;

export function ClimbScreen() {
  const { gym: slug, climb: climbId } = useParams({ strict: false }) as { gym: string; climb: string };
  const { row } = useSearch({ strict: false }) as { row?: 'setter' | 'location' | 'tags' };
  const navigate = useNavigate();
  // ?row= opens one row once; it is kept here and dropped from the URL, so a reload doesn't open the row again
  const [openRow] = useState(row ?? null);
  useEffect(() => {
    if (row) void navigate({ to: '.', search: {}, replace: true });
  }, [row, navigate]);
  const refresh = useRefreshSetter();
  const gym = useSetterGym(slug);
  const gymTags = useGymTags(slug).data ?? [];
  const climb = useSetterClimb(climbId);
  const wall = useSetterWall(climb.data?.wallId ?? '', undefined);
  const kind = useWallKind(slug, climb.data?.wallId);
  const moveWalls = useMoveWalls(climbId, !!climb.data && !climb.data.stripped);
  const [edit, setEdit] = useState<ClimbEdit | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'reapplied' | 'planned_in_day' | 'not_yours' | 'wall_not_in_day' | 'logged' | 'failed' | null>(null);
  const [refusal, setRefusal] = useState<string | undefined>();

  // The form fills once, from a copy fetched when the screen opened (an older cached one only with no signal). A background
  // refetch never replaces what the setter is typing; a newer save by someone else shows up as the conflict
  // message, and "Load their version" refills the form.
  const fresh = canFill(climb);
  const [latest] = useWithWaiting(climb.data ? [climb.data] : []); // with what this phone has saved but not sent yet
  const [base, setBase] = useState<SetterClimb | null>(null); // the copy the form was filled from
  const [kept, setKept] = useState<number | null>(null); // a newer version the setter chose to edit over
  useEffect(() => {
    if (latest && !edit && fresh) {
      setEdit(editOf(latest));
      setBase(latest);
    }
  }, [latest, edit, fresh]);

  // Track B: the climb is re-read every 10 s while the screen is visible. A newer version replaces an untouched form;
  // over a form with changes it asks first, so nothing anyone typed is overwritten without them choosing it.
  const refetch = climb.refetch;
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && void refetch(), 10_000);
    return () => clearInterval(t);
  }, [refetch]);
  const dirty = edit !== null && base !== null && JSON.stringify(edit) !== JSON.stringify(editOf(base));
  const theirs = climb.data && base && climb.data.version !== base.version ? climb.data : null;
  // Leaving with changes not saved asks first (D16). A move within this page (?row= dropped, a sheet's history entry)
  // never asks, and neither does the move a save makes back to the wall.
  const saved = useRef(false);
  useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (!leaveAsks(dirty, saved.current, current.pathname, next.pathname)) return false;
      return !(await ask('Leave without saving? Your changes to this climb are lost.', { yes: 'Leave', no: 'Stay', destructive: true, name: 'leave' }));
    },
    enableBeforeUnload: () => dirty && !saved.current,
  });
  useEffect(() => {
    if (theirs && !dirty) {
      setEdit(editOf(theirs));
      setBase(theirs);
    }
  }, [theirs, dirty]);
  const loadTheirs = () => {
    if (!theirs) return;
    setEdit(editOf(theirs));
    setBase(theirs);
    setProblem(null);
  };

  const pendingId = wall.data?.pending?.id;
  const back = { ...(climb.data ? wallBack(slug, climb.data.wallId, climb.data.setId, pendingId) : { to: `/setter/${slug}` }), label: 'Back to the wall' };
  if (gym.isPending || climb.isPending || !edit) {
    return <SetterShell title="Climb" back={back}>{climb.isError || gym.isError ? <Note>This climb couldn’t be loaded.</Note> : <Note>Loading…</Note>}</SetterShell>;
  }
  const g = gym.data!;
  const c = climb.data!;
  const colors = g.colors;
  // A rope wall's routes read 5.x and pick from the route scale.
  const color = colors.find((x) => x.id === edit.colorId);
  const set = <K extends keyof ClimbEdit>(k: K, v: ClimbEdit[K]) => setEdit({ ...edit, [k]: v });
  const sameSet = [wall.data?.current, wall.data?.pending].find((s) => s?.id === c.setId);
  const others = (sameSet?.climbs ?? []).filter((x) => x.id !== c.id && !x.stripped);
  // A climb in a planned set takes its colour and grade from the day's plan; while the wall loads that isn't known, so they wait.
  const planned = wall.isPending || wall.data?.pending?.id === c.setId; // if the wall can't be read the selects stay usable (the worker still refuses a planned slot)
  const holder = c.claimedBy ? g.staff.find((s) => s.id === c.claimedBy)?.name : undefined;
  // A stripped climb, or any climb in a gym Plastic still runs, can be read but not changed.
  const look = c.stripped || !g.runByVekt;

  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const done = await saveClimb(c.id, edit);
      await refresh();
      saved.current = true;
      void navigate(wallBack(slug, done.wallId, done.setId, pendingId));
    } catch (e) {
      const code = e instanceof SetterError ? e.code : '';
      setRefusal(notYoursLine(e) ?? undefined);
      if (code === 'stale') {
        // Someone else saved first: show their climb with this setter's changes on top, to check and save again.
        const fresh = (await climb.refetch()).data;
        if (fresh && base) {
          setEdit(reapply(base, edit, fresh));
          setBase(fresh);
          setProblem('reapplied');
        } else setProblem('failed');
      } else setProblem(code === 'planned_in_day' || code === 'not_yours' || code === 'wall_not_in_day' || code === 'logged' ? code : 'failed');
    } finally {
      setBusy(false);
    }
  };
  const reload = async () => {
    setProblem(null);
    await refresh();
    const fresh = await climb.refetch();
    if (fresh.data) {
      setEdit(editOf(fresh.data));
      setBase(fresh.data);
    }
  };

  return (
    <SetterShell
      gym={{ slug: g.slug, name: g.name, role: g.role }}
      title={`${color?.name ?? 'Climb'} ${gradeLabel(edit.grade, kind)}`}
      back={back}
    >
      {g.runByVekt && (
        <BottomAction>
          <button type="button" className={`${primary} w-full`} disabled={busy || c.stripped} onClick={save}>
            Save climb
          </button>
        </BottomAction>
      )}
      {theirs && dirty && kept !== theirs.version && problem !== 'reapplied' && (
        <div className="mx-4 mb-3 flex flex-col gap-2 rounded-[16px] bg-white/[0.06] p-4 lg:mx-8" role="alert">
          <p className="text-[15px] font-semibold">Someone else changed this climb.</p>
          <p className="text-[15px]">Load theirs to see it (your changes here are dropped), or keep editing. Saving over theirs will be refused, so nothing of theirs is lost.</p>
          <div className="flex gap-2">
            <button type="button" className={secondary} onClick={loadTheirs}>
              Load theirs
            </button>
            <button type="button" className={secondary} onClick={() => setKept(theirs.version)}>
              Keep editing
            </button>
          </div>
        </div>
      )}
      {problem === 'reapplied' && (
        <div className="mx-4 mb-3 flex flex-col gap-2 rounded-[16px] bg-white/[0.06] p-4 lg:mx-8" role="alert">
          <p className="text-[15px] font-semibold">Someone else saved this climb after you opened it.</p>
          <p className="text-[15px]">This is their version with your changes put back on top. Check it and save again.</p>
          <button type="button" className={`${secondary} self-start`} onClick={reload}>
            Drop my changes
          </button>
        </div>
      )}
      {problem === 'logged' && <p className="px-4 py-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">Climbers have logged this climb since you opened it, so it stays on its wall. If it’s on the wrong wall, strip it here and add it on the right one.</p>}
      {problem === 'wall_not_in_day' && <p className="px-4 py-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">That wall no longer has a set from the same day. Pick another wall.</p>}
      {problem === 'planned_in_day' && <p className="px-4 py-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">This climb’s color and grade come from the day’s plan. Change them in Plan a day.</p>}
      {problem === 'not_yours' && <p className="px-4 py-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">{refusal ?? (holder ? `This one is ${holder}’s.` : 'This one is someone else’s.')}</p>}
      {problem === 'failed' && <p className="px-4 py-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">That didn’t save. Check your connection and try again.</p>}
      {c.stripped && <Note>This climb has been stripped. It can be read but not changed.</Note>}
      {!g.runByVekt && <Note>Read only: this gym’s climbs still come from Plastic.</Note>}

      <div className="mx-auto flex w-full max-w-xl flex-col gap-2 px-5 py-3 lg:py-6">
        <ClimbTop
          dateSet={edit.dateSet}
          onDate={look ? undefined : (ms) => set('dateSet', ms)}
          status={{ value: edit.status, name: STATUS_NAMES[edit.status] ?? `Status ${edit.status}` }}
          statusChoices={look ? undefined : statusChoices(c.status)}
          onStatus={(n) => set('status', n)}
          menu={[{ label: 'Load the latest version', disabled: dirty, onClick: () => void reload() }]}
        />
        <ClimbRows
          climbId={c.id}
          initiallyOpen={openRow}
          value={edit}
          set={(k, v) => setEdit({ ...edit, [k]: v })}
          colors={colors}
          staff={g.staff}
          tags={gymTags}
          kind={kind}
          readOnly={look}
          planned={planned}
          wall={wall.data ? { polyline: wall.data.polyline, zone: wall.data.zone, pads: wall.data.pads, parts: wall.data.parts, angle: PLASTIC_ANGLE, accent: zoneAccent(slug, wall.data.name) } : null}
          others={others.map((x) => {
            const xc = colors.find((k) => k.id === x.colorId);
            return { id: x.id, pin: x.pin, hex: xc?.hex ?? '#888888', hex2: xc?.hex2 ?? null, label: gradeLabel(x.grade, kind) };
          })}
          media={<ClimbMedia slug={slug} climb={c} readOnly={look} />}
          feedback={<FeedbackRow slug={slug} climbId={c.id} stripped={c.stripped} />}
          move={
            wall.data
              ? {
                  wallId: edit.wallId ?? c.wallId,
                  // Names as climbers say them ("Zone 13" is Comp Wall 13), like the rest of the setter screens.
                  home: { id: c.wallId, name: wallLabel(slug, wall.data.name) },
                  choices: moveWalls.isError || (moveWalls.isPaused && !moveWalls.data) ? [] : (moveWalls.data?.walls.map((w) => ({ ...w, name: wallLabel(slug, w.name) })) ?? null),
                  logged: moveWalls.data?.logged,
                  // Back on its own wall it gets its spot back; on another wall the spot is cleared, to be placed after saving.
                  onWall: (id) => setEdit({ ...edit, wallId: id, pin: id === c.wallId ? (base?.pin ?? null) : null }),
                }
              : undefined
          }
        />
        <RouteFields slug={slug} wallId={c.wallId} climb={c} readOnly={look} onSaved={() => void refresh()} />
      </div>
    </SetterShell>
  );
}
