// What the Crew Map says, as plain data: section floor ink, badge words, the header line and the legend.
// Pure, so the copy and the inks are tested without a screen.
import { INDIGO, defaultInk, inkHex, type CrewMapDTO, type LayerStateDTO, type TerritoryState } from '@vekt/shared';
import { initials, markerName } from './areaMarker';
import type { TierName } from './model';
import { sectionShare } from './sectionStats';

type Sides = TerritoryState['sides'];
type Section = CrewMapDTO['sections'][number];

/** The ink a side prints in on the Crew Map: indigo for the viewer's side, else its picked ink (or the default from its id). Null when nobody holds it. */
export function sectionInk(side: string | null, viewerSide: string | null, sides: Sides): string | null {
  if (side === null) return null;
  if (side === viewerSide) return INDIGO;
  return inkHex(sides[side]?.ink ?? defaultInk(side));
}

export type SectionBadge = {
  /** Null for an open section: the badge is a dashed circle. */
  initials: string | null;
  name: string;
  /** The holding crew's name: the line "<holder> holds". Null for an open section. */
  holder: string | null;
  /** The challenging crew's name when contested. */
  challenger: string | null;
  /** `holds` reads "<name> holds"; the other two read as they are. */
  line: 'holds' | 'Contested' | 'Open';
  ink: string | null;
  challengerInk: string | null;
  /** The holder's share of the fight: 1 unless contested. The contested badge is a pie split at it. */
  share: number;
};

export function sectionBadge(s: Section, viewerSide: string | null, sides: Sides): SectionBadge {
  const name = markerName(s.name);
  const ink = sectionInk(s.holder, viewerSide, sides);
  const challengerInk = s.contested ? sectionInk(s.challenger, viewerSide, sides) : null;
  const holder = s.holder === null ? null : (sides[s.holder]?.name ?? 'A crew');
  const challenger = s.contested && s.challenger ? (sides[s.challenger]?.name ?? 'A crew') : null;
  if (s.holder === null) return { initials: null, name, holder, challenger, line: 'Open', ink: null, challengerInk, share: 1 };
  return { initials: initials(holder!), name, holder, challenger, line: s.contested ? 'Contested' : 'holds', ink, challengerInk, share: s.contested ? sectionShare(s) : 1 };
}

/** The one line under a badge's name: "Low Tide holds", "Low Tide holds, contested" or "Open".
 * A contested section still has a holder, and the legend counts it, so its line names them. */
export const badgeLine = (b: SectionBadge): string =>
  b.line === 'holds' ? `${b.holder} holds` : b.line === 'Contested' ? `${b.holder} holds, contested` : b.line;

/** What a screen reader says for a badge: "Arch section, contested, Low Tide and Granite". */
export const badgeAriaLabel = (b: SectionBadge): string =>
  b.line === 'Contested' ? `${b.name} section, contested, ${[b.holder, b.challenger].filter(Boolean).join(' and ')}` : b.line === 'holds' ? `${b.name} section, ${b.holder} holds` : `${b.name} section, open`;

const heldBy = (map: CrewMapDTO, side: string) => map.sections.filter((s) => s.holder === side).length;

/** "Low Tide holds 3 of 6 sections": your side when it holds any, else the gym's leader. */
export function crewHeader(map: CrewMapDTO, viewerSide: string | null, sides: Sides): string {
  const leader = viewerSide && heldBy(map, viewerSide) > 0 ? viewerSide : (map.gym.holder ?? map.sections.find((s) => s.holder)?.holder ?? null);
  if (leader === null) return viewerSide ? 'Nobody holds a section yet' : 'No crew holds a section yet';
  return `${sides[leader]?.name ?? 'A crew'} holds ${heldBy(map, leader)} of ${map.sections.length} sections`;
}

export type LegendRow = { side: string; name: string; ink: string; held: number };

/** The crews on the map: every holder and challenger, and your own crew. Yours first, then most sections held. */
export function crewLegend(map: CrewMapDTO, sides: Sides, viewerSide: string | null = null): LegendRow[] {
  const on = new Set<string>();
  for (const s of map.sections) {
    if (s.holder) on.add(s.holder);
    if (s.contested && s.challenger) on.add(s.challenger);
  }
  if (viewerSide && sides[viewerSide]?.crew) on.add(viewerSide);
  return [...on]
    .map((side) => ({ side, name: sides[side]?.name ?? 'A crew', ink: sectionInk(side, viewerSide, sides)!, held: heldBy(map, side) }))
    .sort((a, b) => Number(b.side === viewerSide) - Number(a.side === viewerSide) || b.held - a.held || a.name.localeCompare(b.name));
}

/** "4 held · 2 contested": your walls on this band; contested walls you hold or fight for count as held and contested. */
export function individualHeader(layers: LayerStateDTO[], viewerId: string, tier: TierName): string {
  const mine = layers.filter((l) => l.tier === tier && l.holder?.userId === viewerId);
  const contested = mine.filter((l) => l.contested).length;
  return contested > 0 ? `${mine.length} held · ${contested} contested` : `${mine.length} held`;
}
