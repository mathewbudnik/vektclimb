// Seven distinct climber profiles for the Mastery Helix prototype:
// Slab specialist, Power climber, Movement-only, Hold collector, All-rounder, Breakthrough sniper, and Day-1 empty.
import {
  GRADE_FROM,
  GRADE_TO,
  STYLE_SPECS,
  deriveEdges,
  sendsForLevel,
  type HelixMastery,
  type StyleClimb,
  type StyleNode,
  type StyleSpec,
} from './model';

const SST_WALLS = ['Arch', 'Portside', 'Zone 4', 'Zone 7', 'Starboard', 'Zone 15'] as const;
const GRADES = GRADE_TO - GRADE_FROM + 1;

function pyramidFor(rung: number, mastery: number, sends: number, cap: number): number[] {
  if (sends === 0) return Array.from({ length: GRADES }, () => 0);
  const peak = Math.max(0, Math.min(GRADES - 2, cap, Math.round(rung * 0.75 + mastery * 2)));
  const top = Math.min(GRADES - 1, cap, peak + 1);
  const raw = Array.from({ length: GRADES }, (_, i) => {
    if (i > top) return 0;
    const dist = Math.abs(i - peak);
    return Math.max(1, 5 - dist * 1.4);
  });
  const sum = raw.reduce((a, b) => a + b, 0);
  const counts = raw.map((w) => Math.round((w / sum) * sends));
  const diff = sends - counts.reduce((a, b) => a + b, 0);
  counts[peak] = Math.max(0, (counts[peak] ?? 0) + diff);
  return counts;
}

function makeNode(spec: StyleSpec, mastery: number, seed: number, cap: number): StyleNode {
  const levelFloat = Math.max(0, Math.min(1, mastery)) * 10;
  const sends = mastery <= 0 ? 0 : Math.max(1, Math.round(sendsForLevel(levelFloat) + (seed % 4)));
  const hardest =
    sends === 0
      ? null
      : Math.min(cap, GRADE_TO, Math.max(GRADE_FROM, Math.round(spec.rung * 0.78 + mastery * 2.4)));

  const climbs: StyleClimb[] =
    sends === 0
      ? []
      : [0, 1, 2].map((k) => {
          const wall = SST_WALLS[(seed + k * 2) % SST_WALLS.length]!;
          const suffix = ['line', 'arete', 'problem', 'traverse'][(seed + k) % 4]!;
          return {
            name: `${wall} ${spec.name.toLowerCase()} ${suffix}`,
            wall,
            grade: Math.max(GRADE_FROM, (hardest ?? 0) - k),
            sends: Math.max(1, Math.round(sends / (k + 2.5))),
          };
        });

  return {
    ...spec,
    mastery,
    sends,
    flashRate: sends === 0 ? null : Math.round((0.28 + mastery * 0.48) * 100) / 100,
    hardest,
    pyramid: pyramidFor(spec.rung, mastery, sends, cap),
    climbs,
  };
}

/**
 * Build a fixture climber. `hardest` is the hardest send grade: it sets the solid helix height, and
 * styles above that rung are left locked so nothing lit sits on the dashed wireframe.
 */
export function buildHelixMastery(scores: Record<string, number>, hardest?: number): HelixMastery {
  const cap = hardest ?? GRADE_TO;
  const nodes: StyleNode[] = STYLE_SPECS.map((spec, idx) =>
    makeNode(spec, spec.rung > cap ? 0 : (scores[spec.id] ?? 0), idx + 1, cap),
  );
  const edges = deriveEdges(nodes);

  return hardest == null ? { nodes, edges } : { nodes, edges, hardestGrade: hardest };
}

/** Heavy Terrain + technical Holds + low-rung Movement. */
export const SLAB_SPECIALIST: HelixMastery = buildHelixMastery({
  'terrain-slab': 0.96,
  'terrain-vert': 0.9,
  'terrain-dihedral': 0.82,
  'terrain-arete': 0.78,
  'terrain-traverse': 0.66,
  'terrain-overhang': 0.24,
  'terrain-prow': 0.34,

  'holds-jug': 0.78,
  'holds-sidepull': 0.62,
  'holds-undercling': 0.54,
  'holds-crimp': 0.76,
  'holds-pinch': 0.18,
  'holds-sloper': 0.38,
  'holds-volume': 0.24,
  'holds-dual-tex': 0.44,

  'movement-smearing': 0.88,
  'movement-flagging': 0.72,
  'movement-mantle': 0.56,
  'movement-drop-knee': 0.36,
  'movement-heel-hook': 0.16,
}, 6);

/** Tall volume, thick Movement + upper-rung overhang/lip/cave/dyno constellation. */
export const POWER_CLIMBER: HelixMastery = buildHelixMastery({
  'terrain-slab': 0.08,
  'terrain-vert': 0.18,
  'terrain-dihedral': 0.14,
  'terrain-arete': 0.34,
  'terrain-traverse': 0.32,
  'terrain-overhang': 0.9,
  'terrain-prow': 0.78,
  'terrain-lip': 0.92,
  'terrain-cave': 0.84,
  'terrain-roof': 0.74,

  'holds-jug': 0.38,
  'holds-sidepull': 0.28,
  'holds-undercling': 0.42,
  'holds-crimp': 0.34,
  'holds-pinch': 0.86,
  'holds-sloper': 0.56,
  'holds-volume': 0.76,
  'holds-pocket': 0.64,
  'holds-gaston': 0.58,
  'holds-dual-tex': 0.3,

  'movement-smearing': 0.28,
  'movement-flagging': 0.58,
  'movement-mantle': 0.6,
  'movement-drop-knee': 0.72,
  'movement-heel-hook': 0.88,
  'movement-toe-hook': 0.94,
  'movement-compression': 0.96,
  'movement-deadpoint': 0.92,
  'movement-dyno': 0.98,
  'movement-coordination': 0.78,
}, 8);

