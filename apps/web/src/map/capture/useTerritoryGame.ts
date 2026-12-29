// The Territory map's state (owner 2026-12-29): who holds what as it is drawn, my own sends counted at the press, and the moment
// playing. The server's layers win as soon as they have a send; one it refuses, or one undone, goes back quietly.
import { bandLevel, DEFAULT_CONFIG, handicapPoints } from '@vekt/engine';
import { defaultInk, type GymPayload, type LayerStateDTO, type TierName } from '@vekt/shared';
import { useCallback, useMemo, useRef, useState } from 'react';
import { predictPoints } from '../../log/Payoff';
import type { MapLogClimb } from '../hold/useMapLog';
import type { Eyes } from '../territoryView';
import { nextFight, wallLook, type WallLook } from '../wallLook';
import { wake } from './dialPreview';
import { pointsOf, targetOn, waitsADay, withPending, withSend, type Me, type Pending, type Target } from './predict';
import type { SendMoment } from './TerritoryLayer';

type Args = {
  on: boolean;
  payload: GymPayload | undefined;
  layers: readonly LayerStateDTO[];
  eyes: Eyes;
  me: (Me & { tier: TierName; level?: number }) | null;
};

export type Outcome = { before: LayerStateDTO | undefined; after: LayerStateDTO | undefined; worth: number; points: number };

export type TerritoryGame = {
  looks: ReadonlyMap<string, WallLook>;
  /** The layers as drawn, my unconfirmed sends counted. */
  layers: LayerStateDTO[];
  /** The fight worth showing from the whole-gym view. */
  next: string | null;
  moment: SendMoment | null;
  /** A send was just logged on the map. `onTry`: which try it was, 1 for a flash, null when not counted. `counts`: it would take territory (here, today, a climb not sent before). */
  sent: (climb: MapLogClimb, onTry: number | null, counts: boolean) => void;
  /** What a send would do to its wall: the points it adds and the wall after it. */
  outcome: (climb: MapLogClimb, onTry: number | null, counts: boolean) => Outcome | null;
  /** What it takes to win a wall somebody else holds; null when nothing within reach does (predict.ts targetOn). `sent`: the climbs I have sent. */
  target: (wallId: string, sent: ReadonlySet<string>) => Target | null;
  undone: () => void;
  /** The server answered for a wall, and the layers have been read again. */
  settled: (wallId: string, status: string) => void;
  done: (id: number) => void;
};

