// Before the crew sets anything: an empty setting day as the map (docs/plan/setter-map-board.md). The oldest walls are
// lit as a suggestion, a tap puts a wall in or out, and one white tile starts the day: the plan is saved, and only then
// are the picked walls' standing climbs stripped, so a refusal on the plan never costs a climb.
import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { SetterDay, SetterFloor, SetterRopes } from '@vekt/shared';
import { KEYS, call } from '../api';
import { kindOf } from '../apiRopes';
import { hasWeight, planFill, sizeOf } from '../autoPlan';
import { dayLabel } from '../calendar';
import { GymFloorMap } from '../GymFloorMap';
import { planPayload } from '../plan';
import { primary } from '../SetterShell';
import { chunked } from '../zone/zoneList';
import { suggestToday } from './whiteboard';

/** Saves the plan for the picked walls from the gym's curve, then strips each one's live climbs, 100 to a request. */
export async function startDay(slug: string, date: string, day: SetterDay, picked: string[], isRope: (wallId: string) => boolean, onSaved?: () => void): Promise<void> {
  const manual = Object.fromEntries(picked.map((id) => [id, {}]));
  const sizes = Object.fromEntries(picked.map((id) => [id, sizeOf(day.walls.find((w) => w.id === id)!)]));
  const fill = planFill(day, manual, new Set(picked), sizes, isRope);
  if (!fill) throw new Error('no_curve');
  const { plan } = planPayload(day, fill.counts);
  await call('PUT', `/gyms/${slug}/day/${date}`, { walls: Object.entries(plan).map(([wallId, distribution]) => ({ wallId, distribution })), rev: day.rev });
  onSaved?.();
  const ids = picked.flatMap((id) => day.walls.find((w) => w.id === id)?.live.map((c) => c.id) ?? []);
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
  } catch {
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
    if (!w || w.ageDays == null) return null;
    const text = `${Math.round(w.ageDays / 7)} wk`;
    return { node: <span data-age-weeks>{text}</span>, chars: text.length };
  };
  const climbs = picked.reduce((n, id) => n + (eligible.get(id)?.live.length ?? 0), 0);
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
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-3 pb-[max(16px,env(safe-area-inset-bottom))]">
        <button
          type="button"
          data-start-tile
          disabled={busy || !picked.length}
          onClick={() => void start()}
          className={`vekt-press pointer-events-auto h-[52px] w-full max-w-[400px] rounded-[16px] bg-[#F2F2F3] px-5 text-[16px] font-medium text-[#121214] disabled:opacity-60 ${shake ? 'vekt-shake' : ''}`}
        >
          {picked.length ? `Start the day · ${walls} · ${climbs} climbs` : 'Start the day'}
        </button>
      </div>
    </div>
  );
}

/** The empty day: the map picker when the gym has a curve and the map and ropes have loaded, else the old Plan this day link. */
export function NothingPlanned({ slug, date, day, floor, ropes }: Omit<Props, 'floor' | 'ropes'> & { floor?: SetterFloor; ropes?: SetterRopes }) {
  if (hasWeight(day.targets) && floor && ropes) return <Picker slug={slug} date={date} day={day} floor={floor} ropes={ropes} />;
  return (
    <div className="flex flex-col items-start gap-4 px-4 py-6 lg:px-8">
      <p className="text-[15px]">Nothing is planned for {dayLabel(date, 'weekday')}.</p>
      <Link to="/setter/$gym/plan" params={{ gym: slug }} search={{ date }} className={primary}>
        Plan this day
      </Link>
    </div>
  );
}
