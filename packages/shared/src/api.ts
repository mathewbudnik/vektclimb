// API contracts shared by the worker (validation) and the web app (types).
import { z } from 'zod';
import { isGymSlug, type GymSlug } from './gyms';
import { InkIdSchema } from './inks';
import { LOG_MAX_SENDS } from './limits';
import { IMPORT_COLUMNS, IMPORT_ERRORS_SHOWN } from './logbookImport';
import { SCOUT_CAP } from './scout';
import { STYLE_IDS } from './styles';
import { TIERS } from './tiers';

export { TIERS, type TierName } from './tiers';
export { LOG_MAX_SENDS } from './limits';
export const TierSchema = z.enum(TIERS);

/** `:slug` path param. Lowercase letters, digits and dashes. */
export const GymSlugSchema = z.string().regex(/^[a-z0-9-]{1,40}$/);

const Pt = z.tuple([z.number(), z.number()]);

/** A wall's geometry piece: a solid block (polygon) or a rib (open line). Same shape as `Part` in @vekt/geometry. */
export const PartSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('block'), poly: z.array(Pt) }),
  z.object({ kind: z.literal('rib'), line: z.array(Pt) }),
]);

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
  /** The wall's floor area from the gym map, plan coordinates; null until one is mapped. */
  zone: z.array(Pt).nullable().default(null),
  /** Generic geometry (blocks and ribs) for walls that are not a simple outline; null = derive from the polyline. */
  parts: z.array(PartSchema).nullable().default(null),
  setId: z.string().nullable(),
  setStatus: SetStatusSchema,
  setStartedAt: z.number().nullable(),
  freshProgress: z.number(),
  freshTarget: z.number().nullable(),
  /** A new set is planned here for today, the gym's own day; the climbs stay up until it is published. Left out otherwise. */
  beingSet: z.boolean().optional(),
});

/** A climb's scouting state for the viewer (spec: Scout & Lock). Signed out: youScouted and canScout are false. */
export const ClimbScoutSchema = z.object({
  scouts: z.number().int(),
  cap: z.literal(SCOUT_CAP),
  lockedAt: z.number().nullable(),
  consensusGrade: z.number().int().nullable(),
  consensusStyles: z.array(z.string()),
  youScouted: z.boolean(),
  canScout: z.boolean(),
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
  /** When the climb was set (ms): its own set date, else its set's start. Defaults so older fixtures still parse. */
  setAt: z.number().nullable().default(null),
  /** The setter's tags, then the crowd's styles not already listed. */
  tags: z.array(z.string()).default([]),
  /** Always sent by the API; optional so older fixtures still parse. */
  scout: ClimbScoutSchema.optional(),
});

export const HandicapSchema = z.object({ base: z.number(), perGrade: z.number(), perLevel: z.number(), onTry: z.array(z.number()), step: z.number().positive(), floor: z.number(), best: z.number().int() });
export const TierBandSchema = z.object({ tier: TierSchema, min: z.number(), max: z.number().nullable() });

/** A weekly bounty as a phone sees it. `rewardXp` is null while sealed and not yet claimed by the viewer. */
export const BountySchema = z.object({
  id: z.string(),
  tier: TierSchema,
  kind: z.enum(['hold', 'climb']),
  wallId: z.string(),
  climbId: z.string().nullable(),
  sealed: z.boolean(),
  rewardXp: z.number().nullable(),
  shareXp: z.number(),
  fullTaken: z.boolean(),
  youClaimed: z.enum(['full', 'share']).nullable(),
});

/** Per-gym traced pad floors, keyed by region id. `exterior` absent means the whole outline is stroked. */
export const PadsSchema = z.record(
  z.string(),
  z.object({ outline: z.array(Pt).min(3), lips: z.array(z.array(Pt)).default([]), exterior: z.array(z.array(Pt)).optional() }),
);
export type Pads = z.infer<typeof PadsSchema>;

export const GymPayloadSchema = z.object({
  gym: z.object({
    slug: z.string(),
    name: z.string(),
    /** False when this gym runs with the territory game off (worker var GAME_OFF_GYMS). */
    game: z.boolean().default(true),
    /** Only what the client needs; the rest of the gym config stays server-side. Unknown keys are stripped. */
    config: z.object({ tierBands: z.array(TierBandSchema), atTierPoints: z.number().default(100), /** Set: this gym scores by the handicap (the engine's `Handicap`). */ handicap: HandicapSchema.optional() }),
    /** Traced floor outlines (pad edges, building edges, stairs), plan coordinates. */
    floorLines: z.array(z.array(Pt)).default([]),
    /** Traced pad floors per region; a gym or region without one keeps the merged per-wall floor. */
    pads: PadsSchema.optional(),
  }),
  walls: z.array(GymWallSchema),
  climbs: z.array(GymClimbSchema),
  /** Optional so payloads from before bounties still parse. */
  bounties: z.array(BountySchema).optional(),
});

/** One contest layer's live state (spec §5). Display names only: never email or birth year. */
/** Climbers a layer lists at most: a climber missing from a full list has points nobody can see, from a shorter one none. More with the handicap, where the map needs my own best three. */
export const standingsShown = (handicap: boolean) => (handicap ? 50 : 5);

export const LayerStateSchema = z.object({
  /** `<unitId>` */
  key: z.string(),
  unit: z.string(),
  unitKind: z.enum(['wall', 'region']),
  /** Older servers sent it; ignore. */
  tier: TierSchema.optional(),
  /** `ink`: missing = an older server sent none; null = the climber is hidden. `character`: a game character, always labelled as one. */
  holder: z.object({ userId: z.string(), displayName: z.string(), ink: InkIdSchema.nullable().optional(), character: z.boolean().optional() }).nullable(),
  heldPct: z.number(),
  contested: z.boolean(),
  fading: z.boolean(),
  /** The top by live points, `standingsShown` of them at most. */
  standings: z.array(
    z.object({ userId: z.string(), displayName: z.string(), live: z.number(), /** With the handicap: the points of the sends that count, most first. */ best: z.array(z.number()).optional(), ink: InkIdSchema.nullable().optional(), character: z.boolean().optional() }),
  ),
});

/**
 * The area and gym summary for one tier (computed by the engine's `territorySummary`). Holders and counts are
 * keyed by side: a crew id, or the player's own id when they have no crew.
 */
