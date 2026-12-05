// Mastery Helix domain model: 10 progression rungs × 3 pillars (30 styles) + unnamed links between styles that go together.
// Pure data and growth math; backend climb-tag feeds stay out of scope until the prototype gate passes.

import type { StyleId } from '@vekt/shared/styles';
import type { ThemeName } from '../../styles/palette';

export type PillarId = 'terrain' | 'holds' | 'movement';
export type NodeState = 'locked' | 'progress' | 'mastered';
export type SkillRank = 'Locked' | 'Rank I' | 'Rank II' | 'Mastered';

export const PILLAR_IDS = ['terrain', 'holds', 'movement'] as const satisfies readonly PillarId[];

export const PILLAR_TITLE: Record<PillarId, string> = {
  terrain: 'Terrain',
  holds: 'Holds',
  movement: 'Movement',
};

/** Strand colours: VEKT's own indigo, coral and citron, as the tab icons use them. Coral here is the Holds strand, not a rival. */
export const PILLAR_COLOR: Record<PillarId, string> = {
  terrain: 'var(--vk-mid)',
  holds: 'var(--vk-rival)',
  movement: 'var(--vk-spark)',
};

/** The same colours as hex for three.js, which cannot read CSS variables. Keep in step with styles/index.css. */
export function pillarHex(theme: ThemeName): Record<PillarId, string> {
  return theme === 'dark'
    ? { terrain: '#9D4DFF', holds: '#FF6B7B', movement: '#E5D849' }
    : { terrain: '#6F00FF', holds: '#F15060', movement: '#E5D849' };
}

/** Flat shadow tones per pillar for the stepped tube shading. */
export const PILLAR_SHADE: Record<PillarId, string> = {
  terrain: '#5A00D1',
  holds: '#C93A4A',
  movement: '#C4B52E',
};

/** Aubergine facet edge round every strand and ring; on the dark canvas it melts into the ground. */
export const HELIX_EDGE = '#171326';

export const PILLAR_UI_COLOR: Record<PillarId, string> = PILLAR_COLOR;

export const HELIX_INDIGO = '#6F00FF';

/** Line ink and the pale fill of the helix, per theme. Ink on paper stays at AA contrast in both. */
export function helixColors(theme: ThemeName): { ink: string; paper: string } {
  return theme === 'dark' ? { ink: '#F4F3EE', paper: '#211B38' } : { ink: '#171326', paper: '#EFEAFF' };
}

export const GRADE_FROM = 0; // pyramid index 0 = V0
export const GRADE_TO = 10; // pyramid index 10 = V10+
export const RUNG_COUNT = 10;
export const SENDS_PER_LEVEL = 5;
export const MASTERED_LEVEL = 8; // Level 8+ (mastery >= 0.8) counts as mastered / completed

export type StyleClimb = {
  name: string;
  wall: string;
  grade: number;
  sends: number;
};

export type StyleSpec = {
  id: string;
  name: string;
  pillar: PillarId;
  /** 0 (V0 foundation) to 9 (V8+ peak). */
  rung: number;
};

export type StyleNode = StyleSpec & {
  /** 0 to 1. */
  mastery: number;
  sends: number;
  /** 0 to 1, or null with no sends. */
  flashRate: number | null;
  /** V grade (0..10), or null with no sends. */
  hardest: number | null;
  /** Sends per grade from V0 to V10+ (length 11). */
  pyramid: number[];
  climbs: StyleClimb[];
};

export type StyleEdgeDef = {
  id: string;
  a: string;
  b: string;
};

export type StyleEdge = StyleEdgeDef & {
  /** True once both ends have at least one send. Edges are unnamed. */
  lit: boolean;
};

export type HelixMastery = {
  nodes: StyleNode[];
  edges: StyleEdge[];
  /** The climber's hardest send grade (0..10). Sets how tall the solid helix is. Missing: falls back to the lit styles' own grades. */
  hardestGrade?: number | null;
};

