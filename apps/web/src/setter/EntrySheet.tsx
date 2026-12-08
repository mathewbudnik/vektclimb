// Finish a climb at the wall from one sheet: tap its style chips, Done. Its spot on the wall drawing is already there: a
// climb in a stretch is placed by the app (round 4), and moving the spot by hand is a correction under "More". Done saves
// the spot and tags in one save carrying the climb's version and makes the climb Complete. Everything else the full
// editor has sits under "More". It opens over the board or the wall list; the colour and grade are shown, already set. In a
// pending set a slot someone else holds is shown read only.
import { useEffect, useState } from 'react';
import { type SetterClimb } from '@vekt/shared';
import { pill } from '../design/pill';
import { openingAngle } from '../map/camera';
import { SetterError, myStaffId, useRefreshSetter, useSetterClimb, useSetterGym, useSetterMe, useSetterWall, wallLabel } from './api';
import { sendOrQueue } from './live/offlineQueue';
import { doneEdit, heldBy, isDirty, spotOf } from './entry';
import { notYoursLine } from './wallList';
import { chipTall, fromDay, input, toDay, Field, Scale } from './fields';
import { gradeLabel } from './grades';
import { primary } from './SetterShell';
import { Sheet } from './Sheet';
import { StyleChips } from './StyleChips';
import { Swatch } from './Swatch';
import { WallView3D } from './WallView3D';
import { kindOf, useSetterRopes } from './apiRopes';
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
  const me = useSetterMe();
  const climb = useSetterClimb(climbId);
  const wall = useSetterWall(climb.data?.wallId ?? '');
  // The spot tapped in this sheet, if any. Without one, Done sends the climb's own spot, so a move made while the sheet is open is kept.
  const [tapped, setTapped] = useState<Pt | null>(null);
  const [placing, setPlacing] = useState(false);
  const ropes = useSetterRopes(slug).data;
  const [tags, setTags] = useState<string[]>([]);
  const [more, setMore] = useState<Partial<SetterClimb>>({});
  const [loaded, setLoaded] = useState(false);
  const [showMore, setShowMore] = useState(false);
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
  const color = g.colors.find((k) => k.id === c.colorId);
  const pin = spotOf(c, tapped);
  const myId = myStaffId(me.data.email, g.staff);
  const pending = wall.data.pending?.id === c.setId;
  const holder = heldBy({ claimedBy: c.claimedBy, pending, myId, admin: g.role === 'admin' });
  const holderName = holder ? (g.staff.find((s) => s.id === holder)?.name ?? 'someone else') : null;
  const editable = !holder && !c.stripped;
  // Closing with taps that aren't saved asks first.
  const requestClose = () => (editable && isDirty(climb.data!, { pin, tags, more }) ? setConfirming(true) : onClose());
  const sameSet = [wall.data.current, wall.data.pending].find((s) => s?.id === c.setId);
  const others = (sameSet?.climbs ?? []).filter((x) => x.id !== c.id && !x.stripped);
  const dot = (x: SetterClimb, at: Pt | null) => {
    const k = g.colors.find((kk) => kk.id === x.colorId);
    return { id: x.id, pin: at, hex: k?.hex ?? '#888888', hex2: k?.hex2 ?? null, label: gradeLabel(x.grade) };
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
        climb: `${color?.name.toLowerCase() ?? 'unpainted'} ${gradeLabel(c.grade)} on ${wallLabel(slug, wall.data!.name)}`,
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
        <button type="button" className={`${pill} flex-1`} onClick={() => setConfirming(false)}>
          Keep editing
        </button>
        <button type="button" className={`${pill} flex-1`} onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  ) : (
    <div className="flex gap-2">
      <button type="button" className={pill} onClick={requestClose}>
        {editable ? 'Cancel' : 'Close'}
      </button>
      <CameraButton slug={slug} climb={c} readOnly={!editable} />
      {editable && (
        <button type="button" className={`${primary} flex-1`} disabled={busy} onClick={() => void done()}>
          Done
        </button>
      )}
    </div>
  );

  return (
    <Sheet label="Finish climb" onClose={requestClose} footer={footer}>
      <h2 className="flex items-center gap-2 text-[17px] font-semibold">
        <Swatch color={color} />
        {color?.name ?? 'No colour'} {gradeLabel(c.grade, kindOf(ropes, c.wallId))}
      </h2>
      {holderName && <p className="text-[15px] text-ink-vermilion-text">This one is {holderName}’s.</p>}
      {c.stripped && <p className="text-[15px] text-fg-muted">This climb has been stripped. It can be read but not changed.</p>}
      {problem && <p className="text-[15px] text-ink-vermilion-text" role="alert">{(problem === 'not_yours' && refusal) || MESSAGES[problem]}</p>}
      {slot?.warnings.map((w) => (
        <p key={w} className="text-[15px] text-ink-vermilion-text">{w}</p>
      ))}
      {slot?.refusal && <p className="text-[15px] font-semibold text-ink-vermilion-text" role="alert">{slot.refusal}</p>}

      <div className="-mx-5">
        <WallView3D
          compact
          polyline={wall.data.polyline}
          zone={wall.data.zone}
          pads={wall.data.pads}
          parts={wall.data.parts}
          angle={openingAngle(slug)}
          selectedId={c.id}
          climbs={[...others.map((x) => dot(x, x.pin)), dot(c, pin)]}
          onPick={editable && placing ? setTapped : undefined}
        />
      </div>
      {editable && placing && <p className="text-[13px] text-fg-muted">Tap the wall or the floor to move the spot.</p>}

      <StyleChips value={tags} onChange={setTags} disabled={!editable} />

      {slot && editable && (
        <div className="flex gap-2">
          <button type="button" className={`${pill} flex-1`} disabled={slot.busy || !slot.canLeft} onClick={() => slot.move(-1)}>
            Move left
          </button>
          <button type="button" className={`${pill} flex-1`} disabled={slot.busy || !slot.canRight} onClick={() => slot.move(1)}>
            Move right
          </button>
          <button type="button" className={pill} disabled={slot.busy} onClick={slot.release}>
            Release
          </button>
        </div>
      )}
      {slot && editable && <SwapButton slug={slug} climb={c} onDone={onClose} />}

      <RouteFields slug={slug} wallId={c.wallId} climb={c} readOnly={!editable} onSaved={() => void refresh()} />

      {editable && (
        <>
          <button type="button" className="min-h-11 self-start text-[15px] font-semibold text-fg-muted" aria-expanded={showMore} onClick={() => setShowMore(!showMore)}>
            {showMore ? 'Less' : 'More'}
          </button>
          {showMore && (
            <div className="flex flex-col gap-4">
              <button type="button" className={`${chipTall} self-start`} aria-pressed={placing} onClick={() => setPlacing(!placing)}>
                {pin ? 'Move the spot' : 'Place the spot'}
              </button>
              <fieldset className="flex flex-col gap-2">
                <legend className="pb-1 text-[15px] font-semibold">Setters</legend>
                <div className="flex flex-wrap gap-2">
                  {g.staff.map((s) => (
                    <button key={s.id} type="button" className={chipTall} aria-pressed={c.setterIds.includes(s.id)} onClick={() => put('setterIds', c.setterIds.includes(s.id) ? c.setterIds.filter((x) => x !== s.id) : [...c.setterIds, s.id])}>
                      {s.name}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Name">
                  <input className={input} maxLength={60} value={c.name ?? ''} onChange={(e) => put('name', e.target.value || null)} />
                </Field>
                <Field label="Points">
                  <input className={input} inputMode="numeric" value={c.points ?? ''} onChange={(e) => put('points', e.target.value === '' ? null : Math.min(10000, Number(e.target.value.replace(/\D/g, ''))))} />
                </Field>
              </div>
              <div className="flex gap-2">
                <button type="button" className={chipTall} aria-pressed={c.gem} onClick={() => put('gem', !c.gem)}>Gem</button>
                <button type="button" className={chipTall} aria-pressed={c.benchmark} onClick={() => put('benchmark', !c.benchmark)}>Benchmark</button>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-4">
                <Scale tall label="Risk" value={c.risk} onChange={(n) => put('risk', n)} />
                <Scale tall label="Intensity" value={c.intensity} onChange={(n) => put('intensity', n)} />
                <Scale tall label="Complexity" value={c.complexity} onChange={(n) => put('complexity', n)} />
              </div>
              <Field label="Notes">
                <textarea className={`${input} min-h-24 py-2`} maxLength={500} value={c.notes ?? ''} onChange={(e) => put('notes', e.target.value || null)} />
              </Field>
              <Field label="Date set">
                <input className={input} type="date" value={toDay(c.dateSet)} onChange={(e) => put('dateSet', fromDay(e.target.value))} />
              </Field>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}
