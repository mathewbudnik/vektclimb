// Pure 3D geometry maths for the triple helix: strand curves, node anchors, inward-bowed
// cross-edges, elevation rung heights, and camera focus targets.
import { PILLAR_IDS, RUNG_COUNT, rungHeightT, type PillarId } from './model';

export type Vec3 = [number, number, number];

export const HELIX_HEIGHT = 5.4;
export const HELIX_RADIUS = 1.06;
/** 2.25 turns over the 10 rungs (~81° per rung) so rungs stagger crisply around the cylinder. */
export const HELIX_TURNS = 2.25;
export const HELIX_Y_MIN = -HELIX_HEIGHT / 2;
export const HELIX_Y_MAX = HELIX_HEIGHT / 2;

const PILLAR_PHASE: Record<PillarId, number> = {
  terrain: 0,
  holds: (Math.PI * 2) / 3,
  movement: (Math.PI * 4) / 3,
};

/** Normalized height t in [0..1] -> world Y coordinate. */
export const yAtT = (t: number): number => HELIX_Y_MIN + t * HELIX_HEIGHT;

/** World Y coordinate for rung 0..9 (padded cleanly inside the helix ends). */
export function rungY(rung: number): number {
  return yAtT(rungHeightT(rung));
}

/** Parameter t in [0..1] for rung 0..9. */
export function rungT(rung: number): number {
  return rungHeightT(rung);
}

/** Twist angle (radians) at height parameter t in [0..1]. */
export function angleAt(pillar: PillarId, t: number): number {
  return PILLAR_PHASE[pillar] + t * Math.PI * 2 * HELIX_TURNS;
}

/** Point on a strand's centerline at normalized height t in [0..1]. */
export function strandPoint(pillar: PillarId, t: number, radius = HELIX_RADIUS): Vec3 {
  const a = angleAt(pillar, t);
  return [Math.cos(a) * radius, yAtT(t), Math.sin(a) * radius];
}

/** Node anchor sits slightly inset from the strand centerline so cross-edges weave inside the helix. */
export function nodePosition(pillar: PillarId, rung: number): Vec3 {
  return strandPoint(pillar, rungT(rung), HELIX_RADIUS * 0.88);
}

/** Midpoint of a cross-strand edge bowed inward toward the central axis for a Swiss architectural web. */
export function edgeArcPoints(a: Vec3, b: Vec3, segments = 14): Vec3[] {
  const midX = (a[0] + b[0]) * 0.5 * 0.36;
  const midY = (a[1] + b[1]) * 0.5;
  const midZ = (a[2] + b[2]) * 0.5 * 0.36;
  const pts: Vec3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    pts.push([
      u * u * a[0] + 2 * u * t * midX + t * t * b[0],
      u * u * a[1] + 2 * u * t * midY + t * t * b[1],
      u * u * a[2] + 2 * u * t * midZ + t * t * b[2],
    ]);
  }
  return pts;
}

