// API contracts shared by the worker (validation) and the web app (types).
import { z } from 'zod';
import { TIERS } from './tiers';

export { TIERS, type TierName } from './tiers';
export const TierSchema = z.enum(TIERS);

/** `:slug` path param. Lowercase letters, digits and dashes. */
export const GymSlugSchema = z.string().regex(/^[a-z0-9-]{1,40}$/);

const Pt = z.tuple([z.number(), z.number()]);

export const IsoWallSchema = z.object({
  footprint: z.string(),
  face: z.string(),
  cap: z.string(),
  pins: z.array(Pt),
  labelAnchor: Pt,
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
});

/** The wall as an extruded block: visible side faces back-to-front, then the cap. */
export const IsoPrismSchema = z.object({
  height: z.number(),
  /** `shade` 0 = faces the light, 1 = faces away. */
  faces: z.array(z.object({ d: z.string(), shade: z.number() })),
  cap: z.string(),
  footprint: z.string(),
  /** Painter's depth (plan x + y of the centroid): larger draws later. */
  depth: z.number(),
});

export const SetStatusSchema = z.enum(['fresh', 'turf', 'stripped']);

export const GymWallSchema = z.object({
  id: z.string(),
  name: z.string(),
  regionId: z.string().nullable(),
  polyline: z.array(Pt),
  labelAt: Pt.nullable(),
  iso: IsoWallSchema,
  prism: IsoPrismSchema,
  setId: z.string().nullable(),
  setStatus: SetStatusSchema,
  setStartedAt: z.number().nullable(),
  freshProgress: z.number(),
  freshTarget: z.number().nullable(),
});

export const GymClimbSchema = z.object({
  id: z.string(),
  wallId: z.string(),
  setId: z.string(),
  grade: z.string(),
  /** null = ungraded ("V?"); excluded from scoring. */
  gradeNumeric: z.number().nullable(),
  holdColor: z.string(),
  holdColor2: z.string().nullable(),
  spatialIndex: z.number(),
  isFeature: z.boolean(),
  faName: z.string().nullable(),
});

export const TierBandSchema = z.object({ tier: TierSchema, min: z.number(), max: z.number().nullable() });

export const GymPayloadSchema = z.object({
  gym: z.object({
    slug: z.string(),
    name: z.string(),
    /** Only what the client needs; the rest of the gym config stays server-side. Unknown keys are stripped. */
    config: z.object({ tierBands: z.array(TierBandSchema) }),
  }),
  walls: z.array(GymWallSchema),
  climbs: z.array(GymClimbSchema),
});

/** One contest layer's live state (filled in by the territory engine, later). */
export const LayerStateSchema = z.object({
  unitId: z.string(),
  unitKind: z.enum(['wall', 'region']),
  tier: TierSchema,
  state: z.enum(['FRESH SET', 'HELD', 'CONTESTED', 'FADING']),
  heldPct: z.number(),
  holderInitials: z.string().nullable(),
});

export const GymStateSchema = z.object({ layers: z.array(LayerStateSchema), asOf: z.number() });

export type IsoPrism = z.infer<typeof IsoPrismSchema>;
export type GymWall = z.infer<typeof GymWallSchema>;
export type GymClimb = z.infer<typeof GymClimbSchema>;
export type GymPayload = z.infer<typeof GymPayloadSchema>;
export type LayerStateDTO = z.infer<typeof LayerStateSchema>;
export type GymState = z.infer<typeof GymStateSchema>;

/**
 * GET /api/me: the signed-in user. `profileComplete` false means onboarding hasn't saved a
 * display name and birth year (13+) yet; `displayName` is then '' or the preview name.
 */
export const MeSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  birthYear: z.number().int().nullable(),
  profileComplete: z.boolean(),
  tier: z.object({ tier: TierSchema, provisional: z.boolean() }),
  kaya: z.object({ linked: z.boolean(), username: z.string().optional() }),
  crewId: z.string().nullable(),
});

/** GET /api/auth/providers: which sign-in methods this deployment offers. */
export const ProvidersSchema = z.object({ google: z.boolean(), magicLink: z.boolean(), preview: z.boolean() });

export type Me = z.infer<typeof MeSchema>;
export type Providers = z.infer<typeof ProvidersSchema>;
