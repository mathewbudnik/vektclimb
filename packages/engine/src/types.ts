export type Tier = 'BASE' | 'CORE' | 'PRIME' | 'APEX';

export interface GymConfig {
  tierBands: { tier: Tier; min: number; max: number | null }[];
  points: { atTier: number; flash: number; stretch: number; warmup: number; warmupCapPerWall: number };
  shieldHours: number;
  fadePerDay: number;
  contestedWithin: number;
  thinLayerMin: number;
  placement: { nth: number; windowDays: number; demotionLockDays: number };
  fresh: { minTarget: number; medianFactor: number; autoCompleteHours: number };
  bank: { poolPerClimb: number; sharedPct: number; champPct: number; eligibilityPct: number };
  geo: { radiusM: number; maxAccuracyCreditM: number };
  limits: { sendsPerHour: number; logsPerMinute: number; maxBackdateHours: number };
  outlier: { tierJump: number; holdHours: number };
  resetRemovedPct: number;
  xpPerSend: number;
  regionThresholdPx: number;
}
