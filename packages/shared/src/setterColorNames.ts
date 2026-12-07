import type { ColorFamily } from './setterChecks';

// Names a hold colour by what it looks like, so any gym's hex values get a name and a family.

const FAMILY: Record<string, ColorFamily> = {
  Red: 'warm', Orange: 'warm', Yellow: 'warm', Pink: 'warm',
  Green: 'cool', Mint: 'cool', Teal: 'cool', Blue: 'cool', 'Light blue': 'cool', Purple: 'cool',
  Black: 'neutral', Grey: 'neutral', White: 'neutral', Brown: 'neutral',
};

const hslOf = (hex: string): { h: number; s: number; l: number } => {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
};

const nameOf = (hex: string): string => {
  const { h, s, l } = hslOf(hex);
  if (l < 0.1) return 'Black';
  if (l > 0.95) return 'White';
  if (s < 0.12) return l < 0.2 ? 'Black' : l > 0.85 ? 'White' : 'Grey';
  if (h >= 10 && h < 45 && l < 0.4) return 'Brown';
  if (h < 15 || h >= 345) return l > 0.75 ? 'Pink' : 'Red';
  if (h < 45) return 'Orange';
  if (h < 70) return 'Yellow';
  if (h < 165) return l >= 0.75 && s < 0.9 && h >= 90 ? 'Mint' : 'Green';
  if (h < 190) return 'Teal';
  if (h < 215) return 'Light blue';
  if (h < 255) return 'Blue';
  if (h < 295) return 'Purple';
  return l >= 0.45 ? 'Pink' : 'Purple';
};

/** A hex colour's name and family. */
export const colorOfHex = (hex: string): { name: string; family: ColorFamily } => {
  const name = nameOf(hex);
  return { name, family: FAMILY[name]! };
};
