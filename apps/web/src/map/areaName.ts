// What an area is called on screen. An area's stored name is either a name someone set, or the
// auto-joined form of its walls ("Zone 6 / Zone 7 / Zone 8"), which is too long to print.
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** Number words one to twelve, digits after that. Only for "N more" and counts said as words. */
export const word = (n: number): string => WORDS[n] ?? String(n);

const JOINER = ' / ';
const ZONE = /^Zone (\d+)$/i;

export function areaName(raw: string): string {
  const parts = raw.split(JOINER).map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? raw.trim();
  const zones = parts.map((p) => ZONE.exec(p));
  if (zones.every((z) => z !== null)) {
    const n = zones.map((z) => Number(z![1]));
    const [lo, hi] = [Math.min(...n), Math.max(...n)];
    return lo === hi ? `Zone ${lo}` : `Zones ${lo}–${hi}`;
  }
  return `${parts[0]} and ${word(parts.length - 1)} more`;
}

/** The section's short name: a mixed group goes by its first wall ("Arch"), a zone range as it is ("Zones 6–12"). */
export const sectionBase = (raw: string): string => areaName(raw).replace(/ and \S+ more$/, '');

/** What the sheets call an area: "Zones 6–12 section", "Portside section". A single wall keeps its Plastic name. */
export const sectionName = (raw: string): string => `${sectionBase(raw)} section`;
