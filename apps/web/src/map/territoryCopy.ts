// The words for areas and the gym: who holds what, in sentences. Sides are crews (or a player with no
// crew). Signed out, nobody is "you": names only. Pure, so the copy is tested without a screen.
import type { CrewMapDTO, LayerStateDTO, Territory, TerritoryState } from '@vekt/shared';
import { areaName, sectionBase, sectionName, word } from './areaName';
import { sectionInk } from './crewMapView';
import { readableInk } from './print';

export type Sides = TerritoryState['sides'];
export type Area = Territory['areas'][number];
/** `mine`: the viewer's side (their crew, or themselves when crewless); null when signed out. */
/** `crewed`: whether the viewer is in a crew, from the crew store (their crew may hold nothing, so `sides` can lack it). */
export type Who = { sides: Sides; mine: string | null; crewed?: boolean };
/** `ink` is indigo (you) or the legacy rival red; `hex` is a side's own ink as readable text. */
export type Part = { t: string; ink?: 'c' | 'v'; hex?: string };

const DAY_MS = 86_400_000;

const nameOf = (id: string, w: Who) => w.sides[id]?.name.trim() || 'Someone';
const isMine = (id: string, w: Who) => w.mine !== null && id === w.mine;
const crewed = (w: Who) => (w.mine === null ? false : (w.crewed ?? w.sides[w.mine]?.crew ?? false));
const inkOf = (id: string, w: Who): 'c' | 'v' => (isMine(id, w) ? 'c' : 'v');

/** "Your crew" / "You" / the side's name. */
export const subject = (id: string, w: Who) => (isMine(id, w) ? (crewed(w) ? 'Your crew' : 'You') : nameOf(id, w));
const verb = (id: string, w: Who, one: string, many: string) => (isMine(id, w) && !crewed(w) ? many : one);
/** "your crew's" / "your" / "Ana's". */
const possessive = (id: string, w: Who) => (isMine(id, w) ? (crewed(w) ? "your crew's" : 'your') : `${nameOf(id, w)}'s`);

const total = (a: { counts: Record<string, number> }, open = 0) => Object.values(a.counts).reduce((n, c) => n + c, open);
const ranked = (counts: Record<string, number>) =>
  Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));

/** The calendar date of an instant in a zone, as a day number (UTC midnight of that date). */
function dayIn(ms: number, timeZone: string): number {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year!, p.month! - 1, p.day!) / DAY_MS;
}
const zoneOr = (tz?: string) => {
  try {
    if (tz) new Intl.DateTimeFormat('en-GB', { timeZone: tz });
    return tz || 'UTC';
  } catch {
    return 'UTC';
  }
};

/** Whole calendar days left in the month, in the gym's zone, not counting today. Zero on the last day. */
export function daysLeft(endsAt: number, now: number, timeZone?: string): number {
  const zone = zoneOr(timeZone);
  return Math.max(0, dayIn(endsAt - 1, zone) - dayIn(now, zone));
}
export const daysLeftText = (endsAt: number, now: number, timeZone?: string): string => {
  const d = daysLeft(endsAt, now, timeZone);
  return d === 0 ? 'Last day.' : `${d} ${d === 1 ? 'day' : 'days'} left.`;
};

/** The month the gym is in, by name, in the gym's zone. `endsAt` is the instant it ends. */
export const monthName = (endsAt: number, timeZone?: string): string =>
  new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: zoneOr(timeZone) }).format(endsAt - 1);

const more = (n: number) => `${word(n)[0]!.toUpperCase()}${word(n).slice(1)} more ${n === 1 ? 'wall' : 'walls'} takes it.`;
const parts = (...items: (string | Part)[]): Part[] => items.map((i) => (typeof i === 'string' ? { t: i } : i));

/**
 * One sentence on the gym: who holds it, with how many walls, what it takes to change hands, and how
 * long is left. As parts, so a name and its count print in their ink.
 */