/** Ordered from V0 foundation (rung 0, base) to V8+ peak (rung 9, top). */
export const RUNG_SPECS: readonly { rung: number; label: string; terrain: [StyleId, string]; holds: [StyleId, string]; movement: [StyleId, string] }[] = [
  { rung: 0, label: 'V0', terrain: ['terrain-slab', 'Slab'], holds: ['holds-jug', 'Jug'], movement: ['movement-smearing', 'Smearing'] },
  { rung: 1, label: 'V1', terrain: ['terrain-vert', 'Vert'], holds: ['holds-sidepull', 'Sidepull'], movement: ['movement-flagging', 'Flagging'] },
  { rung: 2, label: 'V2', terrain: ['terrain-dihedral', 'Dihedral'], holds: ['holds-undercling', 'Undercling'], movement: ['movement-mantle', 'Mantle'] },
  { rung: 3, label: 'V3', terrain: ['terrain-arete', 'Arete'], holds: ['holds-crimp', 'Crimp'], movement: ['movement-drop-knee', 'Drop knee'] },
  { rung: 4, label: 'V4', terrain: ['terrain-traverse', 'Traverse'], holds: ['holds-pinch', 'Pinch'], movement: ['movement-heel-hook', 'Heel hook'] },
  { rung: 5, label: 'V5', terrain: ['terrain-overhang', 'Overhang'], holds: ['holds-sloper', 'Sloper'], movement: ['movement-toe-hook', 'Toe hook'] },
  { rung: 6, label: 'V6', terrain: ['terrain-prow', 'Prow'], holds: ['holds-volume', 'Volume'], movement: ['movement-compression', 'Compression'] },
  { rung: 7, label: 'V7', terrain: ['terrain-lip', 'Lip'], holds: ['holds-pocket', 'Pocket'], movement: ['movement-deadpoint', 'Deadpoint'] },
  { rung: 8, label: 'V8', terrain: ['terrain-cave', 'Cave'], holds: ['holds-gaston', 'Gaston'], movement: ['movement-dyno', 'Dyno'] },
  { rung: 9, label: 'V8+', terrain: ['terrain-roof', 'Roof'], holds: ['holds-dual-tex', 'Dual-tex'], movement: ['movement-coordination', 'Coordination'] },
];

export const STYLE_SPECS: readonly StyleSpec[] = RUNG_SPECS.flatMap((r) => [
  { id: r.terrain[0], name: r.terrain[1], pillar: 'terrain' as const, rung: r.rung },
  { id: r.holds[0], name: r.holds[1], pillar: 'holds' as const, rung: r.rung },
  { id: r.movement[0], name: r.movement[1], pillar: 'movement' as const, rung: r.rung },
]);

/** Curated cross-strand links between styles that naturally go together on gym boulders. Unnamed on purpose. */
export const STYLE_EDGE_DEFS: readonly StyleEdgeDef[] = [
  { id: 'slab-smearing', a: 'terrain-slab', b: 'movement-smearing' },
  { id: 'jug-slab', a: 'holds-jug', b: 'terrain-slab' },
  { id: 'vert-flagging', a: 'terrain-vert', b: 'movement-flagging' },
  { id: 'sidepull-vert', a: 'holds-sidepull', b: 'terrain-vert' },
  { id: 'dihedral-mantle', a: 'terrain-dihedral', b: 'movement-mantle' },
  { id: 'undercling-dihedral', a: 'holds-undercling', b: 'terrain-dihedral' },
  { id: 'arete-crimp', a: 'terrain-arete', b: 'holds-crimp' },
  { id: 'crimp-drop-knee', a: 'holds-crimp', b: 'movement-drop-knee' },
  { id: 'arete-heel-hook', a: 'terrain-arete', b: 'movement-heel-hook' },
  { id: 'traverse-drop-knee', a: 'terrain-traverse', b: 'movement-drop-knee' },
  { id: 'pinch-traverse', a: 'holds-pinch', b: 'terrain-traverse' },
  { id: 'overhang-heel-hook', a: 'terrain-overhang', b: 'movement-heel-hook' },
  { id: 'sloper-mantle', a: 'holds-sloper', b: 'movement-mantle' },
  { id: 'overhang-toe-hook', a: 'terrain-overhang', b: 'movement-toe-hook' },
  { id: 'prow-compression', a: 'terrain-prow', b: 'movement-compression' },
  { id: 'volume-mantle', a: 'holds-volume', b: 'movement-mantle' },
  { id: 'volume-dyno', a: 'holds-volume', b: 'movement-dyno' },
  { id: 'pinch-compression', a: 'holds-pinch', b: 'movement-compression' },
  { id: 'lip-deadpoint', a: 'terrain-lip', b: 'movement-deadpoint' },
  { id: 'pocket-deadpoint', a: 'holds-pocket', b: 'movement-deadpoint' },
  { id: 'cave-toe-hook', a: 'terrain-cave', b: 'movement-toe-hook' },
  { id: 'gaston-compression', a: 'holds-gaston', b: 'movement-compression' },
  { id: 'cave-dyno', a: 'terrain-cave', b: 'movement-dyno' },
  { id: 'roof-toe-hook', a: 'terrain-roof', b: 'movement-toe-hook' },
  { id: 'roof-coordination', a: 'terrain-roof', b: 'movement-coordination' },
  { id: 'dual-tex-coordination', a: 'holds-dual-tex', b: 'movement-coordination' },
  { id: 'dual-tex-flagging', a: 'holds-dual-tex', b: 'movement-flagging' },
];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function nodeState(n: Pick<StyleNode, 'mastery' | 'sends'>): NodeState {
  if (n.sends <= 0 || n.mastery <= 0) return 'locked';
  if (n.mastery >= MASTERED_LEVEL / 10) return 'mastered';
  return 'progress';
}

