/** The two themes. Mirrors the `[data-theme]` blocks in tokens.css. */
export type ThemeName = 'light' | 'dark';

type Palette = { bg: string; tile: string; fg: string; fgMuted: string; yoursText: string; rivalText: string };

/** Opaque hex for canvas code (Konva, theme-color meta) and for contrast tests. `fgMuted` is fg at 68 % flattened over bg. */
export const PALETTE: Record<ThemeName, Palette> = {
  light: { bg: '#DDD4FF', tile: '#EFEAFF', fg: '#171326', fgMuted: '#56516B', yoursText: '#5A00D1', rivalText: '#B0182E' },
  dark: { bg: '#171326', tile: '#211B38', fg: '#F4F3EE', fgMuted: '#ADABAE', yoursText: '#C3A8FF', rivalText: '#FF6B7B' },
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
