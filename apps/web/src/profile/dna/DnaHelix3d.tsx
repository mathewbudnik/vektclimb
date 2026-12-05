// The big Climber DNA, drawn live: the approved Blender cable helix (helix-blender/dna.py) built from the climber's own
// skills. Each cord is one skill and stops at its level; a thin tip runs on to the best send; a pale cord carries each
// strand to the top; rods join linked skills between strands, with a dark band where both halves meet.
// Lazy loaded: three.js only downloads when the DNA is on screen.
import type { Dna } from '@vekt/shared';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  DNA_COLORS,
  STRANDS,
  axisTop,
  cordIndex,
  drawnLinks,
  heightOf,
  strandCords,
  strandIndex,
  strandOfSkill,
} from './model';

const H = 5.4;
const R = 1.15;
const T = 1.5;
const CR = 0.052;
const NC = 6;
const TURN_SECONDS = 24;

/** Blender z-up to three y-up. */
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

function frame(s: number, t: number) {
  const an = -((s * 2 * Math.PI) / 3 + t * T * 2 * Math.PI) + 0.9;
  return { p: v3(Math.cos(an) * R, Math.sin(an) * R, -H / 2 + t * H), radial: v3(Math.cos(an), Math.sin(an), 0) };
}

const liftOf = (k: number) => (k - (NC - 1) / 2) * CR * 1.86;

class Cord extends THREE.Curve<THREE.Vector3> {
  constructor(
    private s: number,
    private t0: number,
    private t1: number,
    private lift: number,
  ) {
    super();
  }
  getPoint(u: number, target = new THREE.Vector3()) {
    const { p } = frame(this.s, this.t0 + (this.t1 - this.t0) * u);
    return target.set(p.x, p.y + this.lift, p.z);
  }
}

function tube(s: number, t0: number, t1: number, lift: number, radius: number) {
  if (t1 - t0 < 0.002) return null;
  return new THREE.TubeGeometry(new Cord(s, t0, t1, lift), Math.max(8, Math.round(260 * (t1 - t0))), radius, 8, false);
}

function stick(a: THREE.Vector3, b: THREE.Vector3, radius: number) {
  const len = a.distanceTo(b);
  if (len < 1e-4) return null;
  const g = new THREE.CylinderGeometry(radius, radius, len, 6);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  g.translate(a.x, a.y, a.z);
  return g;
}

type Ink = 'lit' | 'top' | 'pale' | 'band' | 'glow';
type Part = { geo: THREE.BufferGeometry; ink: Ink; s: number };

/** Every mesh of the DNA. Exported for the unit test of what gets drawn. */
export function buildDnaParts(dna: Dna): Part[] {
  const parts: Part[] = [];
  const push = (geo: THREE.BufferGeometry | null, ink: Ink, s: number) => geo && parts.push({ geo, ink, s });
  const top = axisTop(dna);
  const h = (g: number) => heightOf(g, top);
  const bright = new Set(dna.top);

  STRANDS.forEach((strand, s) => {
    let high = 0;
    strandCords(dna, strand).forEach((skill, k) => {
      const lift = liftOf(k);
      const ink: Ink = bright.has(skill.id) ? 'top' : 'lit';
      if (skill.level != null) push(tube(s, 0, h(skill.level), lift, CR), ink, s);
      if (skill.tip != null && (skill.level == null || skill.tip > skill.level)) {
        push(tube(s, skill.level != null ? h(skill.level) : 0, h(skill.tip), lift, CR * 0.5), ink, s);
      }
      high = Math.max(high, skill.tip != null ? h(skill.tip) : skill.level != null ? h(skill.level) : 0);
    });
    push(tube(s, high, 1, 0, CR), 'pale', s);
  });

  const node = (id: Dna['top'][number], grade: number) => {
    const strand = strandOfSkill(id);
    const { p, radial } = frame(strandIndex(strand), h(grade));
    return p.sub(radial.multiplyScalar(0.08 * R)).add(new THREE.Vector3(0, liftOf(cordIndex(id, strand)), 0));
  };

  drawnLinks(dna.links).forEach((link, i) => {
    const A = node(link.a, link.grade);
    const B = node(link.b, link.grade);
    const mid = A.clone().add(B).multiplyScalar(0.5);
    push(stick(A, mid, 0.036), 'lit', strandIndex(strandOfSkill(link.a)));
    push(stick(B, mid, 0.036), 'lit', strandIndex(strandOfSkill(link.b)));
    const d = B.clone().sub(A).normalize().multiplyScalar(0.03);
    // The strongest link glows (spec section 5).
    push(stick(mid.clone().sub(d), mid.clone().add(d), 0.046), i === 0 ? 'glow' : 'band', 0);
  });

  // Unearned halves: a rod reaching halfway in from a strong skill that no climb has joined yet.
  for (const id of dna.halves) {
    const skill = dna.skills.find((x) => x.id === id);
    const grade = skill?.level ?? skill?.tip;
    if (grade == null) continue;
    const A = node(id, grade);
    const axis = new THREE.Vector3(0, A.y, 0);
    push(stick(A, A.clone().lerp(axis, 0.35), 0.024), 'lit', strandIndex(strandOfSkill(id)));
  }
  return parts;
}