export function nodeLevel(n: Pick<StyleNode, 'mastery' | 'sends'>): number {
  if (n.sends <= 0 || n.mastery <= 0) return 0;
  return Math.max(1, Math.min(10, Math.floor(clamp01(n.mastery) * 10)));
}

export function skillRank(n: Pick<StyleNode, 'mastery' | 'sends'>): SkillRank {
  const lvl = nodeLevel(n);
  if (lvl === 0) return 'Locked';
  if (lvl >= MASTERED_LEVEL) return 'Mastered';
  if (lvl >= 4) return 'Rank II';
  return 'Rank I';
}

/**
 * Single source of truth for progress inside the current level, used by the segment bar, the
 * rings and the milestone text so they can never disagree. Sends are clamped to stay inside the
 * current level: a node that has the sends for its next level but has not levelled up yet reads
 * "one send away", never "full".
 */
export function levelProgressInfo(n: Pick<StyleNode, 'mastery' | 'sends'>): {
  level: number;
  /** Segments filled (0..SENDS_PER_LEVEL, never full before level 10). */
  filled: number;
  /** Sends still needed for the next level (0 at level 10). */
  togo: number;
} {
  const level = nodeLevel(n);
  if (level === 0) return { level, filled: 0, togo: SENDS_PER_LEVEL };
  if (level >= 10) return { level, filled: SENDS_PER_LEVEL, togo: 0 };
  // Distance to the next level's send count, at least 1 (a node can hold the sends for its next level
  // before it levels up). The bar shows the last SENDS_PER_LEVEL sends of that distance, never full.
  const togo = Math.max(1, sendsForLevel(level + 1) - n.sends);
  const filled = Math.max(0, Math.min(SENDS_PER_LEVEL - 1, SENDS_PER_LEVEL - togo));
  return { level, filled, togo };
}

/** Discrete send ticks filled (0..5) within the current 5-send level. */
export function levelSegments(n: Pick<StyleNode, 'mastery' | 'sends'>): number {
  return levelProgressInfo(n).filled;
}

/** Progress (0..1) within the current level toward the next level. */
export function levelProgress(n: Pick<StyleNode, 'mastery' | 'sends'>): number {
  return levelProgressInfo(n).filled / SENDS_PER_LEVEL;
}

export function sendsForLevel(level: number): number {
  return level * SENDS_PER_LEVEL;
}

export function milestone(n: StyleNode): string | null {
  const { level, togo } = levelProgressInfo(n);
  if (level >= 10) return null;
  if (n.sends === 0 || level === 0) return 'Send one climb with this style to unlock Rank I.';
  if (level === MASTERED_LEVEL - 1) {
    return `${togo} more ${togo === 1 ? 'send' : 'sends'} to complete Mastery (L${MASTERED_LEVEL}).`;
  }
  return `Level ${level + 1} is ${togo} ${togo === 1 ? 'send' : 'sends'} away.`;
}

export const gradeLabel = (v: number | null): string => {
  if (v == null) return 'None';
  return v >= GRADE_TO ? `V${GRADE_TO}+` : `V${v}`;
};

export function findNode(m: HelixMastery, id: string): StyleNode | null {
  return m.nodes.find((n) => n.id === id) ?? null;
}

