import { defaultInk, HIDDEN_GREY, INDIGO, inkHex, tint, type InkId, type LayerStateDTO } from '@vekt/shared';
import type { Face, Pt } from '@vekt/geometry';

export type Ink = 'c' | 'v' | 'k';
/** `tv`: the wall TV has no viewer, so every holder prints cobalt. */
/** `sideId`: the viewer's side in area and gym counts, their crew or themselves when crewless; null signed out. */
export type Viewer = { userId: string | null; crewUserIds: Set<string>; tv?: boolean; sideId?: string | null; /** In a crew (from the crew store). */ crewed?: boolean; /** Players hidden for you (reported, not you or a crewmate): the same ids `nameFor` reads "A climber". */ hiddenIds?: ReadonlySet<string> };
export type Inks = { faces: Ink | 'both'; top: 'c' | 'v' | 'both' | null };
/** Crew view prints walls by side (you or a rival); individual view prints each climber in their own ink. */
export type MapView = 'crew' | 'individual';

/** Ink by holder, relative to the viewer: you or your crew cobalt, anyone else vermilion, contested both, open ink. */
export function inkFor(layer: LayerStateDTO | undefined, viewer: Viewer): Inks {
  if (!layer || (!layer.holder && !layer.contested)) return { faces: 'k', top: null };
  if (layer.contested) return { faces: 'both', top: 'both' };
  const mine = viewer.tv || layer.holder !== null && (layer.holder.userId === viewer.userId || viewer.crewUserIds.has(layer.holder.userId));
  return mine ? { faces: 'c', top: 'c' } : { faces: 'v', top: 'v' };
}

/** The two colours a wall shows, who they belong to, and the holder's share of the pair's live points. */
export type Blend = { a: string; b: string | null; share: number; aUser: string; bUser: string | null };

/** A climber's print colour: indigo for the viewer, grey when hidden (`null`), their default ink for an older server (`undefined`). */
export function climberHex(userId: string, ink: InkId | null | undefined, viewer: Viewer): string {
  if (userId === viewer.userId) return INDIGO;
  if (ink === null || viewer.hiddenIds?.has(userId)) return HIDDEN_GREY;
  return inkHex(ink ?? defaultInk(userId));
}

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const PAPER_LUM = lum('#F4F3EE');

/** An ink as body text on paper: the ink itself when it clears 4.5:1, else darkened toward black until it does (Sunflower, Aqua). */
export function readableInk(hex: string): string {
  let out = hex.toUpperCase();
  for (let i = 0; i < 12 && (PAPER_LUM + 0.05) / (lum(out) + 0.05) < 4.5; i++) {
    out = '#' + [1, 3, 5].map((at) => Math.round(parseInt(out.slice(at, at + 2), 16) * 0.85).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  return out;
}

/** The holder (or the top standing when nobody holds) against the best other climber. Null when the wall has neither. */
export function individualInks(layer: LayerStateDTO | undefined, viewer: Viewer): Blend | null {
  if (!layer) return null;
  const you: Viewer = viewer.tv ? { ...viewer, userId: null } : viewer;
  const { holder, standings } = layer;
  if (!holder && !layer.contested) return null;
  const top = holder ?? standings[0];
  if (!top) return null;
  const aUser = top.userId;
  const aLive = standings.find((s) => s.userId === aUser)?.live ?? 0;
  const aHex = climberHex(aUser, top.ink, you);
  const runner = standings.filter((s) => s.userId !== aUser).reduce<(typeof standings)[number] | null>((best, s) => (!best || s.live > best.live ? s : best), null);
  if (!runner) return { a: aHex, b: null, share: 1, aUser, bUser: null };
  const bHex = climberHex(runner.userId, runner.ink, you);
  const total = aLive + runner.live;
  return { a: aHex, b: bHex === aHex ? tint(bHex) : bHex, share: total > 0 ? aLive / total : 0.5, aUser, bUser: runner.userId };
}

/** Where the gradient leaves colour a and arrives at colour b: a quarter either side of the share, clamped to [0, 1]. */
export function blendStops(share: number): [number, number] {
  return [Math.max(0, share - 0.25), Math.min(1, share + 0.25)];
}

/** Same values as the --cobalt and --vermilion tokens (tokens.css): indigo is yours, red is a rival. */
export const COLOR = { c: '#6F00FF', v: '#F15060', k: '#141414' } as const;
const LIVE_INK = { c: 'var(--ink-cobalt)', v: 'var(--ink-vermilion)', k: 'var(--fg)' } as const;
const ANGLE = { c: 15, v: 75, k: 45 } as const;
const DENSE_R = { c: 1.25, v: 1.25, k: 0.85 } as const;

/** A halftone cell: one dot at the centre and four quarter dots at the corners, so the tile repeats seamlessly. */
function Halftone({ id, ink, r, grid, k }: { id: string; ink: Ink; r: number; grid: number; k: number }) {
  const q = r * 0.6;
  const fill = LIVE_INK[ink];
  return (
    <pattern id={id} width={grid} height={grid} patternUnits="userSpaceOnUse" patternTransform={`scale(${1 / k}) rotate(${ANGLE[ink]})`}>
      <circle cx={grid / 2} cy={grid / 2} r={r} fill={fill} />
      {[0, grid].flatMap((x) => [0, grid].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r={q} fill={fill} />))}
    </pattern>
  );
}

/** A climb's hold colour as a halftone band screen (r 1.3, grid 2.2, 45°), one per colour. */
export const bandScreenId = (color: string) => `ht-band-${color.replace(/[^0-9a-z]/gi, '')}`;
export function BandScreens({ colors, k }: { colors: string[]; k: number }) {
  return (
    <defs>
      {colors.map((c) => {
        const grid = 2.2;
        const r = 1.3;
        return (
          <pattern key={c} id={bandScreenId(c)} width={grid} height={grid} patternUnits="userSpaceOnUse" patternTransform={`scale(${1 / k}) rotate(45)`}>
            <circle cx={grid / 2} cy={grid / 2} r={r} fill={c} />
            {[0, grid].flatMap((x) => [0, grid].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r * 0.6} fill={c} />))}
          </pattern>
        );
      })}
    </defs>
  );
}

