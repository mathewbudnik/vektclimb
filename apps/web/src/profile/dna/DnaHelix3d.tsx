// The big Climber DNA, drawn live: the approved Blender cable helix (helix-blender/dna.py) built from the climber's own
// skills, and its unravel into one bar per skill (helix-blender/unr.py). Each cord is one skill and stops at its level;
// a thin tip runs on to the best send; a pale cord carries each strand to the top; rods join linked skills.
// `target` 1 plays the unravel, 0 winds it back; `onSettled` fires when it gets there.
// Lazy loaded: three.js only downloads when the DNA is on screen.
import type { Dna } from '@vekt/shared';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { DNA_COLORS } from './model';
import { buildScene, cameraHeight, cordPoint, cordRadius, ease, linkReach, type CordSpec, type StickSpec } from './scene';

const TURN_SECONDS = 24;
/** unr.py animates the unravel over 48 frames at 24 fps. */
export const UNRAVEL_SECONDS = 2;
const RADIAL = 8;

type Mats = { lit: THREE.Material[]; top: THREE.Material[]; pale: THREE.Material[]; band: THREE.Material; glow: THREE.Material };

/** A cord whose path is recomputed whenever the unravel moves: rings of 8 around the path, with flat end caps. */
function Cord({ spec, u, material }: { spec: CordSpec; u: MutableRefObject<number>; material: THREE.Material }) {
  const mesh = useRef<THREE.Mesh>(null);
  const seg = Math.max(6, Math.round(110 * (spec.t1(0) - spec.t0)));
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const verts = (seg + 1) * RADIAL + 2 * (RADIAL + 1);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
    const index: number[] = [];
    for (let i = 0; i < seg; i++) {
      for (let q = 0; q < RADIAL; q++) {
        const a = i * RADIAL + q;
        const b = i * RADIAL + ((q + 1) % RADIAL);
        index.push(a, b, b + RADIAL, a, b + RADIAL, a + RADIAL);
      }
    }
    const capStart = (seg + 1) * RADIAL;
    for (const [c, flip] of [[capStart, true], [capStart + RADIAL + 1, false]] as const) {
      for (let q = 0; q < RADIAL; q++) {
        const a = c + 1 + q;
        const b = c + 1 + ((q + 1) % RADIAL);
        if (flip) index.push(c, b, a);
        else index.push(c, a, b);
      }
    }
    g.setIndex(index);
    return g;
  }, [seg]);
  useEffect(() => () => geo.dispose(), [geo]);

  const last = useRef(-1);
  const write = (uNow: number) => {
    const t1 = spec.t1(uNow);
    const show = t1 - spec.t0 >= 0.004;
    if (mesh.current) mesh.current.visible = show;
    if (!show) return;
    const r = cordRadius(spec.thin, uNow);
    const pts = Array.from({ length: seg + 1 }, (_, i) => new THREE.Vector3(...cordPoint(spec.s, spec.k, spec.t0 + ((t1 - spec.t0) * i) / seg, uNow)));
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const nor = geo.attributes.normal as THREE.BufferAttribute;
    const ref = new THREE.Vector3(0, 0.001, -1);
    const o = new THREE.Vector3();
    const n = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const tangents = pts.map((_, i) => pts[Math.min(seg, i + 1)]!.clone().sub(pts[Math.max(0, i - 1)]!).normalize());
    pts.forEach((p, i) => {
      const tn = tangents[i]!;
      o.crossVectors(tn, ref).normalize();
      n.crossVectors(o, tn);
      for (let q = 0; q < RADIAL; q++) {
        const ang = (q * 2 * Math.PI) / RADIAL + 0.39;
        dir.copy(o).multiplyScalar(Math.cos(ang)).addScaledVector(n, Math.sin(ang));
        const v = i * RADIAL + q;
        pos.setXYZ(v, p.x + dir.x * r, p.y + dir.y * r, p.z + dir.z * r);
        nor.setXYZ(v, dir.x, dir.y, dir.z);
      }
    });
    const capStart = (seg + 1) * RADIAL;
    ([[0, capStart, -1], [seg, capStart + RADIAL + 1, 1]] as const).forEach(([ring, c, sign]) => {
      const p = pts[ring]!;
      const t = tangents[ring]!;
      pos.setXYZ(c, p.x, p.y, p.z);
      nor.setXYZ(c, t.x * sign, t.y * sign, t.z * sign);
      for (let q = 0; q < RADIAL; q++) {
        const from = ring * RADIAL + q;
        pos.setXYZ(c + 1 + q, pos.getX(from), pos.getY(from), pos.getZ(from));
        nor.setXYZ(c + 1 + q, t.x * sign, t.y * sign, t.z * sign);
      }
    });
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  };

  useLayoutEffect(() => {
    write(u.current);
    last.current = u.current;
  });
  useFrame(() => {
    if (u.current === last.current) return;
    last.current = u.current;
    write(u.current);
  });
  return <mesh ref={mesh} geometry={geo} material={material} frustumCulled={false} />;
}