export const TerritorySchema = z.object({
  /** Older servers sent it; ignore. */
  tier: TierSchema.optional(),
  areas: z.array(
    z.object({
      regionId: z.string(),
      /** The region's stored name, which may be the auto-joined "Zone 6 / Zone 7" form. */
      name: z.string(),
      holder: z.string().nullable(),
      /** Every side holding a wall, best first; `holder` is its first. Optional so older cached payloads parse. */
      ranked: z.array(z.string()).optional(),
      counts: z.record(z.string(), z.number()),
      open: z.number(),
    }),
  ),
  gym: z.object({ holder: z.string().nullable(), counts: z.record(z.string(), z.number()), endsAt: z.number() }),
});

/** The Crew Map: whole-gym sections held by crews. Scores are rounded to 0.1; contributions are the top few per section. */
export const CrewMapSchema = z.object({
  sections: z.array(
    z.object({
      regionId: z.string(),
      name: z.string(),
      holder: z.string().nullable(),
      contested: z.boolean(),
      challenger: z.string().nullable(),
      standings: z.array(z.object({ side: z.string(), raw: z.number(), repeat: z.number(), adjusted: z.number(), held: z.number() })),
      contributions: z.array(z.object({ userId: z.string(), side: z.string(), displayName: z.string(), points: z.number() })),
    }),
  ),
  gym: z.object({ holder: z.string().nullable(), counts: z.record(z.string(), z.number()), endsAt: z.number() }),
});
export type CrewMapDTO = z.infer<typeof CrewMapSchema>;

/** Territory for every tier, the display name of every side in it, and the zone the gym's month runs in. */
export const TerritoryStateSchema = z.object({
  territory: z.array(TerritorySchema),
  /** Display names only: a crew's name, or a crewless player's. `ink` is the crew's (crews.ink) or the player's own; null = hidden or none. */
  sides: z.record(z.string(), z.object({ name: z.string(), crew: z.boolean(), ink: InkIdSchema.nullable().optional(), character: z.boolean().optional() })),
  /** The Crew Map. Optional so older payloads parse. */
  crewMap: CrewMapSchema.optional(),
  /** The gym's IANA zone (`gyms.timezone`). Optional so older payloads parse; the client then counts days in UTC. */
  timeZone: z.string().optional(),
});

export const GymStateSchema = z
  .object({ layers: z.array(LayerStateSchema), asOf: z.number() })
  .extend(TerritoryStateSchema.partial().shape);

export type Part = z.infer<typeof PartSchema>;
export type IsoPrism = z.infer<typeof IsoPrismSchema>;
export type GymWall = z.infer<typeof GymWallSchema>;
export type GymClimb = z.infer<typeof GymClimbSchema>;
export type ClimbScoutDTO = z.infer<typeof ClimbScoutSchema>;
export type Bounty = z.infer<typeof BountySchema>;
export type GymPayload = z.infer<typeof GymPayloadSchema>;
export type LayerStateDTO = z.infer<typeof LayerStateSchema>;
export type GymState = z.infer<typeof GymStateSchema>;
export type Territory = z.infer<typeof TerritorySchema>;
export type TerritoryState = z.infer<typeof TerritoryStateSchema>;

/** `flipped`: the holder changed (including nobody to somebody and back). */
export type LayerDiff = { key: string; before: LayerStateDTO | null; after: LayerStateDTO; flipped: boolean };
/** `restored`: a set taken down is back up as it was (a reset plan). */
export type SetEvent = { type: 'flip' | 'reset' | 'new_set' | 'restored'; wallId: string; setId: string; at: number };
/** Server messages on WS /api/gyms/:slug/live. */
export type LiveMessage =
  | ({ type: 'snapshot'; layers: LayerStateDTO[]; asOf: number } & Partial<TerritoryState>)
  | { type: 'diff'; diffs: LayerDiff[] }
  /** The area and gym summary changed (after a recompute). */
  | ({ type: 'territory' } & TerritoryState)
  | { type: 'set'; event: SetEvent };

/**
 * GET /api/me: the signed-in user. `profileComplete` false means onboarding hasn't saved a
 * display name and birth year (18+) yet; `displayName` is then '' or the preview name.
 */
/** A climber's grade badge (Kaya's Climbing Level): 4th-hardest send in 60 days, and hardest ever. */
export const GradeBadgeSchema = z.object({ consistent: z.number().int().nullable(), hardest: z.number().int().nullable() });

/** POST /api/push/prefs answer: which pushes the player wants, and quiet hours. */
export const PushPrefsSchema = z.object({
  wallTaken: z.boolean(),
  newSet: z.boolean(),
  league: z.boolean(),
  crewSend: z.boolean(),
  quiet: z.boolean(),
  // K9: the social kinds. Each also hides its kind from the inbox. Older payloads without them read as on.
  comment: z.boolean().default(true),
  reply: z.boolean().default(true),
  respect: z.boolean().default(true),
  follow: z.boolean().default(true),
  friendGrade: z.boolean().default(true),
});
export type PushPrefs = z.infer<typeof PushPrefsSchema>;
/** Matches the players column defaults (migrations 0019 and 0062). */
export const PUSH_DEFAULTS: PushPrefs = { wallTaken: true, newSet: true, league: true, crewSend: false, quiet: true, comment: true, reply: true, respect: true, follow: true, friendGrade: true };

/** The current terms and privacy policy version (its date). A change here asks every player to agree again. */
export const TERMS_VERSION = '2026-12-21';

export const MeSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  birthYear: z.number().int().nullable(),
  profileComplete: z.boolean(),
  /** `level`: the climber's V grade for the handicap; absent from an older server. */
  tier: z.object({ tier: TierSchema, provisional: z.boolean(), level: z.number().optional() }),
  kaya: z.object({ linked: z.boolean(), username: z.string().optional() }),
  crewId: z.string().nullable(),
  /** The ink the climber picked for the map; null if not picked. */
  ink: InkIdSchema.nullable().default(null),
  /** false = private mode: strangers see "A climber" instead of the display name. */
  showName: z.boolean().default(true),
  /** true: other climbers see only the name on the climber page. */
  privateAccount: z.boolean().default(false),
  /** Set while a deleted account can still be restored (30 days); the app then shows only the Restore screen. */
  deletedAt: z.number().int().nullable().default(null),
  /** The owner removed the name: the app asks for a new one ("Pick a new name."). False while suspended. */
  nameReset: z.boolean().default(false),
  /** The gym the player told the first-run question (POST /api/me/home-gym); null until then. Older servers send none. */
  homeGym: GymSlugSchema.nullable().default(null),
  grade: GradeBadgeSchema,
  /** Push switches and how many browsers have push on. Older servers send none: the defaults, no devices. */
  push: PushPrefsSchema.extend({ devices: z.number().int() }).default({ ...PUSH_DEFAULTS, devices: 0 }),
  /** The player agreed to the current TERMS_VERSION. False until then; the app asks before anything else. */
  termsAccepted: z.boolean().default(false),
  /** Height and reach in whole centimetres, set by PUT /api/me/body. Only the player's own; older servers send none. */
  body: z.object({ heightCm: z.number().int().nullable(), reachCm: z.number().int().nullable() }).default({ heightCm: null, reachCm: null }),
});