/** One-dimensional Movement-heavy climber: thick amber strand, thin cobalt/teal strands. */
export const MOVEMENT_ONLY: HelixMastery = buildHelixMastery({
  'terrain-slab': 0.12,
  'terrain-vert': 0.14,
  'holds-jug': 0.16,
  'holds-volume': 0.18,

  'movement-smearing': 0.86,
  'movement-flagging': 0.92,
  'movement-mantle': 0.84,
  'movement-drop-knee': 0.76,
  'movement-heel-hook': 0.9,
  'movement-toe-hook': 0.82,
  'movement-compression': 0.68,
  'movement-deadpoint': 0.74,
  'movement-dyno': 0.94,
  'movement-coordination': 0.62,
}, 7);

/** One-dimensional Hold collector: thick teal strand, nearly empty Terrain/Movement. */
export const HOLD_COLLECTOR: HelixMastery = buildHelixMastery({
  'terrain-vert': 0.18,
  'movement-smearing': 0.14,

  'holds-jug': 0.94,
  'holds-sidepull': 0.88,
  'holds-undercling': 0.82,
  'holds-crimp': 0.96,
  'holds-pinch': 0.84,
  'holds-sloper': 0.78,
  'holds-volume': 0.72,
  'holds-pocket': 0.86,
  'holds-gaston': 0.64,
  'holds-dual-tex': 0.58,
}, 5);

/** Evenly balanced across all three pillars: many linked styles, similar strand thickness. */
export const ALL_ROUNDER: HelixMastery = buildHelixMastery({
  'terrain-slab': 0.72,
  'terrain-vert': 0.68,
  'terrain-dihedral': 0.62,
  'terrain-arete': 0.74,
  'terrain-traverse': 0.58,
  'terrain-overhang': 0.82,
  'terrain-prow': 0.54,
  'terrain-lip': 0.44,

  'holds-jug': 0.74,
  'holds-sidepull': 0.64,
  'holds-undercling': 0.6,
  'holds-crimp': 0.8,
  'holds-pinch': 0.66,
  'holds-sloper': 0.72,
  'holds-volume': 0.62,
  'holds-pocket': 0.38,

  'movement-smearing': 0.7,
  'movement-flagging': 0.76,
  'movement-mantle': 0.64,
  'movement-drop-knee': 0.62,
  'movement-heel-hook': 0.82,
  'movement-toe-hook': 0.66,
  'movement-compression': 0.58,
  'movement-deadpoint': 0.36,
}, 7);

/** Low-volume beginner who tops out at V4: a short solid helix with a long dashed wireframe above it. */
export const BREAKTHROUGH_SNIPER: HelixMastery = buildHelixMastery(
  {
    'terrain-slab': 0.24,
    'holds-jug': 0.32,
    'movement-smearing': 0.22,
    'terrain-traverse': 0.3,
    'holds-pinch': 0.26,
    'movement-heel-hook': 0.28,
  },
  4,
);

/** Day 1 climber: every style locked, dashed scaffold ready to grow. */
export const OPEN_MASTERY: HelixMastery = buildHelixMastery({});

export type FixtureKey = 'slab' | 'power' | 'movement' | 'holds' | 'allrounder' | 'sniper' | 'open';

type FixtureMeta = { label: string; climber: string; data: HelixMastery };

const META: Record<FixtureKey, FixtureMeta> = {
  slab: { label: 'Slab specialist', climber: 'Alex', data: SLAB_SPECIALIST },
  power: { label: 'Power climber', climber: 'Maya', data: POWER_CLIMBER },
  movement: { label: 'Movement only', climber: 'Kai', data: MOVEMENT_ONLY },
  holds: { label: 'Holds only', climber: 'Sam', data: HOLD_COLLECTOR },
  allrounder: { label: 'All-rounder', climber: 'Jordan', data: ALL_ROUNDER },
  sniper: { label: 'Breakthrough', climber: 'Lee', data: BREAKTHROUGH_SNIPER },
  open: { label: 'Day 1 empty', climber: 'New climber', data: OPEN_MASTERY },
};

/** Header grade badge and hardest send, both derived from the fixture's own hardest grade. */
export const HELIX_FIXTURES: Record<FixtureKey, FixtureMeta & { grade: string; hardest: string | null }> = Object.fromEntries(
  (Object.keys(META) as FixtureKey[]).map((key) => {
    const hardest = META[key].data.hardestGrade ?? null;
    return [key, { ...META[key], grade: hardest == null ? 'New' : `V${Math.max(0, hardest - 1)}`, hardest: hardest == null ? null : `V${hardest}` }];
  }),
) as Record<FixtureKey, FixtureMeta & { grade: string; hardest: string | null }>;
