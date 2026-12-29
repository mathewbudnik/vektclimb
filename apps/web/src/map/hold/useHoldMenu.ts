// The glue between the map's hold callbacks, the petal menu and the logging: where the menu opens, which petal a
// finger is on, and what a release does. The decisions are a plain controller, createHoldMenu, that takes the layer's
// rectangle with every call so it is tested with no DOM; useHoldMenu is the thin hook that wires it to React.
import { useMemo, useRef, useState, type RefObject } from 'react';
import { fillFor } from '../../climbsheet/zoneTint';
import { pressFeedback } from '../../design/haptics';
import { useGym } from '../../gym/GymContext';
import { mapFirstOn } from '../mapFirst';
import type { Pt } from '../model';
import { releaseVelocity, VELOCITY_MS } from '../../design/release';
import { flickPetal, pickPetal } from './holdGesture';
import { petalLayout, type PetalLayout, type Side } from './petalLayout';
import type { PetalMenuState } from './PetalMenu';
import type { MapLogClimb } from './useMapLog';

export type PetalAction = 'flash' | 'send' | 'try';
const ACTIONS: PetalAction[] = ['flash', 'send', 'try'];

/** The part of the layer's rectangle the menu needs. */
export type LayerRect = { left: number; top: number; width: number; height: number };

export type HoldMenuState = { menu: PetalMenuState | null; hover: number | null; hotClimbId: string | null };

export type HoldMenuDeps = {
  side: Side;
  /** The climb under a held chip, or null when the map no longer has it. */
  climbOf: (climbId: string, wallId: string) => MapLogClimb | null;
  /** Flash is only offered before the first try. */
  canFlash: (climbId: string) => boolean;
  /** Null: not known yet (the account has not loaded). A hold then does nothing, and a short press is still a tap. */
  canLog: boolean | null;
  onPick: (action: PetalAction, climb: MapLogClimb) => void;
  /** The menu opened: get the location fix ready. */
  onOpen?: () => void;
  /** Held while signed out or without a finished profile: say so instead of opening. */
  onBlocked: (climb: MapLogClimb) => void;
  feedback: (kind: 'tick') => void;
  onChange: (state: HoldMenuState) => void;
  /** The clock the finger's moves are timed on, ms (performance.now in the app). */
  now: () => number;
};

const CLOSED: HoldMenuState = { menu: null, hover: null, hotClimbId: null };

