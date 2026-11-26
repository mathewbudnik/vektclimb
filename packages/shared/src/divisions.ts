export type DivisionMeta = {
  floor: number;
  id: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'spectre' | 'jade' | 'terranova' | 'alphane';
  name: string;
  /** Grounded climbing benchmark or material origin (shown compactly on badges/headers, never cheesy RPG fluff). */
  tagline: string;
  accent: string;
  accentText: string;
  dark: boolean;
  rimLight: string;
  rimDark: string;
  topFill: string;
  /** Optional three-stop gradient (Alphane's prism). Surfaces that can draw it do; the solid fields stay as the fallback. */
  gradient?: readonly [string, string, string];
};

export const DIVISION_META: readonly DivisionMeta[] = [
  {
    floor: 0,
    id: 'bronze',
    name: 'Bronze',
    tagline: 'Starter division',
    accent: '#B87333',
    accentText: '#7A471B',
    dark: false,
    rimLight: '#D4955F',
    rimDark: '#73421B',
    topFill: '#EFE1D3',
  },
  {
    floor: 1,
    id: 'silver',
    name: 'Silver',
    tagline: '',
    accent: '#7D8996',
    accentText: '#47525E',
    dark: false,
    rimLight: '#C5CFD9',
    rimDark: '#58636E',
    topFill: '#E6EBF0',
  },
  {
    floor: 2,
    id: 'gold',
    name: 'Gold',
    tagline: '',
    accent: '#D89E16',
    accentText: '#8A6000',
    dark: false,
    rimLight: '#F3CB5C',
    rimDark: '#9A6B06',
    topFill: '#F7EBC4',
  },
  {
    floor: 3,
    id: 'platinum',
    name: 'Platinum',
    tagline: '',
    accent: '#3B7E91',
    accentText: '#225969',
    dark: false,
    rimLight: '#A2D0DF',
    rimDark: '#366B7D',
    topFill: '#DCEEF4',
  },
  {
    floor: 4,
    id: 'diamond',
    name: 'Diamond',
    tagline: '',
    accent: '#009EC4',
    accentText: '#006E8A',
    dark: false,
    rimLight: '#6DE0F7',
    rimDark: '#0A7CA1',
    topFill: '#D4F3FB',
  },
  {
    floor: 5,
    id: 'spectre',
    name: 'Spectre',
    tagline: '',
    accent: '#E82C8A',
    accentText: '#C2186E',
    dark: true,
    rimLight: '#FF94CA',
    rimDark: '#5E1138',
    topFill: '#1B0D16',
  },
  {
    floor: 6,
    id: 'jade',
    name: 'Jade',
    tagline: '',
    accent: '#00C875',
    accentText: '#00874E',
    dark: true,
    rimLight: '#DFB247',
    rimDark: '#0A472E',
    topFill: '#0B2E20',
  },
  {
    floor: 7,
    id: 'terranova',
    name: 'Terranova',
    tagline: '',
    accent: '#FF4E2A',
    accentText: '#CC2F10',
    dark: true,
    rimLight: '#FF7847',
    rimDark: '#3D0F1C',
    topFill: '#1D0912',
  },
  {
    floor: 8,
    id: 'alphane',
    name: 'Alphane',
    tagline: '',
    // Prismatic / holographic: cyan -> magenta -> gold. Solid fields are the single-colour fallbacks.
    accent: '#FF2BD6',
    accentText: '#8A007A',
    dark: false,
    rimLight: '#7DF3FF',
    rimDark: '#B000A0',
    topFill: '#FBE9FF',
    gradient: ['#00E5FF', '#FF2BD6', '#FFC700'],
  },
];

export function divisionMeta(floor: number): DivisionMeta {
  const clamped = Math.max(0, Math.min(DIVISION_META.length - 1, Math.floor(floor)));
  return DIVISION_META[clamped]!;
}

/** CSS linear-gradient for a floor that has one, else null. */
export function divisionGradientCss(meta: DivisionMeta, angleDeg = 135): string | null {
  return meta.gradient ? `linear-gradient(${angleDeg}deg, ${meta.gradient.join(', ')})` : null;
}

/** Border colour/gradient as `background` layers: the fill inside, the gradient (or accent) on the border box. */
export function divisionFrameStyle(meta: DivisionMeta, widthPx: number): { background: string; border: string } {
  const edge = divisionGradientCss(meta) ?? `linear-gradient(${meta.accent}, ${meta.accent})`;
  return {
    border: `${widthPx}px solid transparent`,
    background: `linear-gradient(${meta.topFill}, ${meta.topFill}) padding-box, ${edge} border-box`,
  };
}