export function useTerritoryGame({ on, payload, layers: live, eyes, me }: Args): TerritoryGame | null {
  const [pending, setPending] = useState<Pending[]>([]);
  const [moment, setMoment] = useState<SendMoment | null>(null);
  const seq = useRef(0);
  const handicap = payload?.gym.config.handicap;
  const layers = useMemo(() => withPending(live, pending, me, handicap), [live, pending, me?.userId, me?.ink, handicap]);
  const layersNow = useRef(layers);
  layersNow.current = layers;

  // A wall keeps the same look object while nothing about it changed, so only the walls that did are drawn again.
  const kept = useRef(new Map<string, { key: string; look: WallLook }>());
  const looks = useMemo(() => {
    const by = new Map(layers.map((l) => [l.unit, l]));
    return new Map(
      (payload?.walls ?? []).map((w) => {
        // While a send plays on a wall it stays as it was: the moment draws the change itself.
        const layer = w.setStatus !== 'turf' ? undefined : moment?.wallId === w.id ? moment.before : by.get(w.id);
        const look = wallLook(layer, eyes);
        const key = JSON.stringify(look);
        const was = kept.current.get(w.id);
        if (was?.key !== key) kept.current.set(w.id, { key, look });
        return [w.id, kept.current.get(w.id)!.look] as const;
      }),
    );
  }, [payload, layers, moment, eyes.me?.id, eyes.me?.ink, eyes.hiddenIds]);

  const level = me ? (me.level ?? bandLevel(me.tier, { ...DEFAULT_CONFIG, tierBands: payload?.gym.config.tierBands ?? DEFAULT_CONFIG.tierBands })) : 0;
  const outcome = useCallback(
    (climb: MapLogClimb, onTry: number | null, counts: boolean): Outcome | null => {
      const wall = payload?.walls.find((w) => w.id === climb.wallId);
      const c = payload?.climbs.find((x) => x.id === climb.id);
      if (!on || !payload || !wall || !c || !me) return null;
      const before = layersNow.current.find((l) => l.unit === wall.id);
      const grades = payload.climbs.flatMap((x) => (x.wallId === wall.id && x.gradeNumeric !== null ? [x.gradeNumeric] : []));
      const bands = payload.gym.config.tierBands;
      const worth = !counts || wall.setStatus !== 'turf' || c.gradeNumeric === null || waitsADay(c.gradeNumeric, me.tier, bands) ? 0
        : handicap ? handicapPoints(c.gradeNumeric, level, onTry, handicap)
        : predictPoints([{ climb: c, isFlash: onTry === 1 }], me.tier, bands, grades);
      const after = worth > 0 ? withSend(before, wall.id, me, worth, handicap) : before;
      // What it adds: less than it is worth when it only replaces one of my best, and nothing when it betters none.
      return { before, after, worth, points: pointsOf(after, me.userId) - pointsOf(before, me.userId) };
    },
    [on, payload, me?.userId, me?.ink, me?.tier, me?.level],
  );
  const target = useCallback(
    (wallId: string, sentIds: ReadonlySet<string>): Target | null => {
      const wall = payload?.walls.find((w) => w.id === wallId);
      if (!on || !payload || !me || !handicap || wall?.setStatus !== 'turf') return null;
      return targetOn(layers.find((l) => l.unit === wallId), me, level, payload.gym.config.tierBands, payload.climbs.filter((c) => c.wallId === wallId), sentIds, handicap);
    },
    [on, payload, layers, me?.userId, me?.ink, me?.tier, level],
  );
  const sent = useCallback(
    (climb: MapLogClimb, onTry: number | null, counts: boolean) => {
      const o = outcome(climb, onTry, counts);
      if (!o || !me) return;
      wake();
      const { before, after, worth, points } = o;
      const holding = (l: LayerStateDTO | undefined) => l?.holder?.userId === me.userId;
      const walls = layersNow.current.filter((l) => l.unit !== climb.wallId && holding(l)).length + (holding(after) ? 1 : 0);
      const id = ++seq.current;
      if (points > 0) setPending((p) => [...p, { clientKey: id, climbId: climb.id, wallId: climb.wallId, points: worth, reaches: pointsOf(after, me.userId) }]);
      setMoment({ id, wallId: climb.wallId, climbId: climb.id, grade: climb.grade, flash: onTry === 1, points: points > 0 ? points : null, before, after, walls });
    },
    [outcome, me?.userId],
  );
  // Only the send just made can be undone.
  const undone = useCallback(() => {
    setPending((p) => p.filter((x) => x.clientKey !== seq.current));
    setMoment(null);
  }, []);
  const settled = useCallback((wallId: string, status: string) => {
    // A send saved on the phone still counts here until the server has it.
    if (status === 'queued') return;
    setPending((p) => {
      const at = p.findIndex((x) => x.wallId === wallId);
      return at < 0 ? p : p.filter((_, i) => i !== at);
    });
  }, []);
  const done = useCallback((id: number) => setMoment((m) => (m?.id === id ? null : m)), []);
  const next = useMemo(() => nextFight(layers, eyes), [layers, eyes.me?.id]);
  return on ? { looks, layers, next, moment, outcome, target, sent, undone, settled, done } : null;
}

export const meOf = (d: { id: string; displayName: string; ink: Me['ink']; tier: { tier: TierName; level?: number } }): Me & { tier: TierName; level?: number } => ({ userId: d.id, displayName: d.displayName, ink: d.ink ?? defaultInk(d.id), tier: d.tier.tier, level: d.tier.level });
