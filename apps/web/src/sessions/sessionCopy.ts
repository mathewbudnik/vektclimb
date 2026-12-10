// Words for a session's tries: the Sessions list on You and the climbs on the session page.
import { ordinal } from '../log/TickRows';
import { triesText } from '../projects/copy';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "The Arch, Cave · 4 sends · 1 flash · 7 tries". A day with only tries reads "Cave · 6 tries". */
export function sessionLine(s: { walls: string[]; sends: number; flashes: number; tries?: number }): string {
  const parts = [
    s.walls.length > 0 ? s.walls.join(', ') : null,
    s.sends > 0 ? plural(s.sends, 'send') : null,
    s.flashes > 0 ? plural(s.flashes, 'flash', 'flashes') : null,
    s.tries ? triesText(s.tries) : null,
  ];
  return parts.filter((p) => p !== null).join(' · ');
}

const SHOWN = 2;

/** "V6 on the 5th try · V3 on the 2nd try · 1 more": sends that took more than one try, in list order. null with none. */
export function sentOnTryLine(climbs: { grade: string; sentOnTry?: number | null }[]): string | null {
  const worked = climbs.filter((c) => c.sentOnTry != null && c.sentOnTry >= 2);
  if (worked.length === 0) return null;
  const shown = worked.slice(0, SHOWN).map((c) => `${c.grade} on the ${ordinal(c.sentOnTry!)} try`);
  const more = worked.length - SHOWN;
  return [...shown, ...(more > 0 ? [`${more} more`] : [])].join(' · ');
}

/** The note on a session page climb: "Flash", "4th try", or nothing. */
export const climbTryNote = (c: { flash: boolean; sentOnTry?: number | null }): string =>
  c.flash ? 'Flash' : c.sentOnTry != null && c.sentOnTry >= 2 ? `${ordinal(c.sentOnTry)} try` : '';

/** The one game-aware line on the delete confirm: only with the game on and a send that was scored. */
export const deleteNote = (gameOn: boolean, scored: boolean): string | null => (gameOn && scored ? 'Points and walls it took stay as they are.' : null);