/** Styles linked to `nodeId`, active ones first. Links carry no names. */
export function linkedNodesFor(m: HelixMastery, nodeId: string): Array<{ edgeId: string; node: StyleNode; lit: boolean }> {
  const out: Array<{ edgeId: string; node: StyleNode; lit: boolean }> = [];
  for (const edge of m.edges) {
    const otherId = edge.a === nodeId ? edge.b : edge.b === nodeId ? edge.a : null;
    if (!otherId) continue;
    const node = findNode(m, otherId);
    if (node) out.push({ edgeId: edge.id, node, lit: edge.lit });
  }
  return out.sort(
    (x, y) =>
      Number(nodeState(y.node) !== 'locked') - Number(nodeState(x.node) !== 'locked') ||
      y.node.mastery - x.node.mastery ||
      x.node.name.localeCompare(y.node.name),
  );
}

/** The style to go for next: the lowest one not lit yet, else the one furthest from mastered. Null once all are mastered. */
export function nextStyle(m: HelixMastery, pillar: PillarId | null): StyleNode | null {
  const open = m.nodes.filter((n) => (pillar == null || n.pillar === pillar) && nodeState(n) !== 'mastered');
  const locked = open.filter((n) => nodeState(n) === 'locked').sort((a, b) => a.rung - b.rung);
  return locked[0] ?? open.sort((a, b) => a.mastery - b.mastery)[0] ?? null;
}

/** Edges between styles, lit when both ends have at least one send. */
export function deriveEdges(nodes: readonly StyleNode[]): StyleEdge[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return STYLE_EDGE_DEFS.map((def) => {
    const na = byId.get(def.a);
    const nb = byId.get(def.b);
    const lit = Boolean(na && nb && nodeState(na) !== 'locked' && nodeState(nb) !== 'locked');
    return { ...def, lit };
  });
}

/** Vertical padding and span of the 10 rungs inside the helix's 0..1 height, shared with geometry. */
export const RUNG_T_PAD = 0.06;
export const RUNG_T_SPAN = 0.88;
/** Normalized helix height (0..1) of a rung. */
export const rungHeightT = (rung: number): number => RUNG_T_PAD + (rung / (RUNG_COUNT - 1)) * RUNG_T_SPAN;

export type HelixMetrics = {
  totalSends: number;
  overallLevel: number;
  /** Hardest rung reached (0..9), or null with no sends. Uses the style's hardest grade when known, else its rung. */
  reachRung: number | null;
  /** 0..1 height of the solid strands. The helix is as tall as the grades you send. */
  solidHeight: number;
  /** 0..1 height of the unlit strands above the solid part: the whole helix, so a new climber sees what there is to light. */
  wireHeight: number;
  pillarSends: Record<PillarId, number>;
  pillarShare: Record<PillarId, number>;
  /** Tube radius per pillar, log-scaled by send volume and clamped so an empty strand stays a thin visible line. */
  strandRadius: Record<PillarId, number>;
  dominantPillar: PillarId | null;
  archetype: string;
  activeCount: number;
  masteredCount: number;
  litEdgeCount: number;
};

export const MIN_STRAND_R = 0.012;
export const MAX_STRAND_R = 0.07;
/** Sends in one pillar at which the strand reaches full thickness. */
export const VOLUME_SATURATION_SENDS = 600;
/** Log knee: below about this many sends thickness still grows fast, so 10 sends reads clearly thicker than 0. */
const VOLUME_KNEE_SENDS = 10;

/** Strand tube radius for a pillar's send count: log-scaled, thin but visible at zero. */
export function strandRadiusFor(sends: number): number {
  const s = Math.max(0, sends);
  const t = clamp01(Math.log1p(s / VOLUME_KNEE_SENDS) / Math.log1p(VOLUME_SATURATION_SENDS / VOLUME_KNEE_SENDS));
  return MIN_STRAND_R + (MAX_STRAND_R - MIN_STRAND_R) * t;
}

/** Solid helix height (0..1) for a hardest rung: tops out just above that rung. */
export function solidHeightForRung(rung: number): number {
  return clamp01(rungHeightT(Math.max(0, Math.min(RUNG_COUNT - 1, rung))) + RUNG_T_PAD);
}

