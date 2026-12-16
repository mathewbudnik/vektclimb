// The setting day as the map (docs/plan/setter-map-board.md, owner 2026-12-15: "It's like an actual map, very simple.
// You pick your zone."). Today's zones are lit, each name carries the initials of who sets there, and every zone's spots
// sit on its wall line in wall order. Tap a zone's name to take four spots; tap one of yours for the grade and colour
// tray; tap one of your boulders and then another of yours to swap them. Warm next to warm gets an amber dot and a line,
// and nothing is ever blocked. The writes are the board's own routes (claim, take, pair, move, swap); the day re-reads
// itself every 4 s (useSetterDay), so what one setter does shows on everyone's phone.
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import { projector } from '@vekt/geometry';
import { SetterDaySchema, type SetterClimb, type SetterColor, type SetterDay, type SetterFloor } from '@vekt/shared';
import { pressFeedback } from '../../design/haptics';
import { toScreen } from '../../map/model';
import { KEYS, SetterError, call } from '../api';
import { swapClimbs, changePair } from '../apiSwaps';
import { spotOnWall } from '../GradeDots';
import { GymFloorMap, type Stood } from '../GymFloorMap';
import type { Box } from '../gymFit';
import { isNoConnection } from '../live/offlineQueue';
import { poolOf } from './board';
import { boardHex, initialsOf, nextOpenStretch, spotKey, spotsOf, swapPlan, toneOf, trayColors, warmLine, warmPairs, type DayWall, type Spot } from './mapSpots';

/** A spot's height on screen, px; it is 1.55 times as wide, as the climber map's marks are. */
const SPOT_H = 20;
const SPOT_W = Math.round(SPOT_H * 1.55);
const GRADES = Array.from({ length: 11 }, (_, g) => g);
const AMBER = '#FFB020';
const SCREEN = '#121214';
/** Today's zones fill the map, clear of the gym bar at the top and the dock at the bottom. */
const FOCUS_INSET: [number, number, number, number] = [24, 96, 24, 110];
/** One zone, picked: framed clear of the tray. */
const ZONE_INSET: [number, number, number, number] = [36, 110, 36, 230];
/** A crowded zone's spots shrink to fit the room between them, down to this; below it they show no grade. */
const SMALL = 12;
const TEXT_FROM = 13;

/** Dark hold colours (black) get a white edge and white text, so a black boulder never looks like an empty spot. */
const isDark = (hex: string): boolean => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  if (Number.isNaN(n)) return false;
  return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) < 60;
};

/** What the dock under the map says when the tray is closed: refusal, a warm note, the last thing done, else the next step. */
export function dockLine(o: { error: string | null; flash: string | null; warm: string | null; mine: number; empty: number }): string {
  if (o.error) return o.error;
  if (o.flash) return o.flash;
  if (o.warm) return o.warm;
  if (o.mine === 0) return 'Tap a zone’s name to take four spots';
  if (o.empty > 0) return 'Tap one of your spots to give it a grade and colour';
  return 'Tap two of yours to swap places';
}

type Props = { slug: string; day: SetterDay; floor: SetterFloor };

