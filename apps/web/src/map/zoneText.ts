// The words on the map-first map's zone labels. A bare number by a wall read as the zone's number, not its climbs
// (owner 2026-12-16: "Comp wall goes zone 9, zone 10, zone 10, zone 10"), so a count always carries its unit.

/** A zone's graded climbs, with the unit: "12 climbs", "1 climb". */
export const climbsText = (n: number): string => `${n} ${n === 1 ? 'climb' : 'climbs'}`;

/** What a zone a setter has stripped for a new set says, in place of its count (owner 2026-12-16: a dimmed wall "looks bugged"). */
export const RESET = 'Being reset';

/** What a zone planned for today says beside its climbs, which stay up until the new set is published (owner 2026-12-18: "Label, climbs stay"). */
export const BEING_SET = 'Being set';

/** A zone's name close in, with its climbs or that it is being reset: "Comp Wall 13 · 8 climbs · Being set". */
export const zoneName = (name: string, n: number, stripped: boolean, beingSet = false): string =>
  `${name} · ${stripped ? RESET : climbsText(n)}${!stripped && beingSet ? ` · ${BEING_SET}` : ''}`;
