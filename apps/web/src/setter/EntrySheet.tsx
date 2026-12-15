// Finish a climb at the wall from one sheet, laid out as Plastic's climb dialog: Date set, status, ⋮ and × on top, then a
// row each for colour + grade, Setter, Notes, Location, Media, Tags, Points, Benchmark, Gem and Name (ClimbRows). Tags
// start open, since tapping style chips then Done is the usual finish. A climb in a stretch already has its spot (the app
// places it, round 4); the Location row moves it. Done saves the spot, tags and every changed row in one save carrying
// the climb's version and makes the climb Complete. In a pending set a slot someone else holds is shown read only, and
// colour and grade come from the day's plan. The slot's Move left, Move right and Release sit in ⋮. Swap and Change
// (round 4) open over this sheet; when one lands, this sheet stays open showing the new pair, with unsaved taps kept.
import { useEffect, useState } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { STATUS_NAMES, type SetterClimb } from '@vekt/shared';
import { openingAngle } from '../map/camera';
import { useGymTags } from './apiTags';
import { SetterError, myStaffId, useRefreshSetter, useSetterClimb, useSetterGym, useSetterMe, useSetterWall, wallLabel } from './api';
import { sendOrQueue } from './live/offlineQueue';
import { afterSwap, doneEdit, heldBy, isDirty, spotOf } from './entry';
import { notYoursLine } from './wallList';
import { climbName, gradeLabel } from './grades';
import { useWallKind } from './apiRopes';
import { Btn } from './fields';
import { Sheet } from './Sheet';
import { ClimbRows, ClimbTop, type MenuItem, type SetField } from './climb/ClimbRows';
import { ClimbMedia } from './media/ClimbMedia';
import { RouteFields } from './ropes/RouteFields';
import { CameraButton } from './media/CameraButton';
import { SwapButton } from './swaps/SwapButton';

/** On the board, for a slot you hold: its warnings and the slot controls, so tap chip, tap the wall, Done finishes it. */
export type SlotControls = { warnings: string[]; busy: boolean; refusal: string | null; canLeft: boolean; canRight: boolean; move: (dir: -1 | 1) => void; release: () => void };
type Props = { slug: string; climbId: string; onClose: () => void; slot?: SlotControls };
type Problem = 'stale' | 'not_yours' | 'failed' | null;
type Pt = [number, number];

const MESSAGES: Record<Exclude<Problem, null>, string> = {
  stale: 'Someone else changed this climb. Here’s the latest.',
  not_yours: 'This one is someone else’s.',
  failed: 'That didn’t save. Check your connection and try again.',
};

