// Several zones worked together on the map board (owner 2026-12-16: "if we're setting zone 13, 14, 15, that all needs
// to be a part of the plan. You need to see all of that on the map"). Tapping a zone opens every zone of the day in the
// same structure (Comp Wall 13, 14 and 15), each still its own planned set with its own progress and Publish. Pure; the
// board only draws it.
import type { DayWall } from './mapSpots';
import { readyToPublish } from './whiteboard';

/** The day's zones in the same structure as `id`, in wall order; nothing when `id` has nothing planned that day. */
export function groupOf(walls: DayWall[], id: string): string[] {
  const w = walls.find((x) => x.id === id && x.set);
  if (!w) return [];
  return walls
    .filter((x) => x.set && x.structure === w.structure)
    .sort((a, b) => a.wallOrder - b.wallOrder)
    .map((x) => x.id);
}

/** A zone's boulders placed on the wall of those planned, and whether it is ready to publish or already up. */
export function zoneProgress(w: DayWall): { placed: number; total: number; ready: boolean; up: boolean } {
  const climbs = (w.set?.climbs ?? []).filter((c) => !c.stripped);
  return { placed: climbs.filter((c) => c.stretch !== null).length, total: climbs.length, ready: readyToPublish(w), up: w.set?.status === 'current' };
}

/** A zone's name on the switcher: "Comp Wall 14" reads "Comp 14". */
export const zoneLabel = (name: string): string => name.replace(/ Wall\b/, '');

export type StripZone = { id: string; name: string; label: string; detail: string; state: 'open' | 'ready' | 'up'; active: boolean };

/** The wall chip menu's zones, in the board's order, each with how it stands: placed so far, ready to publish, or up. */
export function stripZones(walls: DayWall[], active: string | null): StripZone[] {
  return walls
    .filter((w) => w.set)
    .map((w) => {
      const p = zoneProgress(w);
      const on = w.id === active;
      const st = p.up ? 'up' : p.ready ? 'ready' : 'open';
      return {
        id: w.id,
        name: w.name,
        label: zoneLabel(w.name),
        detail: st === 'up' ? 'Up' : st === 'ready' ? 'Ready to publish' : `${p.placed} of ${p.total} placed`,
        state: st,
        active: on,
      };
    });
}

/** A lifted boulder (`lifted`, a spot key) drops only on a boulder of its own zone: a swap never moves climbs between walls' sets. */
export const dropsOn = (lifted: string | null, wallId: string): boolean => !!lifted && lifted.split('|')[0] === wallId;
