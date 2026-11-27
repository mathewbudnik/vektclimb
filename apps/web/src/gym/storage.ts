// The remembered gym and how many times the first-run question was dismissed. Storage can be
// blocked (private windows, cleared site data), so every access is wrapped.
import { isGymSlug, type GymSlug } from '@vekt/shared';

const GYM_KEY = 'vekt.gym';
const ASKED_KEY = 'vekt.gymAsked';

export function readGym(): GymSlug | null {
  try {
    const stored = localStorage.getItem(GYM_KEY);
    return isGymSlug(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function writeGym(slug: GymSlug): void {
  try {
    localStorage.setItem(GYM_KEY, slug);
  } catch {
    // Not remembered; the gym still holds for this visit.
  }
}

export function readAskCount(): number {
  try {
    const n = Number(localStorage.getItem(ASKED_KEY));
    return Number.isInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function bumpAskCount(): void {
  try {
    localStorage.setItem(ASKED_KEY, String(readAskCount() + 1));
  } catch {
    // Not counted; the question may show once more.
  }
}