export function MapBoard({ slug, day, floor }: Props) {
  const qc = useQueryClient();
  const key = KEYS.day(slug, day.date);
  const me = day.me;
  const [selected, setSelected] = useState<string | null>(null);
  /** The zone being worked on: the camera closes in on it and lights it alone. */
  const [zone, setZone] = useState<string | null>(null);
  /** A grade picked for an empty spot before its colour: it is written with the colour (a pair needs both). */
  const [draft, setDraft] = useState<{ key: string; grade: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const walls: DayWall[] = useMemo(() => day.walls.filter((w) => w.set), [day.walls]);
  const wallIds = walls.map((w) => w.id).join(' ');
  const lit = useMemo(() => new Set(wallIds.split(' ').filter(Boolean)), [wallIds]);
  // Today's walls by the names the day gives them; the floor keeps only what the map needs.
  const boardFloor = useMemo(() => {
    const named = new Map(walls.map((w) => [w.id, w.name]));
    return { ...floor, walls: floor.walls.map((w) => (named.has(w.id) ? { ...w, name: named.get(w.id)! } : w)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the walls' names, not each poll's new array
  }, [floor, walls.map((w) => `${w.id}:${w.name}`).join(' ')]);
  const colors = useMemo(() => new Map(day.colors.map((c) => [c.id, c])), [day.colors]);
  const staff = useMemo(() => new Map(day.staff.map((s) => [s.id, s])), [day.staff]);
  const tone = (id: string) => toneOf(staff.get(id) ?? { id });
  const nameOf = (id: string) => day.names[id] ?? 'Someone';

  // Every lit zone's spots, wall order, with the warm pairs among them.
  const lines = useMemo(() => new Map(floor.walls.map((w) => [w.id, w.polyline as [number, number][]])), [floor.walls]);
  const spots = useMemo(() => new Map(walls.map((w) => [w.id, spotsOf(w, lines.get(w.id) ?? [])])), [walls, lines]);
  const byKey = useMemo(() => new Map([...spots.values()].flat().map((s) => [spotKey(s), s])), [spots]);
  const family = (id: string | null) => (id ? colors.get(id)?.family : undefined);
  const colourName = (id: string | null) => (id ? (colors.get(id)?.name ?? 'unpainted') : 'unpainted');
  const pairs = useMemo(() => [...spots.values()].flatMap((list) => warmPairs(list, family)), [spots, colors]); // eslint-disable-line react-hooks/exhaustive-deps
  const warmKeys = new Set(pairs.flatMap(([a, b]) => [spotKey(a), spotKey(b)]));
  const myPair = pairs.find(([a, b]) => a.holder === me || b.holder === me) ?? null;
  const mineAll = [...byKey.values()].filter((s) => s.holder === me);
  const sel = selected ? (byKey.get(selected) ?? null) : null;

  const say = (text: string) => {
    setError(text);
    setTimeout(() => setError((e) => (e === text ? null : e)), 5000);
  };
  const done = (text: string) => {
    setFlash(text);
    setTimeout(() => setFlash((f) => (f === text ? null : f)), 2500);
  };

  /** One write that answers with the day: the day is put in place at once (no wait for the next poll). */
  const writeDay = async (method: 'POST' | 'PUT', path: string, body: unknown = {}): Promise<SetterDay> => {
    await qc.cancelQueries({ queryKey: key });
    const fresh = SetterDaySchema.parse(await call(method, path, body));
    await qc.cancelQueries({ queryKey: key });
    qc.setQueryData(key, fresh);
    return fresh;
  };
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  /** Runs one action; a refusal goes in the dock in plain words, and the day is read again to show how it stands. */
  const act = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      const code = e instanceof SetterError ? e.code : '';
      if (code === 'taken') say(`${(e as SetterError).holder ?? 'Someone'} took those spots a moment ago.`);
      else if (code === 'place_full') say('Someone just filled that spot.');
      else if (code === 'not_pending') say('That zone is already live.');
      else if (code === 'stale') say('That changed a moment ago. Try again.');
      else if (code === 'not_your_stretch' || code === 'not_yours') say('That spot isn’t yours.');
      else if (isNoConnection(e)) say('No connection. Spots need the server.');
      else say('That didn’t go through. Try again.');
      void refresh();
    } finally {
      setBusy(false);
    }
  };

  const takeFour = (wallId: string) => {
    const w = walls.find((x) => x.id === wallId);
    if (!w?.set) return;
    if (w.set.status !== 'pending') return say(`${w.name} is already live.`);
    const n = nextOpenStretch(w);
    if (n === null) return say(`Every spot on ${w.name} is taken.`);
    pressFeedback('tick');
    setZone(wallId);
    void act(async () => {
      await writeDay('POST', `/sets/${w.set!.id}/stretches/${n}/claim`);
      setSelected(null);
      done(`Took ${Math.min(w.stretchSize, w.set!.climbs.filter((c) => !c.stripped).length - n * w.stretchSize)} spots on ${w.name}`);
    });
  };

  /** Gives spot `s` (yours) a grade and colour: an empty one takes a slot of the plan into it first. */
  const paint = (s: Spot, grade: number | null, colorId: string) =>
    act(async () => {
      let climb: SetterClimb | null = s.climb;
      if (!climb) {
        const w = walls.find((x) => x.id === s.wallId)!;
        const slot = poolOf(w)[0];
        if (!slot) return say(`Nothing left in ${w.name}’s plan to set.`);
        const fresh = await writeDay('POST', `/climbs/${slot.id}/take`, { stretch: s.stretch, pos: s.pos, tag: null });
        climb = fresh.walls.find((x) => x.id === s.wallId)?.set?.climbs.find((c) => c.id === slot.id) ?? null;
        if (!climb) return;
      }
      await changePair(climb.id, { version: climb.version, colorId, grade });
      setDraft(null);
      await refresh();
    });

  const pickGrade = (g: number) => {
    if (!sel) return;
    if (sel.climb?.colorId) return void paint(sel, g, sel.climb.colorId);
    setDraft({ key: spotKey(sel), grade: g });
  };
  const pickColour = (c: SetterColor) => {
    if (!sel) return;
    const grade = sel.climb ? sel.climb.grade : draft?.key === spotKey(sel) ? draft.grade : null;
    void paint(sel, grade, c.id);
  };

  const swap = (a: SetterClimb, b: Spot) => {
    const plan = swapPlan(a, b, me);
    if (!plan) return false;
    void act(async () => {
      if (plan.kind === 'move') await writeDay('POST', `/climbs/${a.id}/move`, { pos: plan.pos });
      else {
        const g = await swapClimbs({ a: { id: a.id, version: a.version }, b: { id: plan.with.id, version: plan.with.version }, what: 'grade' });
        await swapClimbs({ a: { id: g.a.id, version: g.a.version }, b: { id: g.b.id, version: g.b.version }, what: 'colour' });
        await refresh();
      }
      setSelected(null);
      done(b.climb ? 'Swapped places' : 'Moved');
    });
    return true;
  };

  const tapSpot = (k: string) => {
    const s = byKey.get(k);
    if (!s || busy) return;
    setError(null);
    if (sel && k === selected) return setSelected(null);
    if (sel?.climb && sel.climb.claimedBy === me && s.holder === me && swap(sel.climb, s)) return;
    if (s.holder === me) {
      pressFeedback('tick');
      setDraft(null);
      setZone(s.wallId);
      return setSelected(k);
    }
    setSelected(null);
    const w = walls.find((x) => x.id === s.wallId);
    if (s.holder === null) say(`Tap ${w?.name ?? 'the zone'}’s name to take four spots`);
    else say(`${nameOf(s.holder)}’s spot`);
  };

  const onWall = (id: string) => {
    if (id.startsWith('name:')) return takeFour(id.slice(5));
    setSelected(null);
    setZone(lit.has(id) ? id : null);
  };

  // Who sets each zone, in stretch order: their initials beside the zone's name.
  const nameTag = (wallId: string): { node: ReactNode; chars: number } | null => {
    const w = walls.find((x) => x.id === wallId);
    if (!w) return null;
    const ids = [...new Set([...w.stretches].sort((a, b) => a.n - b.n).flatMap((s) => (s.staffId ? [s.staffId] : [])))];
    if (!ids.length) return null;
    return {
      chars: ids.length * 2.6,
      node: (
        <span className="ml-1 inline-flex gap-[3px]" data-initials={wallId}>
          {ids.map((id) => (
            <span
              key={id}
              data-setter={id}
              data-me={id === me || undefined}
              title={nameOf(id)}
              className="grid h-[19px] min-w-[19px] place-items-center rounded-full px-[3px] text-[10px] leading-none font-semibold text-[#121214]"
              style={{ background: tone(id), boxShadow: id === me ? `0 0 0 1.5px ${SCREEN}, 0 0 0 3px #F2F2F3` : `0 0 0 1.5px ${SCREEN}` }}
            >
              {initialsOf(nameOf(id))}
            </span>
          ))}
        </span>
      ),
    };
  };

  const layer = (o: { view: Parameters<typeof toScreen>[0]; angle: number; size: [number, number] }, stood: Stood[]) => {
    const proj = projector({ angle: o.angle });
    const placed: { s: Spot; x: number; y: number }[] = [];
    for (const { wall, height } of stood) {
      for (const s of spots.get(wall.id) ?? []) {
        const [x, y, z] = spotOnWall(s.at, wall.parts, height);
        const [sx, sy] = toScreen(o.view, proj(x, y, z));
        placed.push({ s, x: sx, y: sy });
      }
    }
    // Each zone's spots as big as the room between neighbours allows (the climber map's marks when there is room), so
    // grades read whenever the zone is close enough; zoom in and they grow.
    const room = new Map<string, number>();
    for (let i = 1; i < placed.length; i++) {
      const [a, b] = [placed[i - 1]!, placed[i]!];
      if (a.s.wallId !== b.s.wallId) continue;
      const gap = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y) * (SPOT_W / SPOT_H));
      room.set(a.s.wallId, Math.min(room.get(a.s.wallId) ?? Infinity, gap));
    }
    const sizeOf = (s: Spot): [number, number] => {
      const w = spotKey(s) === selected ? SPOT_W : Math.max(SMALL, Math.min(SPOT_W, Math.floor((room.get(s.wallId) ?? Infinity) - 3)));
      return w >= SPOT_W ? [SPOT_W, SPOT_H] : [w, Math.max(SMALL, Math.round(w / 1.55))];
    };
    const taken: Box[] = placed.map(({ s, x, y }) => {
      const [w, h] = sizeOf(s);
      return [x - w / 2, y - h / 2, w, h];
    });
    const node = (
      <div className="pointer-events-none absolute inset-0" style={{ zIndex: 4 }}>
        {placed.map(({ s, x, y }) => {
          const k = spotKey(s);
          const c = s.climb;
          const col = c?.colorId ? colors.get(c.colorId) : undefined;
          const hex = col ? boardHex(col) : null;
          const dark = hex ? isDark(hex) : false;
          const mine = s.holder === me;
          const on = k === selected;
          const ring = s.holder ? tone(s.holder) : null;
          const draftGrade = !c && draft?.key === k ? draft.grade : null;
          const [w, h] = sizeOf(s);
          const small = h < TEXT_FROM;
          const edge = !c
            ? 'none'
            : [dark ? 'inset 0 0 0 1.5px rgb(255 255 255 / 0.95)' : null, `0 0 0 1.5px ${SCREEN}`, on ? '0 0 0 3.5px #FFFFFF' : ring ? `0 0 0 ${small ? 2.5 : 3.5}px ${ring}` : null].filter(Boolean).join(', ');
          return (
            <div
              key={k}
              data-spot={k}
              data-chip-wall={s.wallId}
              data-climb-id={k}
              data-spot-mine={mine || undefined}
              data-spot-open={!c || undefined}
              data-spot-warm={warmKeys.has(k) || undefined}
              data-spot-selected={on || undefined}
              data-spot-grade={c?.grade ?? undefined}
              data-spot-colour={col?.name ?? undefined}
              data-spot-small={small || undefined}
              aria-hidden="true"
              className="pointer-events-auto absolute grid cursor-pointer place-items-center rounded-[7px] text-[11px] leading-none font-semibold tabular-nums transition-transform duration-150"
              style={{
                left: x - w / 2,
                top: y - h / 2,
                width: w,
                height: h,
                borderRadius: small ? 4 : Math.round(h * 0.35),
                fontSize: Math.round(h * 0.55),
                opacity: zone && s.wallId !== zone ? 0.4 : 1,
                transform: on ? 'scale(1.3)' : undefined,
                zIndex: on ? 3 : mine ? 2 : 1,
                background: hex ?? 'transparent',
                color: dark ? '#FFFFFF' : '#16141C',
                border: c ? undefined : `1.5px dashed ${on ? '#FFFFFF' : mine && ring ? ring : 'rgb(255 255 255 / 0.5)'}`,
                boxShadow: edge,
              }}
            >
              {small ? null : c ? (c.grade === null ? 'V?' : `V${c.grade}`) : draftGrade !== null ? <span className="text-[#F2F2F3]">V{draftGrade}</span> : null}
              {warmKeys.has(k) && <span data-warm-dot className="absolute -top-[4px] -right-[4px] size-2 rounded-full" style={{ background: AMBER, boxShadow: `0 0 0 1.5px ${SCREEN}` }} />}
            </div>
          );
        })}
      </div>
    );
    return { node, taken };
  };

  const tray = trayColors(day.colors);
  const selGrade = sel ? (sel.climb ? sel.climb.grade : draft?.key === spotKey(sel) ? draft.grade : null) : null;
  const selColour = sel?.climb?.colorId ?? null;
  const swatch = (c: SetterColor) => {
    const hex = boardHex(c);
    const on = c.id === selColour;
    return (
      <button
        key={c.id}
        type="button"
        aria-label={c.name}
        aria-pressed={on}
        data-tray-colour={c.name}
        disabled={busy}
        onClick={() => pickColour(c)}
        className="vekt-press relative size-[30px] shrink-0 rounded-[9px] disabled:opacity-60"
        style={{ background: hex, boxShadow: isDark(hex) ? 'inset 0 0 0 1.5px rgb(255 255 255 / 0.85)' : 'inset 0 0 0 1px rgb(255 255 255 / 0.18)' }}
      >
        {on && <span className="absolute -inset-[4px] rounded-[12px]" style={{ boxShadow: '0 0 0 2px #F2F2F3' }} />}
      </button>
    );
  };

  const warm = myPair ? warmLine(myPair[0], myPair[1], colourName) : null;
  const line = dockLine({ error, flash, warm, mine: mineAll.length, empty: mineAll.filter((s) => !s.climb).length });

  return (
    <div className="relative h-full" data-map-board>
      <div className="absolute inset-0">
      <GymFloorMap
        floor={boardFloor}
        slug={slug}
        mapFirst
        focus={lit}
        chips={false}
        colors={colors}
        label={(_w, g) => (g === null ? 'V?' : `V${g}`)}
        nameOf={(n) => n}
        onWall={onWall}
        onClimb={tapSpot}
        onBare={() => {
          setSelected(null);
          setZone(null);
        }}
        selectedWallId={zone}
        wallInset={ZONE_INSET}
        nameTag={nameTag}
        layer={layer}
        focusInset={FOCUS_INSET}
        className="h-full"
      />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-3 pb-[max(16px,env(safe-area-inset-bottom))]">
        {sel ? (
          <div data-tray role="group" aria-label="Grade and colour" className="vekt-glass pointer-events-auto flex w-full max-w-[400px] flex-col gap-[10px] rounded-[22px] px-3 pt-[10px] pb-3 text-[#F2F2F3]">
            <div className="flex justify-between">
              {GRADES.map((g) => (
                <button
                  key={g}
                  type="button"
                  data-tray-grade={g}
                  aria-pressed={g === selGrade}
                  disabled={busy}
                  onClick={() => pickGrade(g)}
                  className="vekt-press grid size-[30px] place-items-center rounded-full text-[13px] font-medium text-[#C9C8CF] aria-pressed:bg-[#F2F2F3] aria-pressed:text-[#121214]"
                >
                  V{g}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between">
              {tray.warm.map(swatch)}
              <span className="w-[6px] shrink-0" />
              {tray.rest.map(swatch)}
            </div>
            <p className="text-center text-[12px] text-[#8E8D96]">{error ?? (sel.climb ? 'Tap another of your spots to swap places' : 'Pick a grade and a colour')}</p>
          </div>
        ) : (
          <p data-dock role="status" className="vekt-glass pointer-events-auto rounded-full px-4 py-[10px] text-[14px] font-medium whitespace-nowrap text-[#F2F2F3]">
            {warm && line === warm && <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full align-middle" style={{ background: AMBER }} />}
            {line}
          </p>
        )}
      </div>
    </div>
  );
}