/** A link rod that pulls back toward its cord as the unravel starts; the middle band shows only when both halves meet. */
function Stick({ spec, u, material }: { spec: StickSpec; u: MutableRefObject<number>; material: THREE.Material }) {
  const holder = useRef<THREE.Group>(null);
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(spec.radius, spec.radius, 1, 6);
    g.translate(0, 0.5, 0);
    return g;
  }, [spec.radius]);
  useEffect(() => () => geo.dispose(), [geo]);
  const from = useMemo(() => new THREE.Vector3(...spec.from), [spec.from]);
  const to = useMemo(() => new THREE.Vector3(...spec.to), [spec.to]);
  const length = from.distanceTo(to);
  const turn = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()), [from, to]);
  const place = (uNow: number) => {
    const g = holder.current;
    if (!g) return;
    const reach = linkReach(uNow);
    const band = spec.band !== 'none';
    g.visible = band ? reach > 0.97 : reach > 0.01;
    g.scale.set(1, Math.max(1e-4, band ? length : length * reach), 1);
  };
  useLayoutEffect(() => place(u.current));
  useFrame(() => place(u.current));
  return (
    <group ref={holder} position={from} quaternion={turn}>
      <mesh geometry={geo} material={material} />
    </group>
  );
}

type HelixProps = { dna: Dna; spin: boolean; target: 0 | 1; from: 0 | 1; onSettled: (at: 0 | 1) => void };

function Helix({ dna, spin, target, from, onSettled }: HelixProps) {
  const group = useRef<THREE.Group>(null);
  const scene = useMemo(() => buildScene(dna), [dna]);
  const u = useRef<number>(from);
  // The helix's turn when the unravel began; it eases to 0 so the bars face the camera.
  const turnAtStart = useRef(0);
  const settled = useRef<0 | 1 | null>(from === target ? target : null);
  const report = useRef(onSettled);
  report.current = onSettled;
  const mats: Mats = useMemo(() => {
    const c = DNA_COLORS;
    const m = (hex: string, glow = 0) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5, metalness: 0, emissive: hex, emissiveIntensity: glow });
    return { lit: c.lit.map((x) => m(x)), top: c.lit.map((x) => m(x, 0.35)), pale: c.pale.map((x) => m(x)), band: m(c.band), glow: m('#E5D849', 0.9) };
  }, []);
  useEffect(() => () => [...mats.lit, ...mats.top, ...mats.pale, mats.band, mats.glow].forEach((x) => x.dispose()), [mats]);

  const { camera } = useThree();
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (u.current === 0 && target === 1) {
      // Unwind the short way round to the turn where the bars face the camera.
      const a = g.rotation.y % (2 * Math.PI);
      turnAtStart.current = a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a;
    }
    if (u.current !== target) {
      const step = Math.min(dt, 0.1) / UNRAVEL_SECONDS;
      u.current = target === 1 ? Math.min(1, u.current + step) : Math.max(0, u.current - step);
      settled.current = null;
    } else if (settled.current !== target) {
      settled.current = target;
      report.current(target);
    }
    if (u.current > 0) g.rotation.y = turnAtStart.current * (1 - ease(u.current / 0.6));
    // It rests while out of sight (ClimberDna.tsx): the first frame back must not turn it by the whole pause.
    else if (spin) g.rotation.y += Math.min(dt, 0.1) * ((2 * Math.PI) / TURN_SECONDS);
    camera.position.set(0, cameraHeight(u.current), 12);
    camera.lookAt(0, 0, 0);
  });

  return (
    <group ref={group}>
      {scene.cords.map((c) => (
        <Cord key={c.key} spec={c} u={u} material={mats[c.ink][c.s]!} />
      ))}
      {scene.sticks.map((s) => (
        <Stick key={s.key} spec={s} u={u} material={s.band === 'none' ? mats.lit[s.s]! : mats[s.band]} />
      ))}
    </group>
  );
}

/** Ortho camera showing 6.3 units of height, as dna.py renders it; the Helix moves it as the unravel plays. */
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

type Props = {
  dna: Dna;
  spin: boolean;
  /** 1 plays the unravel, 0 winds it back. */
  target?: 0 | 1;
  /** Where the drawing starts: 1 when it mounts to wind back up from the bars. */
  from?: 0 | 1;
  onSettled?: (at: 0 | 1) => void;
  onError: () => void;
};

export function DnaHelix3d({ dna, spin, target = 0, from = 0, onSettled = () => {}, onError }: Props) {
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
      frameloop={spin || target !== from ? 'always' : 'demand'}
      gl={{ antialias: true, alpha: true }}
      onCreated={({ gl }) =>
        gl.domElement.addEventListener('webglcontextlost', () => {
          if (live.current) report.current();
        })
      }
    >
      <Camera />
      <hemisphereLight args={['#ffffff', '#3E2878', 0.9]} />
      <directionalLight position={[-5, 7, 5]} intensity={2.4} />
      <directionalLight position={[6, 1, 3]} intensity={0.6} color="#D9CCFF" />
      <directionalLight position={[2, 4, -6]} intensity={0.7} color="#CCA6FF" />
      <Helix dna={dna} spin={spin} target={target} from={from} onSettled={onSettled} />
    </Canvas>
  );
}