export function gymSentence(gym: Territory['gym'], w: Who, now: number, timeZone?: string): Part[] {
  const days = daysLeftText(gym.endsAt, now, timeZone);
  const ranks = ranked(gym.counts);
  const holder = gym.holder;
  if (!holder) return parts('Nobody holds the gym yet. One wall takes it. ', days);
  const held = gym.counts[holder] ?? 0;
  const out: (string | Part)[] = [
    { t: subject(holder, w), ink: w.mine ? inkOf(holder, w) : undefined },
    ` ${verb(holder, w, 'holds', 'hold')} the gym with `,
    { t: String(held), ink: w.mine ? inkOf(holder, w) : undefined },
    held === 1 ? ' wall' : ' walls',
  ];
  const mineCount = w.mine ? (gym.counts[w.mine] ?? 0) : 0;
  const rival = w.mine && holder !== w.mine && mineCount > 0 ? ([w.mine, mineCount] as const) : ranks.find(([id]) => id !== holder);
  if (rival) out.push(` to ${possessive(rival[0], w)} `, { t: String(rival[1]), ink: w.mine ? inkOf(rival[0], w) : undefined });
  out.push('. ');
  if (w.mine && holder !== w.mine) out.push(`${more(held - mineCount + 1)} `);
  out.push(days);
  return parts(...out);
}

/** "3 yours, 2 theirs, 2 open": zero parts are left out. Signed out there is no "yours": "5 held, 2 open". */
export function countsText(a: { counts: Record<string, number>; open: number }, w: Who): string {
  const mine = w.mine ? (a.counts[w.mine] ?? 0) : 0;
  const held = total(a);
  const bits = w.mine ? [`${mine} yours`, `${held - mine} theirs`, `${a.open} open`] : [`${held} held`, `${a.open} open`];
  return bits.filter((b) => !b.startsWith('0 ')).join(', ') || '0 open';
}

/** Two or more sides share the most walls. */
export const isTied = (a: { counts: Record<string, number> }): boolean => {
  const r = ranked(a.counts);
  return r.length > 1 && r[0]![1] === r[1]![1];
};
/** The note on a tied area's row. A crew is "the crew"; a person is named. */
export function tiedNote(holder: string, w: Who): string {
  const crew = w.sides[holder]?.crew ?? (isMine(holder, w) && crewed(w));
  if (crew) return 'Tied, so it stays with the crew that held it first';
  const who = isMine(holder, w) ? 'you' : nameOf(holder, w);
  return `Tied, so it stays with ${who}, who held it first`;
}

/** A row on the gym sheet: who holds the area, and the counts. */
export function areaRow(a: Area, w: Who): { name: string; holder: string; ink: 'c' | 'v' | 'k'; counts: string; tied: string | null } {
  return {
    name: sectionName(a.name),
    holder: a.holder ? subject(a.holder, w) : 'Open',
    ink: a.holder ? inkOf(a.holder, w) : 'k',
    counts: countsText(a, w),
    tied: a.holder !== null && isTied(a) ? tiedNote(a.holder, w) : null,
  };
}

const PODIUM = [['1st', 30], ['2nd', 20], ['3rd', 10]] as const;

/** This week's section podium: the first three of `ranked` (already in payout order), as they would be paid Monday. */
export function podiumRows(a: Area, w: Who): Array<{ place: string; name: string; xp: number; mine: boolean }> {
  return (a.ranked ?? []).slice(0, 3).map((id, i) => ({ place: PODIUM[i]![0], name: subject(id, w), xp: PODIUM[i]![1], mine: isMine(id, w) }));
}

export type CrewSection = CrewMapDTO['sections'][number];
export type StandingRow = { side: string; name: string; raw: string; adjusted: string; held: string; mine: boolean };

const sections = (n: number) => `${n} ${n === 1 ? 'section' : 'sections'}`;

/** A section's crew standings, best first as the server sent them: raw score, adjusted score, sections held. */
export function sectionStandings(s: CrewSection, w: Who): StandingRow[] {
  return s.standings.map((r) => ({ side: r.side, name: subject(r.side, w), raw: String(r.raw), adjusted: String(r.adjusted), held: sections(r.held), mine: isMine(r.side, w) }));
}

