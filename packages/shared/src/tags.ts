import { z } from 'zod';
import { DNA_SKILLS } from './dna';
import type { StyleId } from './styles';

// Tag step: after a send a climber tags the climb with one terrain, one hold and one movement skill (the DNA's 18).

const strandSkill = (strand: keyof typeof DNA_SKILLS) => z.enum(DNA_SKILLS[strand] as [StyleId, ...StyleId[]]).nullable();

/** A private note on a send. Empty clears it. */
export const NOTE_MAX = 500;
export const NoteBodySchema = z.object({ note: z.string().trim().max(NOTE_MAX) });
export type NoteBody = z.infer<typeof NoteBodySchema>;

/** PATCH /api/me/ascents/:id: move a send to another gym day, change its note, or both. An empty note clears it. */
export const EditAscentSchema = z
  .object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), note: z.string().trim().max(NOTE_MAX).optional() })
  .refine((b) => b.day !== undefined || b.note !== undefined);
export type EditAscent = z.infer<typeof EditAscentSchema>;

export const TagBodySchema = z.object({
  terrain: strandSkill('terrain'),
  hold: strandSkill('holds'),
  movement: strandSkill('movement'),
});
export type ClimbTag = z.infer<typeof TagBodySchema>;

const SkillsByStrand = z.object({
  terrain: z.array(z.string()),
  hold: z.array(z.string()),
  movement: z.array(z.string()),
});
export type SkillsByStrand = { terrain: StyleId[]; hold: StyleId[]; movement: StyleId[] };

/** GET /api/me/tags?climbs=id,id (at most 20): own row, what others picked, and the player's usual picks. */
export const MyTagsSchema = z.object({
  climbs: z.record(z.string(), z.object({ own: TagBodySchema.nullable(), common: SkillsByStrand })),
  usual: SkillsByStrand,
});
export type MyTags = {
  climbs: Record<string, { own: ClimbTag | null; common: SkillsByStrand }>;
  usual: SkillsByStrand;
};
export const MAX_TAG_CLIMBS = 20;
