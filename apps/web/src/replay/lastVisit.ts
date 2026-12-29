// The "last visit" mark that the since-last-visit replay starts from, one per gym.
import { DEFAULT_GYM, type GymSlug, type ReplayEvent } from '@vekt/shared';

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

export const replayUrl = (gym: GymSlug, since: number, wall?: string) => `/api/replay?since=${since}&gym=${gym}${wall ? `&wall=${encodeURIComponent(wall)}` : ''}`;

/** What changed for me at a gym since `since`, newest first. With a wall: only when I gained or lost it. */
export async function fetchReplay(gym: GymSlug, since: number, wall?: string): Promise<ReplayEvent[]> {
  const res = await fetch(replayUrl(gym, since, wall), { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/replay → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.ReplaySchema.parse(await res.json()).events;
}