export function createHoldMenu(deps: () => HoldMenuDeps) {
  /** The open menu: what is needed to pick again from any finger position. */
  let open: { climb: MapLogClimb; origin: Pt; chip: number; layout: PetalLayout; enabled: [boolean, boolean, boolean] } | null = null;
  let hover: number | null = null;
  /** The finger's last moves on the page, for its speed as it lifts. */
  let moves: { t: number; p: Pt }[] = [];

  const publish = (d: HoldMenuDeps) =>
    d.onChange(
      open
        ? {
            menu: { origin: open.origin, layout: open.layout, grade: open.climb.grade, hold: open.climb.hold, hold2: open.climb.hold2, enabled: open.enabled, wallName: open.climb.wallName, chip: open.chip },
            hover,
            hotClimbId: open.climb.id,
          }
        : CLOSED,
    );
  const pickAt = (at: Pt, layer: LayerRect): number | null => {
    if (!open) return null;
    const d: Pt = [at[0] - layer.left - open.origin[0], at[1] - layer.top - open.origin[1]];
    return pickPetal(d, open.layout.petals.map((p) => p.centre), open.enabled);
  };

  const flickAt = (at: Pt, layer: LayerRect, now: number): number | null => {
    if (!open) return null;
    const d: Pt = [at[0] - layer.left - open.origin[0], at[1] - layer.top - open.origin[1]];
    const axis = (k: 0 | 1) => releaseVelocity(moves.map((m) => ({ t: m.t, y: m.p[k] })), now);
    return flickPetal(d, [axis(0), axis(1)], open.layout.petals.map((p) => p.centre), open.enabled);
  };

  return {
    /** False when logging is blocked: the camera then takes the lift as nothing, not as a tap. */
    onOpen(climbId: string, wallId: string, chip: DOMRect, _at: Pt, layer: LayerRect): void | false {
      const d = deps();
      const climb = d.climbOf(climbId, wallId);
      if (!climb) return;
      if (d.canLog === null) return;
      if (!d.canLog) {
        d.onBlocked(climb);
        return false;
      }
      const origin: Pt = [chip.left + chip.width / 2 - layer.left, chip.top + chip.height / 2 - layer.top];
      open = {
        climb,
        origin,
        chip: chip.width,
        layout: petalLayout(origin, [layer.width, layer.height], d.side),
        enabled: [d.canFlash(climbId), true, true],
      };
      hover = null;
      moves = [];
      d.onOpen?.();
      d.feedback('tick');
      publish(d);
    },

    onMove(at: Pt, layer: LayerRect) {
      if (!open) return;
      const t = deps().now();
      moves.push({ t, p: at });
      while (moves.length > 2 && t - moves[0]!.t > VELOCITY_MS) moves.shift();
      const next = pickAt(at, layer);
      if (next === hover) return;
      hover = next;
      const d = deps();
      if (next !== null) d.feedback('tick');
      publish(d);
    },

    /** `at` null: the press was cancelled, nothing is logged. */
    onEnd(at: Pt | null, layer: LayerRect) {
      if (!open) return;
      const { climb } = open;
      // Pick again from where the finger lifted, not from the last hover, counting a quick flick's speed.
      const d0 = deps();
      const picked = at ? flickAt(at, layer, d0.now()) : null;
      open = null;
      moves = [];
      hover = null;
      publish(d0);
      if (picked !== null) d0.onPick(ACTIONS[picked]!, climb);
    },
  };
}

export type HoldMenu = ReturnType<typeof createHoldMenu>;

export function useHoldMenu(opts: {
  /** The element PetalMenu and LogBar are positioned in. */
  layerRef: RefObject<HTMLElement | null>;
  side: Side;
  climbOf: HoldMenuDeps['climbOf'];
  canFlash: HoldMenuDeps['canFlash'];
  canLog: HoldMenuDeps['canLog'];
  onPick: HoldMenuDeps['onPick'];
  onOpen?: () => void;
  onBlocked: HoldMenuDeps['onBlocked'];
}) {
  const [state, setState] = useState<HoldMenuState>(CLOSED);
  // Map-first draws the petals in the glass kit with the zone's colour (the kit's own fill where the gym has given the
  // zone none, as the climb sheet's tile does); with the switch off they stay as they were.
  const { slug } = useGym();
  const glass = useMemo(() => mapFirstOn(), []);
  const wallName = state.menu?.wallName;
  const accent = glass && wallName !== undefined ? fillFor(slug, wallName) : null;
  const menu = useMemo(() => (state.menu && accent ? { ...state.menu, accent } : state.menu), [state.menu, accent]);
  // The controller outlives renders and reads the latest options through this ref.
  const live = useRef(opts);
  live.current = opts;
  const ctl = useRef<HoldMenu | null>(null);
  ctl.current ??= createHoldMenu(() => ({ ...live.current, feedback: pressFeedback, onChange: setState, now: () => performance.now() }));
  const rect = (): LayerRect | null => live.current.layerRef.current?.getBoundingClientRect() ?? null;

  const hold = useMemo(
    () => ({
      onOpen: (climbId: string, wallId: string, chip: DOMRect, at: Pt): void | false => {
        const r = rect();
        if (r) return ctl.current!.onOpen(climbId, wallId, chip, at, r);
      },
      onMove: (at: Pt) => {
        const r = rect();
        if (r) ctl.current!.onMove(at, r);
      },
      onEnd: (at: Pt | null) => {
        const r = rect();
        if (r) ctl.current!.onEnd(at, r);
      },
    }),
    [],
  );
  return { menu, hover: state.hover, hotClimbId: state.hotClimbId, hold };
}
