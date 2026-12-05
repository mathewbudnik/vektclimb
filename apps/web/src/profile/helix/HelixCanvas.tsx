// Lazy-loaded Three.js / React Three Fiber 3D scene for the Mastery Helix.
// - Strand colours are VEKT's palette: Terrain indigo, Holds lavender, Movement citron.
//   Indigo (#6F00FF) also marks lit and mastered nodes and links.
// - Height is the grades you send (solid up to your hardest grade, a thin tint of the pillar colour above);
//   thickness is send volume per pillar.
// - Non-muddy stepped dual-rail shader (shades toward a flat tone + paper highlight, never black mud)
// - 5-segment send progress rings + solid Indigo checkmark medallions on Mastered nodes.
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from 'react';
import * as THREE from 'three';
import {
  HELIX_RADIUS,
  HELIX_Y_MAX,
  HELIX_Y_MIN,
  buildChamferedRibbonData,
  edgeArcPoints,
  frontFacingRung,
  inspectCameraY,
  inspectPanRatio,
  nodePosition,
  rungClosestToY,
  rungT,
  rungY,
  sampleStrand,
  strandPoint,
  yAtT,
} from './geometry';
import {
  HELIX_INDIGO,
  PILLAR_IDS,
  PILLAR_SHADE,
  RUNG_COUNT,
  SENDS_PER_LEVEL,
  helixMetrics,
  levelSegments,
  linkedNodesFor,
  nodeLevel,
  nodeState,
  type HelixMastery,
  type PillarId,
  type StyleNode,
} from './model';
import { GLOBE_CANT_Z, type HelixNavControls, type ProjectedNode } from './useHelixNav';
import { useHelixColors } from './useHelixColors';

export type ProjectionFrame = {
  nodes: Record<string, ProjectedNode>;
  frontRung: number;
  width: number;
  height: number;
  /** Screen y of each rung (length RUNG_COUNT), level with the node its grade tick follows: the spotlit pillar's
   *  style, else the rung's style nearest the camera. */
  rungYs?: number[];
};

type Props = {
  mastery: HelixMastery;
  controls: HelixNavControls;
  reduced: boolean;
  onProject: (frame: ProjectionFrame) => void;
  onRungFocus: (rung: number) => void;
  /** False while the stage is off screen or the tab is hidden: the render loop stops. */
  active?: boolean;
  /** The overlay: inside the drawing, so a drag that starts on a label still turns the helix. */
  children?: ReactNode;
};

const AUTO_SPIN_RAD_PER_SEC = 0.2;
const TAP_SLOP_PX = 6;
const PITCH_MAX = 1.18;
const DIM_GRAY = '#D4D1C8';
/** Inspect camera distance: far enough that the strands clear a phone's sides. */
const INSPECT_Z = 6.2;
/** Orbit camera distance: the whole canted helix stays inside the stage. */
const ORBIT_Z = 10;
const FOV = 38;
const DIM_SHADE = '#B8B5AC';