function Helix({ dna, theme, spin }: { dna: Dna; theme: 'light' | 'dark'; spin: boolean }) {
  const group = useRef<THREE.Group>(null);
  const parts = useMemo(() => buildDnaParts(dna), [dna]);
  useEffect(() => () => parts.forEach((p) => p.geo.dispose()), [parts]);
  const mats = useMemo(() => {
    const c = DNA_COLORS[theme];
    const m = (hex: string, glow = 0) =>
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5, metalness: 0, emissive: hex, emissiveIntensity: glow });
    return {
      lit: c.lit.map((x) => m(x)),
      top: c.lit.map((x) => m(x, 0.35)),
      pale: c.pale.map((x) => m(x)),
      band: m(c.band),
      glow: m('#E5D849', 0.9),
    };
  }, [theme]);
  useEffect(() => () => Object.values(mats).flat().forEach((x) => x.dispose()), [mats]);
  useFrame((_, dt) => {
    if (spin && group.current) group.current.rotation.y += dt * ((2 * Math.PI) / TURN_SECONDS);
  });
  return (
    <group ref={group}>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geo} material={p.ink === 'band' || p.ink === 'glow' ? mats[p.ink] : mats[p.ink][p.s]} />
      ))}
    </group>
  );
}

/** Ortho camera at Blender (0, -12, 2.4) showing 6.3 units of height, as dna.py renders it. */
function Camera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    cam.position.set(0, 2.4, 12);
    cam.lookAt(0, 0, 0);
    cam.zoom = size.height / 6.3;
    cam.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

export function DnaHelix3d({ dna, theme, spin, onError }: { dna: Dna; theme: 'light' | 'dark'; spin: boolean; onError: () => void }) {
  // A context lost while the DNA is showing is a failure. The one three.js drops on purpose after unmount is not.
  const live = useRef(true);
  const report = useRef(onError);
  report.current = onError;
  useLayoutEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  return (
    <Canvas
      orthographic
      dpr={[1, 2]}
      frameloop={spin ? 'always' : 'demand'}
      gl={{ antialias: true, alpha: true }}
      onCreated={({ gl }) =>
        gl.domElement.addEventListener('webglcontextlost', () => {
          if (live.current) report.current();
        })
      }
    >
      <Camera />
      <hemisphereLight args={['#ffffff', theme === 'dark' ? '#3E2878' : '#D9CCFF', 0.9]} />
      <directionalLight position={[-5, 7, 5]} intensity={2.4} />
      <directionalLight position={[6, 1, 3]} intensity={0.6} color="#D9CCFF" />
      <directionalLight position={[2, 4, -6]} intensity={0.7} color="#CCA6FF" />
      <Helix dna={dna} theme={theme} spin={spin} />
    </Canvas>
  );
}
