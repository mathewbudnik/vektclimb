// Wording for retiring a colour.
import { SetterError } from './api';

export const retireAsk = (name: string): string => `Retire ${name.toLowerCase()}? It disappears from new plans. Climbs already up keep it.`;

/** The line after a refused retire; `in_use` names how many climbs still wear the colour. */
export function retireMessage(e: unknown, name: string): string {
  if (e instanceof SetterError && e.code === 'in_use') {
    const n = e.count ?? 0;
    return `${n} ${n === 1 ? 'climb' : 'climbs'} on the walls or in a plan still ${n === 1 ? 'uses' : 'use'} ${name.toLowerCase()}. Strip or change ${n === 1 ? 'it' : 'them'} first.`;
  }
  return 'That didn’t go through. Try again.';
}
