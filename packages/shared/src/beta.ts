import { z } from 'zod';

// Beta videos: a short clip a climber attaches to a climb they sent or tried.

export const BETA_MAX_BYTES = 100_000_000;
export const BETA_MAX_POSTER_BYTES = 300_000;
export const BETA_MAX_MS = 60_000;
/** All of one player's clips together. */
export const BETA_MAX_TOTAL_BYTES = 2_000_000_000;

export const BETA_CLIP_TYPES = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' } as const;

export const BETA_KINDS = ['send', 'try'] as const;
export type BetaKind = (typeof BETA_KINDS)[number];

/** The allowed clip type for a Content-Type header value, or null. Case and `;` parameters are ignored. */
export const betaTypeOf = (contentType: string): keyof typeof BETA_CLIP_TYPES | null => {
  const base = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  return Object.hasOwn(BETA_CLIP_TYPES, base) ? (base as keyof typeof BETA_CLIP_TYPES) : null;
};

export const BetaClipSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  own: z.boolean(),
  kind: z.enum(BETA_KINDS),
  durationMs: z.number(),
  createdAt: z.number(),
  videoUrl: z.string(),
  posterUrl: z.string().nullable(),
});
export type BetaClip = z.infer<typeof BetaClipSchema>;

export const BetaListSchema = z.object({ enabled: z.boolean(), clips: z.array(BetaClipSchema) });
export type BetaList = z.infer<typeof BetaListSchema>;

export const BetaCountsSchema = z.object({ enabled: z.boolean(), counts: z.record(z.string(), z.number()) });
export type BetaCounts = z.infer<typeof BetaCountsSchema>;

/** GET /api/beta/status: public, so signed-out climbers see no beta UI while it's off. */
export const BetaStatusSchema = z.object({ enabled: z.boolean() });
export type BetaStatus = z.infer<typeof BetaStatusSchema>;

export const BetaUploadedSchema = z.object({ id: z.string() });
export type BetaUploaded = z.infer<typeof BetaUploadedSchema>;
