import { z } from 'zod';
import { STYLE_IDS, type StyleId } from './styles';

// Climber DNA: skill levels, links between skills and a style name, from sends and tags.
// Spec: docs/superpowers/specs/2026-12-03-climber-dna-design.md sections 1 to 4.

export type Strand = 'terrain' | 'holds' | 'movement';

const STRANDS: readonly Strand[] = ['terrain', 'holds', 'movement'];

export const DNA_SKILLS: Record<Strand, readonly StyleId[]> = {
  terrain: ['terrain-slab', 'terrain-vert', 'terrain-dihedral', 'terrain-arete', 'terrain-overhang', 'terrain-roof'],
  holds: ['holds-jug', 'holds-sidepull', 'holds-crimp', 'holds-pinch', 'holds-sloper', 'holds-pocket'],
  movement: ['movement-mantle', 'movement-drop-knee', 'movement-heel-hook', 'movement-toe-hook', 'movement-compression', 'movement-dyno'],
};

const ALL_SKILLS: readonly StyleId[] = STRANDS.flatMap((strand) => DNA_SKILLS[strand]);

/** Old helix ids that fold into a DNA skill when read. Stored tags are never rewritten. */
const OLD_IDS: Partial<Record<StyleId, StyleId>> = {
  'terrain-cave': 'terrain-roof',
  'terrain-prow': 'terrain-arete',
  'terrain-lip': 'terrain-overhang',
  'holds-gaston': 'holds-sidepull',
  'holds-volume': 'holds-sloper',
  'movement-deadpoint': 'movement-dyno',
  'movement-coordination': 'movement-dyno',
};

/** The DNA skill a stored tag counts for, or null for dropped and unknown ids. */
export const skillOf = (id: string): StyleId | null => {
  const mapped = OLD_IDS[id as StyleId] ?? id;
  return ALL_SKILLS.includes(mapped as StyleId) ? (mapped as StyleId) : null;
};

const strandOf = (skill: StyleId): Strand => STRANDS.find((strand) => DNA_SKILLS[strand].includes(skill))!;

/** One per climb; `sentAt` is the latest send. */
export type DnaClimb = {
  climbId: string;
  grade: number | null;
  sentAt: number;
  tags: { setter: string[]; own: string[]; crowd: string[]; wall: string | null };
};

const StyleIdSchema = z.enum(STYLE_IDS);

const DnaSkillSchema = z.object({
  id: StyleIdSchema,
  strand: z.enum(['terrain', 'holds', 'movement']),
  level: z.number().int().nullable(),
  tip: z.number().int().nullable(),
  sends: z.number().int(),
  next: z.object({ count: z.number().int(), of: z.literal(3), grade: z.number().int() }).nullable(),
});

const DnaLinkSchema = z.object({ a: StyleIdSchema, b: StyleIdSchema, grade: z.number().int() });

export const DnaSchema = z.object({
  state: z.enum(['no_cap', 'forming', 'named']),
  cap: z.number().int().nullable(),
  taggedSends: z.number().int(),
  style: z.string().nullable(),
  top: z.array(StyleIdSchema),
  skills: z.array(DnaSkillSchema),
  links: z.array(DnaLinkSchema),
  halves: z.array(StyleIdSchema),
});

export type DnaSkill = z.infer<typeof DnaSkillSchema>;
export type DnaLink = z.infer<typeof DnaLinkSchema>;
export type Dna = z.infer<typeof DnaSchema>;

const NAMED_AT = 10;
const LEVEL_SENDS = 3;
const CLEAR_SENDS = 3;

/** The climber's identity: one name per skill, given by their single strongest skill (owner, 2026-12-05). */
const IDENTITIES: Record<string, string> = {
  'terrain-slab': 'Stillwater',
  'terrain-vert': 'Plumb Line',
  'terrain-dihedral': 'Bookbinder',
  'terrain-arete': 'Ridgeback',
  'terrain-overhang': 'Undertow',
  'terrain-roof': 'Low Sky',
  'holds-jug': 'Deep Breath',
  'holds-sidepull': 'Crosswind',
  'holds-crimp': 'Fine Print',
  'holds-pinch': 'The Vise',
  'holds-sloper': 'Sandpaper',
  'holds-pocket': 'Keyhole',
  'movement-heel-hook': 'Spur',
  'movement-toe-hook': 'Tripwire',
  'movement-drop-knee': 'Hinge',
  'movement-compression': 'Pressure System',
  'movement-mantle': 'Shelf',
  'movement-dyno': 'Liftoff',
};
/** No skill stands out. */
const COMPASS = 'Compass';

/** The counted skill per strand for one climb: the first source that has one (setter, own, crowd, then wall for terrain). */
const countedSkills = (tags: DnaClimb['tags']): StyleId[] =>
  STRANDS.flatMap((strand) => {
    const sources = [tags.setter, tags.own, tags.crowd, ...(strand === 'terrain' && tags.wall ? [[tags.wall]] : [])];
    for (const source of sources) {
      const hit = source.map(skillOf).find((skill) => skill !== null && strandOf(skill) === strand);
      if (hit) return [hit];
    }
    return [];
  });