/** Sample a strand curve between t0 and t1 into polyline points. */
export function sampleStrand(pillar: PillarId, t0: number, t1: number, steps = 64): Vec3[] {
  const pts: Vec3[] = [];
  if (t1 <= t0) return pts;
  for (let i = 0; i <= steps; i++) {
    const t = t0 + ((t1 - t0) * i) / steps;
    pts.push(strandPoint(pillar, t));
  }
  return pts;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (v: Vec3): Vec3 => {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
};

export type ChamferedRibbonData = {
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
};

/**
 * Extrude an 8-sided chamfered architectural ribbon along [t0..t1] of a strand,
 * oriented radially outward so facets stay twist-free and catch crisp ink crease edges.
 */
export function buildChamferedRibbonData(
  pillar: PillarId,
  t0: number,
  t1: number,
  halfDepth: number,
  halfWidth: number,
  steps = 84,
): ChamferedRibbonData {
  // 8-point chamfered octagon profile in (outward N, binormal B)
  const profile: [number, number][] = [
    [halfDepth, halfWidth * 0.56],
    [halfDepth * 0.48, halfWidth],
    [-halfDepth * 0.48, halfWidth],
    [-halfDepth, halfWidth * 0.56],
    [-halfDepth, -halfWidth * 0.56],
    [-halfDepth * 0.48, -halfWidth],
    [halfDepth * 0.48, -halfWidth],
    [halfDepth, -halfWidth * 0.56],
  ];
  const sides = profile.length;
  const ringVerts = sides + 1; // +1 for seamless UVs around circumference
  const posList: number[] = [];
  const uvList: number[] = [];
  const idxList: number[] = [];

  const eps = 0.0015;
  const span = Math.max(0.001, t1 - t0);
  const uRepeat = Math.max(2, span * 24);

  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const t = t0 + span * frac;
    const c = strandPoint(pillar, t);
    const pPrev = strandPoint(pillar, Math.max(0, t - eps));
    const pNext = strandPoint(pillar, Math.min(1, t + eps));
    const tangent = norm(sub(pNext, pPrev));
    const radial = norm([c[0], 0, c[2]]);
    const binormal = norm(cross(tangent, radial));
    const normal = norm(cross(binormal, tangent));

    for (let k = 0; k <= sides; k++) {
      const [dn, db] = profile[k % sides]!;
      posList.push(
        c[0] + normal[0] * dn + binormal[0] * db,
        c[1] + normal[1] * dn + binormal[1] * db,
        c[2] + normal[2] * dn + binormal[2] * db,
      );
      uvList.push(frac * uRepeat, (k / sides) * 2);
    }
  }

  for (let i = 0; i < steps; i++) {
    const row0 = i * ringVerts;
    const row1 = (i + 1) * ringVerts;
    for (let k = 0; k < sides; k++) {
      const a = row0 + k;
      const b = row1 + k;
      const c = row1 + k + 1;
      const d = row0 + k + 1;
      idxList.push(a, b, d, b, c, d);
    }
  }

  // Cap start and end cleanly
  const addCap = (t: number, ringOffset: number, flip: boolean) => {
    const center = strandPoint(pillar, t);
    const centerIdx = posList.length / 3;
    posList.push(center[0], center[1], center[2]);
    uvList.push(0.5, 0.5);
    for (let k = 0; k < sides; k++) {
      const a = ringOffset + k;
      const b = ringOffset + k + 1;
      if (flip) idxList.push(centerIdx, b, a);
      else idxList.push(centerIdx, a, b);
    }
  };
  addCap(t0, 0, true);
  addCap(t1, steps * ringVerts, false);

  return {
    positions: new Float32Array(posList),
    uvs: new Float32Array(uvList),
    indices: new Uint32Array(idxList),
  };
}

/** Rung gaps between the middle of the Inspect stage and its first or last grade. */
const INSPECT_HALF_RUNGS = 2.25;
const INSPECT_LOW = yAtT(rungHeightT(INSPECT_HALF_RUNGS));
const INSPECT_HIGH = yAtT(rungHeightT(RUNG_COUNT - 1 - INSPECT_HALF_RUNGS));
/** World units the Inspect camera moves per unit of panY. */
export const inspectPanRatio = (INSPECT_HIGH - INSPECT_LOW) / (rungY(RUNG_COUNT - 1) - rungY(0));
/** Camera height for an Inspect panY: V0 to V8+ maps onto a shorter range, so the stage never shows empty space past the ends. */
export const inspectCameraY = (panY: number): number => INSPECT_LOW + (panY - rungY(0)) * inspectPanRatio;

/** Given an inspect panY and strand yaw, return the closest rung index (0..9). */
export function rungClosestToY(y: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let r = 0; r < RUNG_COUNT; r++) {
    const d = Math.abs(rungY(r) - y);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

/**
 * Compute which rung is most cleanly facing the camera (+Z) near the center band during Orbit,
 * so the bottom focal readout updates live as the helix turns.
 */
export function frontFacingRung(yaw: number): number {
  let bestRung = 4;
  let bestScore = -Infinity;
  for (let r = 2; r <= 7; r++) {
    const t = rungT(r);
    for (const p of PILLAR_IDS) {
      const a = angleAt(p, t) - yaw;
      // Under Three.js rotation.y = yaw, +Z facing corresponds to sin(a - yaw) ~ +1.
      const zFacing = Math.sin(a);
      // Slight preference for mid rungs 4..6 so it sweeps smoothly across the signature body.
      const centerWeight = 1 - Math.abs(r - 4.5) * 0.08;
      const score = zFacing * centerWeight;
      if (score > bestScore) {
        bestScore = score;
        bestRung = r;
      }
    }
  }
  return bestRung;
}

/** Camera yaw (radians) that brings a specific node (pillar, rung) to face +Z directly toward the camera.
 *  Under Three.js rotation.y = yaw: z' = -x*sin(yaw) + z*cos(yaw) = R*sin(a - yaw), so a - yaw = PI/2. */
export function yawToFaceNode(pillar: PillarId, rung: number): number {
  const a = angleAt(pillar, rungT(rung));
  return a - Math.PI / 2;
}
