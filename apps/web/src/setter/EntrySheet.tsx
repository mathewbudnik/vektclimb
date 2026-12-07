// Finish a climb at the wall from one sheet: tap its spot on the wall drawing, tap its style chips, Done. Done saves the
// spot and tags in one save carrying the climb's version and makes the climb Complete. Everything else the full editor
// has sits under "More". It opens over the board or the wall list; the colour and grade are shown, already set. In a
// pending set a slot someone else holds is shown read only.
import { useEffect, useState } from 'react';
import { type SetterClimb } from '@vekt/shared';
import { pill } from '../design/pill';
import { openingAngle } from '../map/camera';
import { SetterError, saveClimb, useRefreshSetter, useSetterClimb, useSetterGym, useSetterMe, useSetterWall } from './api';
import { Sheet } from './board/PoolSheet';
import { chip, fromDay, input, toDay, Field, Scale } from './ClimbScreen';
import { doneEdit } from './entry';
import { gradeLabel } from './grades';
import { primary } from './SetterShell';
import { StyleChips } from './StyleChips';
import { Swatch } from './Swatch';
import { WallView3D } from './WallView3D';

type Props = { slug: string; climbId: string; onClose: () => void };
type Problem = 'stale' | 'not_yours' | 'failed' | null;
type Pt = [number, number];

const MESSAGES: Record<Exclude<Problem, null>, string> = {
  stale: 'Someone else changed this climb. Here’s the latest.',
  not_yours: 'That climb isn’t yours.',
  failed: 'That didn’t save. Check your connection and try again.',
};

export function EntrySheet({ slug, climbId, onClose }: Props) {
  const refresh = useRefreshSetter();
  const gym = useSetterGym(slug);
  const me = useSetterMe();
  const climb = useSetterClimb(climbId);
  const wall = useSetterWall(climb.data?.wallId ?? '');
  const [pin, setPin] = useState<Pt | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [more, setMore] = useState<Partial<SetterClimb>>({});
  const [loaded, setLoaded] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);

  // The sheet fills once, from a copy fetched when it opened (never an older cached one); a background refetch
  // doesn't replace what the setter has tapped. A stale save refills it from the latest.
  const fresh = climb.isFetchedAfterMount && !climb.isFetching;
  useEffect(() => {
    if (climb.data && !loaded && fresh) {
      setPin(climb.data.pin);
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
  const myId = g.staff.find((s) => s.email.toLowerCase() === me.data!.email.toLowerCase())?.id;
  const pending = wall.data.pending?.id === c.setId;
  const heldBy = pending && c.claimedBy && c.claimedBy !== myId && g.role !== 'admin' ? c.claimedBy : null;
  const holderName = heldBy ? (g.staff.find((s) => s.id === heldBy)?.name ?? 'someone else') : null;
  const editable = !heldBy && !c.stripped;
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
      await saveClimb(c.id, doneEdit(c, { pin, tags }));
      await refresh();
      onClose();
    } catch (e) {
      if (e instanceof SetterError && e.status === 409) {
        await refresh();
        const latest = await climb.refetch();
        if (latest.data) {
          setPin(latest.data.pin);
          setTags(latest.data.tags);
          setMore({});
        }
        setProblem('stale');
      } else setProblem(e instanceof SetterError && e.code === 'not_yours' ? 'not_yours' : 'failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet label="Finish climb" onClose={onClose}>
      <h2 className="flex items-center gap-2 text-[17px] font-semibold">
        <Swatch color={color} />
        {color?.name ?? 'No colour'} {gradeLabel(c.grade)}
      </h2>
      {holderName && <p className="text-[15px] text-ink-vermilion-text">This one is {holderName}’s.</p>}
      {c.stripped && <p className="text-[15px] text-fg-muted">This climb has been stripped. It can be read but not changed.</p>}
      {problem && <p className="text-[15px] text-ink-vermilion-text" role="alert">{MESSAGES[problem]}</p>}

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
          onPick={editable ? setPin : undefined}
        />
      </div>
      {editable && <p className="text-[13px] text-fg-muted">{pin ? 'Tap the wall or the floor to move the spot.' : 'Tap the wall or the floor where it starts.'}</p>}

      <StyleChips value={tags} onChange={setTags} disabled={!editable} />

      {editable && (
        <>
          <button type="button" className="min-h-11 self-start text-[15px] font-semibold text-fg-muted" aria-expanded={showMore} onClick={() => setShowMore(!showMore)}>
            {showMore ? 'Less' : 'More'}
          </button>
          {showMore && (
            <div className="flex flex-col gap-4">
              <fieldset className="flex flex-col gap-2">
                <legend className="pb-1 text-[15px] font-semibold">Setters</legend>
                <div className="flex flex-wrap gap-2">
                  {g.staff.map((s) => (
                    <button key={s.id} type="button" className={chip} aria-pressed={c.setterIds.includes(s.id)} onClick={() => put('setterIds', c.setterIds.includes(s.id) ? c.setterIds.filter((x) => x !== s.id) : [...c.setterIds, s.id])}>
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
                <button type="button" className={chip} aria-pressed={c.gem} onClick={() => put('gem', !c.gem)}>Gem</button>
                <button type="button" className={chip} aria-pressed={c.benchmark} onClick={() => put('benchmark', !c.benchmark)}>Benchmark</button>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-4">
                <Scale label="Risk" value={c.risk} onChange={(n) => put('risk', n)} />
                <Scale label="Intensity" value={c.intensity} onChange={(n) => put('intensity', n)} />
                <Scale label="Complexity" value={c.complexity} onChange={(n) => put('complexity', n)} />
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

      <div className="sticky -bottom-5 -mx-5 -mb-5 flex gap-2 border-t border-hair bg-bg px-5 py-3">
        <button type="button" className={pill} onClick={onClose}>
          {editable ? 'Cancel' : 'Close'}
        </button>
        {editable && (
          <button type="button" className={`${primary} flex-1`} disabled={busy} onClick={() => void done()}>
            Done
          </button>
        )}
      </div>
    </Sheet>
  );
}
