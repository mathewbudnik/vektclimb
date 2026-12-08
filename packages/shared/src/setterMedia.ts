// Setter photos and video (round 3, track M): the limits both sides check, and the shapes /api/setter/.../media answers with.
import { z } from 'zod';
import { BETA_CLIP_TYPES, BETA_MAX_BYTES, BETA_MAX_MS } from './beta';

export const SETTER_MEDIA_KINDS = ['climb_photo', 'climb_video', 'set_photo'] as const;
export type SetterMediaKind = (typeof SETTER_MEDIA_KINDS)[number];

export const SETTER_PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' } as const;
export const SETTER_VIDEO_TYPES = BETA_CLIP_TYPES;

export const SETTER_PHOTO_MAX_BYTES = 12_000_000;
export const SETTER_VIDEO_MAX_BYTES = BETA_MAX_BYTES;
export const SETTER_VIDEO_MAX_S = BETA_MAX_MS / 1000;
/** The longest side a photo is downscaled to in the browser before upload. */
export const SETTER_PHOTO_MAX_SIDE = 2000;
export const SETTER_CLIMB_MAX_PHOTOS = 6;
export const SETTER_SET_MAX_PHOTOS = 10;

const baseType = (contentType: string) => contentType.split(';')[0]?.trim().toLowerCase() ?? '';

/** The allowed photo type for a Content-Type value, or null. */
export const setterPhotoTypeOf = (contentType: string): keyof typeof SETTER_PHOTO_TYPES | null => {
  const t = baseType(contentType);
  return Object.hasOwn(SETTER_PHOTO_TYPES, t) ? (t as keyof typeof SETTER_PHOTO_TYPES) : null;
};

/** The allowed video type for a Content-Type value, or null. */
export const setterVideoTypeOf = (contentType: string): keyof typeof SETTER_VIDEO_TYPES | null => {
  const t = baseType(contentType);
  return Object.hasOwn(SETTER_VIDEO_TYPES, t) ? (t as keyof typeof SETTER_VIDEO_TYPES) : null;
};

export const SetterMediaItemSchema = z.object({
  id: z.string(),
  kind: z.enum(SETTER_MEDIA_KINDS),
  climbId: z.string().nullable(),
  setId: z.string().nullable(),
  contentType: z.string(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  durationS: z.number().nullable(),
  createdAt: z.number(),
  url: z.string(), // signed, good for at least an hour
});
export type SetterMediaItem = z.infer<typeof SetterMediaItemSchema>;

export const SetterMediaListSchema = z.object({ items: z.array(SetterMediaItemSchema) });
export type SetterMediaList = z.infer<typeof SetterMediaListSchema>;

export const SetterMediaStatusSchema = z.object({ enabled: z.boolean() });
export type SetterMediaStatus = z.infer<typeof SetterMediaStatusSchema>;

export const SetterMediaSweepSchema = z.object({
  objectsWithoutRow: z.array(z.string()),
  rowsWithoutObject: z.array(z.string()),
  rowsWithoutParent: z.array(z.string()), // live media whose climb or set was deleted or no longer exists (clearing a day plan)
});
export type SetterMediaSweep = z.infer<typeof SetterMediaSweepSchema>;
