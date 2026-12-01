// Each division is made of something: the card is cut from that material, not tinted from the crest.
// One material per division, the same in Light and Dark (it is an object on the page, like a medal),
// with its own ink chosen for contrast and a rim at the division's full accent.
import type { DivisionMeta } from '@vekt/shared';

export type Material = {
  /** CSS background layers of the face. */
  face: string;
  /** The cut edge: the division accent at full strength. */
  rim: string;
  /** Text on the face. */
  ink: string;
  /** A light band that sweeps across on press (foil, glass, holo); absent on matte materials. */
  sheen?: string;
};

const brushed = (deg: number, a: number) =>
  `repeating-linear-gradient(${deg}deg, rgb(255 255 255 / ${a}) 0 1px, rgb(0 0 0 / ${a * 0.7}) 1px 2px, transparent 2px 3px)`;

const MATERIAL: Record<DivisionMeta['id'], Material> = {
  // Brushed bronze: horizontal grain over a warm pour.
  bronze: { face: `${brushed(0, 0.07)}, linear-gradient(160deg, #EDBB8E 0%, #C98450 52%, #A2622F 100%)`, rim: '#B87333', ink: '#2A1305' },
  // Brushed steel: vertical grain, a hard horizon of light across the middle.
  silver: { face: `${brushed(90, 0.08)}, linear-gradient(180deg, #F2F5F8 0%, #C3CCD5 48%, #E3E8ED 52%, #A9B4BF 100%)`, rim: '#7D8996', ink: '#1E262E' },
  // Gold foil: bright creases in a crumpled leaf.
  gold: {
    face: 'linear-gradient(115deg, #C99A1E 0%, #F7D560 20%, #FFF0B0 30%, #E3A419 47%, #FFE07A 64%, #C08A12 82%, #F3CB5C 100%)',
    rim: '#D89E16',
    ink: '#2E1E00',
    sheen: 'linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.55) 48%, transparent 66%)',
  },
  // Satin platinum: a soft highlight and fine diagonal grain.
  platinum: {
    face: 'repeating-linear-gradient(135deg, rgb(255 255 255 / 0.14) 0 1px, transparent 1px 4px), radial-gradient(120% 90% at 18% 0%, #F4FBFD 0%, transparent 62%), linear-gradient(150deg, #CFE6EE 0%, #9CC3D0 60%, #7EA9B8 100%)',
    rim: '#3B7E91',
    ink: '#0F2A33',
  },
  // Cut glass: facets radiating from one bright corner.
  diamond: {
    face: 'conic-gradient(from 200deg at 78% 18%, #F2FEFF 0deg, #8BE6F8 40deg, #DDF9FF 80deg, #3CC5E6 125deg, #E6FBFF 170deg, #6AD6F0 220deg, #F5FEFF 270deg, #A9EEFB 320deg, #F2FEFF 360deg)',
    rim: '#009EC4',
    ink: '#032F3D',
    sheen: 'linear-gradient(100deg, transparent 32%, rgb(255 255 255 / 0.7) 47%, transparent 60%)',
  },
  // Spectre: magenta light through smoke.
  spectre: {
    face: 'radial-gradient(90% 75% at 88% 8%, rgb(232 44 138 / 0.6) 0%, transparent 62%), radial-gradient(70% 60% at 0% 100%, rgb(255 148 202 / 0.22) 0%, transparent 70%), #1B0D16',
    rim: '#E82C8A',
    ink: '#FFF0F7',
  },
  // Polished jade: gold veins through green stone.
  jade: {
    face: 'repeating-linear-gradient(28deg, transparent 0 22px, rgb(223 178 71 / 0.2) 22px 23px, transparent 23px 41px), radial-gradient(110% 90% at 28% 18%, #138552 0%, #0B2E20 72%)',
    rim: '#00C875',
    ink: '#EFFFF6',
  },
  // Terranova: dark rock with an ember glow from below.
  terranova: {
    face: 'radial-gradient(120% 75% at 50% 125%, #FF4E2A 0%, rgb(255 78 42 / 0) 62%), linear-gradient(180deg, #1D0912 0%, #3D0F1C 100%)',
    rim: '#FF4E2A',
    ink: '#FFF1EA',
  },
  // Alphane: a holographic foil whose colours shift as the light band moves.
  alphane: {
    face: 'linear-gradient(120deg, #8CF4FF 0%, #FFB8F2 24%, #FFF3AE 44%, #A6FFE2 62%, #CDB0FF 80%, #8CF4FF 100%)',
    rim: '#FF2BD6',
    ink: '#2A0640',
    sheen: 'linear-gradient(100deg, transparent 22%, rgb(0 229 255 / 0.45) 36%, rgb(255 43 214 / 0.4) 50%, rgb(255 199 0 / 0.45) 64%, transparent 78%)',
  },
};

export const materialOf = (meta: DivisionMeta): Material => MATERIAL[meta.id];

/**
 * The crest's silhouette as a clip-path: 45° chamfered corners, the split of the V-wing as a notch at
 * the top, and the V's point at the bottom. `c` is the corner cut, `v` the depth of notch and point.
 */
export const crestClip = (c: number, v: number) =>
  `polygon(${[
    `0 ${c}px`,
    `${c}px 0`,
    `calc(50% - ${v}px) 0`,
    `50% ${v}px`,
    `calc(50% + ${v}px) 0`,
    `calc(100% - ${c}px) 0`,
    `100% ${c}px`,
    `100% calc(100% - ${c + v}px)`,
    `calc(100% - ${c}px) calc(100% - ${v}px)`,
    `calc(50% + ${v}px) calc(100% - ${v}px)`,
    `50% 100%`,
    `calc(50% - ${v}px) calc(100% - ${v}px)`,
    `${c}px calc(100% - ${v}px)`,
    `0 calc(100% - ${c + v}px)`,
  ].join(', ')})`;

/** A small tag with two 45° corners cut, for counts and ranks (replaces pills on the pieces this pass touches). */
export const tagClip = (c: number) => `polygon(${c}px 0, 100% 0, 100% calc(100% - ${c}px), calc(100% - ${c}px) 100%, 0 100%, 0 ${c}px)`;