export const BODY_LIMITS = { height: { min: 100, max: 250 }, reach: { min: 100, max: 280 } } as const;
/** PUT /api/me/body: whole centimetres; null clears. Both keys every time; nothing else. */
export const BodySizeSchema = z
  .object({
    heightCm: z.number().int().min(BODY_LIMITS.height.min).max(BODY_LIMITS.height.max).nullable(),
    reachCm: z.number().int().min(BODY_LIMITS.reach.min).max(BODY_LIMITS.reach.max).nullable(),
  })
  .strict();
export type BodySize = z.infer<typeof BodySizeSchema>;
/** GET /api/me/checklist. */
export const ChecklistSchema = z.object({
  show: z.boolean(),
  done: z.object({ notifications: z.boolean(), follow: z.boolean(), climb: z.boolean(), invite: z.boolean() }),
});
export type Checklist = z.infer<typeof ChecklistSchema>;

/** GET /api/auth/providers: which sign-in methods this deployment offers. */
export const ProvidersSchema = z.object({
  google: z.boolean(),
  magicLink: z.boolean(),
  preview: z.boolean(),
  // Older servers send neither: both off.
  apple: z.boolean().default(false),
  emailOtp: z.boolean().default(false),
  devSignIn: z.boolean().default(false),
});

export type Me = z.infer<typeof MeSchema>;
export type GradeBadge = z.infer<typeof GradeBadgeSchema>;

// ---------- GET /api/gyms/:slug/league (Divisions league, spec 2026-11-25) ----------

const LeagueResultSchema = z.enum(['up', 'stay', 'down']);

export const LeagueRowSchema = z.object({
  rank: z.number().int(),
  userId: z.string(),
  displayName: z.string(),
  grade: GradeBadgeSchema,
  sends: z.number().int(),
  veks: z.number().int(),
  /** Last week only: where the row went. Null this week. */
  result: LeagueResultSchema.nullable(),
  /** Career peak floor reached by this climber (0..8). Optional on older fixtures. */
  maxFloor: z.number().int().optional(),
});

export const LeagueBoardSchema = z.object({
  gym: z.string(),
  week: z.enum(['this', 'last']),
  floor: z.number().int(),
  floors: z.array(z.string()),
  up: z.number().int(),
  down: z.number().int(),
  endsAt: z.number(),
  rows: z.array(LeagueRowSchema),
  /** Null when signed out or not in the league yet. */
  me: z.object({ floor: z.number().int(), maxFloor: z.number().int(), rank: z.number().int().nullable() }).nullable(),
  /** Count of active climbers on each floor at the gym (scarcity readout). Optional on older fixtures. */
  tierCounts: z.array(z.number().int()).optional(),
  /** Last week's outcome, until the result screen is seen. */
  lastResult: z
    .object({
      fromFloor: z.number().int(),
      toFloor: z.number().int(),
      rank: z.number().int(),
      veks: z.number().int(),
      result: LeagueResultSchema,
      /** Your zone podiums that week, best place first. */
      podiums: z.array(z.object({ place: z.union([z.literal(1), z.literal(2), z.literal(3)]), area: z.string(), xp: z.number().int() })),
      /** Hold-bounty XP paid at that week's close. */
      bountyXp: z.number().int().optional(),
      /** Wall pieces you held at that week's close, and what holding them paid. */
      held: z.object({ pieces: z.number().int(), xp: z.number().int() }).optional(),
    })
    .nullable(),
});

export type LeagueRow = z.infer<typeof LeagueRowSchema>;
export type LeagueBoard = z.infer<typeof LeagueBoardSchema>;
export type Providers = z.infer<typeof ProvidersSchema>;

// ---------- POST /api/log (spec §4.3, §5.10, §7.2) ----------


export const GeoFixSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  /** Metres. Any size is accepted; the engine caps how much of it counts as credit. */
  accuracy: z.number().min(0),
});

