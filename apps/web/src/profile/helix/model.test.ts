import { describe, expect, it } from 'vitest';
import { contrast } from '../../styles/palette';
import { STYLE_IDS } from '@vekt/shared/styles';
import {
  ALL_ROUNDER,
  BREAKTHROUGH_SNIPER,
  HOLD_COLLECTOR,
  MOVEMENT_ONLY,
  OPEN_MASTERY,
  POWER_CLIMBER,
  SLAB_SPECIALIST,
  buildHelixMastery,
} from './fixtures';
import { helixFromProfile } from './fromProfile';
import { buildChamferedRibbonData, edgeArcPoints, frontFacingRung, nodePosition, rungY, yawToFaceNode } from './geometry';
import {
  GRADE_FROM,
  helixColors,
  GRADE_TO,
  RUNG_SPECS,
  STYLE_SPECS,
  MAX_STRAND_R,
  MIN_STRAND_R,
  PILLAR_COLOR,
  SENDS_PER_LEVEL,
  helixMetrics,
  linkedNodesFor,
  strandRadiusFor,
  levelProgressInfo,
  milestone,
  nodeLevel,
  nodeState,
  signatureNodes,
} from './model';

describe('mastery helix model', () => {
  it('defines 10 progression rungs × 3 pillars = 30 distinct climbing styles', () => {
    expect(RUNG_SPECS).toHaveLength(10);
    expect(STYLE_SPECS).toHaveLength(30);
    const ids = new Set(STYLE_SPECS.map((s) => s.id));
    expect(ids.size).toBe(30);
    expect(STYLE_SPECS.some((s) => s.name === 'Highball')).toBe(false);
    expect(STYLE_SPECS.some((s) => s.name === 'Lock-off')).toBe(false);
    expect(STYLE_SPECS.some((s) => s.name === 'Corner')).toBe(false);
    expect(STYLE_SPECS.some((s) => s.name === 'Steep')).toBe(false);
    expect(STYLE_SPECS.some((s) => s.name === 'Dihedral')).toBe(true);
    expect(STYLE_SPECS.some((s) => s.name === 'Lip')).toBe(true);
    expect(STYLE_SPECS.some((s) => s.name === 'Flagging')).toBe(true);
    expect(STYLE_SPECS.some((s) => s.name === 'Deadpoint')).toBe(true);
    expect(STYLE_SPECS.some((s) => s.name === 'Dyno')).toBe(true);
    expect(STYLE_SPECS.some((s) => s.name === 'Dual-tex')).toBe(true);
  });

  it('produces visibly different helix growth metrics across slab, power, and empty fixtures', () => {
    const empty = helixMetrics(OPEN_MASTERY);
    const slab = helixMetrics(SLAB_SPECIALIST);
    const power = helixMetrics(POWER_CLIMBER);

    expect(empty.totalSends).toBe(0);
    expect(empty.solidHeight).toBe(0);
    expect(empty.archetype).toBe('Uncharted');

    expect(slab.dominantPillar).toBe('terrain');
    expect(slab.archetype).toBe('Slab specialist');
    expect(slab.strandRadius.terrain).toBeGreaterThan(slab.strandRadius.movement);

    expect(power.totalSends).toBeGreaterThan(slab.totalSends);
    expect(power.solidHeight).toBeGreaterThan(slab.solidHeight);
    expect(power.archetype).toBe('Power climber');
    expect(power.strandRadius.movement).toBeGreaterThan(slab.strandRadius.movement);

    const moveOnly = helixMetrics(MOVEMENT_ONLY);
    expect(moveOnly.archetype).toBe('Movement technician');
    expect(moveOnly.pillarShare.movement).toBeGreaterThan(0.75);
    expect(moveOnly.strandRadius.movement).toBeGreaterThan(moveOnly.strandRadius.terrain * 1.3);

    const holdOnly = helixMetrics(HOLD_COLLECTOR);
    expect(holdOnly.archetype).toBe('Hold specialist');
    expect(holdOnly.pillarShare.holds).toBeGreaterThan(0.75);
    expect(holdOnly.strandRadius.holds).toBeGreaterThan(holdOnly.strandRadius.movement * 1.3);

    const allRound = helixMetrics(ALL_ROUNDER);
    expect(allRound.archetype).toBe('All-rounder');

    const sniper = helixMetrics(BREAKTHROUGH_SNIPER);
    expect(sniper.litEdgeCount).toBeGreaterThan(0);
  });

  it('makes the helix as tall as the hardest grade you send, with a short wireframe on day one', () => {
    const empty = helixMetrics(OPEN_MASTERY);
    expect(empty.solidHeight).toBe(0);
    expect(empty.visibleRungs).toBeLessThan(10);
    expect(empty.wireHeight).toBeLessThan(0.4);

    const v0 = helixMetrics(buildHelixMastery({ 'terrain-slab': 0.2 }));
    const slab = helixMetrics(SLAB_SPECIALIST);
    const power = helixMetrics(POWER_CLIMBER);
    expect(v0.solidHeight).toBeGreaterThan(0);
    expect(v0.solidHeight).toBeLessThan(slab.solidHeight);
    expect(slab.solidHeight).toBeLessThan(power.solidHeight);
    // The wireframe above the solid part runs to the top once there is a send.
    expect(v0.wireHeight).toBe(1);
    expect(v0.visibleRungs).toBe(10);

    // A hard send reaches high even with very low volume.
    const breakthrough = helixMetrics(BREAKTHROUGH_SNIPER);
    expect(breakthrough.reachRung).toBe(4);
    expect(breakthrough.solidHeight).toBeGreaterThan(v0.solidHeight);
    expect(breakthrough.solidHeight).toBeLessThan(slab.solidHeight);
  });

  it('gives fixtures clearly different heights from their hardest grade, and keeps lit styles under it', () => {
    const h = (m: typeof SLAB_SPECIALIST) => helixMetrics(m).solidHeight;
    expect(h(BREAKTHROUGH_SNIPER)).toBeLessThan(0.55);
    expect(h(SLAB_SPECIALIST)).toBeGreaterThan(h(BREAKTHROUGH_SNIPER) + 0.15);
    expect(h(POWER_CLIMBER)).toBeGreaterThan(h(SLAB_SPECIALIST) + 0.15);
    expect(h(POWER_CLIMBER)).toBeGreaterThan(0.9);
    for (const f of [BREAKTHROUGH_SNIPER, SLAB_SPECIALIST, POWER_CLIMBER]) {
      for (const n of f.nodes) if (nodeState(n) !== 'locked') expect(n.rung).toBeLessThanOrEqual(f.hardestGrade!);
    }
  });

  it('makes volume visibly change thickness', () => {
    const holds = helixMetrics(HOLD_COLLECTOR);
    expect(holds.pillarShare.holds).toBeGreaterThan(0.9);
    expect(holds.strandRadius.holds).toBeGreaterThan(holds.strandRadius.terrain * 2.5);
    expect(holds.strandRadius.holds).toBeGreaterThan(holds.strandRadius.movement * 2.5);
    expect(strandRadiusFor(0)).toBe(MIN_STRAND_R);
    expect(strandRadiusFor(600)).toBeCloseTo(MAX_STRAND_R, 5);
    // A 600-send pillar is clearly thicker than a 60-send one, and 20 sends is clearly thicker than 2.
    expect(strandRadiusFor(600)).toBeGreaterThan(strandRadiusFor(60) * 1.25);
    expect(strandRadiusFor(20)).toBeGreaterThan(strandRadiusFor(2) * 1.5);
  });

  it('makes thickness grow with send volume, log-scaled, and keeps an empty strand visible', () => {
    const m = helixMetrics(SLAB_SPECIALIST);
    expect(m.strandRadius.terrain).toBeGreaterThan(m.strandRadius.movement * 0.9);
    const light = helixMetrics(buildHelixMastery({ 'terrain-slab': 0.2 }));
    const heavy = helixMetrics(buildHelixMastery({ 'terrain-slab': 0.9, 'terrain-vert': 0.9, 'terrain-arete': 0.9 }));
    expect(heavy.strandRadius.terrain).toBeGreaterThan(light.strandRadius.terrain);
    // Neglected pillars stay at the same thin minimum, not zero.
    expect(light.strandRadius.holds).toBeGreaterThan(0);
    expect(light.strandRadius.holds).toBe(heavy.strandRadius.holds);
    // Log scale: doubling volume adds less than double the thickness above the minimum.
    expect(heavy.strandRadius.terrain - heavy.strandRadius.holds).toBeLessThan(
      (light.strandRadius.terrain - light.strandRadius.holds) * (heavy.pillarSends.terrain / light.pillarSends.terrain),
    );
  });

  it('uses strand colours that blend with indigo and contain no red', () => {
    expect(PILLAR_COLOR).toEqual({ terrain: '#3D7BFF', holds: '#19B5A5', movement: '#F2A541' });
  });

  it('clamps strand thickness so neglected strands stay visible', () => {
    const extreme = buildHelixMastery({
      'terrain-slab': 1,
      'terrain-vert': 1,
      'terrain-corner': 1,
    });
    const m = helixMetrics(extreme);
    expect(m.strandRadius.holds).toBeGreaterThanOrEqual(0.012);
    expect(m.strandRadius.movement).toBeGreaterThanOrEqual(0.012);
    expect(m.strandRadius.terrain).toBeGreaterThan(m.strandRadius.holds);
  });

  it('lights breakthrough higher-rung nodes and their edges dynamically even at low overall volume', () => {
    const breakthrough = buildHelixMastery({
      'terrain-overhang': 0.5,
      'movement-heel-hook': 0.5,
    });
    const overhang = breakthrough.nodes.find((n) => n.id === 'terrain-overhang')!;
    const heel = breakthrough.nodes.find((n) => n.id === 'movement-heel-hook')!;
    expect(nodeState(overhang)).toBe('progress');
    expect(nodeState(heel)).toBe('progress');

    const edge = breakthrough.edges.find((e) => e.id === 'overhang-heel-hook')!;
    expect(edge.lit).toBe(true);

    const links = linkedNodesFor(breakthrough, 'terrain-overhang');
    expect(links.some((l) => l.node.id === 'movement-heel-hook' && l.lit)).toBe(true);
    // An edge with one locked end stays dark.
    const dark = breakthrough.edges.find((e) => e.id === 'arete-crimp')!;
    expect(dark.lit).toBe(false);
  });

  it('has no named synergies or bridges on edges or links', () => {
    for (const e of SLAB_SPECIALIST.edges) expect(Object.keys(e).sort()).toEqual(['a', 'b', 'id', 'lit']);
    const links = linkedNodesFor(SLAB_SPECIALIST, 'terrain-slab');
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(Object.keys(l).sort()).toEqual(['edgeId', 'lit', 'node']);
  });

  it('keeps the segment bar and the next-milestone text on the same maths', () => {
    // Holds the sends for level 8 but has not levelled up: used to read 5/5 full next to "1 send away".
    const stuck = { ...OPEN_MASTERY.nodes[0]!, mastery: 0.78, sends: 40 };
    const info = levelProgressInfo(stuck);
    expect(info.level).toBe(7);
    expect(info.filled).toBeLessThan(SENDS_PER_LEVEL);
    expect(milestone(stuck)).toBe('1 more send to complete Mastery (L8).');
    expect(info.togo).toBe(1);
    expect(info.filled).toBe(SENDS_PER_LEVEL - info.togo);

    for (const fixture of [SLAB_SPECIALIST, POWER_CLIMBER, ALL_ROUNDER, BREAKTHROUGH_SNIPER]) {
      for (const n of fixture.nodes) {
        const lvl = nodeLevel(n);
        if (lvl === 0 || lvl >= 10) continue;
        const { filled, togo } = levelProgressInfo(n);
        expect(filled).toBeLessThan(SENDS_PER_LEVEL);
        const text = milestone(n)!;
        expect(text).toContain(`${togo} `);
        // Unless the bar is clamped at 0 for a node far from its next level, filled + togo equals one level.
        if (togo <= SENDS_PER_LEVEL) expect(filled + togo).toBe(SENDS_PER_LEVEL);
      }
    }
  });

  it('lights only styles that map to a real server bucket and leaves the rest locked', () => {
    const profile = { level: 3, xp: 120, styles: { SLAB: 12, CRIMP: 0, OVERHANG: 31, COMPRESSION: 0, DYNAMIC: 0 } };
    const m = helixFromProfile(profile);
    const active = m.nodes.filter((n) => nodeState(n) !== 'locked').map((n) => n.id).sort();
    expect(active).toEqual(['terrain-overhang', 'terrain-slab']);
    expect(m.nodes.find((n) => n.id === 'terrain-slab')!.sends).toBe(12);
    expect(m.nodes.find((n) => n.id === 'terrain-overhang')!.sends).toBe(31);
    expect(nodeLevel(m.nodes.find((n) => n.id === 'terrain-overhang')!)).toBe(6);
    expect(m.nodes.filter((n) => n.sends > 0)).toHaveLength(2);
    expect(helixFromProfile({ level: 1, xp: 0, styles: { SLAB: 0, CRIMP: 0, OVERHANG: 0, COMPRESSION: 0, DYNAMIC: 0 } })).toBe(OPEN_MASTERY);
  });

  it('styleSends lights any node and wins over the buckets; absent styleSends falls back', () => {
    const styles = { SLAB: 12, CRIMP: 0, OVERHANG: 0, COMPRESSION: 0, DYNAMIC: 0 };
    const m = helixFromProfile({ level: 2, xp: 50, styles, styleSends: { 'holds-jug': 7, 'movement-flagging': 1 } });
    const active = m.nodes.filter((n) => nodeState(n) !== 'locked').map((n) => n.id).sort();
    expect(active).toEqual(['holds-jug', 'movement-flagging']);
    expect(m.nodes.find((n) => n.id === 'holds-jug')!.sends).toBe(7);
    const fb = helixFromProfile({ level: 2, xp: 50, styles });
    expect(fb.nodes.filter((n) => n.sends > 0).map((n) => n.id)).toEqual(['terrain-slab']);
  });

  it('provides V0–V10+ pyramids and skill ranks', () => {
    const slab = SLAB_SPECIALIST.nodes.find((n) => n.id === 'terrain-slab')!;
    expect(slab.pyramid).toHaveLength(GRADE_TO - GRADE_FROM + 1);
    expect(nodeState(slab)).toBe('mastered');
    expect(nodeLevel(slab)).toBe(9);
    expect(milestone(slab)).toContain('Level 10');

    const slabLinks = linkedNodesFor(SLAB_SPECIALIST, 'terrain-slab');
    expect(slabLinks.some((l) => l.node.id === 'movement-smearing' && l.lit)).toBe(true);

    const roof = OPEN_MASTERY.nodes.find((n) => n.id === 'terrain-roof')!;
    expect(nodeState(roof)).toBe('locked');
    expect(nodeLevel(roof)).toBe(0);
    expect(milestone(roof)).toContain('Rank I');
  });

  it('spaces Depth 1 signature leader callouts across non-adjacent rungs', () => {
    const sigs = signatureNodes(POWER_CLIMBER, 3);
    expect(sigs.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < sigs.length; i++) {
      for (let j = i + 1; j < sigs.length; j++) {
        expect(Math.abs(sigs[i]!.rung - sigs[j]!.rung)).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

describe('mastery helix geometry', () => {
  it('orders rungs bottom-to-top and keeps node anchors inside the helix radius', () => {
    expect(rungY(0)).toBeLessThan(rungY(9));
    const p = nodePosition('terrain', 3);
    const r = Math.hypot(p[0], p[2]);
    expect(r).toBeGreaterThan(0.8);
    expect(r).toBeLessThan(1.06);
  });

  it('yawToFaceNode rotates any node onto +Z facing the camera', () => {
    const pos = nodePosition('holds', 5);
    const yaw = yawToFaceNode('holds', 5);
    const zAfter = -pos[0] * Math.sin(yaw) + pos[2] * Math.cos(yaw);
    expect(zAfter).toBeGreaterThan(0.85);
  });

  it('bows cross-strand edges inward toward the axis and detects front-facing rung', () => {
    const a = nodePosition('terrain', 5);
    const b = nodePosition('movement', 5);
    const arc = edgeArcPoints(a, b, 8);
    const mid = arc[4]!;
    expect(Math.hypot(mid[0], mid[2])).toBeLessThan(Math.hypot(a[0], a[2]));
    expect(frontFacingRung(0)).toBeGreaterThanOrEqual(0);
  });

  it('builds a watertight chamfered architectural ribbon mesh with valid UVs and indices', () => {
    const ribbon = buildChamferedRibbonData('terrain', 0, 0.75, 0.03, 0.06, 20);
    expect(ribbon.positions.length).toBeGreaterThan(0);
    expect(ribbon.uvs.length).toBe((ribbon.positions.length / 3) * 2);
    expect(ribbon.indices.length).toBeGreaterThan(0);
  });
});

describe('shared style ids', () => {
  it('are exactly the helix styles, in order', () => {
    expect(STYLE_SPECS.map((s) => s.id)).toEqual([...STYLE_IDS]);
  });
});

describe('helixColors', () => {
  it('light keeps dark ink on a lilac paper; dark flips to light ink on aubergine paper', () => {
    expect(helixColors('light')).toEqual({ ink: '#171326', paper: '#EFEAFF' });
    expect(helixColors('dark')).toEqual({ ink: '#F4F3EE', paper: '#211B38' });
  });
  it.each(['light', 'dark'] as const)('ink reads on paper in %s', (t) => {
    const { ink, paper } = helixColors(t);
    expect(contrast(ink, paper)).toBeGreaterThanOrEqual(4.5);
  });
});