/** What your side added to this section this set: your own side's contributions only, most points first. `nameFor` applies the privacy names. */
export function sectionContributions(
  s: CrewSection,
  viewerSide: string | null,
  viewerId: string | null,
  nameFor: (userId: string, shown: string) => string,
): { userId: string; name: string; points: number }[] {
  if (viewerSide === null) return [];
  return s.contributions
    .filter((c) => c.side === viewerSide)
    .sort((a, b) => b.points - a.points)
    .map((c) => ({ userId: c.userId, name: viewerId !== null && c.userId === viewerId ? 'You' : nameFor(c.userId, c.displayName).trim() || 'Someone', points: c.points }));
}

/** The sentence under a section's name: "Ana holds it. Your crew is within one send of taking it." */
export function sectionLine(s: CrewSection, w: Who): Part[] {
  // Your side is indigo; every other crew prints in its own ink, never red.
  const paint = (id: string): Part => ({ t: subject(id, w), ...(isMine(id, w) ? { ink: 'c' as const } : { hex: readableInk(sectionInk(id, w.mine, w.sides)!) }) });
  if (!s.holder) return parts('Nobody holds it yet.');
  const out: (string | Part)[] = [paint(s.holder), ' holds it.'];
  if (s.contested && s.challenger) out.push(' ', paint(s.challenger), ` ${verb(s.challenger, w, 'is', 'are')} within one send of taking it.`);
  return parts(...out);
}

/** The Crew Map gym line: "Low Tide holds the gym in November. 8 days left." */
export function crewGymLine(gym: CrewMapDTO['gym'], w: Who, now: number, timeZone?: string): Part[] {
  const days = daysLeftText(gym.endsAt, now, timeZone);
  if (!gym.holder) return parts('Nobody holds the gym yet. ', days);
  const holder = gym.holder;
  const who: Part = { t: subject(holder, w), ...(isMine(holder, w) ? { ink: 'c' as const } : { hex: readableInk(sectionInk(holder, w.mine, w.sides)!) }) };
  return parts(who, ` ${verb(holder, w, 'holds', 'hold')} the gym in ${monthName(gym.endsAt, timeZone)}. `, days);
}

/** A row on the Crew Map gym sheet: the section, who holds it (name in its ink), and whether it is contested. */
export function crewSectionRow(s: CrewSection, w: Who): { regionId: string; name: string; holder: string; hex: string | null; contested: boolean } {
  return {
    regionId: s.regionId,
    name: sectionName(s.name),
    holder: s.holder ? subject(s.holder, w) : 'Open',
    hex: s.holder ? sectionInk(s.holder, w.mine, w.sides) : null,
    contested: s.contested,
  };
}

/** The wall sheet's line on the Crew Map: "Counts toward the Zones 6–12 section." `raw` is the region's stored name. */
export const countsTowardLine = (raw: string): string => `Counts toward the ${sectionBase(raw)} section.`;

/** The sentence under an area's name: "Your crew holds it with 3 of 7 walls. Ana has 2, and two are open." */
export function areaSentence(a: Area, w: Who): Part[] {
  const n = total(a, a.open);
  const holder = a.holder;
  if (!holder) return parts(`Nobody holds it yet. All ${word(n)} walls are open.`);
  const held = a.counts[holder] ?? 0;
  const others = ranked(a.counts).filter(([id]) => id !== holder).slice(0, 2);
  const out: (string | Part)[] = [
    { t: subject(holder, w), ink: w.mine ? inkOf(holder, w) : undefined },
    ` ${verb(holder, w, 'holds', 'hold')} it with `,
    { t: String(held), ink: w.mine ? inkOf(holder, w) : undefined },
    ` of ${n} ${n === 1 ? 'wall' : 'walls'}.`,
  ];
  const tail: (string | Part)[] = [];
  others.forEach(([id, c], i) => {
    const who = subject(id, w);
    if (i > 0) tail.push(', ');
    tail.push({ t: i > 0 && isMine(id, w) ? who.toLowerCase() : who, ink: w.mine ? inkOf(id, w) : undefined }, ` ${verb(id, w, 'has', 'have')} `, { t: String(c), ink: w.mine ? inkOf(id, w) : undefined });
  });
  const open = `${word(a.open)} ${a.open === 1 ? 'is' : 'are'} open`;
  if (a.open > 0) tail.push(others.length ? `, and ${open}` : open[0]!.toUpperCase() + open.slice(1));
  if (tail.length) out.push(' ', ...tail, '.');
  return parts(...out);
}