const MASKS = [
  { id: 'mUp', x1: 0, y1: 1, x2: 0, y2: 0, lo: 0.12 },
  { id: 'mDn', x1: 0, y1: 0, x2: 0, y2: 1, lo: 0.12 },
  { id: 'mL', x1: 0, y1: 0, x2: 1, y2: 0, lo: 0.2 },
  { id: 'mR', x1: 1, y1: 0, x2: 0, y2: 0, lo: 0.2 },
];

/** Halftone screens and the four gradient masks that fade them across a face. Mount once per map. */
/** `k` is the camera zoom: the screens counter-scale so dots stay the same size on screen. */
/** `dots` adds the individual view's `ht-dots` mask, a white dense screen that cuts each wall's blend into dots. */
export function PrintPatterns({ k, dots = false }: { k: number; dots?: boolean }) {
  return (
    <defs>
      {(['c', 'v', 'k'] as const).map((ink) => (
        <g key={ink}>
          <Halftone id={`ht-d-${ink}`} ink={ink} r={DENSE_R[ink]} grid={2.4} k={k} />
          <Halftone id={`ht-t-${ink}`} ink={ink} r={0.55} grid={2.4} k={k} />
        </g>
      ))}
      {(['c', 'v'] as const).map((ink) => (
        <Halftone key={ink} id={`ht-top-${ink}`} ink={ink} r={0.6} grid={2.2} k={k} />
      ))}
      {MASKS.map((m) => (
        <g key={m.id}>
          <linearGradient id={`${m.id}-g`} x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2}>
            <stop offset={0} stopColor="#fff" stopOpacity={1} />
            <stop offset={1} stopColor="#fff" stopOpacity={m.lo} />
          </linearGradient>
          <mask id={m.id} maskContentUnits="objectBoundingBox">
            <rect width={1} height={1} fill={`url(#${m.id}-g)`} />
          </mask>
        </g>
      ))}
      {dots && <DotsMask k={k} />}
    </defs>
  );
}

/** The dense screen's cell (grid 2.4, r 1.25) in white, as a mask laid in user space so the dots keep one size across faces. */
function DotsMask({ k }: { k: number }) {
  const grid = 2.4;
  const r = 1.25;
  return (
    <>
      <pattern id="ht-dots-p" width={grid} height={grid} patternUnits="userSpaceOnUse" patternTransform={`scale(${1 / k}) rotate(45)`}>
        <circle cx={grid / 2} cy={grid / 2} r={r} fill="#fff" />
        {[0, grid].flatMap((x) => [0, grid].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r * 0.6} fill="#fff" />))}
      </pattern>
      <mask id="ht-dots">
        <rect x={-1e5} y={-1e5} width={2e5} height={2e5} fill="url(#ht-dots-p)" />
      </mask>
    </>
  );
}

const pointsOf = (f: Face) => f.pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** Right-facing: the projected first edge runs with dx·dy < 0. */
export const facesRight = (f: Face) => (f.pts[1]![0] - f.pts[0]![0]) * (f.pts[1]![1] - f.pts[0]![1]) < 0;

const EDGE = { stroke: '#141414', strokeWidth: 1, vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const };
const multiply = { mixBlendMode: 'multiply' as const };

type FaceProps = { face: Face; ink: Inks['faces']; dash?: string; edge?: number };

/** The screens of a side face. Which way it faces decides the fade direction, and which ink a contested face prints where. */
export function faceStyle(ink: Inks['faces'], right: boolean) {
  const main: Ink = ink === 'both' ? (right ? 'v' : 'c') : ink;
  const other: Ink = main === 'c' ? 'v' : 'c';
  return {
    thin: `url(#ht-t-${main})`,
    dense: `url(#ht-d-${main})`,
    denseMask: `url(#${right ? 'mUp' : 'mL'})`,
    other: `url(#ht-d-${other})`,
    otherMask: `url(#${right ? 'mDn' : 'mR'})`,
  };
}

