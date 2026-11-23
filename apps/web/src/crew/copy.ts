/** A held-wall count with its unit, for the roster and the sentence. */
export const wallCount = (n: number) => (n === 0 ? 'No walls yet' : `${n} ${n === 1 ? 'wall' : 'walls'}`);

/** One line for every empty seat, or null when the crew is full. */
export const openSeatsLine = (open: number) => (open > 0 ? `${open} open ${open === 1 ? 'seat' : 'seats'}.` : null);
