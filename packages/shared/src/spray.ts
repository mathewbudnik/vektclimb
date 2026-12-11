// S1: spray walls. A gym has up to two, each with a fixed angle, a name and a photo. Game-free: no XP, territory or league.
import { z } from 'zod';

export const SPRAY_WALLS_PER_GYM = 2;
export const SPRAY_WALL_NAME_MAX = 40;
export const SPRAY_ANGLE_MIN = 0;
export const SPRAY_ANGLE_MAX = 70;
export const SPRAY_PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' } as const;
export const SPRAY_PHOTO_MAX_BYTES = 4_194_304;
export const SPRAY_PHOTO_TARGET_BYTES = 1_500_000;
export const SPRAY_PHOTO_MAX_SIDE = 2048;
export const SPRAY_PHOTO_SERVER_MAX_SIDE = 4096;
export const SPRAY_PHOTO_MIN_SIDE = 320;

export const SprayWallStatusSchema = z.enum(['draft', 'published', 'retired']);

/** No control or format characters (zero-width, bidi), and at least one character that is not whitespace. */
const visible = (s: string) => !/[\p{Cc}\p{Cf}]/u.test(s) && /[^\s]/u.test(s);
export const SprayWallNameSchema = z.string().trim().min(1).max(SPRAY_WALL_NAME_MAX).refine(visible);
/** Whole degrees from vertical (0) to 70 overhanging. */
export const SprayAngleSchema = z.number().int().min(SPRAY_ANGLE_MIN).max(SPRAY_ANGLE_MAX);

export const SprayWallCreateSchema = z.object({ name: SprayWallNameSchema, angleDeg: SprayAngleSchema, symmetric: z.boolean().default(false) });
export const SprayWallPatchSchema = z
  .object({ name: SprayWallNameSchema.optional(), angleDeg: SprayAngleSchema.optional(), symmetric: z.boolean().optional() })
  .refine((p) => p.name !== undefined || p.angleDeg !== undefined || p.symmetric !== undefined);
export const SprayPublishSchema = z.object({ photoId: z.string().uuid() });

export const SprayPhotoSchema = z.object({ id: z.string(), width: z.number().int(), height: z.number().int(), version: z.number().int().nullable() });
export const SprayWallSchema = z.object({
  id: z.string(),
  name: z.string(),
  angleDeg: z.number().int(),
  symmetric: z.boolean(),
  status: SprayWallStatusSchema,
  /** The current published photo. */
  photo: SprayPhotoSchema.nullable(),
});
/** A wall as the gym's list shows it: the problems this viewer can browse on its current photo. */
export const SprayWallListItemSchema = SprayWallSchema.extend({ problemCount: z.number().int().min(0) });
export const SprayWallListSchema = z.object({
  canEdit: z.boolean(),
  canAdd: z.boolean(),
  walls: z.array(SprayWallListItemSchema).max(SPRAY_WALLS_PER_GYM),
});
export const SprayWallPageSchema = z.object({
  gym: z.object({ slug: z.string(), name: z.string() }),
  wall: SprayWallSchema,
  canEdit: z.boolean(),
  /** The photo staff are checking before they publish; always null for anyone else. */
  draftPhoto: SprayPhotoSchema.nullable(),
  /** Published at least once, so the angle can no longer change. */
  angleLocked: z.boolean(),
  /** S6: old published photos this viewer can open (staff: all of them; others: those holding a problem they can see). */
  pastCount: z.number().int().min(0),
  /** S6: what publishing the draft photo would move to Past versions. Staff with a draft over a current photo only; otherwise null. */
  reset: z.strictObject({ problems: z.number().int().min(0), sends: z.number().int().min(0), drafts: z.number().int().min(0) }).nullable(),
});

export type SprayWall = z.infer<typeof SprayWallSchema>;
export type SprayWallListItem = z.infer<typeof SprayWallListItemSchema>;
export type SprayWallList = z.infer<typeof SprayWallListSchema>;
export type SprayWallPage = z.infer<typeof SprayWallPageSchema>;
export type SprayPhoto = z.infer<typeof SprayPhotoSchema>;

/** The photo type a Content-Type names (case and parameters ignored), or null when it is not one of the three. */
export const sprayPhotoTypeOf = (contentType: string): keyof typeof SPRAY_PHOTO_TYPES | null => {
  const base = (contentType.split(';')[0] ?? '').trim().toLowerCase();
  return Object.hasOwn(SPRAY_PHOTO_TYPES, base) ? (base as keyof typeof SPRAY_PHOTO_TYPES) : null;
};