export const LogSendSchema = z.object({
  /** Client-made UUID; the server dedupes on it, so a retried queue never double-counts. */
  clientId: z.uuid(),
  climbId: z.string().min(1).max(64),
  isFlash: z.boolean(),
  isRepeat: z.boolean(),
  /** When LOG was pressed (epoch ms). The server clamps future times to now. */
  tappedAt: z.number().int().min(0),
  geo: GeoFixSchema.nullable(),
  /** Tries counted on the send's climb before its first send, on any day, from the tries counter. Absent when the client never counted. */
  tries: z.number().int().min(0).max(999).optional(),
  /**
   * The gym-local calendar day the climber says the send happened (`YYYY-MM-DD`). Absent, or equal to the
   * gym's today, means the send is for now. Any other day is a back-dated send: the server files it at that
   * day's gym noon and ignores `geo` for it.
   */
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const LogRequestSchema = z.object({
  gym: z.string().regex(/^[a-z0-9-]{1,40}$/),
  sends: z.array(LogSendSchema).min(1).max(LOG_MAX_SENDS),
});

/**
 * Why a saved send earns no territory, or (`held`) not yet. First that applies, in this order.
 * A send counts when the player has a visit for the gym's local day of the send and logs it that same
 * day, or when its own position was at the gym while open. `stale`: over the backdate limit, or from an
 * earlier gym day without a position at the gym. `outside_hours`: a position at the gym while it was
 * closed, no visit. `unverified`: no visit and no position at the gym.
 */
export const LOG_REASONS = ['game_off', 'stale', 'old_set', 'outside_hours', 'unverified', 'ungraded', 'held'] as const;
export const LOG_REJECT_REASONS = ['unknown_climb', 'set_ended_before_tap', 'rate_limited', 'duplicate_client_id', 'bad_day'] as const;

/** A wall this log just took from a real climber, for the capture moment. */
export const LogTakeSchema = z.object({
  wallId: z.string(),
  from: z.object({ userId: z.string(), name: z.string(), ink: InkIdSchema.nullable().optional() }),
  mine: z.number(),
  theirs: z.number(),
  /** When `from` took the wall: their newest 'held' layer event on it. Null when unknown. */
  heldSince: z.number().nullable(),
});

export const LogResponseSchema = z.object({
  accepted: z.array(
    z.object({
      clientId: z.string(),
      ascentId: z.string(),
      /** Nominal points (before the warm-up cap and territory); 0 when it doesn't count or repeats. */
      points: z.number(),
      kind: z.enum(['at', 'flash', 'stretch', 'warmup', 'repeat', 'ungraded']),
      countsForTerritory: z.boolean(),
      reason: z.enum(LOG_REASONS).optional(),
      /** XP this send was granted (once per climb per set, whether or not it counts for territory). Absent on a replayed answer. */
      xp: z.number().optional(),
      /** Which try this send was, when the player counted tries. */
      sentOnTry: z.number().int().min(1).nullable().optional(),
    }),
  ),
  /** Not saved. `rate_limited` sends stay queued on the client and retry later. */
  rejected: z.array(z.object({ clientId: z.string(), reason: z.enum(LOG_REJECT_REASONS) })),
  tier: z.object({ tier: TierSchema, provisional: z.boolean() }),
  /** Bounty rewards this batch won. Optional so older answers still parse. */
  bounties: z
    .array(z.object({ bountyId: z.string(), clientId: z.string(), kind: z.enum(['full', 'share']), xp: z.number(), sealed: z.boolean() }))
    .optional(),
  /** Walls this batch took from real climbers. Optional so older answers still parse. */
  takes: z.array(LogTakeSchema).optional(),
  /** Each wall this batch changed, as it stands after it (holder and top standings), so the page that logged can say what the send did without the live socket. Absent when no wall changed, the game is off, or the server is older. */
  walls: z.array(LayerStateSchema).optional(),
});

export type LogTake = z.infer<typeof LogTakeSchema>;
export type GeoFix = z.infer<typeof GeoFixSchema>;
export type LogSend = z.infer<typeof LogSendSchema>;
export type LogRequest = z.infer<typeof LogRequestSchema>;
export type LogResponse = z.infer<typeof LogResponseSchema>;
export type LogAccepted = LogResponse['accepted'][number];
export type LogReason = (typeof LOG_REASONS)[number];

/** POST /api/checkin: "I'm at the gym". GET /api/checkin?gym= answers the same shape without a position. */
export const CheckInRequestSchema = z.object({
  gym: z.string().regex(/^[a-z0-9-]{1,40}$/),
  geo: GeoFixSchema,
});
export const CheckInResponseSchema = z.object({
  state: z.enum(['checked_in', 'not_at_gym', 'closed']),
  /** The gym's local calendar day, YYYY-MM-DD. */
  day: z.string(),
});
export type CheckInRequest = z.infer<typeof CheckInRequestSchema>;
export type CheckInResponse = z.infer<typeof CheckInResponseSchema>;

/** POST /api/fa-name: 3–24 chars of letters, digits, spaces and . ' _ - (the word filter runs server-side). */
export const FaNameSchema = z.object({
  climbId: z.string().min(1).max(64),
  name: z
    .string()
    .trim()
    .min(3)
    .max(24)
    .regex(/^[\p{L}\p{N} .'_-]+$/u),
});
export type FaName = z.infer<typeof FaNameSchema>;

/** GET /api/recap: the banked sets this player has a recap card for. */
export const RecapListSchema = z.object({
  recaps: z.array(z.object({ setId: z.string(), wallId: z.string(), endedAt: z.number() })),
});
export type RecapList = z.infer<typeof RecapListSchema>;

// ---------- GET /api/me/profile (spec §4.4, §5.8) ----------

export const STYLE_NAMES = ['SLAB', 'CRIMP', 'OVERHANG', 'COMPRESSION', 'DYNAMIC'] as const;
export const StyleSchema = z.enum(STYLE_NAMES);
export type StyleName = z.infer<typeof StyleSchema>;

/** The Plastic snapshot carries no tags: classify by tag when a climb has one, otherwise by its wall. */
export const StyleConfigSchema = z.object({
  byTag: z.record(z.string(), StyleSchema),
  byWall: z.record(z.string(), StyleSchema),
});

export const DivisionProfileSchema = z.object({
  floor: z.number().int(),
  maxFloor: z.number().int(),
  rank: z.number().int().nullable(),
  veksThisWeek: z.number().int(),
  promotions: z.number().int(),
  podiums: z.number().int(),
  floorPlayers: z.number().int(),
  totalPlayers: z.number().int(),
});
export type DivisionProfile = z.infer<typeof DivisionProfileSchema>;

export const ProfileSchema = z.object({
  level: z.number().int(),
  xp: z.number().int(),
  xpToNext: z.number().int(),
  styles: z.object({
    SLAB: z.number().int(),
    CRIMP: z.number().int(),
    OVERHANG: z.number().int(),
    COMPRESSION: z.number().int(),
    DYNAMIC: z.number().int(),
  }),
  /** Sends per mastery-helix style node: locked scout styles (or the sender's own vote before lock) plus tag buckets. */
  styleSends: z.partialRecord(z.enum(STYLE_IDS), z.number().int()).optional(),
  /** False until the owner supplies a wall-to-style map: the ribbon cannot be drawn from walls yet. */
  wallMap: z.boolean(),
  /** Highest title earned per style (`SLAB I` to `SLAB III`). */
  titles: z.array(z.string()),
  banners: z.array(z.object({ setId: z.string(), wall: z.string(), tier: TierSchema, champion: z.boolean(), at: z.number() })),
  faNames: z.array(z.object({ climbId: z.string(), name: z.string(), wall: z.string() })),
  /** Feature climbs of live sets whose FA this player holds and has not named yet. */
  faRights: z.array(z.object({ climbId: z.string(), grade: z.string(), wall: z.string() })),
  history: z.array(
    z.object({ setId: z.string(), wall: z.string(), tier: TierSchema, xp: z.number().int(), champion: z.boolean(), recap: z.boolean(), at: z.number() }),
  ),
  /** Active weekly division + permanent Peak. Optional on older fixtures. */
  division: DivisionProfileSchema.optional(),
});
export type Profile = z.infer<typeof ProfileSchema>;

// ---------- crews, reactions, replay (spec §4.4, §5.9) ----------

export const CREW_MAX_MEMBERS = 8;
export const REACTION_KINDS = ['SEND', 'BURL', 'CLEAN', 'RESPECT'] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];

/** POST /api/crews: 3–24 chars of letters, digits, spaces and . ' _ - (the word filter runs server-side). */
export const CreateCrewSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3)
    .max(24)
    .regex(/^[\p{L}\p{N} .'_-]+$/u),
});
/** Invite codes: 6 characters from A–Z and 2–9. Lower case is accepted and folded up. */
export const JoinCrewSchema = z.object({
  inviteCode: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .pipe(z.string().regex(/^[A-Z2-9]{6}$/)),
});
export const ReactionSchema = z.object({
  targetType: z.enum(['ascent', 'banner', 'fa']),
  targetId: z.string().min(1).max(64),
  kind: z.enum(REACTION_KINDS),
});

const ReactionCountsSchema = z.object({ SEND: z.number(), BURL: z.number(), CLEAN: z.number(), RESPECT: z.number() });

/** One crewmate's recent send, Set Banner or named FA, with its reactions. */
export const CrewFeedItemSchema = z.object({
  targetType: z.enum(['ascent', 'banner', 'fa']),
  targetId: z.string(),
  who: z.string(),
  /** The viewer's own item: no reactions allowed. */
  own: z.boolean(),
  wall: z.string(),
  /** Grade for a send, tier for a banner, the name for an FA. */
  label: z.string(),
  at: z.number(),
  counts: ReactionCountsSchema,
  mine: z.array(z.enum(REACTION_KINDS)),
});

/** GET /api/crews/mine */
export const CrewMineSchema = z.object({
  id: z.string(),
  name: z.string(),
  inviteCode: z.string(),
  /** The crew's picked ink on the Crew Map; null until a member picks. Optional so older payloads parse. */
  ink: InkIdSchema.nullable().optional(),
  /** Layers held by members, summed across tiers. */
  score: z.number(),
  members: z.array(
    z.object({
      userId: z.string(),
      displayName: z.string(),
      held: z.number(),
      you: z.boolean(),
      floor: z.number().int().optional(),
      maxFloor: z.number().int().optional(),
    }),
  ),
  heldWalls: z.array(z.object({ wall: z.string(), tier: TierSchema, by: z.string(), userId: z.string() })),
  feed: z.array(CrewFeedItemSchema),
});

/** GET /api/gyms/:slug/crews: public, names and scores only. */
export const TvCrewsSchema = z.object({ crews: z.array(z.object({ id: z.string(), name: z.string(), points: z.number(), walls: z.number() })) });

/** GET /api/replay?since=<ms> */
export const ReplayEventSchema = z.object({
  type: z.enum(['held', 'lost', 'contested', 'fa', 'banked']),
  wall: z.string(),
  /** The map layer to flip, when the event is about one. */
  layerKey: z.string().nullable(),
  tier: TierSchema.nullable(),
  at: z.number(),
  /** held: who you took it from; lost: who took it. */
  by: z.string().optional(),
  /** fa: the name you gave the Feature. */
  name: z.string().optional(),
});
export const ReplaySchema = z.object({ events: z.array(ReplayEventSchema) });

export type CrewFeedItem = z.infer<typeof CrewFeedItemSchema>;
export type CrewMine = z.infer<typeof CrewMineSchema>;
export type TvCrews = z.infer<typeof TvCrewsSchema>;
export type ReplayEvent = z.infer<typeof ReplayEventSchema>;

// ---------- GET /api/me/inbox (in-app notifications, derived at read time) ----------

export const INBOX_KINDS = ['wall_taken', 'new_set', 'league_week', 'crew_send', 'bounty_paid', 'bounties_up', 'comment', 'reply', 'respect', 'follow', 'friend_grade'] as const;
/** Kinds that come from other climbers (K9). Each has its own switch, which also hides it from the inbox. */
export const SOCIAL_KINDS = ['comment', 'reply', 'respect', 'follow', 'friend_grade'] as const;
export type SocialKind = (typeof SOCIAL_KINDS)[number];
/** The PushPrefs key that switches each social kind. */
export const SOCIAL_PREF: Record<SocialKind, keyof PushPrefs> = { comment: 'comment', reply: 'reply', respect: 'respect', follow: 'follow', friend_grade: 'friendGrade' };
export const InboxItemSchema = z.object({
  /** Stable per source row, e.g. `lost:<layer_events id>`. */
  id: z.string(),
  kind: z.enum(INBOX_KINDS),
  at: z.number(),
  title: z.string(),
  detail: z.string().nullable(),
  wall: z.string().optional(),
  /** Where a tap opens: the wall that was taken, the league, or the gym's map. Absent when the list is the place. */
  href: z.string().optional(),
  /** A lost wall piece you can still take back: the words on its button. The tap goes to `href`. */
  cta: z.string().optional(),
});
/** `unread`: items newer than the player's last POST /api/me/inbox/seen. */
export const InboxSchema = z.object({ items: z.array(InboxItemSchema), unread: z.number().int().min(0) });
export type InboxItem = z.infer<typeof InboxItemSchema>;
export type Inbox = z.infer<typeof InboxSchema>;

// ---------- GET /api/me/sessions ----------

export const SessionClimbSchema = z.object({
  ascentId: z.string(),
  at: z.number(),
  grade: z.string(),
  hold: z.string(),
  wall: z.string(),
  flash: z.boolean(),
  scored: z.boolean(),
  reason: z.enum(LOG_REASONS).nullable(),
  sentOnTry: z.number().int().min(1).nullable().optional(),
  /** S5: a spray wall send; the problem it was on. It is outside the game and always shows. `problemAvailable` is false once the problem is deleted, hidden, held or unpublished: the send still counts, but the row has no link. */
  spray: z.strictObject({ problemId: z.string(), problemAvailable: z.boolean() }).optional(),
  /** Spray rows only: the problem's name, null when the viewer couldn't open it. */
  problemName: z.string().nullable().optional(),
});
/** One gym-local calendar day of the player's ascents at one gym. `day` is YYYY-MM-DD in that gym's timezone. */
export const SessionSchema = z.object({
  gym: z.custom<GymSlug>(isGymSlug),
  day: z.string(),
  start: z.number(),
  end: z.number(),
  sends: z.number().int(),
  flashes: z.number().int(),
  scored: z.number().int(),
  xp: z.number(),
  walls: z.array(z.string()),
  climbs: z.array(SessionClimbSchema),
  /** Tries counted across the day's climbs. */
  tries: z.number().int().min(0).optional(),
  /** The gym check-in's first and last sighting that day (ms); absent with no check-in. The app's Apple Health workout uses them. */
  seenFrom: z.number().optional(),
  seenTo: z.number().optional(),
});
// ---------- K24: logbook import (climbs logged before VEKT) ----------

export const ImportedClimbSchema = z.object({
  id: z.string(),
  grade: z.string(),
  flash: z.boolean(),
  stars: z.number().int().nullable(),
  note: z.string().nullable(),
});
/** One day of imported climbs. `hardest` is a V label such as `V5`, null when the day has none. */
export const ImportedDaySchema = z.object({
  day: z.string(),
  sends: z.number().int(),
  flashes: z.number().int(),
  hardest: z.string().nullable(),
  climbs: z.array(ImportedClimbSchema),
});
export type ImportedClimb = z.infer<typeof ImportedClimbSchema>;
export type ImportedDay = z.infer<typeof ImportedDaySchema>;
/** `weeks`: last 8 gym-local weeks (weekStart = the Monday, YYYY-MM-DD), oldest first, zero weeks included. */
export const SessionsSchema = z.object({
  sessions: z.array(SessionSchema),
  weeks: z.array(z.object({ weekStart: z.string(), sends: z.number().int() })),
  /** K24: days of climbs imported from a CSV, newest first, at most 100 days. */
  imported: z.array(ImportedDaySchema).optional(),
  importedMoreDays: z.number().int().optional(),
});

/** `POST /api/me/imports/preview`: counts, the first problems and the first rows as they will read. Writes nothing. */
export const ImportPreviewSchema = z.object({
  toAdd: z.number().int(),
  alreadyImported: z.number().int(),
  errorCount: z.number().int(),
  errors: z.array(z.object({ line: z.number().int(), column: z.enum(IMPORT_COLUMNS).nullable(), message: z.string() })).max(IMPORT_ERRORS_SHOWN),
  sample: z
    .array(z.object({ day: z.string(), grade: z.string(), flash: z.boolean(), stars: z.number().int().nullable(), note: z.string().nullable() }))
    .max(5),
});
/** `POST /api/me/imports` */
export const ImportResultSchema = z.object({ id: z.string(), added: z.number().int(), skipped: z.number().int() });
/** `GET /api/me/imports`: imports that have not been removed, newest first. */
export const ImportListSchema = z.object({
  imports: z.array(z.object({ id: z.string(), at: z.number(), added: z.number().int() })),
});
export type ImportPreview = z.infer<typeof ImportPreviewSchema>;
export type ImportResult = z.infer<typeof ImportResultSchema>;
export type ImportList = z.infer<typeof ImportListSchema>;
export type SessionClimb = z.infer<typeof SessionClimbSchema>;
export type PlayerSession = z.infer<typeof SessionSchema>;
export type Sessions = z.infer<typeof SessionsSchema>;

// ---------- GET /api/me/progress ----------

export const PyramidRowSchema = z.object({ grade: z.number().int(), sends: z.number().int(), flashes: z.number().int() });
/** `rows` run hardest to V0 with zero rows included ([] when there are no sends); `sends` counts flashes too. */
export const PyramidSchema = z.object({
  sends: z.number().int(),
  flashes: z.number().int(),
  hardest: z.number().int().nullable(),
  rows: z.array(PyramidRowSchema),
});
/** `previous` is the best before this one was set; null when there was none. `day` is YYYY-MM-DD in the gym's timezone. */
export const BestSchema = z.object({
  value: z.number().int(),
  previous: z.number().int().nullable(),
  ascentId: z.string(),
  at: z.number(),
  gym: z.custom<GymSlug>(isGymSlug),
  day: z.string(),
});
/** `from` and `to` are the first and last Monday of the run, YYYY-MM-DD. */
export const WeekRunSchema = BestSchema.extend({ from: z.string(), to: z.string() });
export const ProgressSchema = z.object({
  pyramid: z.object({ d30: PyramidSchema, d90: PyramidSchema, all: PyramidSchema }),
  bests: z.object({
    hardestSend: BestSchema.nullable(),
    hardestFlash: BestSchema.nullable(),
    sessionSends: BestSchema.nullable(),
    weekRun: WeekRunSchema.nullable(),
  }),
  currentRun: z.number().int(),
  /** Every wall the player has ever sent on (a live send, as stored: `wall` is the wall's name), once each. Older payloads have none. */
  wallsSent: z.array(z.object({ gym: z.custom<GymSlug>(isGymSlug), wall: z.string() })).default([]),
});
export type PyramidRow = z.infer<typeof PyramidRowSchema>;
export type Pyramid = z.infer<typeof PyramidSchema>;
export type Best = z.infer<typeof BestSchema>;
export type WeekRun = z.infer<typeof WeekRunSchema>;
export type Progress = z.infer<typeof ProgressSchema>;

// ---------- GET /api/climbers/:id (the climber page) ----------

/** One session on a climber page: `id` is the session id (`sessionPath(id)` opens it); `hardest` the top grade label. */
export const ClimberSessionSchema = z.object({
  id: z.string(), gym: z.custom<GymSlug>(isGymSlug), day: z.string(),
  sends: z.number().int(), flashes: z.number().int(), hardest: z.string().nullable(),
});
export const ClimberClimbingSchema = z.object({
  hardest: z.number().int().nullable(), hardestFlash: z.number().int().nullable(),
  pyramid: z.object({ d30: PyramidSchema, d90: PyramidSchema, all: PyramidSchema }),
  sessions: z.array(ClimberSessionSchema),
});
/** A climb on the walls now that the climber has sent: their first send of it, and whether the viewer has sent it too. */
export const ClimberSendSchema = z.object({
  climbId: z.string(), gym: z.custom<GymSlug>(isGymSlug), wall: z.string(), grade: z.string(), holdColor: z.string(),
  at: z.number(), flash: z.boolean(), youSent: z.boolean(),
});
/** GET /api/climbers/:id. `climbing` is null for someone else's private account. */
export const ClimberProfileSchema = z.object({
  userId: z.string(), name: z.string(), own: z.boolean(), privateAccount: z.boolean(),
  followable: z.boolean(), following: z.boolean(), climbing: ClimberClimbingSchema.nullable(),
  /** Newest first; empty for someone else's private account. Older payloads have none. */
  up: z.array(ClimberSendSchema).default([]),
  /** How many the viewer would find in each list; null for someone else's private account. */
  follows: z.object({ followers: z.number().int(), following: z.number().int() }).nullable().default(null),
});
export type ClimberSession = z.infer<typeof ClimberSessionSchema>;
export type ClimberClimbing = z.infer<typeof ClimberClimbingSchema>;
export type ClimberProfile = z.infer<typeof ClimberProfileSchema>;
export type ClimberSend = z.infer<typeof ClimberSendSchema>;

/** GET /api/climbers/:id/followers and /following: names the viewer may see, newest follow first. */
export const FollowListSchema = z.object({ people: z.array(z.object({ userId: z.string(), name: z.string(), own: z.boolean(), grade: z.string().nullable() })) });
export type FollowList = z.infer<typeof FollowListSchema>;

// ---------- GET /api/me/weeks, PUT /api/me/goal ----------

/** One climbing day in a week: `day` is YYYY-MM-DD in the gym's timezone, `ascentIds` are the ascents logged that day. */
export const WeekSessionSchema = z.object({ day: z.string(), gym: z.custom<GymSlug>(isGymSlug), ascentIds: z.array(z.string()) });
export const WeekSchema = z.object({
  weekStart: z.string(),
  goal: z.number().int().min(1).max(7).nullable(),
  sessions: z.number().int(),
  met: z.boolean(),
  sessionDays: z.array(WeekSessionSchema),
  sends: z.number().int(),
  flashes: z.number().int(),
  hardest: z.object({ grade: z.number().int(), wall: z.string(), day: z.string() }).nullable(),
});
export const WeeksSchema = z.object({
  goal: z.number().int().nullable(),
  nextGoal: z.object({ sessions: z.number().int().min(1).max(7).nullable(), from: z.string() }).nullable(),
  streak: z.number().int(),
  bestStreak: z.number().int(),
  weeks: z.array(WeekSchema),
});
/** PUT /api/me/goal: sessions per week, or null to clear the goal. */
export const GoalBodySchema = z.object({ sessions: z.number().int().min(1).max(7).nullable() });
export type WeekSession = z.infer<typeof WeekSessionSchema>;
export type Week = z.infer<typeof WeekSchema>;
export type Weeks = z.infer<typeof WeeksSchema>;
export type GoalBody = z.infer<typeof GoalBodySchema>;

// ---------- Projects and tries ----------

/** POST /api/climbs/:id/tries: one tap on the counter. */
/** `at`: when the try was tapped (ms). A try replayed from the offline queue counts on that day; omitted means now. */
/** `clientId`: the tap's own id, so a replay whose first answer was lost counts once (older builds send none). */
export const TriesBodySchema = z.object({
  delta: z.union([z.literal(1), z.literal(-1)]),
  at: z.number().int().min(0).optional(),
  clientId: z.string().min(1).max(64).optional(),
});
export type TriesResponse = { tries: number };
/** PUT /api/climbs/:id/project: mark or unmark a climb as a project. */
export const ProjectBodySchema = z.object({ on: z.boolean() });
/** GET /api/me/climbs: each touched climb's project flag and its tries over all days, counted until the first send (0 once sent). */
export const MyClimbsSchema = z.object({
  climbs: z.record(z.string(), z.object({ tries: z.number().int(), project: z.boolean() })),
});
export type MyClimbs = z.infer<typeof MyClimbsSchema>;

export const ProjectRowSchema = z.object({
  climbId: z.string(),
  gym: z.custom<GymSlug>(isGymSlug),
  wallId: z.string(),
  wall: z.string(),
  grade: z.string(),
  hold: z.string(),
  holdColor: z.string(),
  setStartedAt: z.number().nullable(),
  tries: z.number(),
  sentOnTry: z.number().nullable(),
  sentAt: z.number().nullable(),
  createdAt: z.number(),
});
export const ProjectsSchema = z.object({ open: z.array(ProjectRowSchema), sent: z.array(ProjectRowSchema), tries: z.number().int() });
export type ProjectRow = z.infer<typeof ProjectRowSchema>;
export type Projects = z.infer<typeof ProjectsSchema>;

// ---------- GET /api/me/sent ----------

/** The climbs still on one gym's walls that the player has sent at least once; `flashedIds` is the subset they flashed. */
export const SentSchema = z.object({ climbIds: z.array(z.string()), flashedIds: z.array(z.string()).default([]) });
export type Sent = z.infer<typeof SentSchema>;

// ---------- GET /api/gyms/:slug/popularity ----------

/** Public: how many real sends each live climb had in the last 7 days. Counts only, no names. Climbs with none are absent. */
export const GymPopularitySchema = z.object({ since: z.string(), climbs: z.record(z.string(), z.number().int()) });
export type GymPopularity = z.infer<typeof GymPopularitySchema>;

// ---------- GET /api/gyms/:slug/crew-tonight ----------

/** The viewer's crew's sends at this gym today (gym time): sends per climb, total sends, and how many climbers. */
export const CrewTonightSchema = z.object({ climbs: z.record(z.string(), z.number().int()), sends: z.number().int(), climbers: z.number().int() });
export type CrewTonight = z.infer<typeof CrewTonightSchema>;

// ---------- GET /api/gyms/:slug/friends-tonight ----------

/** The people the viewer follows, at one gym today (gym time): sends per climb, total sends, and how many of them climbed. Counts only; the viewer's own sends are not in it. */
export const FriendsTonightSchema = CrewTonightSchema;
export type FriendsTonight = z.infer<typeof FriendsTonightSchema>;

// ---------- POST /api/climbs/:id/scout ----------

export const StyleIdSchema = z.enum(STYLE_IDS);

/** A scout's vote: how the grade felt against the setter's (-1 softer, 0 as set, +1 harder; null skips) and up to 2 styles. */
export const ScoutVoteSchema = z.object({
  gradeOffset: z.union([z.literal(-1), z.literal(0), z.literal(1), z.null()]),
  styles: z.array(StyleIdSchema).max(2),
});

export const ScoutResponseSchema = z.object({
  scoutNo: z.number().int(),
  scoutsSoFar: z.number().int(),
  locked: z.boolean(),
  consensusGrade: z.number().int().optional(),
  consensusStyles: z.array(z.string()).optional(),
  /** XP this vote paid now: 15, plus 10 more when it locked the climb and the vote matched the median. */
  xp: z.number().int(),
});

export type ScoutVote = z.infer<typeof ScoutVoteSchema>;
export type ScoutResponse = z.infer<typeof ScoutResponseSchema>;

// ---------- Report (C1 safety): /api/reports and the owner's /api/admin/reports ----------

/** In the order the report sheet lists them. */
export const REPORT_REASONS = ['spam', 'harassment', 'hate', 'sexual', 'violence', 'impersonation', 'other'] as const;
/** Reasons for a climb's condition; they apply only when the target is a climb. */
export const CLIMB_REPORT_REASONS = ['loose_hold', 'broken_hold', 'safety', 'wrong_info', 'other'] as const;
/** Every reason a report can carry ('other' is in both lists). */
export const ANY_REPORT_REASONS = [...REPORT_REASONS, ...CLIMB_REPORT_REASONS.filter((r) => r !== 'other'), 'missing_climb'] as [
  (typeof REPORT_REASONS)[number] | (typeof CLIMB_REPORT_REASONS)[number] | 'missing_climb',
  ...((typeof REPORT_REASONS)[number] | (typeof CLIMB_REPORT_REASONS)[number] | 'missing_climb')[],
];
export const REPORT_TARGETS = ['player', 'crew', 'fa', 'comment', 'clip', 'climb', 'climb_comment', 'list', 'gym_post', 'missing_climb', 'spray_problem', 'spray_comment', 'spray_list'] as const;
export const REPORT_NOTE_MAX = 200;

const reportBase = { targetId: z.string().min(1).max(64), note: z.string().trim().max(REPORT_NOTE_MAX).optional() };
/** A climb takes the climb reasons and every other target the person reasons, and neither may cross over. */
export const ReportSchema = z.discriminatedUnion('targetType', [
  z.object({ ...reportBase, targetType: z.enum(['player', 'crew', 'fa', 'comment', 'clip', 'climb_comment', 'list', 'gym_post', 'spray_problem', 'spray_comment', 'spray_list']), reason: z.enum(REPORT_REASONS) }),
  z.object({ ...reportBase, targetType: z.literal('climb'), reason: z.enum(CLIMB_REPORT_REASONS) }),
]);

export const MyReportsSchema = z.object({
  items: z.array(z.object({ targetType: z.enum(REPORT_TARGETS), targetId: z.string() })),
});

export const ADMIN_ACTIONS = ['keep', 'remove', 'suspend7', 'suspend_forever'] as const;

export const AdminResolveSchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.string().min(1).max(64),
  action: z.enum(ADMIN_ACTIONS),
});