/** The wall sheet's area line: "Middle island: your crew holds 2 of 5 walls. This one would make 3." */
export function areaLine(a: Area | undefined, w: Who, wallHeldByMine: boolean): string {
  if (!a) return '';
  const name = areaName(a.name);
  const n = total(a, a.open);
  if (!w.mine) {
    const top = a.holder;
    return top ? `${name}: ${nameOf(top, w)} holds ${a.counts[top] ?? 0} of ${n} walls.` : `${name}: nobody holds any of its ${n} walls.`;
  }
  const mine = a.counts[w.mine] ?? 0;
  const who = crewed(w) ? 'your crew holds' : 'you hold';
  const base = `${name}: ${who} ${mine} of ${n} walls.`;
  return wallHeldByMine ? `${base} This one is one of them.` : `${base} This one would make ${mine + 1}.`;
}

/** "Contested: Ana 5, you 3": the top two on a wall, in sends. */
export function contestedLine(
  l: LayerStateDTO,
  viewerId: string | null,
  perSend: number,
  nameFor: (userId: string, shown: string) => string = (_id, shown) => shown,
): string {
  const top = l.standings.slice(0, 2).map((s, i) => {
    const mine = viewerId !== null && s.userId === viewerId;
    const name = mine ? (i === 0 ? 'You' : 'you') : nameFor(s.userId, s.displayName).trim() || 'Someone';
    return `${name} ${Math.round(s.live / perSend)}`;
  });
  return `Contested: ${top.join(', ')}`;
}

/** The day of the month in the gym's zone. */
export const dayOfMonth = (ms: number, timeZone?: string): number =>
  Number(new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: zoneOr(timeZone) }).format(ms));

/** Nothing is held in this tier: no area and not the gym. */
export const everythingOpen = (t: Territory): boolean => t.gym.holder === null && t.areas.every((a) => a.holder === null);

/** A tier's grades as words: "V3 or V4" for two, "V0 to V2" for more, "V8 or harder" for an open end. */
export function bandPhrase(b: { min: number; max: number | null }): string {
  if (b.max === null) return `V${b.min} or harder`;
  if (b.max === b.min) return `V${b.min}`;
  return b.max === b.min + 1 ? `V${b.min} or V${b.max}` : `V${b.min} to V${b.max}`;
}

const WEEK_MS = 7 * DAY_MS;
type SetWall = { id: string; name: string; setId: string | null; setStartedAt: number | null };

/** Up to three walls with the most climbs set in the last 7 days (`climbs` are the ones the caller already filtered to the tier). */
export function newThisWeek<W extends SetWall>(walls: W[], climbs: { wallId: string; setId: string }[], now: number): { wall: W; n: number }[] {
  const out: { wall: W; n: number }[] = [];
  for (const wall of walls) {
    if (wall.setStartedAt === null || wall.setStartedAt > now || now - wall.setStartedAt >= WEEK_MS) continue;
    const n = climbs.filter((c) => c.wallId === wall.id && c.setId === wall.setId).length;
    if (n > 0) out.push({ wall, n });
  }
  return out.sort((a, b) => b.n - a.n || (a.wall.name < b.wall.name ? -1 : 1)).slice(0, 3);
}

/** A time of day in the viewer's own zone and locale, with a lowercase am/pm: "8:14 pm". */
export const clockTime = (ms: number): string =>
  new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(ms).replace(/[  ]/g, ' ').toLowerCase();
