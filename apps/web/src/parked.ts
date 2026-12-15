// Parked features (owner scope cut 2026-12-14), read from the one list in @vekt/shared.
// localStorage `vekt.unpark` (comma list, e.g. "crews") switches single features back on for tests and e2e.
import { isParked, type ParkedFeature } from '@vekt/shared/parked';

const UNPARK_KEY = 'vekt.unpark';

function unparked(): string[] {
  try {
    return (localStorage.getItem(UNPARK_KEY) ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  } catch {
    return []; // storage can be blocked
  }
}

export const parked = (feature: ParkedFeature): boolean => isParked(feature, unparked());
