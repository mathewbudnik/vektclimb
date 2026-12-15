// The climb sheet's words and numbers, pure so they are tested here: the colour's name, how long ago the wall was set,
// what the climber has done on it, and the three stats under the tiles (lab/halftone-map/R7.tsx ClimbSheet, round 9).
import type { ClimbPage, GymClimb, GymPayload } from '@vekt/shared';
import { RATING_MIN } from '../design/sheetKit';
import { familyOf, type Family } from '../map/holdLook';
import { graded } from '../map/model';

const COLOUR_NAME: Record<Family, string> = { red: 'Red', salmon: 'Salmon', orange: 'Orange', yellow: 'Yellow', green: 'Green', teal: 'Teal', blue: 'Blue', purple: 'Purple', pink: 'Pink', black: 'Black', grey: 'Grey', white: 'White' };

/** "Green": the hold colour's family, as the map's marks sort it. */
export const colourName = (hex: string): string => COLOUR_NAME[familyOf(hex)];

/** The grade on the chip, as the map's marks write it: "V?" with a number reads V and the number; anything else as set (ropes too). */
export const gradeText = (grade: string, gradeNumeric: number | null): string => (grade === 'V?' && gradeNumeric !== null ? `V${gradeNumeric}` : grade);

const DAY = 864e5;

/** "set 12 days ago", from the climb's set date; null when it has none. */
export function setAgo(setDate: number | null | undefined, now: number): string | null {
  if (!setDate) return null;
  const days = Math.max(0, Math.floor((now - setDate) / DAY));
  return days === 0 ? 'set today' : `set ${days} ${days === 1 ? 'day' : 'days'} ago`;
}

export type YouStatus = 'Not yet' | 'Sent' | 'Flashed' | 'Projecting';

/** What the climber has done on it: a flash over a send over a project. */
export function youStatus(o: { sent: boolean; flashed: boolean; project: boolean }): YouStatus {
  if (o.flashed) return 'Flashed';
  if (o.sent) return 'Sent';
  return o.project ? 'Projecting' : 'Not yet';
}

export type Stat = { key: 'week' | 'you' | 'rating'; label: string; value: string; rating?: { value: number; count: number } };

/** "6 sends". */
export const sendsText = (n: number): string => `${n} ${n === 1 ? 'send' : 'sends'}`;

/**
 * This week, You and Rating. The rating (owner rule 2026-12-14) shows to everyone once at least RATING_MIN climbers
 * have rated the climb; below that the whole cell goes, its label too.
 */
export function climbStats(o: { weekSends: number | null; you: YouStatus; crowd: ClimbPage['crowdStars'] }): Stat[] {
  const out: Stat[] = [
    { key: 'week', label: 'This week', value: o.weekSends === null ? '–' : sendsText(o.weekSends) },
    { key: 'you', label: 'You', value: o.you },
  ];
  if (o.crowd && o.crowd.count >= RATING_MIN) out.push({ key: 'rating', label: 'Rating', value: o.crowd.average.toFixed(1), rating: { value: o.crowd.average, count: o.crowd.count } });
  return out;
}

/** The other graded climbs on the same wall, left to right. */
export function otherClimbs(payload: GymPayload | undefined, wallId: string, climbId: string): GymClimb[] {
  return (payload?.climbs ?? []).filter((c) => c.wallId === wallId && c.id !== climbId && !c.isFeature && graded(c)).sort((a, b) => a.spatialIndex - b.spatialIndex);
}
