// The "last visit" mark that the since-last-visit replay starts from, one per gym.
import { DEFAULT_GYM, type GymSlug } from '@vekt/shared';

/** The mark from before gyms had their own: it was Silver Street's. */
export const LEGACY_LAST_VISIT_KEY = 'vekt.lastVisit';
export const lastVisitKey = (gym: GymSlug) => `${LEGACY_LAST_VISIT_KEY}.${gym}`;

const asMs = (raw: string | null) => {
  const v = Number(raw);
  return Number.isFinite(v) && v > 0 ? v : null;
};

export function readLastVisit(gym: GymSlug): number | null {
  try {
    return asMs(localStorage.getItem(lastVisitKey(gym))) ?? (gym === DEFAULT_GYM ? asMs(localStorage.getItem(LEGACY_LAST_VISIT_KEY)) : null);
  } catch {
    return null;
  }
}

export function writeLastVisit(gym: GymSlug, ms: number) {
  try {
    localStorage.setItem(lastVisitKey(gym), String(ms));
  } catch {
    /* private mode or blocked storage: the replay just starts from the beginning next time */
  }
}

export const replayUrl = (gym: GymSlug, since: number) => `/api/replay?since=${since}&gym=${gym}`;