/**
 * A face's screens as flat fills of their mean tone, for the frames of a turn. Thin plus the mask-faded
 * dense screen cover about 77 % of the face in cobalt and vermilion and 45 % in ink; a contested face
 * overprints the other ink at half that. Masks are dropped: they are what costs.
 */
export function flatStyle(ink: Inks['faces'], right: boolean) {
  const main: Ink = ink === 'both' ? (right ? 'v' : 'c') : ink;
  const other: Ink = main === 'c' ? 'v' : 'c';
  return { main: COLOR[main], mainOpacity: main === 'k' ? 0.45 : 0.77, other: COLOR[other], otherOpacity: 0.4 };
}

/** One side face: thin screen, dense screen fading across it, the other ink overprinted when contested, a 1 px edge. */
export function PrintFace({ face, ink, dash, edge = 1 }: FaceProps) {
  const p = pointsOf(face);
  const st = faceStyle(ink, facesRight(face));
  return (
    <>
      <polygon data-p="thin" points={p} fill={st.thin} />
      <polygon data-p="dense" points={p} fill={st.dense} mask={st.denseMask} data-dense />
      {ink === 'both' && <polygon data-p="other" points={p} fill={st.other} mask={st.otherMask} style={multiply} />}
      <polygon data-face points={p} fill="none" strokeDasharray={dash} {...EDGE} strokeWidth={edge} />
    </>
  );
}

/** The gradient id of a wall face's blend. */
export const blendId = (wallId: string, faceKey: string) => `ig-${wallId}-${faceKey}`;

/**
 * The wall's base run as drawn at this angle: the two farthest-apart base corners of its side faces, the
 * first nearer the base edge of the face whose key sorts first, so "the first end" holds at every angle.
 */
export function blendAxis(faces: Face[]): [Pt, Pt] {
  const sides = faces.filter((f) => !f.cap && !f.floor);
  if (!sides.length) return [[0, 0], [1, 0]];
  const corners = sides.flatMap((f): Pt[] => [f.pts[0]!, f.pts[1]!]);
  let best: [Pt, Pt] = [corners[0]!, corners[0]!];
  let span = -1;
  for (const p of corners)
    for (const q of corners) {
      const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
      if (d > span) {
        span = d;
        best = [p, q];
      }
    }
  const first = sides.reduce((a, b) => (b.key < a.key ? b : a)).pts[0]!;
  const dist = (p: Pt) => (p[0] - first[0]) ** 2 + (p[1] - first[1]) ** 2;
  return dist(best[0]) <= dist(best[1]) ? best : [best[1], best[0]];
}

/**
 * An individual-view side face: the holder's ink at the wall's first end running into the runner-up's at the
 * far end, the change centred on the holder's share, cut into dots by `ht-dots`, then the 1 px edge. Every
 * side face of a wall shares the wall's `axis`, so the fade reads as one across the whole wall.
 */
export function IndividualFace({ face, blend, id, axis, edge = 1 }: { face: Face; blend: Blend; id: string; axis: [Pt, Pt]; edge?: number }) {
  const p = pointsOf(face);
  const [s0, s1] = blendStops(blend.share);
  const [[x1, y1], [x2, y2]] = axis;
  return (
    <>
      {blend.b && (
        <linearGradient data-blend id={id} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
          <stop offset={s0} stopColor={blend.a} />
          <stop offset={s1} stopColor={blend.b} />
        </linearGradient>
      )}
      <polygon data-p="ind" data-flat={blend.a} points={p} fill={blend.b ? `url(#${id})` : blend.a} mask="url(#ht-dots)" />
      <polygon data-face points={p} fill="none" {...EDGE} strokeWidth={edge} />
    </>
  );
}

/**
 * A top: paper underlay, the tint of the wall's own ink (contested splits both), then the edge.
 * `hex` is the individual view's top: the holder's ink at 35 % in place of the crew screens.
 */
export function PrintTop({ face, top, edge = 1, hex }: { face: Face; top: Inks['top']; edge?: number; hex?: string }) {
  const p = pointsOf(face);
  return (
    <>
      <polygon points={p} fill="#F4F3EE" />
      {hex ? (
        <polygon points={p} fill={hex} fillOpacity={0.35} />
      ) : top === 'both' ? (
        <>
          <polygon points={p} fill="url(#ht-top-v)" mask="url(#mR)" />
          <polygon points={p} fill="url(#ht-top-c)" mask="url(#mL)" />
        </>
      ) : (
        top && <polygon points={p} fill={`url(#ht-top-${top})`} />
      )}
      <polygon points={p} fill="none" {...EDGE} strokeWidth={edge} />
    </>
  );
}
