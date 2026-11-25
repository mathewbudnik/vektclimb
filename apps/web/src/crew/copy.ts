/** A held-wall count with its unit, for the roster and the sentence. */
export const wallCount = (n: number) => (n === 0 ? 'No walls yet' : `${n} ${n === 1 ? 'wall' : 'walls'}`);

/** One line for every empty seat, or null when the crew is full. */
export const openSeatsLine = (open: number) => (open > 0 ? `${open} open ${open === 1 ? 'seat' : 'seats'}.` : null);

type Held = { wall: string; tier: string; by: string };

/** Distinct walls and distinct tiers in the held list: a wall held in two tiers is one wall. */
export function heldSummary(held: Held[]) {
  return { walls: new Set(held.map((h) => h.wall)).size, tiers: new Set(held.map((h) => h.tier)).size };
}

/** Distinct walls one member holds, matched by display name (the held list carries names, not ids). */
export const wallsHeldBy = (held: Held[], name: string) => new Set(held.filter((h) => h.by === name).map((h) => h.wall)).size;
