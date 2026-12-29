export type Tier = 'BASE' | 'CORE' | 'PRIME' | 'APEX';

export interface LeagueConfig {
  floors: string[];
  groupSize: number;
  /** Share of a group that goes up, per floor from the bottom; the top floor has none. */
  upShare: number[];
  downShare: number;
  smallGroup: number;
  inactiveWeeks: number;
}

export interface GymConfig {
  tierBands: { tier: Tier; min: number; max: number | null }[];
  points: { atTier: number; flash: number; stretch: number; warmup: number; warmupCapPerWall: number };
  shieldHours: number;
  fadePerDay: number;
  /** A wall is contested when a challenger is within this many live points and scored in the window, after the holder last did. */
  contestedWithinPoints: number;
  contestedWindowHours: number;
  /** Crew rules: repeats share a slice of the first send's points, tapered, and refresh fade at most this often. */
  crew: { repeatShare: number; repeatTaper: number[]; repeatRefreshDays: number };
  placement: { nth: number; windowDays: number; demotionLockDays: number };
  fresh: { minTarget: number; medianFactor: number; autoCompleteHours: number };
  bank: { poolPerClimb: number; sharedPct: number; champPct: number; eligibilityPct: number };
  geo: { radiusM: number; maxAccuracyCreditM: number };
  limits: { sendsPerHour: number; logsPerMinute: number; maxBackdateHours: number };
  outlier: { tierJump: number; holdHours: number };
  resetRemovedPct: number;
  xpPerSend: number;
  /** A climb sent again at least this many days after the first send counts for territory once more, and never again (owner, 2026-12-02). */
  comebackAfterDays: number;
  /** XP for each wall piece held when the week closes (owner, 2026-12-02; the value is a proposal). */
  xpPerHeldPiece: number;
  /** XP for taking a piece, and for taking the last piece of a wall (on top of the send's own XP). */
  captureXp: { piece: number; wall: number };
  /** Weekly bounties (Territory bounties): picks per tier band, XP values, claim cap, sealed draw. */
  bounties: {
    holdPerTier: number;
    climbPerTier: number;
    holdXp: number;
    climbXp: number;
    shareXp: number;
    claimCapPerWeek: number;
    mysteryDraw: Array<{ xp: number; weight: number }>;
  };
  regionThresholdPx: number;
  /** PROFILE style classification. Tag first, then wall. byWall stays empty until the owner confirms a map. */
  /** Weekly league (Divisions). Absent means DEFAULT_LEAGUE. */
  league?: LeagueConfig;
  /** Game characters hold some wall pieces (spec: territory-first plan). Off unless a gym turns it on. */
  characters?: boolean;
  styles?: { byTag: Record<string, string>; byWall: Record<string, string> };
}

export interface Climb {
  id: string;
  wallId: string;
  setId: string;
  grade: number;
  spatialIndex: number;
  holdColor: string;
  styleTags: string[];
  /** Stripped from Plastic: sends on it still score, but it no longer counts as on the wall for the stand-in rule. */
  removed?: boolean;
}

export interface Wall {
  id: string;
  regionId: string | null;
}

export interface Ascent {
  id: string;
  userId: string;
  climbId: string;
  wallId: string;
  setId: string;
  tierAtSend: Tier;
  isFlash: boolean;
  isRepeat: boolean;
  effectiveAt: number;
  countsForTerritory: boolean;
}

/** The unit id: a wall id, or a region id for a pooled region. One layer per unit. */
export type LayerKey = string;

export interface Standing {
  userId: string;
  raw: number;
  live: number;
  multiplier: number;
  lastActivityAt: number;
  /** effective time of the user's last point-earning send on this layer (first activity if none earned points) */
  reachedAt: number;
}

export interface LayerState {
  key: LayerKey;
  unit: string;
  standings: Standing[];
  holder: string | null;
  heldPct: number;
  contested: boolean;
  fading: boolean;
}
