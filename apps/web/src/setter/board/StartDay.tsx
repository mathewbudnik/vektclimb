// Before the crew sets anything: an empty setting day as the map (docs/plan/setter-map-board.md). The oldest walls are
// lit as a suggestion, a tap puts a wall in or out, and one white tile starts the day: the plan is saved, and only then
// are the picked walls' standing climbs stripped, so a refusal on the plan never costs a climb.
import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { SetterDay, SetterFloor, SetterRopes } from '@vekt/shared';
import { KEYS, SetterError, call } from '../api';
import { kindOf } from '../apiRopes';
import { hasWeight, planFill, sizeOf, startsFromCurve } from '../autoPlan';
import { dayLabel, dayOfMs } from '../calendar';
import { GymFloorMap } from '../GymFloorMap';
import { planPayload, prefillOf, totalOf } from '../plan';
import { primary } from '../SetterShell';
import { chunked } from '../zone/zoneList';
import { Tile } from './Tile';
import { suggestToday } from './whiteboard';

type DayWall = SetterDay['walls'][number];

/**
 * Whether a wall keeps the plan it has on another day: only when that plan has coloured boulders. A plan of uncoloured
 * boulders, or none, counts as nothing, so the wall fills from the curve instead (the save keeps uncoloured boulders).
 */
export const keepsPlan = (w: DayWall): boolean => !startsFromCurve(w) && totalOf(prefillOf(w)) > 0;

/** The climbs a picked wall brings to the day: its kept plan's, else one for each climb up now. */
export const climbsFor = (w: DayWall): number => (keepsPlan(w) ? totalOf(prefillOf(w)) : w.live.length);

/**
 * Saves the plan for the picked walls, then strips the live climbs of the walls the save took, 100 to a request. A wall
 * that keeps its plan from another day (keepsPlan) moves it to this day as the Plan screen's save does: re-spreading it
 * from the curve would drop boulders setters already hold, and the save is refused. The rest fill from the curve. A wall
 * the save leaves out is never stripped.
 */
export async function startDay(slug: string, date: string, day: SetterDay, picked: string[], isRope: (wallId: string) => boolean, onSaved?: () => void): Promise<void> {
  const wallOf = (id: string) => day.walls.find((w) => w.id === id)!;
  const manual = Object.fromEntries(picked.map((id) => [id, keepsPlan(wallOf(id)) ? prefillOf(wallOf(id)) : {}]));
  const sizes = Object.fromEntries(picked.map((id) => [id, sizeOf(wallOf(id))]));
  const fill = planFill(day, manual, new Set(picked.filter((id) => !keepsPlan(wallOf(id)))), sizes, isRope);
  if (!fill) throw new SetterError(400, 'no_curve');
  const { plan } = planPayload(day, fill.counts);
  await call('PUT', `/gyms/${slug}/day/${date}`, { walls: Object.entries(plan).map(([wallId, distribution]) => ({ wallId, distribution })), rev: day.rev });
  onSaved?.();
  const ids = picked.filter((id) => plan[id]).flatMap((id) => wallOf(id).live.map((c) => c.id));
  for (const part of chunked(ids, 100)) await call('POST', '/climbs/strip', { ids: part });
}

export type Phase = 'idle' | 'working' | 'saved';

/**
 * One press of the tile. The phase goes to 'saved' once the plan is in and stays there when the strip fails, so the tile
 * cannot start the day twice even when the day can't be read again; only a failure before the plan is saved frees it.
 */
export async function pressStart(start: (onSaved: () => void) => Promise<void>, setPhase: (p: Phase) => void, onFail: () => void): Promise<void> {
  let saved = false;
  setPhase('working');
  try {
    await start(() => {
      saved = true;
      setPhase('saved');
    });
  } catch (e) {
    // A refusal shakes the tile; anything else is a bug, logged as well.
    if (!(e instanceof SetterError)) console.error(e);
    onFail();
  } finally {
    setPhase(saved ? 'saved' : 'idle');
  }
}

type Props = { slug: string; date: string; day: SetterDay; floor: SetterFloor; ropes: SetterRopes };

