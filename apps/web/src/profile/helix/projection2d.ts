// Pure 2D projection of the triple helix, so phones can draw it in SVG without three.js.
// Mirrors the three.js camera: rotation.y = yaw, then a tilt about X by pitch.
import type { ProjectionFrame } from './HelixCanvas';
import { HELIX_RADIUS, HELIX_Y_MIN, frontFacingRung, inspectCameraY, inspectPanRatio, nodePosition, rungY, strandPoint, yAtT, type Vec3 } from './geometry';
import { PILLAR_IDS, RUNG_COUNT, type HelixMastery, type PillarId } from './model';
import type { HelixDepth } from './useHelixNav';

export { inspectPanRatio };

export type FlatView = {
  yaw: number;
  pitch: number;
  panY: number;
  depth: HelixDepth;
  width: number;
  height: number;
  wireHeight: number;
  /** Inspect spotlight: grade ticks follow this pillar's styles. */
  focusPillar?: PillarId | null;
};

export type FlatCamera = { sx: number; sy: number; cx: number; cy: number; worldCy: number };

export type StrandRun = { pillar: PillarId; front: boolean; solid: boolean; d: string };

const ORBIT_TOP = 24;
const ORBIT_BOTTOM_MARGIN = 72;
/** How far above the middle a picked style sits, as a share of the stage height. */
const NODE_LIFT = 0.36;
const VIEW_MARGIN = 24;
const DEFAULT_STEPS = 140;
/** Per-rung depth of the node the grade tick follows; scratch reused by every projectFrame call. */
const rungDepth = new Float64Array(RUNG_COUNT);
const rungPicked = new Uint8Array(RUNG_COUNT);

export function flatCamera(view: FlatView): FlatCamera {
  // Narrow enough to leave room for labels; Inspect also sits left of centre, as its labels read to the right.
  const sx = Math.min(view.width * (view.depth === 'orbit' ? 0.21 : 0.22), 150) / HELIX_RADIUS;
  const cx = view.width * (view.depth === 'orbit' ? 0.5 : 0.41);
  if (view.depth === 'orbit') {
    const yLow = HELIX_Y_MIN;
    const yHigh = yAtT(view.wireHeight);
    const bandHeight = view.height - ORBIT_BOTTOM_MARGIN - ORBIT_TOP;
    return {
      sx,
      cx,
      sy: bandHeight / (yHigh - yLow),
      worldCy: (yLow + yHigh) / 2,
      cy: ORBIT_TOP + bandHeight / 2,
    };
  }
  // About 4.5 rung gaps visible in inspect and node.
  const sy = (view.height - 136) / (rungY(4.5) - rungY(0));
  // Node lifts the picked style into the strip the sheet leaves open.
  const worldCy = view.depth === 'node' ? view.panY - (view.height * NODE_LIFT) / sy : inspectCameraY(view.panY);
  return { sx, sy, cx, cy: view.height / 2, worldCy };
}

export function projectPoint(p: Vec3, view: FlatView, cam: FlatCamera): { x: number; y: number; z: number } {
  const cosYaw = Math.cos(view.yaw);
  const sinYaw = Math.sin(view.yaw);
  const x1 = p[0] * cosYaw + p[2] * sinYaw;
  const z1 = -p[0] * sinYaw + p[2] * cosYaw;
  const cosPitch = Math.cos(view.pitch);
  const sinPitch = Math.sin(view.pitch);
  const y2 = p[1] * cosPitch - z1 * sinPitch;
  const z2 = p[1] * sinPitch + z1 * cosPitch;
  return { x: cam.cx + x1 * cam.sx, y: cam.cy - (y2 - cam.worldCy) * cam.sy, z: z2 };
}

const fmt = (x: number, y: number): string => `${x.toFixed(1)},${y.toFixed(1)}`;