export const AdminReportsSchema = z.object({
  items: z.array(
    z.object({
      targetType: z.enum(REPORT_TARGETS),
      targetId: z.string(),
      /** The current real name ('' when the target is gone). */
      label: z.string(),
      held: z.boolean(),
      /** A signed link to watch a reported clip; only on clip items, and only when the beta bucket is bound. */
      mediaUrl: z.string().optional(),
      reports: z.array(z.object({ reason: z.enum(ANY_REPORT_REASONS), note: z.string().nullable(), at: z.number() })),
    }),
  ),
  /** Open items past the newest ones listed (only when there are any). */
  more: z.number().int().optional(),
});

export type ReportReason = (typeof REPORT_REASONS)[number];
export type MissingClimbReason = 'missing_climb';
export type ClimbReportReason = (typeof CLIMB_REPORT_REASONS)[number];
export type ReportTarget = (typeof REPORT_TARGETS)[number];
export type AdminAction = (typeof ADMIN_ACTIONS)[number];
export type Report = z.infer<typeof ReportSchema>;
export type MyReports = z.infer<typeof MyReportsSchema>;
export type AdminReports = z.infer<typeof AdminReportsSchema>;

/** K7: fewest climbers before the crowd's average or grade spread shows. Counted per part. */
export const RATING_MIN_VOTES = 3;