type Tally = { skill: DnaSkill; latest: number };

const NONE = -1; // below every grade (V0 = 0)

const desc = (x: number, y: number): number => (x === y ? 0 : x > y ? -1 : 1);

/** Highest level, then hardest tip, then more sends, then most recent send. Negative when `a` is better. */
const byBest = (a: Tally, b: Tally): number =>
  desc(a.skill.level ?? NONE, b.skill.level ?? NONE) ||
  desc(a.skill.tip ?? NONE, b.skill.tip ?? NONE) ||
  desc(a.skill.sends, b.skill.sends) ||
  desc(a.latest, b.latest);

/** A strand's best skill, when it leads the next by a grade, or by 3 sends at the same grade. */
const clearLead = (ranked: Tally[]): { best: Tally; byGrade: boolean } | null => {
  const [best, second] = ranked;
  if (!best || !second || best.skill.sends === 0) return null;
  const gap = (best.skill.level ?? NONE) - (second.skill.level ?? NONE);
  if (gap >= 1) return { best, byGrade: true };
  if (gap === 0 && best.skill.sends - second.skill.sends >= CLEAR_SENDS) return { best, byGrade: false };
  return null;
};

/** The strongest skill's identity, when it leads every other skill by a grade or by 3 sends; otherwise Compass. */
const styleName = (tallies: Tally[]): string => {
  const lead = clearLead([...tallies].sort(byBest));
  return (lead && IDENTITIES[lead.best.skill.id]) ?? COMPASS;
};

const tallySkill = (id: StyleId, grades: number[], latest: number, cap: number): Tally => {
  const sorted = [...grades].sort((x, y) => y - x);
  const level = sorted.length >= LEVEL_SENDS ? sorted[LEVEL_SENDS - 1]! : null;
  const tip = sorted[0] ?? null;
  let next: DnaSkill['next'] = null;
  if (sorted.length > 0 && level === null) {
    next = { count: sorted.length, of: 3, grade: sorted[sorted.length - 1]! };
  } else if (level !== null && level < cap) {
    next = { count: sorted.filter((g) => g >= level + 1).length, of: 3, grade: level + 1 };
  }
  return { skill: { id, strand: strandOf(id), level, tip, sends: sorted.length, next }, latest };
};

/** The climber's DNA from one entry per graded or ungraded climb, capped at the badge grade. */
export const computeDna = (climbs: DnaClimb[], cap: number | null): Dna => {
  const counted = climbs
    .filter((c): c is DnaClimb & { grade: number } => c.grade !== null)
    .map((c) => ({ climb: c, skills: countedSkills(c.tags) }));
  const taggedSends = counted.filter((c) => c.skills.length > 0).length;

  if (cap === null) {
    return { state: 'no_cap', cap: null, taggedSends, style: null, top: [], skills: [], links: [], halves: [] };
  }

  const gradesOf = new Map<StyleId, number[]>(ALL_SKILLS.map((id) => [id, []]));
  const latestOf = new Map<StyleId, number>();
  const linkGrades = new Map<string, DnaLink>();
  for (const { climb, skills } of counted) {
    const grade = Math.min(climb.grade, cap);
    for (const skill of skills) {
      gradesOf.get(skill)!.push(grade);
      latestOf.set(skill, Math.max(latestOf.get(skill) ?? -Infinity, climb.sentAt));
    }
    // skills come in strand order, one per strand, so every pair spans two strands with `a` first.
    for (let i = 0; i < skills.length; i++) {
      for (let j = i + 1; j < skills.length; j++) {
        const key = `${skills[i]}|${skills[j]}`;
        const previous = linkGrades.get(key);
        if (!previous || grade > previous.grade) linkGrades.set(key, { a: skills[i]!, b: skills[j]!, grade });
      }
    }
  }

  const tallies = ALL_SKILLS.map((id) => tallySkill(id, gradesOf.get(id)!, latestOf.get(id) ?? -Infinity, cap));
  const skillOrder = (id: StyleId) => ALL_SKILLS.indexOf(id);
  const links = [...linkGrades.values()].sort(
    (x, y) => y.grade - x.grade || skillOrder(x.a) - skillOrder(y.a) || skillOrder(x.b) - skillOrder(y.b),
  );
  const top = tallies
    .filter((t) => t.skill.sends > 0)
    .sort(byBest)
    .slice(0, 3)
    .map((t) => t.skill.id);
  const linked = new Set(links.flatMap((link) => [link.a, link.b]));
  const halves = top.filter((id) => !linked.has(id));
  const named = taggedSends >= NAMED_AT;

  return {
    state: named ? 'named' : 'forming',
    cap,
    taggedSends,
    style: named ? styleName(tallies) : null,
    top,
    skills: tallies.map((t) => t.skill),
    links,
    halves,
  };
};
