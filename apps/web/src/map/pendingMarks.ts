// Marks made signed out, kept through sign-in so the climber comes back to the same wall with them still lit.
// localStorage, because Google sign-in leaves the page. Storage can be blocked, so every access is wrapped.

const KEY = 'vekt:pendingMarks';
/** Long enough to sign in and make a profile; a mark older than this is likely from another day at the wall. */
export const PENDING_MAX_AGE_MS = 30 * 60_000;

export type PendingMark = 'sent' | 'flash';
export type PendingMarks = { gym: string; wallId: string; tier: string; marks: Record<string, PendingMark>; at: number };

function read(now: number): PendingMarks | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as PendingMarks | null;
    if (!p || typeof p.wallId !== 'string' || typeof p.marks !== 'object' || now - p.at > PENDING_MAX_AGE_MS) return null;
    return p;
  } catch {
    return null;
  }
}

/** Keeps the marks; none left marked clears what was kept. */
export function savePendingMarks(p: Omit<PendingMarks, 'at'>, now = Date.now()): void {
  try {
    if (Object.keys(p.marks).length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ ...p, at: now }));
  } catch {
    // Not kept; the climber taps them again after signing in.
  }
}

/** The wall to reopen at this gym, if marks are waiting there. */
export const pendingWall = (gym: string, now = Date.now()): string | null => {
  const p = read(now);
  return p && p.gym === gym ? p.wallId : null;
};

/** The marks waiting for this wall and tier. Another tier's rows aren't on screen, so its marks are dropped rather than logged unseen. */
export function pendingMarksFor(gym: string, wallId: string, tier: string, now = Date.now()): Record<string, PendingMark> {
  const p = read(now);
  return p && p.gym === gym && p.wallId === wallId && p.tier === tier ? p.marks : {};
}

export function clearPendingMarks(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
