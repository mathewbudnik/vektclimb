// Words for tries and projects, shared by the counter, the rows and the tick moment.
import { ordinal } from '../log/TickRows';

export const triesText = (n: number): string => (n === 0 ? 'Not tried' : n === 1 ? '1 try' : `${n} tries`);

/** "Flash · first try" or "Sent on the 6th try"; null when the try count is unknown. */
export function sentOnTryText(n: number | null, flash: boolean): string | null {
  if (flash) return 'Flash · first try';
  return n !== null && n >= 2 ? `Sent on the ${ordinal(n)} try` : null;
}

/** The small meta line on a climb row: "Project · 5 tries", "5 tries", "Project", or nothing. */
export function rowMeta(state?: { tries: number; project: boolean }): string | null {
  if (!state) return null;
  const tries = state.tries > 0 ? triesText(state.tries) : null;
  if (state.project) return tries ? `Project · ${tries}` : 'Project';
  return tries;
}

/**
 * The tick moment's "Tries" facts: one per send whose try is known. The server's sentOnTry wins once it has
 * answered (null means unknown there too); before that, a flash is the first try and N logged tries make N + 1.
 */
export function tickTries(
  sends: { clientId: string; grade: string; flash: boolean; tries?: number; project?: boolean }[],
  accepted?: { clientId: string; sentOnTry?: number | null }[],
): { clientId: string; grade: string; text: string; project: boolean }[] {
  const server = new Map((accepted ?? []).filter((a) => a.sentOnTry !== undefined).map((a) => [a.clientId, a.sentOnTry ?? null]));
  return sends.flatMap((s) => {
    const local = s.flash ? 1 : s.tries && s.tries > 0 ? s.tries + 1 : null;
    // Once the server has answered, its count alone decides: a local flash it counted as a later try is not a flash.
    const answered = server.has(s.clientId);
    const n = answered ? (server.get(s.clientId) ?? null) : local;
    const text = sentOnTryText(n, answered ? n === 1 : s.flash);
    return text ? [{ clientId: s.clientId, grade: s.grade, text, project: s.project ?? false }] : [];
  });
}