function Picker({ slug, date, day, floor, ropes }: Props) {
  const qc = useQueryClient();
  const isRope = (id: string) => kindOf(ropes, id) === 'rope';
  const [picked, setPicked] = useState<string[]>(() => suggestToday(day, day.staff.length, isRope));
  const [phase, setPhase] = useState<Phase>('idle');
  const busy = phase !== 'idle';
  const [shake, setShake] = useState(false);
  const eligible = useMemo(() => new Map(day.walls.filter((w) => !isRope(w.id) && w.live.length > 0).map((w) => [w.id, w])), [day.walls, ropes]);
  const focus = useMemo(() => new Set(picked), [picked]);
  const colors = useMemo(() => new Map(day.colors.map((c) => [c.id, c])), [day.colors]);
  const named = useMemo(() => {
    const names = new Map(day.walls.map((w) => [w.id, w.name]));
    return { ...floor, walls: floor.walls.map((w) => (names.has(w.id) ? { ...w, name: names.get(w.id)! } : w)) };
  }, [floor, day.walls]);

  const toggle = (raw: string) => {
    const id = raw.replace(/^name:/, '');
    if (busy || !eligible.has(id)) return;
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };
  const nameTag = (id: string) => {
    const w = eligible.get(id);
    if (!w) return null;
    // A plan for another day reads as the Plan screen reads it, on the line under the name; otherwise the wall's age.
    if (w.otherPending) return { node: null, chars: 0, line: `Planned for ${dayLabel(dayOfMs(w.otherPending.setDate), 'weekday')}: starting moves it here` };
    if (w.ageDays == null) return null;
    const text = `${Math.round(w.ageDays / 7)} wk`;
    return { node: <span data-age-weeks>{text}</span>, chars: text.length };
  };
  const climbs = picked.reduce((n, id) => n + (eligible.has(id) ? climbsFor(eligible.get(id)!) : 0), 0);
  const walls = `${picked.length} wall${picked.length === 1 ? '' : 's'}`;
  const start = async () => {
    if (busy || !picked.length) return;
    await pressStart(
      (onSaved) => startDay(slug, date, day, picked, isRope, onSaved),
      setPhase,
      () => {
        setShake(true);
        setTimeout(() => setShake(false), 400);
      },
    );
    await qc.invalidateQueries({ queryKey: KEYS.day(slug, date) });
  };

  return (
    <div className="relative h-full" data-start-day>
      <div className="absolute inset-0">
        <GymFloorMap
          floor={named}
          slug={slug}
          mapFirst
          focus={focus}
          chips={false}
          colors={colors}
          label={(_w, g) => (g === null ? 'V?' : `V${g}`)}
          nameOf={(n) => n}
          onWall={toggle}
          nameTag={nameTag}
          focusInset={[24, 96, 24, 110]}
          className="h-full"
        />
      </div>
      <Tile fill="#F2F2F3" ink="#121214" attr="data-start-tile" busy={busy || !picked.length} shaking={shake} onPress={() => void start()}>
        {picked.length ? `Start the day · ${walls} · ${climbs} climbs` : 'Start the day'}
      </Tile>
    </div>
  );
}

/**
 * Whether an empty day opens on the map picker: only for the gym's own today (`today`, from the due read; undefined while
 * it loads), with a curve, the map and the ropes loaded. Starting a day strips the picked walls at once, so no other date
 * ever offers it.
 */
export const showsPicker = (day: Pick<SetterDay, 'targets'>, date: string, today: string | undefined, floor?: SetterFloor, ropes?: SetterRopes): boolean =>
  date === today && hasWeight(day.targets) && !!floor && !!ropes;

/** The empty day: the map picker on the gym's today (showsPicker), else the old Plan this day link. */
export function NothingPlanned({ slug, date, today, day, floor, ropes }: Omit<Props, 'floor' | 'ropes'> & { today: string | undefined; floor?: SetterFloor; ropes?: SetterRopes }) {
  if (showsPicker(day, date, today, floor, ropes)) return <Picker slug={slug} date={date} day={day} floor={floor!} ropes={ropes!} />;
  return (
    <div className="flex flex-col items-start gap-4 px-4 py-6 lg:px-8">
      <p className="text-[15px]">Nothing is planned for {dayLabel(date, 'weekday')}.</p>
      <Link to="/setter/$gym/plan" params={{ gym: slug }} search={{ date }} className={primary}>
        Plan this day
      </Link>
    </div>
  );
}
