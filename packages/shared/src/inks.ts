import { z } from 'zod';

/** Personal ink colours for the map. Indigo (#6F00FF, "you") and the rival red (#F15060) are deliberately not here. */
export const INKS = [
  { id: 'teal', hex: '#00838A', name: 'Teal' },
  { id: 'pink', hex: '#FF48B0', name: 'Fluorescent Pink' },
  { id: 'sunflower', hex: '#FFB511', name: 'Sunflower' },
  { id: 'green', hex: '#00A95C', name: 'Green' },
  { id: 'orange', hex: '#FF6C2F', name: 'Orange' },
  { id: 'aqua', hex: '#5EC8E5', name: 'Aqua' },
  { id: 'burgundy', hex: '#914E72', name: 'Burgundy' },
  { id: 'blue', hex: '#3255A4', name: 'Medium Blue' },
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