/**
 * PUT /api/climbs/:id/rating: a partial update of the climber's own stars and grade feel. A key left out keeps the
 * stored value; an explicit null clears that part; the row goes when both end up null. At least one key is needed.
 */
export const RatingBodySchema = z
  .object({
    stars: z.number().int().min(1).max(5).nullable().optional(),
    /** -1 softer, 0 as set, 1 harder than the grade shown. */
    gradeVote: z.union([z.literal(-1), z.literal(0), z.literal(1), z.null()]).optional(),
  })
  .refine((b) => b.stars !== undefined || b.gradeVote !== undefined, { message: 'nothing to change' });
export type RatingBody = z.infer<typeof RatingBodySchema>;

/**
 * What the climb page shows of ratings. The crowd's numbers are here only for a part the viewer has voted on, and
 * only once RATING_MIN_VOTES OTHER climbers have voted that part. Below that there are no numbers and no vote count,
 * only `othersNeeded` (how many more others it takes).
 */
export const ClimbRatingSchema = z.object({
  /** A live (undeleted) send exists. */
  canRate: z.boolean(),
  /** False when the gym hides this set's grade, or the climb has no grade. */
  canVoteGrade: z.boolean(),
  mine: z.object({ stars: z.number().int().nullable(), gradeVote: z.number().int().nullable() }).nullable(),
  /** Null until the viewer has rated stars. */
  stars: z.object({ average: z.number().nullable(), othersNeeded: z.number().int() }).nullable(),
  /** Null until the viewer has voted the grade. */
  grade: z
    .object({ softer: z.number().int().nullable(), asSet: z.number().int().nullable(), harder: z.number().int().nullable(), othersNeeded: z.number().int() })
    .nullable(),
});
export type ClimbRating = z.infer<typeof ClimbRatingSchema>;

