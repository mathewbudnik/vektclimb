// The one map send that is waiting out its Undo window. The server cannot take a send back (deleting one hides it from
// history but keeps its XP and territory), so Undo works by not posting yet: on release the send is written here, in
// localStorage (synchronous, so a killed tab keeps it), and it is posted after UNDO_MS. The server dedupes on clientId,
// so posting a leftover record a second time is harmless.

/** How long a map send waits, with Undo showing, before it is posted. */
export const UNDO_MS = 6000;
/** How long the bar shows what the send did, once the server has answered. */
export const RESULT_MS = 4000;
export const HELD_KEY = 'vekt.heldSend';

export type HeldSend = {
  userId: string;
  gym: string;
  clientId: string;
  climbId: string;
  wallId: string;
  wallName: string;
  grade: string;
  isFlash: boolean;
  tries: number;
  tappedAt: number;
};

const isHeld = (v: unknown): v is HeldSend => {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    ['userId', 'gym', 'clientId', 'climbId', 'wallId', 'wallName', 'grade'].every((k) => typeof r[k] === 'string') &&
    typeof r.isFlash === 'boolean' &&
    typeof r.tries === 'number' &&
    typeof r.tappedAt === 'number'
  );
};

/** The stored record; junk, nothing stored or blocked storage all read as null. */
export function readHeld(): HeldSend | null {
  try {
    const raw = localStorage.getItem(HELD_KEY);
    if (!raw) return null;
    const v: unknown = JSON.parse(raw);
    return isHeld(v) ? v : null;
  } catch {
    return null;
  }
}

/** Never throws: with blocked storage the send is simply not kept across a killed tab. */
export function writeHeld(h: HeldSend): void {
  try {
    localStorage.setItem(HELD_KEY, JSON.stringify(h));
  } catch {
    /* storage blocked or full */
  }
}

/** Clears the record only if it is this send's: a newer held send must not lose its record to an older one's answer. */
export function clearHeld(clientId: string): void {
  try {
    if (readHeld()?.clientId === clientId) localStorage.removeItem(HELD_KEY);
  } catch {
    /* storage blocked */
  }
}
