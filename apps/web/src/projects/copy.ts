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