/** The climb page's read (K3): one live or retired climb, game-free. A hidden grade reads "V?" with a null number. */
export const ClimbPageSchema = z.object({
  id: z.string(),
  gymSlug: z.string(),
  wallId: z.string(),
  wallName: z.string(),
  grade: z.string(),
  gradeNumeric: z.number().nullable(),
  /** Which grade scale the wall uses: V grades on a boulder wall, YDS on a rope wall. */
  kind: z.enum(['boulder', 'rope']),
  holdColor: z.string(),
  holdColor2: z.string().nullable(),
  setDate: z.number().nullable(),
  /** Empty when the gym hides setter names. */
  setters: z.array(z.string()),
  setterTags: z.array(z.string()),
  climberTags: z.array(z.object({ tag: z.string(), count: z.number().int() })),
  /** The climbers' consensus grade; null while unsettled or while the set grade is hidden. */
  crowdGrade: z.number().int().nullable(),
  sends: z.number().int(),
  /** Newest first, at most 10; empty when signed out. */
  recentSenders: z.array(z.object({ id: z.string(), name: z.string(), at: z.number(), flash: z.boolean() })).max(10),
  youSent: z.boolean(),
  youProject: z.boolean(),
  /** False for a retired climb; the page still opens so old links work. */
  live: z.boolean(),
  /** The viewer's ratings block (K7); null when signed out. */
  rating: ClimbRatingSchema.nullable(),
  /**
   * The climbers' average stars and how many rated, for everyone, signed out too (owner 2026-12-14): present once
   * RATING_MIN_VOTES climbers have rated the climb, null below that. Optional, so older answers still parse.
   */
  crowdStars: z.object({ average: z.number(), count: z.number().int() }).nullable().optional(),
});
export type ClimbPage = z.infer<typeof ClimbPageSchema>;

/**
 * GET /api/climbs/:id/senders: who sent it, newest first, for a signed-in viewer. `unnamed` counts the senders left out
 * (a private account, day or name, a block, or past the list's length), so the list and the climb's count agree.
 */
export const ClimbSendersSchema = z.object({
  people: z.array(z.object({ userId: z.string(), name: z.string(), own: z.boolean(), at: z.number(), flash: z.boolean() })),
  unnamed: z.number().int(),
});
export type ClimbSenders = z.infer<typeof ClimbSendersSchema>;
