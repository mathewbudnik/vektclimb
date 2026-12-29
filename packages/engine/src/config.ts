import type { GymConfig, Handicap, LeagueConfig } from './types';

export const DEFAULT_LEAGUE: LeagueConfig = {
  floors: ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Spectre', 'Jade', 'Terranova', 'Alphane'],
  groupSize: 30,
  upShare: [2 / 3, 1 / 2, 1 / 2, 1 / 3, 1 / 3, 1 / 4, 1 / 5, 1 / 6],
  downShare: 1 / 6,
  smallGroup: 5,
  inactiveWeeks: 2,
};

export const leagueOf = (cfg: GymConfig): LeagueConfig => cfg.league ?? DEFAULT_LEAGUE;

/** Off in DEFAULT_CONFIG: a gym plays by it once its config has `handicap`. */
export const HANDICAP: Handicap = { base: 100, perGrade: 10, perLevel: 7, onTry: [30, 20, 10], step: 10, floor: 10, best: 3 };

export const DEFAULT_CONFIG: GymConfig = {
  tierBands: [
    { tier: 'BASE', min: 0, max: 2 },
    { tier: 'CORE', min: 3, max: 4 },
    { tier: 'PRIME', min: 5, max: 7 },
    { tier: 'APEX', min: 8, max: null },
  ],
  points: { atTier: 100, flash: 120, stretch: 130, warmup: 25, warmupCapPerWall: 2 },
  shieldHours: 96,
  fadePerDay: 0, // a capture lasts until the wall is stripped (owner, 2026-12-02)
  contestedWithinPoints: 100,
  contestedWindowHours: 48,
  crew: { repeatShare: 0.3, repeatTaper: [1, 1, 0.7, 0.5, 0.35], repeatRefreshDays: 7 },
  placement: { nth: 4, windowDays: 60, demotionLockDays: 30 },
  fresh: { minTarget: 10, medianFactor: 0.6, autoCompleteHours: 72 },
  bank: { poolPerClimb: 100, sharedPct: 0.7, champPct: 0.3, eligibilityPct: 0.5 },
  geo: { radiusM: 150, maxAccuracyCreditM: 100 },
  limits: { sendsPerHour: 30, logsPerMinute: 5, maxBackdateHours: 24 },
  outlier: { tierJump: 2, holdHours: 24 },
  resetRemovedPct: 0.5,
  xpPerSend: 10,
  xpPerHeldPiece: 10,
  comebackAfterDays: 21,
  captureXp: { piece: 15, wall: 30 },
  bounties: {
    holdPerTier: 2,
    climbPerTier: 2,
    holdXp: 40,
    climbXp: 50,
    shareXp: 10,
    claimCapPerWeek: 2,
    mysteryDraw: [
      { xp: 25, weight: 40 },
      { xp: 50, weight: 35 },
      { xp: 100, weight: 20 },
      { xp: 150, weight: 5 },
    ],
  },
  regionThresholdPx: 40,
  league: DEFAULT_LEAGUE,
  characters: false,
  styles: {
    byTag: {
      slab: 'SLAB', crimp: 'CRIMP', crimps: 'CRIMP', overhang: 'OVERHANG',
      compression: 'COMPRESSION', dyno: 'DYNAMIC', dynamic: 'DYNAMIC', coordination: 'DYNAMIC',
    },
    byWall: {},
  },
};