/** Each strand split into runs that change front/back or lit/unlit; neighbours share a boundary point. */
export function strandRuns(view: FlatView, cam: FlatCamera, solidHeight: number, steps = DEFAULT_STEPS): StrandRun[] {
  const runs: StrandRun[] = [];
  for (const pillar of PILLAR_IDS) {
    let current: { front: boolean; solid: boolean; pts: string[] } | null = null;
    let prev = '';
    for (let i = 0; i <= steps; i++) {
      const t = (view.wireHeight * i) / steps;
      const p = projectPoint(strandPoint(pillar, t), view, cam);
      const pt = fmt(p.x, p.y);
      const front = p.z > 0;
      const solid = t < solidHeight;
      if (current && (current.front !== front || current.solid !== solid)) {
        runs.push({ pillar, front: current.front, solid: current.solid, d: `M${current.pts.join(' L')}` });
        current = { front, solid, pts: [prev] };
      }
      current ??= { front, solid, pts: [] };
      current.pts.push(pt);
      prev = pt;
    }
    if (current) runs.push({ pillar, front: current.front, solid: current.solid, d: `M${current.pts.join(' L')}` });
  }
  return runs;
}

/** Node anchors depend only on pillar and rung, so each is built once per node id. */
const nodePositions = new Map<string, Vec3>();
const anchorOf = (id: string, pillar: PillarId, rung: number): Vec3 => {
  let p = nodePositions.get(id);
  if (!p) {
    p = nodePosition(pillar, rung);
    nodePositions.set(id, p);
  }
  return p;
};

/** Fills `out` in place; allocates nothing per node once `out` and the anchor cache are warm. */
export function projectFrame(
  mastery: HelixMastery,
  view: FlatView,
  cam: FlatCamera,
  out: ProjectionFrame = { nodes: {}, frontRung: 0, width: 0, height: 0 },
): ProjectionFrame {
  const cosYaw = Math.cos(view.yaw);
  const sinYaw = Math.sin(view.yaw);
  const cosPitch = Math.cos(view.pitch);
  const sinPitch = Math.sin(view.pitch);
  let slots = 0;
  rungPicked.fill(0);
  for (const n of mastery.nodes) {
    const p = anchorOf(n.id, n.pillar, n.rung);
    const x1 = p[0] * cosYaw + p[2] * sinYaw;
    const z1 = -p[0] * sinYaw + p[2] * cosYaw;
    const y2 = p[1] * cosPitch - z1 * sinPitch;
    const z2 = p[1] * sinPitch + z1 * cosPitch;
    const x = cam.cx + x1 * cam.sx;
    const y = cam.cy - (y2 - cam.worldCy) * cam.sy;
    const slot = (out.nodes[n.id] ??= { id: n.id, x: 0, y: 0, frontness: 0, inView: false });
    slot.x = x;
    slot.y = y;
    slot.frontness = z2 / HELIX_RADIUS;
    slot.inView = x >= -VIEW_MARGIN && x <= view.width + VIEW_MARGIN && y >= -VIEW_MARGIN && y <= view.height + VIEW_MARGIN;
    slots += 1;
    // The tick follows the spotlit pillar's style, else the rung's style nearest the camera.
    if (n.rung >= 0 && n.rung < RUNG_COUNT) {
      const follows = view.focusPillar ? n.pillar === view.focusPillar : !rungPicked[n.rung] || z1 > rungDepth[n.rung]!;
      if (follows) {
        rungDepth[n.rung] = z1;
        rungPicked[n.rung] = 1;
      }
    }
  }
  // A reused frame may hold nodes from another mastery: drop them when the counts differ.
  let held = 0;
  for (const _ in out.nodes) held += 1;
  if (held !== slots) {
    const live = new Set(mastery.nodes.map((n) => n.id));
    for (const id of Object.keys(out.nodes)) if (!live.has(id)) delete out.nodes[id];
  }
  // Each rung's screen y at the style its tick follows (the axis when the rung has none). The camera pitch moves
  // near styles down and far ones up, so ticks follow a real node to sit level with its label.
  const rungYs = (out.rungYs ??= new Array<number>(RUNG_COUNT).fill(0));
  for (let r = 0; r < RUNG_COUNT; r++) {
    // Orbit turns on its own, so its ticks hold still on the axis.
    const z1 = rungPicked[r] && view.depth !== 'orbit' ? rungDepth[r]! : 0;
    rungYs[r] = cam.cy - (rungY(r) * cosPitch - z1 * sinPitch - cam.worldCy) * cam.sy;
  }
  out.frontRung = frontFacingRung(view.yaw);
  out.width = view.width;
  out.height = view.height;
  return out;
}