const RAIL_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalView;
  varying vec2 vUv;
  void main() {
    vNormalView = normalize(normalMatrix * normal);
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Clean non-muddy graphic shader:
 * - Lit faces step cleanly toward crisp #F4F3EE paper highlight
 * - Shaded faces use rich pre-tuned pillar shade (never muddy black)
 * - Crisp longitudinal dual-rail groove + vernier caliper tick marks.
 */
const RAIL_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uShade;
  uniform vec3 uInk;
  uniform vec3 uPaper;
  uniform float uDimmed;
  uniform float uOpacity;
  varying vec3 vNormalView;
  varying vec2 vUv;

  void main() {
    vec3 lightDir = normalize(vec3(0.45, 0.72, 0.65));
    float ndotl = clamp(dot(normalize(vNormalView), lightDir), 0.0, 1.0);

    vec3 baseCol = ndotl > 0.62 ? mix(uColor, uPaper, 0.1) : (ndotl > 0.12 ? uColor : uShade);

    float vWrap = fract(vUv.y * 0.5);
    float centerGroove = 1.0 - smoothstep(0.015, 0.032, abs(vWrap - 0.5));
    float outerGroove = 1.0 - smoothstep(0.015, 0.032, min(vWrap, 1.0 - vWrap));

    float uCell = abs(fract(vUv.x * 2.0) - 0.5);
    float tickBand = 1.0 - smoothstep(0.03, 0.06, uCell);
    float shoulderMask = smoothstep(0.08, 0.14, abs(vWrap - 0.5)) * (1.0 - smoothstep(0.24, 0.3, abs(vWrap - 0.5)));
    float caliperTick = tickBand * shoulderMask;

    float inkLine = clamp(max(outerGroove * 0.2, max(centerGroove * 0.12, caliperTick * 0.22)), 0.0, 1.0);
    if (uDimmed > 0.5) {
      baseCol = uColor;
      inkLine *= 0.2;
    }

    vec3 col = mix(baseCol, uInk, inkLine);
    gl_FragColor = vec4(col, uOpacity);
    #include <colorspace_fragment>
  }
`;

function createRailMaterial(hexColor: string, hexShade: string, ink: string, paper: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: RAIL_VERTEX_SHADER,
    fragmentShader: RAIL_FRAGMENT_SHADER,
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uShade: { value: new THREE.Color(hexShade) },
      uInk: { value: new THREE.Color(ink) },
      uPaper: { value: new THREE.Color(paper) },
      uDimmed: { value: 0 },
      uOpacity: { value: 1 },
    },
    transparent: false,
  });
}

function buildTube(pts: [number, number, number][], radius: number, tubularSegments = 16, radialSegments = 6): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

function buildInnerChord(pillar: PillarId, t0: number, t1: number): THREE.BufferGeometry {
  const pts = sampleStrand(pillar, t0, t1, 72);
  const positions: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    positions.push(a[0] * 0.92, a[1], a[2] * 0.92, b[0] * 0.92, b[1], b[2] * 0.92);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

function buildRungRing(rung: number, dashed: boolean): THREE.BufferGeometry {
  const positions: number[] = [];
  const y = rungY(rung);
  const rad = HELIX_RADIUS * 0.88;
  const segs = 48;
  for (let s = 0; s < segs; s += dashed ? 2 : 1) {
    const a1 = (s / segs) * Math.PI * 2;
    const a2 = ((s + 1) / segs) * Math.PI * 2;
    positions.push(Math.cos(a1) * rad, y, Math.sin(a1) * rad, Math.cos(a2) * rad, y, Math.sin(a2) * rad);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

function buildPolarAxis(topT: number): THREE.BufferGeometry {
  const pad = 0.28;
  const top = (topT >= 1 ? HELIX_Y_MAX : yAtT(topT)) + pad;
  const positions = [
    0, HELIX_Y_MIN - pad, 0, 0, top, 0,
    -0.1, HELIX_Y_MIN - pad, 0, 0.1, HELIX_Y_MIN - pad, 0,
    -0.1, top, 0, 0.1, top, 0,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

function angleDiff(target: number, current: number): number {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

/** Scratch for the per-frame tick positions. */
const rungDepth = new Float64Array(RUNG_COUNT);

const SEGMENT_ARC = (Math.PI * 2) / SENDS_PER_LEVEL;
const SEGMENT_FILL = SEGMENT_ARC * 0.72;

function HelixScene({
  mastery,
  controls,
  reduced,
  dragging,
  onProject,
  onRungFocus,
}: Props & { dragging: MutableRefObject<boolean> }) {
  const { ink, paper, pillars } = useHelixColors();
  const { camera, size, invalidate } = useThree();
  const tiltRef = useRef<THREE.Group>(null);
  const spinRef = useRef<THREE.Group>(null);
  const introProgress = useRef(reduced ? 1 : 0);
  const lastRungRef = useRef(controls.nav.focusRung);
  const tempVec = useMemo(() => new THREE.Vector3(), []);

  // Unlit strands: the same colour, paled toward the tile.
  const unlit = useMemo(() => {
    const pale = (hex: string) => `#${new THREE.Color(hex).lerp(new THREE.Color(paper), 0.12).getHexString()}`;
    return { terrain: pale(pillars.terrain), holds: pale(pillars.holds), movement: pale(pillars.movement) };
  }, [pillars, paper]);
  const metrics = useMemo(() => helixMetrics(mastery), [mastery]);
  const axisGeo = useMemo(() => buildPolarAxis(metrics.wireHeight), [metrics.wireHeight]);
  // Per-frame projection output, allocated once per mastery and mutated every frame.
  const projectedFrame = useMemo<ProjectionFrame>(() => {
    const nodes: Record<string, ProjectedNode> = {};
    for (const n of mastery.nodes) nodes[n.id] = { id: n.id, x: 0, y: 0, frontness: 0, inView: false };
    return { nodes, frontRung: 0, width: 0, height: 0, rungYs: new Array<number>(RUNG_COUNT).fill(0) };
  }, [mastery.nodes]);
  const rungRings = useMemo(
    () =>
      Array.from({ length: RUNG_COUNT }, (_, r) => ({
        rung: r,
        subtle: buildRungRing(r, true),
        active: buildRungRing(r, false),
      })),
    [],
  );

  const railMaterials = useMemo(
    () => ({
      terrain: createRailMaterial(pillars.terrain, PILLAR_SHADE.terrain, ink, paper),
      holds: createRailMaterial(pillars.holds, PILLAR_SHADE.holds, ink, paper),
      movement: createRailMaterial(pillars.movement, PILLAR_SHADE.movement, ink, paper),
    }),
    [ink, paper, pillars],
  );

  // Shared 3D node progression geometries (5-segment arcs + Indigo completion seal + checkmark)
  const nodeGeos = useMemo(() => {
    const segArc = new THREE.TorusGeometry(0.068, 0.011, 8, 12, SEGMENT_FILL);
    const rank2Ring = new THREE.TorusGeometry(0.088, 0.005, 6, 28);
    const sealDisc = new THREE.CylinderGeometry(0.072, 0.072, 0.026, 8);
    sealDisc.rotateX(Math.PI / 2);
    const sealRim = new THREE.CylinderGeometry(0.082, 0.082, 0.02, 8);
    sealRim.rotateX(Math.PI / 2);
    const haloRing = new THREE.TorusGeometry(0.098, 0.006, 8, 28);
    return { segArc, rank2Ring, sealDisc, sealRim, haloRing };
  }, []);

  useEffect(() => {
    return () => {
      axisGeo.dispose();
      for (const rr of rungRings) {
        rr.subtle.dispose();
        rr.active.dispose();
      }
      railMaterials.terrain.dispose();
      railMaterials.holds.dispose();
      railMaterials.movement.dispose();
      nodeGeos.segArc.dispose();
      nodeGeos.rank2Ring.dispose();
      nodeGeos.sealDisc.dispose();
      nodeGeos.sealRim.dispose();
      nodeGeos.haloRing.dispose();
    };
  }, [axisGeo, rungRings, railMaterials, nodeGeos]);

  const strandAssets = useMemo(() => {
    const solidEnd = metrics.solidHeight;
    const wireEnd = metrics.wireHeight;
    return PILLAR_IDS.map((pillar) => {
      const r = metrics.strandRadius[pillar];
      let solidGeo: THREE.BufferGeometry | null = null;
      let edgeGeo: THREE.EdgesGeometry | null = null;
      let chordGeo: THREE.BufferGeometry | null = null;

      if (solidEnd > 0.02) {
        const data = buildChamferedRibbonData(pillar, 0, solidEnd, r * 0.74, r * 1.54, 88);
        solidGeo = new THREE.BufferGeometry();
        solidGeo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
        solidGeo.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
        solidGeo.setIndex(new THREE.BufferAttribute(data.indices, 1));
        solidGeo.computeVertexNormals();
        edgeGeo = new THREE.EdgesGeometry(solidGeo, 20);
        chordGeo = buildInnerChord(pillar, 0, solidEnd);
      }

      let unlitGeo: THREE.BufferGeometry | null = null;
      let unlitEdgeGeo: THREE.EdgesGeometry | null = null;
      if (solidEnd < wireEnd - 0.005) {
        const data = buildChamferedRibbonData(pillar, solidEnd, wireEnd, 0.022, 0.046, 88);
        unlitGeo = new THREE.BufferGeometry();
        unlitGeo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
        unlitGeo.setIndex(new THREE.BufferAttribute(data.indices, 1));
        unlitEdgeGeo = new THREE.EdgesGeometry(unlitGeo, 30);
      }

      const strutPositions: number[] = [];
      for (let rung = 0; rung < RUNG_COUNT; rung++) {
        const outer = strandPoint(pillar, rungT(rung), HELIX_RADIUS);
        const inner = nodePosition(pillar, rung);
        strutPositions.push(outer[0], outer[1], outer[2], inner[0], inner[1], inner[2]);
      }
      const strutGeo = new THREE.BufferGeometry();
      strutGeo.setAttribute('position', new THREE.Float32BufferAttribute(strutPositions, 3));

      return { pillar, solidGeo, edgeGeo, chordGeo, unlitGeo, unlitEdgeGeo, strutGeo };
    });
  }, [metrics]);

  useEffect(() => {
    return () => {
      for (const s of strandAssets) {
        s.solidGeo?.dispose();
        s.edgeGeo?.dispose();
        s.chordGeo?.dispose();
        s.unlitGeo?.dispose();
        s.unlitEdgeGeo?.dispose();
        s.strutGeo.dispose();
      }
    };
  }, [strandAssets]);

  const nodePositions = useMemo(() => {
    const map = new Map<string, [number, number, number]>();
    for (const n of mastery.nodes) {
      map.set(n.id, nodePosition(n.pillar, n.rung));
    }
    return map;
  }, [mastery.nodes]);

  const nodeById = useMemo(() => new Map(mastery.nodes.map((n) => [n.id, n])), [mastery.nodes]);

  const edgeAssets = useMemo(() => {
    return mastery.edges.map((edge) => {
      const a = nodePositions.get(edge.a);
      const b = nodePositions.get(edge.b);
      if (!a || !b) return null;
      const arc = edgeArcPoints(a, b, 14);
      const linePositions: number[] = [];
      for (let i = 0; i < arc.length - 1; i++) {
        const p1 = arc[i]!;
        const p2 = arc[i + 1]!;
        linePositions.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
      }
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
      const tubeGeo = edge.lit ? buildTube(arc, 0.009, 14, 6) : null;
      return {
        edge,
        pillarA: nodeById.get(edge.a)?.pillar,
        pillarB: nodeById.get(edge.b)?.pillar,
        lineGeo,
        tubeGeo,
      };
    });
  }, [mastery.edges, nodePositions, nodeById]);

  useEffect(() => {
    return () => {
      for (const ea of edgeAssets) {
        ea?.lineGeo.dispose();
        ea?.tubeGeo?.dispose();
      }
    };
  }, [edgeAssets]);

  const spotlightIds = useMemo(() => {
    if (!controls.nav.nodeId) return null;
    const set = new Set<string>([controls.nav.nodeId]);
    for (const l of linkedNodesFor(mastery, controls.nav.nodeId)) {
      set.add(l.node.id);
    }
    return set;
  }, [mastery, controls.nav.nodeId]);

  const { nav } = controls;
  const focusPillar = nav.depth === 'inspect' ? nav.focusPillar : null;
  const selectedNodeId = nav.depth === 'node' ? nav.nodeId : null;

  useEffect(() => {
    for (const p of PILLAR_IDS) {
      const mat = railMaterials[p];
      const isPillarSpotlight = focusPillar != null;
      const isFocused = !isPillarSpotlight || focusPillar === p;
      const dimmed = Boolean(selectedNodeId) || (isPillarSpotlight && !isFocused);
      mat.uniforms.uDimmed!.value = dimmed ? 1 : 0;
      mat.uniforms.uOpacity!.value = dimmed ? 0.22 : 1;
      mat.uniforms.uColor!.value.set(dimmed ? DIM_GRAY : pillars[p]);
      mat.uniforms.uShade!.value.set(dimmed ? DIM_SHADE : PILLAR_SHADE[p]);
      mat.transparent = dimmed;
      mat.needsUpdate = true;
    }
  }, [railMaterials, focusPillar, selectedNodeId, pillars]);

  useEffect(() => {
    if (reduced) introProgress.current = 1;
    invalidate();
  }, [mastery, controls.nav, reduced, invalidate]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const tilt = tiltRef.current;
    const spin = spinRef.current;
    if (!tilt || !spin) return;

    if (!reduced && introProgress.current < 1) {
      introProgress.current = dragging.current ? 1 : Math.min(1, introProgress.current + dt / 0.85);
    } else if (reduced) {
      introProgress.current = 1;
    }
    const introEase = 1 - Math.pow(1 - introProgress.current, 3);
    tilt.position.y = (1 - introEase) * -0.45;

    const { yaw, pitch, panY, targetYaw, targetPitch, targetPanY } = controls;

    if (targetYaw.current != null && !dragging.current) {
      const diff = angleDiff(targetYaw.current, yaw.current);
      if (reduced || Math.abs(diff) < 0.004) {
        yaw.current = targetYaw.current;
        targetYaw.current = null;
      } else {
        yaw.current += diff * Math.min(1, dt * 8);
      }
    } else if (nav.depth === 'orbit' && !reduced && !dragging.current) {
      yaw.current += AUTO_SPIN_RAD_PER_SEC * dt;
    }

    if (targetPitch.current != null && !dragging.current) {
      const dp = targetPitch.current - pitch.current;
      if (reduced || Math.abs(dp) < 0.004) {
        pitch.current = targetPitch.current;
        targetPitch.current = null;
      } else {
        pitch.current += dp * Math.min(1, dt * 8);
      }
    }

    // Upright once you are reading grades off it; the globe cant is for the orbit view.
    const cant = nav.depth === 'orbit' ? GLOBE_CANT_Z : 0;
    tilt.rotation.set(pitch.current, 0, reduced ? cant : tilt.rotation.z + (cant - tilt.rotation.z) * Math.min(1, dt * 8));
    spin.rotation.y = yaw.current;

    if (targetPanY.current != null && !dragging.current) {
      const dy = targetPanY.current - panY.current;
      if (reduced || Math.abs(dy) < 0.005) {
        panY.current = targetPanY.current;
        targetPanY.current = null;
      } else {
        panY.current += dy * Math.min(1, dt * 8);
      }
    }

    const narrow = size.height > 0 && size.width / size.height < 0.85;
    const desiredZ =
      nav.depth === 'orbit'
        ? ORBIT_Z
        : nav.depth === 'node'
          ? narrow
            ? 5.2
            : 4.2
          : INSPECT_Z;
    // Node lifts the picked style into the strip the sheet leaves open (the flat helix does the same).
    const nodeLift = 0.72 * desiredZ * Math.tan((FOV * Math.PI) / 360);
    const desiredY = nav.depth === 'orbit' ? -0.22 : nav.depth === 'node' ? panY.current - nodeLift : inspectCameraY(panY.current);

    if (reduced) {
      camera.position.set(0, desiredY, desiredZ);
    } else {
      const k = Math.min(1, dt * 7.5);
      camera.position.x += (0 - camera.position.x) * k;
      camera.position.y += (desiredY - camera.position.y) * k;
      camera.position.z += (desiredZ - camera.position.z) * k;
    }
    camera.lookAt(0, camera.position.y, 0);
    camera.updateMatrixWorld(true);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

    // Not while easing to a picked grade: the grades passed on the way would replace the pick.
    if (nav.depth === 'inspect' && targetPanY.current == null) {
      const nearest = rungClosestToY(panY.current);
      if (nearest !== lastRungRef.current) {
        lastRungRef.current = nearest;
        onRungFocus(nearest);
      }
    }

    tilt.updateMatrixWorld(true);
    const projected = projectedFrame.nodes;
    const rungYs = projectedFrame.rungYs!;
    rungDepth.fill(-Infinity);
    for (const n of mastery.nodes) {
      const pos = nodePositions.get(n.id)!;
      tempVec.set(pos[0], pos[1], pos[2]);
      spin.localToWorld(tempVec);
      const worldZ = tempVec.z;
      tempVec.project(camera);
      const sx = (tempVec.x * 0.5 + 0.5) * size.width;
      const sy = (-tempVec.y * 0.5 + 0.5) * size.height;
      const inView = tempVec.z < 1 && sx >= -24 && sx <= size.width + 24 && sy >= -24 && sy <= size.height + 24;
      const slot = projected[n.id]!;
      slot.x = sx;
      slot.y = sy;
      slot.frontness = worldZ / HELIX_RADIUS;
      slot.inView = inView;
      // Grade ticks sit level with the spotlit pillar's style, else the one nearest the camera.
      const depth = focusPillar ? (n.pillar === focusPillar ? 1 : -1) : worldZ;
      if (depth > rungDepth[n.rung]!) {
        rungDepth[n.rung] = depth;
        rungYs[n.rung] = sy;
      }
    }

    projectedFrame.frontRung = frontFacingRung(yaw.current);
    projectedFrame.width = size.width;
    projectedFrame.height = size.height;
    onProject(projectedFrame);

    if (
      reduced &&
      (targetYaw.current != null ||
        targetPitch.current != null ||
        targetPanY.current != null ||
        Math.abs(camera.position.z - desiredZ) > 0.01)
    ) {
      invalidate();
    }
  });

  const handleNodeTap = (node: StyleNode, e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    controls.openNode(node);
    invalidate();
  };

  return (
    <group ref={tiltRef}>
      <group ref={spinRef}>
        <lineSegments geometry={axisGeo}>
          <lineBasicMaterial color={ink} transparent opacity={0.18} />
        </lineSegments>

        {rungRings.map((rr) => {
          const isFocusedRung = nav.depth !== 'orbit' && nav.focusRung === rr.rung;
          return (
            <lineSegments key={rr.rung} geometry={isFocusedRung ? rr.active : rr.subtle}>
              <lineBasicMaterial color={ink} transparent opacity={isFocusedRung ? 0.36 : 0.09} />
            </lineSegments>
          );
        })}

        {/* Flat-toned chamfered strands: solid up to your hardest grade, dashed wireframe above */}
        {strandAssets.map((s) => {
          const isPillarSpotlight = focusPillar != null;
          const isFocused = !isPillarSpotlight || focusPillar === s.pillar;
          const dimmed = Boolean(selectedNodeId) || (isPillarSpotlight && !isFocused);

          return (
            <group key={s.pillar}>
              {s.solidGeo && <mesh geometry={s.solidGeo} material={railMaterials[s.pillar]} />}
              {s.edgeGeo && (
                <lineSegments geometry={s.edgeGeo}>
                  <lineBasicMaterial color={ink} transparent opacity={dimmed ? 0.1 : 0.4} />
                </lineSegments>
              )}
              {s.chordGeo && (
                <lineSegments geometry={s.chordGeo}>
                  <lineBasicMaterial color={ink} transparent opacity={dimmed ? 0.05 : 0.16} />
                </lineSegments>
              )}
              {s.unlitGeo && (
                <mesh geometry={s.unlitGeo}>
                  <meshBasicMaterial color={unlit[s.pillar]} transparent={dimmed} opacity={dimmed ? 0.3 : 1} />
                </mesh>
              )}
              {s.unlitEdgeGeo && (
                <lineSegments geometry={s.unlitEdgeGeo}>
                  <lineBasicMaterial color={ink} transparent opacity={dimmed ? 0.04 : 0.14} />
                </lineSegments>
              )}
              <lineSegments geometry={s.strutGeo}>
                <lineBasicMaterial color={ink} transparent opacity={dimmed ? 0.06 : 0.36} />
              </lineSegments>
            </group>
          );
        })}

        {/* Unnamed links between styles: Indigo when both ends are active */}
        {edgeAssets.map((ea) => {
          if (!ea) return null;
          const { edge, pillarA, pillarB, lineGeo, tubeGeo } = ea;
          const touchesNode = selectedNodeId != null && (edge.a === selectedNodeId || edge.b === selectedNodeId);
          const touchesPillar = focusPillar != null && (pillarA === focusPillar || pillarB === focusPillar);

          if (selectedNodeId != null) {
            if (touchesNode && tubeGeo) {
              return (
                <mesh key={edge.id} geometry={tubeGeo}>
                  <meshBasicMaterial color={HELIX_INDIGO} />
                </mesh>
              );
            }
            return (
              <lineSegments key={edge.id} geometry={lineGeo}>
                <lineBasicMaterial color={ink} transparent opacity={touchesNode ? 0.35 : 0.05} />
              </lineSegments>
            );
          }

          if (focusPillar != null) {
            if (touchesPillar && edge.lit && tubeGeo) {
              return (
                <mesh key={edge.id} geometry={tubeGeo}>
                  <meshBasicMaterial color={HELIX_INDIGO} transparent opacity={0.92} />
                </mesh>
              );
            }
            return (
              <lineSegments key={edge.id} geometry={lineGeo}>
                <lineBasicMaterial color={ink} transparent opacity={touchesPillar ? 0.16 : 0.05} />
              </lineSegments>
            );
          }

          return (
            <lineSegments key={edge.id} geometry={lineGeo}>
              <lineBasicMaterial
                color={edge.lit ? HELIX_INDIGO : ink}
                transparent
                opacity={edge.lit ? 0.42 : 0.08}
              />
            </lineSegments>
          );
        })}

        {/* 30 style nodes: Locked -> 5-segment Rank I/II -> Indigo completion checkmark seal */}
        {mastery.nodes.map((node) => {
          const pos = nodePositions.get(node.id)!;
          const st = nodeState(node);
          const lvl = nodeLevel(node);
          const segsLit = levelSegments(node);
          const selected = selectedNodeId === node.id;
          const dimmed =
            (spotlightIds != null && !spotlightIds.has(node.id)) ||
            (focusPillar != null && node.pillar !== focusPillar);
          const scale = selected ? 1.32 : 1;

          return (
            <group
              key={node.id}
              position={pos}
              scale={scale}
              onClick={(e) => handleNodeTap(node, e)}
            >
              {dimmed ? (
                <mesh>
                  <sphereGeometry args={[0.04, 10, 10]} />
                  <meshBasicMaterial color={DIM_GRAY} transparent opacity={0.28} />
                </mesh>
              ) : st === 'locked' ? (
                <mesh>
                  <octahedronGeometry args={[0.055, 0]} />
                  <meshBasicMaterial color={pillars[node.pillar]} />
                </mesh>
              ) : st === 'mastered' ? (
                /* Completed / Mastered (L8-10): solid Indigo octagonal seal + crisp paper 3D checkmark */
                <>
                  <mesh geometry={nodeGeos.sealRim}>
                    <meshBasicMaterial color={ink} />
                  </mesh>
                  <mesh geometry={nodeGeos.sealDisc}>
                    <meshBasicMaterial color={HELIX_INDIGO} />
                  </mesh>
                  <mesh geometry={nodeGeos.haloRing}>
                    <meshBasicMaterial color={HELIX_INDIGO} />
                  </mesh>
                  {/* 3D crisp white checkmark glyph on both sides of the seal */}
                  <group position={[0, 0, 0.016]}>
                    <mesh position={[-0.016, -0.008, 0]} rotation={[0, 0, -Math.PI / 4]}>
                      <boxGeometry args={[0.012, 0.032, 0.006]} />
                      <meshBasicMaterial color={paper} />
                    </mesh>
                    <mesh position={[0.012, 0.002, 0]} rotation={[0, 0, Math.PI / 4]}>
                      <boxGeometry args={[0.012, 0.056, 0.006]} />
                      <meshBasicMaterial color={paper} />
                    </mesh>
                  </group>
                  <group position={[0, 0, -0.016]} rotation={[0, Math.PI, 0]}>
                    <mesh position={[-0.016, -0.008, 0]} rotation={[0, 0, -Math.PI / 4]}>
                      <boxGeometry args={[0.012, 0.032, 0.006]} />
                      <meshBasicMaterial color={paper} />
                    </mesh>
                    <mesh position={[0.012, 0.002, 0]} rotation={[0, 0, Math.PI / 4]}>
                      <boxGeometry args={[0.012, 0.056, 0.006]} />
                      <meshBasicMaterial color={paper} />
                    </mesh>
                  </group>
                </>
              ) : (
                /* In Progress (Rank I L1-3 / Rank II L4-7): 5 discrete send-segments in Indigo (#6F00FF) */
                <>
                  <mesh>
                    <sphereGeometry args={[0.044, 12, 12]} />
                    <meshBasicMaterial color={paper} />
                  </mesh>
                  <mesh>
                    <sphereGeometry args={[lvl >= 4 ? 0.032 : 0.022, 10, 10]} />
                    <meshBasicMaterial color={HELIX_INDIGO} />
                  </mesh>
                  {Array.from({ length: SENDS_PER_LEVEL }, (_, sIdx) => {
                    const rotZ = Math.PI / 2 - (sIdx + 1) * SEGMENT_ARC + (SEGMENT_ARC - SEGMENT_FILL) / 2;
                    const filled = sIdx < segsLit;
                    return (
                      <mesh key={sIdx} geometry={nodeGeos.segArc} rotation={[0, 0, rotZ]}>
                        <meshBasicMaterial color={filled ? HELIX_INDIGO : ink} transparent opacity={filled ? 1 : 0.22} />
                      </mesh>
                    );
                  })}
                  {lvl >= 4 && (
                    <mesh geometry={nodeGeos.rank2Ring}>
                      <meshBasicMaterial color={ink} transparent opacity={0.45} />
                    </mesh>
                  )}
                </>
              )}
            </group>
          );
        })}
      </group>
    </group>
  );
}

