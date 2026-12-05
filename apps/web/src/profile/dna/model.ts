// Climber DNA drawing rules, shared by the 3D cable helix and the unravelled bars.
// Spec: docs/superpowers/specs/2026-12-03-climber-dna-design.md sections 3 to 5.
// The 3D numbers follow the approved Blender script (helix-blender/dna.py): H, R, T = 5.4, 1.15, 1.5,
// cords of radius .052 stacked .052 * 1.86 apart, heights .06 + grade / 9 * .88 for a V0 to V8 axis.
import { DNA_SKILLS, type Dna, type DnaLink, type DnaSkill, type Strand, type StyleId } from '@vekt/shared';

export const STRANDS: readonly Strand[] = ['terrain', 'holds', 'movement'];

export const STRAND_TITLE: Record<Strand, string> = { terrain: 'Terrain', holds: 'Holds', movement: 'Movement' };

export const SKILL_NAME: Record<string, string> = {
  'terrain-slab': 'Slab',
  'terrain-vert': 'Vert',
  'terrain-dihedral': 'Dihedral',
  'terrain-arete': 'Arete',
  'terrain-overhang': 'Overhang',
  'terrain-roof': 'Roof',
  'holds-jug': 'Jug',
  'holds-sidepull': 'Sidepull',
  'holds-crimp': 'Crimp',
  'holds-pinch': 'Pinch',
  'holds-sloper': 'Sloper',
  'holds-pocket': 'Pocket',
  'movement-mantle': 'Mantle',
  'movement-drop-knee': 'Drop knee',
  'movement-heel-hook': 'Heel hook',
  'movement-toe-hook': 'Toe hook',
  'movement-compression': 'Compression',
  'movement-dyno': 'Dyno',
};

export const skillName = (id: StyleId): string => SKILL_NAME[id] ?? id;

/** Max links drawn, hardest first (spec section 3); the bars' list shows all. */
export const DRAWN_LINKS = 12;

/** Ink per strand and theme, from dna.py: lit cords, the pale cord above, and the dark band where a link joins. */
export const DNA_COLORS = {
  light: { lit: ['#6F00FF', '#F15060', '#E5D849'], pale: ['#B9A0F5', '#E9A9BC', '#D9D3B0'], band: '#171326' },
  dark: { lit: ['#8A35FF', '#FF6B7B', '#E5D849'], pale: ['#3A2566', '#57304A', '#4A4632'], band: '#0C0917' },
} as const;

/** The axis runs to V8, or the climber's hardest if higher (spec section 5). */
export const axisTop = (dna: Pick<Dna, 'skills' | 'cap'>): number =>
  Math.max(8, ...dna.skills.map((s) => Math.max(s.level ?? 0, s.tip ?? 0)));

/** 0..1 height along the helix for a grade, on an axis that tops out at `top`. V8 on a V8 axis is dna.py's tr(8). */
export const heightOf = (grade: number, top: number): number => 0.06 + (grade / (top + 1)) * 0.88;

/** The six skills of a strand in cord order (bottom cord first), each with its tally (or an empty one). */
export function strandCords(dna: Pick<Dna, 'skills'>, strand: Strand): DnaSkill[] {
  const byId = new Map(dna.skills.map((s) => [s.id, s]));
  return DNA_SKILLS[strand].map(
    (id) => byId.get(id) ?? { id, strand, level: null, tip: null, sends: 0, next: null },
  );
}

export const cordIndex = (id: StyleId, strand: Strand): number => DNA_SKILLS[strand].indexOf(id);

export const strandIndex = (strand: Strand): number => STRANDS.indexOf(strand);

export const strandOfSkill = (id: StyleId): Strand => STRANDS.find((s) => DNA_SKILLS[s].includes(id))!;

export const drawnLinks = (links: readonly DnaLink[]): DnaLink[] => links.slice(0, DRAWN_LINKS);

/** "Crimp V4" or "Crimp" for a skill with sends but no level yet. */
export const skillWithGrade = (s: DnaSkill): string => (s.level == null ? skillName(s.id) : `${skillName(s.id)} V${s.level}`);

/** The line under a tapped bar: best send and the next step in plain words (spec section 2). */
export function skillDetail(s: DnaSkill): string {
  if (s.sends === 0) return 'No tagged sends yet.';
  const parts: string[] = [];
  if (s.tip != null) parts.push(`Best send V${s.tip}.`);
  if (s.next) {
    const of = s.next.of;
    parts.push(
      s.level == null
        ? `${s.next.count} of ${of} sends to V${s.next.grade}.`
        : `${s.next.count} of ${of} V${s.next.grade} sends to reach ${skillName(s.id)} V${s.next.grade}.`,
    );
  }
  parts.push(`${s.sends} ${s.sends === 1 ? 'climb' : 'climbs'}.`);
  return parts.join(' ');
}

/** The heading over the DNA: the style name, or how far it is from being named. */
export function dnaHeading(dna: Dna): { title: string; note: string | null } {
  if (dna.state === 'no_cap') return { title: 'No DNA yet', note: 'Check in and send one climb to start your DNA.' };
  if (dna.state === 'forming') return { title: 'Still forming', note: `${dna.taggedSends} of 10 tagged sends` };
  return { title: dna.style ?? 'All-rounder', note: null };
}

/** The strongest link in words: "Overhang + Heel hook, V5". */
export const linkWords = (l: DnaLink): string => `${skillName(l.a)} + ${skillName(l.b)}, V${l.grade}`;
