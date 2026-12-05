// Navigation & interruptible motion refs for the Mastery Helix:
// Orbit (inline hero) <-> Inspect (full-screen zoomed, rotation stopped) <-> Node (Strava-style sheet).
import { useCallback, useRef, useState, type MutableRefObject } from 'react';
import { rungY, yawToFaceNode } from './geometry';
import { helixMetrics, nodeState, type HelixMastery, type PillarId, type StyleNode } from './model';

export type HelixDepth = 'orbit' | 'inspect' | 'node';

export type HelixNavState = {
  depth: HelixDepth;
  focusPillar: PillarId | null;
  focusRung: number;
  nodeId: string | null;
};

export type ProjectedNode = {
  id: string;
  x: number;
  y: number;
  /** Depth in camera space; positive = closer/front-facing. */
  frontness: number;
  inView: boolean;
};

export type HelixNavControls = {
  nav: HelixNavState;
  yaw: MutableRefObject<number>;
  pitch: MutableRefObject<number>;
  panY: MutableRefObject<number>;
  targetYaw: MutableRefObject<number | null>;
  targetPitch: MutableRefObject<number | null>;
  targetPanY: MutableRefObject<number | null>;
  enterInspect: (opts?: { pillar?: PillarId | null; rung?: number }) => void;
  focusRungAt: (rung: number) => void;
  syncFocusRung: (rung: number) => void;
  openNode: (node: StyleNode) => void;
  back: () => void;
  resetOrbit: () => void;
};

export const GLOBE_CANT_Z = (-5 * Math.PI) / 180; // 5-degree globe axial cant
export const DEFAULT_PITCH = 0.085;

const DEFAULT_STATE: HelixNavState = {
  depth: 'orbit',
  focusPillar: null,
  focusRung: 4,
  nodeId: null,
};

/** The rung Inspect opens on with no pillar picked: your hardest, or V0 when nothing is lit. */
export const startRung = (mastery: HelixMastery): number => helixMetrics(mastery).reachRung ?? 0;

/** Where Inspect opens for a pillar: its best lit style, or its first one when none is lit. */
export function bestRungForPillar(mastery: HelixMastery, pillar: PillarId): { rung: number; node: StyleNode | null } {
  const inPillar = mastery.nodes.filter((n) => n.pillar === pillar).sort((a, b) => a.rung - b.rung);
  const lit = inPillar.filter((n) => nodeState(n) !== 'locked').sort((a, b) => b.mastery - a.mastery || b.rung - a.rung);
  const top = lit[0] ?? inPillar[0] ?? null;
  return { rung: top ? top.rung : 0, node: top };
}

export function useHelixNav(mastery: HelixMastery): HelixNavControls {
  const [nav, setNav] = useState<HelixNavState>(DEFAULT_STATE);
  const yaw = useRef(0.35);
  const pitch = useRef(DEFAULT_PITCH);
  const panY = useRef(0);
  const targetYaw = useRef<number | null>(null);
  const targetPitch = useRef<number | null>(null);
  const targetPanY = useRef<number | null>(null);

  const enterInspect = useCallback(
    (opts?: { pillar?: PillarId | null; rung?: number }) => {
      const pillar = opts?.pillar ?? null;
      let rung = opts?.rung ?? startRung(mastery);
      if (pillar && opts?.rung == null) {
        const best = bestRungForPillar(mastery, pillar);
        rung = best.rung;
        if (best.node) {
          targetYaw.current = yawToFaceNode(best.node.pillar, best.node.rung);
        }
      } else {
        targetYaw.current = null;
      }
      targetPitch.current = DEFAULT_PITCH;
      targetPanY.current = rungY(rung);
      setNav({ depth: 'inspect', focusPillar: pillar, focusRung: rung, nodeId: null });
    },
    [mastery],
  );

  const focusRungAt = useCallback(
    (rung: number) => {
      const clamped = Math.max(0, Math.min(9, rung));
      targetPanY.current = rungY(clamped);
      targetPitch.current = DEFAULT_PITCH;
      setNav((cur) => {
        const pillar =
          cur.focusPillar ??
          mastery.nodes
            .filter((n) => n.rung === clamped)
            .sort((a, b) => b.mastery - a.mastery)[0]?.pillar ??
          'terrain';
        targetYaw.current = yawToFaceNode(pillar, clamped);
        return { ...cur, focusRung: clamped };
      });
    },
    [mastery.nodes],
  );

  const syncFocusRung = useCallback((rung: number) => {
    const clamped = Math.max(0, Math.min(9, rung));
    setNav((cur) => (cur.focusRung === clamped ? cur : { ...cur, focusRung: clamped }));
  }, []);

  const openNode = useCallback((node: StyleNode) => {
    targetYaw.current = yawToFaceNode(node.pillar, node.rung);
    targetPitch.current = DEFAULT_PITCH * 0.7;
    targetPanY.current = rungY(node.rung);
    setNav({
      depth: 'node',
      focusPillar: node.pillar,
      focusRung: node.rung,
      nodeId: node.id,
    });
  }, []);

  const back = useCallback(() => {
    setNav((cur) => {
      if (cur.depth === 'node') {
        targetYaw.current = null;
        return { depth: 'inspect', focusPillar: cur.focusPillar, focusRung: cur.focusRung, nodeId: null };
      }
      targetPanY.current = 0;
      targetYaw.current = null;
      targetPitch.current = DEFAULT_PITCH;
      return DEFAULT_STATE;
    });
  }, []);

  const resetOrbit = useCallback(() => {
    targetPanY.current = 0;
    targetYaw.current = null;
    targetPitch.current = DEFAULT_PITCH;
    setNav(DEFAULT_STATE);
  }, []);

  return {
    nav,
    yaw,
    pitch,
    panY,
    targetYaw,
    targetPitch,
    targetPanY,
    enterInspect,
    focusRungAt,
    syncFocusRung,
    openNode,
    back,
    resetOrbit,
  };
}
