// The map sends waiting out their Undo window (usually one). The server cannot take a send back (deleting one hides it from
// history but keeps its XP and territory), so Undo works by not posting yet: on release each send is written here, in
// localStorage (synchronous, so a killed tab keeps it), and it is posted after UNDO_MS. The server dedupes on clientId,
// so posting a leftover record a second time is harmless.

/** How long a map send waits, with Undo showing, before it is posted. */
export const UNDO_MS = 6000;
/** How long the bar shows what the send did, once the server has answered. */
export const RESULT_MS = 4000;
/** The same when the answer carries a notice: it can run to six lines on a phone, so it stays longer. */
export const NOTICE_MS = 9000;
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

/** Every stored record. Junk, nothing stored or blocked storage read as none; a single object (older format) as one. */
export function readHeldAll(): HeldSend[] {
  try {
    const raw = localStorage.getItem(HELD_KEY);
    if (!raw) return [];
    const v: unknown = JSON.parse(raw);
    return (Array.isArray(v) ? v : [v]).filter(isHeld);
  } catch {
    return [];
  }
}

const save = (all: HeldSend[]) => {
  if (all.length === 0) localStorage.removeItem(HELD_KEY);
  else localStorage.setItem(HELD_KEY, JSON.stringify(all));
};

/** Adds a record (replacing one with the same clientId). Never throws: with blocked storage the send is not kept across a killed tab. */
export function writeHeld(h: HeldSend): void {
  try {
    save([...readHeldAll().filter((r) => r.clientId !== h.clientId), h]);
  } catch {
    /* storage blocked or full */
  }
}

/** Removes only this send's record: other held sends (another gym's, a newer one) keep theirs. */
export function clearHeld(clientId: string): void {
  try {
    const all = readHeldAll();
    if (all.some((r) => r.clientId === clientId)) save(all.filter((r) => r.clientId !== clientId));
  } catch {
    /* storage blocked */
  }
}
