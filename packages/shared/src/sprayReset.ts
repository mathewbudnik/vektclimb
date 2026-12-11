// S6: a reset that keeps old problems. The constants, the five heatmap bins and the shapes of the three staff and history reads.
// Pure rules: the worker validates with these and the phone builds its warnings and legend from them. Game-free: no XP, territory or league.
import { z } from 'zod';
import { SPRAY_HOLDS_MAX } from './sprayHolds';

export const SPRAY_PHOTO_HISTORY_MAX = 50;
export const SPRAY_HOLD_CHECK_SHOWN = 50;
export const SPRAY_HOLD_CHECK_MAX_BYTES = 32 * 1024;
/** The lower edge of each heatmap bin: 0, 1 to 2, 3 to 5, 6 to 10, 11 or more problems. */
export const SPRAY_HEAT_BINS = [0, 1, 3, 6, 11] as const;
/** Two photos count as taken from the same spot when their width-to-height ratios differ by less than this fraction. */
export const SPRAY_COPY_ASPECT_TOLERANCE = 0.02;

export type HeatBin = 0 | 1 | 2 | 3 | 4;
/** The bin for a hold used by `n` published problems. Shared by the overlay and the legend. */
export function heatBin(n: number): HeatBin {
  let bin: HeatBin = 0;
  SPRAY_HEAT_BINS.forEach((edge, i) => {
    if (n >= edge) bin = i as HeatBin;
  });
  return bin;
}

const count = z.number().int().min(0);

export const SprayPhotoHistorySchema = z.strictObject({
  photos: z
    .array(
      z.strictObject({
        id: z.string(),
        version: z.number().int(),
        width: z.number().int(),
        height: z.number().int(),
        publishedAt: z.number().int(),
        /** When the next photo went live; null for the current one. */
        replacedAt: z.number().int().nullable(),
        current: z.boolean(),
        problemCount: count,
      }),
    )
    .max(SPRAY_PHOTO_HISTORY_MAX),
});
export type SprayPhotoHistory = z.infer<typeof SprayPhotoHistorySchema>;

/** Per used hold: id, then how many published problems use it as a start, hand, foot and finish. Unused holds are left out. */
export const SprayHoldUseSchema = z.strictObject({
  photoId: z.string(),
  problems: count,
  holds: z.array(z.tuple([z.string(), count, count, count, count])),
});
export type SprayHoldUse = z.infer<typeof SprayHoldUseSchema>;

export const SprayHoldCheckBodySchema = z.strictObject({
  holds: z
    .array(z.uuid().transform((s) => s.toLowerCase()))
    .min(1)
    .max(SPRAY_HOLDS_MAX)
    .refine((l) => new Set(l).size === l.length),
});
export type SprayHoldCheckBody = z.infer<typeof SprayHoldCheckBodySchema>;

export const SprayHoldCheckSchema = z.strictObject({
  /** Published problems this staff member can see that use any of the holds. */
  total: count,
  /** Drafts that use them. */
  drafts: count,
  /** Published problems that use them but are hidden from this staff member (a block). */
  others: count,
  problems: z
    .array(z.strictObject({ id: z.string(), name: z.string(), grade: z.number().int().nullable(), sends: count, holds: count }))
    .max(SPRAY_HOLD_CHECK_SHOWN),
});
export type SprayHoldCheck = z.infer<typeof SprayHoldCheckSchema>;
