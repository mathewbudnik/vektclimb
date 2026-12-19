import { z } from 'zod';

/**
 * Personal ink colours for the map, retuned for the dark one (owner 2026-12-19): none close to the gym's own turquoise, sky and
 * white. The ids are the first palette's names: they are stored and installed apps know only these, so they stay, and so does the
 * order (defaultInk counts on it). Indigo (#6F00FF, "you") and the rival red (#F15060) are deliberately not here. */
export const INKS = [
  { id: 'teal', hex: '#EC443D', name: 'Red' },
  { id: 'pink', hex: '#FF4FA3', name: 'Pink' },
  { id: 'sunflower', hex: '#FFD02E', name: 'Yellow' },
  { id: 'green', hex: '#2DBD5C', name: 'Green' },
  { id: 'orange', hex: '#FF8A2B', name: 'Orange' },
  { id: 'aqua', hex: '#A9E034', name: 'Lime' },
  { id: 'burgundy', hex: '#A270FF', name: 'Violet' },
  { id: 'blue', hex: '#4C70FF', name: 'Blue' },
] as const;

export type InkId = (typeof INKS)[number]['id'];

export const InkIdSchema = z.enum(['teal', 'pink', 'sunflower', 'green', 'orange', 'aqua', 'burgundy', 'blue']);

/** The viewer's own colour on the map. */
export const INDIGO = '#6F00FF';
/** Climbers who hide their ink print grey. */
export const HIDDEN_GREY = '#8C8A84';

const PAPER = '#F4F3EE';

export const inkHex = (id: InkId): string => INKS.find((ink) => ink.id === id)!.hex;

/** The ink a climber gets until they pick one: a 32-bit FNV-1a hash of the user id, mod 8. */
export const defaultInk = (userId: string): InkId => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < userId.length; i++) {
    hash ^= userId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return INKS[hash % INKS.length]!.id;
};

/** Halfway to paper: the channel-wise rounded mean with #F4F3EE, as "#RRGGBB". */
export const tint = (hex: string): string => {
  const channel = (color: string, at: number) => parseInt(color.slice(at, at + 2), 16);
  return (
    '#' +
    [1, 3, 5]
      .map((at) => Math.round((channel(hex, at) + channel(PAPER, at)) / 2).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
};