export function EntrySheet({ slug, climbId, onClose, slot }: Props) {
  const refresh = useRefreshSetter();
  const gym = useSetterGym(slug);
  const gymTags = useGymTags(slug).data ?? [];
  const me = useSetterMe();
  const climb = useSetterClimb(climbId);
  const wall = useSetterWall(climb.data?.wallId ?? '');
  // The spot tapped in this sheet, if any. Without one, Done sends the climb's own spot, so a move made while the sheet is open is kept.
  const [tapped, setTapped] = useState<Pt | null>(null);
  const kind = useWallKind(slug, climb.data?.wallId);
  const [tags, setTags] = useState<string[]>([]);
  const [more, setMore] = useState<Partial<SetterClimb>>({});
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const [refusal, setRefusal] = useState<string | undefined>();
  const [confirming, setConfirming] = useState(false);

  // The sheet fills once, from a copy fetched when it opened (never an older cached one); a background refetch
  // doesn't replace what the setter has tapped. A stale save refills it from the latest. With no connection the read
  // waits ("paused"), so the copy the board kept is used: Done is then kept on the phone.
  const fresh = (climb.isFetchedAfterMount || climb.fetchStatus === 'paused') && !climb.isFetching;
  useEffect(() => {
    if (climb.data && !loaded && fresh) {
      setTags(climb.data.tags);
      setLoaded(true);
    }
  }, [climb.data, loaded, fresh]);

  if (!gym.data || !me.data || !climb.data || !wall.data || !loaded) {
    return (
      <Sheet label="Finish climb" onClose={onClose}>
        <p className="text-[15px] text-fg-muted">{climb.isError || gym.isError || wall.isError ? 'This climb couldn’t be loaded.' : 'Loading…'}</p>
      </Sheet>
    );
  }
  const g = gym.data;
  const c: SetterClimb = { ...climb.data, ...more };
  const pin = spotOf(c, tapped);
  const myId = myStaffId(me.data.email, g.staff);
  const pending = wall.data.pending?.id === c.setId;
  const holder = heldBy({ claimedBy: c.claimedBy, pending, myId, admin: g.role === 'admin' });
  const holderName = holder ? (g.staff.find((s) => s.id === holder)?.name ?? 'someone else') : null;
  const editable = !holder && !c.stripped;
  // Closing with taps that aren't saved asks first.
  const dirty = editable && isDirty(climb.data!, { pin, tags, more });
  const requestClose = () => (dirty ? setConfirming(true) : onClose());
  // The sheet's own Close, the scrim and Escape ask the same question before the sheet moves, so it stays up showing it.
  const mayClose = () => {
    if (!dirty) return true;
    setConfirming(true);
    return false;
  };
  const sameSet = [wall.data.current, wall.data.pending].find((s) => s?.id === c.setId);
  const others = (sameSet?.climbs ?? []).filter((x) => x.id !== c.id && !x.stripped);
  const dot = (x: SetterClimb, at: Pt | null) => {
    const k = g.colors.find((kk) => kk.id === x.colorId);
    return { id: x.id, pin: at, hex: k?.hex ?? '#888888', hex2: k?.hex2 ?? null, label: gradeLabel(x.grade, kind) };
  };
  const put = <K extends keyof SetterClimb>(k: K, v: SetterClimb[K]) => setMore({ ...more, [k]: v });

  const done = async () => {
    setBusy(true);
    setProblem(null);
    try {
      // At the wall with no signal, Done is kept on the phone and sent when the connection is back.
      const sent = await sendOrQueue({
        method: 'PUT',
        path: `/climbs/${c.id}`,
        body: doneEdit(c, { pin, tags }, myId),
        what: 'Done',
        climb: climbName(c, new Map(g.colors.map((k) => [k.id, k])), kind, wallLabel(slug, wall.data!.name)),
        climbId: c.id,
        slug,
      });
      if (sent.queued) {
        setBusy(false);
        onClose();
        return;
      }
    } catch (e) {
      if (e instanceof SetterError && e.status === 409) {
        await refresh().catch(() => undefined);
        const latest = await climb.refetch();
        if (latest.data) {
          setTapped(null);
          setTags(latest.data.tags);
          setMore({});
        }
        setProblem('stale');
      } else {
        setRefusal(notYoursLine(e) ?? undefined);
        setProblem(e instanceof SetterError && e.code === 'not_yours' ? 'not_yours' : 'failed');
      }
      setBusy(false);
      return;
    }
    // The save landed. A failed re-read afterwards is not a failed save, and the sheet closes either way.
    await refresh().catch(() => undefined);
    setBusy(false);
    onClose();
  };

  const footer = confirming ? (
    <div className="flex flex-col gap-2" role="alert">
      <p className="text-[15px] font-semibold">Close without saving?</p>
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={() => setConfirming(false)}>
          Keep editing
        </Btn>
        <Btn kind="danger" className="flex-1" onClick={onClose}>
          Close
        </Btn>
      </div>
    </div>
  ) : editable ? (
    <div className="flex gap-2">
      <CameraButton slug={slug} climb={c} readOnly={false} />
      <Btn kind="fill" className="flex-1" disabled={busy} onClick={() => void done()}>
        <RemixIcon name="check" className="size-5" />
        Done
      </Btn>
    </div>
  ) : // A climb that can only be read has nothing to do at the foot: the header's Close is the way out.
  undefined;

  const rowSet: SetField = (k, v) => {
    if (k === 'pin') setTapped(v as Pt | null);
    else if (k === 'tags') setTags(v as string[]);
    else put(k, v as SetterClimb[typeof k]);
  };
  const menu: MenuItem[] =
    slot && editable
      ? [
          { label: 'Move left', disabled: slot.busy || !slot.canLeft, onClick: () => slot.move(-1) },
          { label: 'Move right', disabled: slot.busy || !slot.canRight, onClick: () => slot.move(1) },
          { label: 'Release', disabled: slot.busy, onClick: slot.release },
        ]
      : [];

  return (
    <Sheet label="Finish climb" onClose={onClose} onRequestClose={mayClose} footer={footer}>
      <ClimbTop
        dateSet={c.dateSet}
        onDate={editable ? (ms) => put('dateSet', ms) : undefined}
        status={{ value: c.status, name: STATUS_NAMES[c.status] ?? `Status ${c.status}` }}
        menu={menu}
        onClose={requestClose}
      />
      {holderName && <p className="text-[15px] text-ink-vermilion-text">This one is {holderName}’s.</p>}
      {c.stripped && <p className="text-[15px] text-fg-muted">This climb has been stripped. It can be read but not changed.</p>}
      {problem && <p className="text-[15px] text-ink-vermilion-text" role="alert">{(problem === 'not_yours' && refusal) || MESSAGES[problem]}</p>}
      {slot?.warnings.map((w) => (
        <p key={w} className="text-[15px] text-ink-vermilion-text">{w}</p>
      ))}
      {slot?.refusal && <p className="text-[15px] font-semibold text-ink-vermilion-text" role="alert">{slot.refusal}</p>}

      <ClimbRows
        climbId={c.id}
        value={{ ...c, pin, tags }}
        set={rowSet}
        colors={g.colors}
        staff={g.staff}
        tags={gymTags}
        kind={kind}
        readOnly={!editable}
        planned={pending}
        wall={{ polyline: wall.data.polyline, zone: wall.data.zone, pads: wall.data.pads, parts: wall.data.parts, angle: openingAngle(slug) }}
        others={others.map((x) => dot(x, x.pin))}
        media={<ClimbMedia slug={slug} climb={c} readOnly={!editable} />}
        initiallyOpen="tags"
      />

      {/* After a swap or change the sheet stays open on the climb's new pair (already re-read), unsaved taps kept. */}
      {slot && editable && <SwapButton slug={slug} climb={c} onDone={() => setMore(afterSwap)} />}

      <RouteFields slug={slug} wallId={c.wallId} climb={c} readOnly={!editable} onSaved={() => void refresh()} />
    </Sheet>
  );
}