export function HelixCanvas({ mastery, controls, reduced, onProject, onRungFocus, active = true, children }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  // Set from <Canvas onCreated>: with frameloop="demand" a drag or wheel must request its own frame.
  const invalidateRef = useRef<() => void>(() => {});
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    moved: number;
    yaw0: number;
    pitch0: number;
    panY0: number;
  } | null>(null);
  /** True from the start of a drag until the next press: the click it ends with must not open a style. */
  const draggedRef = useRef(false);
  const twoFinger = useRef<{ dist: number; midY: number; panY0: number } | null>(null);
  const activePointers = useRef(new Map<number, { x: number; y: number }>());

  const { nav, yaw, pitch, panY, targetYaw, targetPitch, targetPanY, enterInspect, back } = controls;
  const panBounds = useMemo(() => ({ min: rungY(0), max: rungY(RUNG_COUNT - 1) }), []);
  const clampPan = (y: number) => Math.max(panBounds.min, Math.min(panBounds.max, y));
  const panPerPx = () => {
    const worldHeight = 2 * INSPECT_Z * Math.tan((FOV * Math.PI) / 360);
    return worldHeight / (wrapRef.current?.clientHeight || 600) / inspectPanRatio;
  };
  const inspecting = nav.depth !== 'orbit';

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (nav.depth === 'node') return;
      if (nav.depth === 'orbit') {
        // A plain wheel scrolls the page. Only pinch or Ctrl+wheel (zoom in) enters Inspect.
        if (e.ctrlKey && e.deltaY < -18) {
          e.preventDefault();
          enterInspect({ rung: frontFacingRung(yaw.current) });
        }
      } else if (nav.depth === 'inspect') {
        e.preventDefault();
        if (e.ctrlKey && e.deltaY > 18) {
          back();
          return;
        }
        targetPanY.current = null;
        panY.current = Math.max(panBounds.min, Math.min(panBounds.max, panY.current + e.deltaY * -0.004));
        invalidateRef.current();
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [nav.depth, enterInspect, back, yaw, panY, targetPanY, panBounds]);

  // Capture once a gesture really starts (not on a plain tap, so taps still reach the 3D nodes),
  // so a drag that leaves the stage cannot stick.
  const capturePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointer already gone: nothing to capture.
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.current.size === 1) draggedRef.current = false;

    if (activePointers.current.size === 2) {
      const pts = [...activePointers.current.values()];
      twoFinger.current = {
        dist: Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y),
        midY: (pts[0]!.y + pts[1]!.y) / 2,
        panY0: panY.current,
      };
      dragging.current = true;
      capturePointer(e);
      return;
    }

    gesture.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      moved: 0,
      yaw0: yaw.current,
      pitch0: pitch.current,
      panY0: panY.current,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointers.current.has(e.pointerId)) {
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointers.current.size === 2 && twoFinger.current != null) {
      const pts = [...activePointers.current.values()];
      const nextDist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      const nextMidY = (pts[0]!.y + pts[1]!.y) / 2;
      const deltaDist = nextDist - twoFinger.current.dist;
      const deltaMidY = nextMidY - twoFinger.current.midY;

      if (nav.depth === 'orbit' && deltaDist > 28) {
        twoFinger.current.dist = nextDist;
        enterInspect({ rung: frontFacingRung(yaw.current) });
      } else if (nav.depth === 'inspect') {
        if (deltaDist < -28) {
          twoFinger.current.dist = nextDist;
          back();
          return;
        }
        targetPanY.current = null;
        panY.current = clampPan(twoFinger.current.panY0 + deltaMidY * panPerPx());
        invalidateRef.current();
      }
      return;
    }

    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    g.moved = Math.max(g.moved, Math.hypot(dx, dy));

    if (g.moved > TAP_SLOP_PX) {
      if (!dragging.current) capturePointer(e);
      dragging.current = true;
      draggedRef.current = true;
      targetYaw.current = null;
      targetPitch.current = null;
      yaw.current = g.yaw0 + dx * 0.0085;
      if (nav.depth === 'orbit') {
        pitch.current = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, g.pitch0 + dy * 0.007));
      } else if (nav.depth === 'inspect') {
        // Inspect moves up and down the grades under the finger, as the flat helix does; it never tips over.
        targetPanY.current = null;
        panY.current = clampPan(g.panY0 + dy * panPerPx());
      }
      invalidateRef.current();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) twoFinger.current = null;

    const g = gesture.current;
    if (g && g.id === e.pointerId) {
      gesture.current = null;
      setTimeout(() => {
        dragging.current = false;
      }, 0);
    } else if (activePointers.current.size === 0) {
      dragging.current = false;
    }
  };

  const swallowDragClick = (e: React.MouseEvent) => {
    if (!draggedRef.current) return;
    draggedRef.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      ref={wrapRef}
      data-helix-canvas
      onClickCapture={swallowDragClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
      // Orbit keeps vertical page scroll over the helix; Inspect owns every gesture.
      style={{ touchAction: inspecting ? 'none' : 'pan-y' }}
      className="relative h-full w-full select-none"
    >
      <Canvas
        // No tone mapping: it greys the palette (lavender came out as dull grey).
        flat
        dpr={[1, 2]}
        frameloop={!active ? 'never' : reduced ? 'demand' : 'always'}
        camera={{ position: [0, -0.22, 9.2], fov: FOV, near: 0.1, far: 40 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ invalidate }) => {
          invalidateRef.current = invalidate;
        }}
      >
        <HelixScene
          mastery={mastery}
          controls={controls}
          reduced={reduced}
          dragging={dragging}
          onProject={onProject}
          onRungFocus={onRungFocus}
        />
      </Canvas>
      {children}
    </div>
  );
}
