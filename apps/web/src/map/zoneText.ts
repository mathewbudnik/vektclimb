// The words on the map-first map's zone labels. A bare number by a wall read as the zone's number, not its climbs
// (owner 2026-12-16: "Comp wall goes zone 9, zone 10, zone 10, zone 10"), so a count always carries its unit.

/** A zone's graded climbs, with the unit: "12 climbs", "1 climb". */
export const climbsText = (n: number): string => `${n} ${n === 1 ? 'climb' : 'climbs'}`;

/** A zone's name close in, with its climbs: "Comp Wall 13 · 8 climbs". */
export const pieceName = (name: string, n: number): string => `${name} · ${climbsText(n)}`;
