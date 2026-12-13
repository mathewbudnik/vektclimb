/** The two themes. Mirrors the `[data-theme]` blocks in tokens.css. */
export type ThemeName = 'light' | 'dark';

type Palette = { bg: string; tile: string; fg: string; fgMuted: string; hair: string; /** Accent fill (buttons). */ accent: string; /** Progress-bar fill. */ bar: string; yoursText: string; rivalText: string; /** Gold as text: the accent itself on dark, a deep gold on light. */ goldText: string };

/** Opaque hex for canvas code (Konva, theme-color meta) and for contrast tests. `fgMuted` is the opaque muted hex. */
export const PALETTE: Record<ThemeName, Palette> = {
  light: { bg: '#FFFFFF', tile: '#F2F2F4', fg: '#16141C', fgMuted: '#6B6875', hair: '#E4E3E8', accent: '#6F00FF', bar: '#6F00FF', yoursText: '#5A00D1', rivalText: '#B0182E', goldText: '#7A5800' },
  dark: { bg: '#121214', tile: '#1C1C1F', fg: '#F2F2F3', fgMuted: '#9A99A1', hair: '#2A2A2E', accent: '#7C1FFF', bar: '#B38BFF', yoursText: '#B38BFF', rivalText: '#FF6B7B', goldText: '#E0A800' },
};

type AccentInks = { /** Fill under text (buttons, your avatar). */ fill: string; /** Text on the fill. */ onFill: string; /** Borders, rings, dots, toggles. */ mark: string; bar: string; /** The accent as text on the page. */ text: string; /** Share of the fill in the "yours" tint. */ tint: number };

/** The accent themes as opaque hex, for contrast tests. Mirrors the `[data-accent]` blocks in tokens.css. */
export const ACCENT_INKS: Record<'indigo' | 'momentum' | 'momentum-soft', Record<ThemeName, AccentInks>> = {
  indigo: {
    light: { fill: '#6F00FF', onFill: '#FFFFFF', mark: '#6F00FF', bar: '#6F00FF', text: '#5A00D1', tint: 0.07 },
    dark: { fill: '#7C1FFF', onFill: '#FFFFFF', mark: '#7C1FFF', bar: '#B38BFF', text: '#B38BFF', tint: 0.16 },
  },
  momentum: {
    light: { fill: '#F36C21', onFill: '#1A1A1A', mark: '#D9540A', bar: '#D9540A', text: '#B04A12', tint: 0.07 },
    dark: { fill: '#F36C21', onFill: '#1A1A1A', mark: '#F36C21', bar: '#FF8A3D', text: '#FF8A3D', tint: 0.16 },
  },
  'momentum-soft': {
    light: { fill: '#FFB88C', onFill: '#1A1A1A', mark: '#C4622D', bar: '#C4622D', text: '#A34C1E', tint: 0.22 },
    dark: { fill: '#FFB88C', onFill: '#1A1A1A', mark: '#DC7238', bar: '#FFB88C', text: '#FFC29B', tint: 0.16 },
  },
};

const channel = (c: number): number => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};

/** WCAG contrast ratio of two `#RRGGBB` colours. */
export const contrast = (a: string, b: string): number => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const mixHex = (a: string, b: string, t: number): string => {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0').toUpperCase()}`;
};

/** The lower of a colour's contrast on a theme's canvas and its tile, the two surfaces text sits on. */
export const worstContrast = (hex: string, theme: ThemeName): number =>
  Math.min(contrast(hex, PALETTE[theme].bg), contrast(hex, PALETTE[theme].tile));

/** A colour made for light paper, mixed toward the dark theme's text just far enough to read (4.5:1) on both its canvas and its tile, and on the tile washed 10 % with `washedWith` (a tagline pill tinted by its division's accent). */
export const readableOnDark = (hex: string, washedWith?: string): string => {
  const wash = washedWith ? mixHex(PALETTE.dark.tile, washedWith, 0.1) : null;
  for (let t = 0; t <= 1; t += 0.05) {
    const c = mixHex(hex, PALETTE.dark.fg, t);
    if (worstContrast(c, 'dark') >= 4.5 && (!wash || contrast(c, wash) >= 4.5)) return c;
  }
  return PALETTE.dark.fg;
};