export function helixMetrics(m: HelixMastery): HelixMetrics {
  const pillarSends: Record<PillarId, number> = { terrain: 0, holds: 0, movement: 0 };
  let totalSends = 0;
  let activeCount = 0;
  let masteredCount = 0;
  let reachRung: number | null = null;

  for (const n of m.nodes) {
    pillarSends[n.pillar] += n.sends;
    totalSends += n.sends;
    const st = nodeState(n);
    if (st !== 'locked') {
      activeCount += 1;
      const reach = Math.min(RUNG_COUNT - 1, n.hardest ?? n.rung);
      reachRung = reachRung == null ? reach : Math.max(reachRung, reach);
    }
    if (st === 'mastered') masteredCount += 1;
  }

  const pillarShare: Record<PillarId, number> =
    totalSends === 0
      ? { terrain: 1 / 3, holds: 1 / 3, movement: 1 / 3 }
      : {
          terrain: pillarSends.terrain / totalSends,
          holds: pillarSends.holds / totalSends,
          movement: pillarSends.movement / totalSends,
        };

  const strandRadius: Record<PillarId, number> = {
    terrain: strandRadiusFor(pillarSends.terrain),
    holds: strandRadiusFor(pillarSends.holds),
    movement: strandRadiusFor(pillarSends.movement),
  };

  // The climber's hardest send grade wins over per-style grades, which are only a fallback.
  if (reachRung != null && m.hardestGrade != null) reachRung = Math.max(0, Math.min(RUNG_COUNT - 1, m.hardestGrade));
  const empty = totalSends === 0 || reachRung == null;
  const solidHeight = reachRung == null || empty ? 0 : solidHeightForRung(reachRung);
  const wireHeight = 1;

  const overallLevel = totalSends === 0 ? 1 : 1 + Math.floor(totalSends / 14);
  const litEdgeCount = m.edges.filter((e) => e.lit).length;

  const shares = PILLAR_IDS.map((p) => ({ p, s: pillarShare[p] })).sort((a, b) => b.s - a.s);
  const spread = shares[0]!.s - shares[2]!.s;
  const dominantPillar = totalSends === 0 ? null : spread < 0.08 ? null : shares[0]!.p;

  const archetype = computeArchetype(m, totalSends, spread, shares[0]!.p, pillarShare);

  return {
    totalSends,
    overallLevel,
    reachRung,
    solidHeight,
    wireHeight,
    pillarSends,
    pillarShare,
    strandRadius,
    dominantPillar,
    archetype,
    activeCount,
    masteredCount,
    litEdgeCount,
  };
}

function computeArchetype(m: HelixMastery, totalSends: number, spread: number, topPillar: PillarId, shares: Record<PillarId, number>): string {
  if (totalSends === 0) return 'Uncharted';
  if (spread < 0.08) return 'All-rounder';

  const topNodes = [...m.nodes].filter((n) => n.sends > 0).sort((a, b) => b.mastery - a.mastery || b.sends - a.sends);
  const lead = topNodes[0];
  if (!lead) return 'All-rounder';

  if (shares.movement >= 0.62) return 'Movement technician';
  if (shares.holds >= 0.62) return 'Hold specialist';
  if (topPillar === 'terrain' && (lead.id === 'terrain-slab' || lead.id === 'terrain-vert')) return 'Slab specialist';
  if (lead.rung >= 5 && (topPillar === 'movement' || lead.id === 'terrain-overhang' || lead.id === 'terrain-lip' || lead.id === 'terrain-roof')) {
    return 'Power climber';
  }
  if (lead.id === 'holds-crimp') return 'Crimp specialist';
  if (topPillar === 'movement') return 'Movement technician';
  if (topPillar === 'holds') return `${lead.name} specialist`;
  return `${lead.name} climber`;
}

/** Pick up to `max` top active nodes spaced at least 2 rungs apart so Depth 1 leader lines don't collide. */
export function signatureNodes(m: HelixMastery, max = 3): StyleNode[] {
  const ranked = [...m.nodes]
    .filter((n) => nodeState(n) !== 'locked')
    .sort((a, b) => b.mastery - a.mastery || b.rung - a.rung || b.sends - a.sends);

  const picked: StyleNode[] = [];
  for (const n of ranked) {
    if (picked.every((p) => Math.abs(p.rung - n.rung) >= 2)) {
      picked.push(n);
      if (picked.length >= max) break;
    }
  }
  return picked;
}

/** Rung label + its three style names for the focal readout. */
export function rungSummary(rungIndex: number): { label: string; styles: [string, string, string] } {
  const r = RUNG_SPECS[Math.max(0, Math.min(RUNG_COUNT - 1, rungIndex))]!;
  return { label: r.label, styles: [r.terrain[1], r.holds[1], r.movement[1]] };
}
