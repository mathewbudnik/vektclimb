// Reset plan on the setter map (owner 2026-12-18: "I need a better way to reset plans"): one row in the day chip's menu
// for the plan on screen, and one more, only when there are any, for walls left with an earlier day's plan or with no
// climbs up. Pressing either reads how the walls stand, asks once in plain words, and sends exactly what was asked about,
// so a wall that changed meanwhile is refused (the worker's setter/resetPlan.ts).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { ResetWallsSchema, type ResetPlan, type ResetWall } from '@vekt/shared';
import { ask } from '../../design/confirm';
import type { GlassMenuItem } from '../../design/GlassMenu';
import { KEYS, SetterError, call } from '../api';
import { dayLabel } from '../calendar';
import { nClimbs } from '../grades';

const listed = (parts: string[]): string => (parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);
const nWalls = (n: number) => `${n} ${n === 1 ? 'wall' : 'walls'}`;

/** "Hummingbird 7, 8 and 9" for walls of one structure, else each by its full name. */
export function namesOf(names: string[]): string {
  const split = names.map((n) => /^(.+) (\d+)$/.exec(n));
  const first = split[0]?.[1];
  return first && split.every((m) => m?.[1] === first) ? `${first} ${listed(split.map((m) => m![2]!))}` : listed(names);
}

/** The one question before a reset: what goes back up, what is removed and who is told, with the real numbers. */
export function resetAsk(walls: ResetWall[]): string {
  const { ask, says, back } = resetWords(walls);
  return [ask, says, ...(back ? ['Climbers keep their sends. XP paid when the old climbs came down is taken back, and paid when the set really ends.'] : [])].join('\n\n');
}

/** The same, in its parts: the question, what happens, and whether climbs go back up. */
export function resetWords(walls: ResetWall[]): { ask: string; says: string; back: boolean } {
  const sum = (of: (w: ResetWall) => number) => walls.reduce((n, w) => n + of(w), 0);
  const all = namesOf(walls.map((w) => w.name));
  const planned = walls.some((w) => w.setId);
  const back = walls.filter((w) => w.restore);
  const up = sum((w) => w.up);
  const bare = walls.filter((w) => !w.restore && !w.up);
  const boulders = sum((w) => w.boulders);
  const holders = [...new Set(walls.flatMap((w) => w.holders))].sort();
  const says: string[] = [];
  if (back.length) {
    const climbs = back.reduce((n, w) => n + w.restore!.climbs, 0);
    const go = `${climbs} ${climbs === 1 ? 'goes' : 'go'} back up.`;
    says.push(planned ? `${namesOf(back.map((w) => w.name))} ${back.length === 1 ? 'goes back to its' : 'go back to their'} old climbs: ${go}` : go);
  }
  if (up) says.push(`The ${nClimbs(up)} up now ${up === 1 ? 'stays' : 'stay'} up.`);
  if (bare.length) says.push(`${namesOf(bare.map((w) => w.name))} ${bare.length === 1 ? 'has no climbs up and stays' : 'have no climbs up and stay'} that way.`);
  if (boulders) says.push(`${boulders} placed ${boulders === 1 ? 'boulder is' : 'boulders are'} removed.`);
  else if (planned) {
    const sections = sum((w) => w.sections);
    says.push(`No boulders have been placed${sections ? `, but ${sections === 1 ? 'a section is' : `${sections} sections are`} taken` : ''}.`);
  }
  if (holders.length) says.push(`${listed(holders)} ${holders.length === 1 ? 'is' : 'are'} told.`);
  if (walls.some((w) => w.inPlastic)) says.push('The plan was already sent to Plastic, and that copy stays there.');
  return { ask: planned ? `Reset the plan for ${all}?` : `Put the old climbs back on ${all}?`, says: says.join(' '), back: back.length > 0 };
}

/** Why the caller can't reset these walls (the worker's rule: dropping what others hold, or putting climbs back, is a head setter's). */
export function notAllowed(walls: ResetWall[]): string {
  const held = walls.filter((w) => w.holders.length);
  if (held.length) {
    const who = [...new Set(held.flatMap((w) => w.holders))].sort();
    return `${listed(who)} ${who.length === 1 ? 'holds' : 'hold'} part of ${namesOf(held.map((w) => w.name))}, so a head setter has to reset it.`;
  }
  return `${namesOf(walls.map((w) => w.name))} ${walls.length === 1 ? 'has' : 'have'} no climbs up, so a head setter has to put the old ones back.`;
}

export function resetRefusal(e: unknown): string {
  const code = e instanceof SetterError ? e.code : '';
  if (code === 'published') return 'The new set is already up there, so there is no plan to reset.';
  if (code === 'publishing') return 'That wall is being published right now. Look again in a minute.';
  if (code === 'changed') return 'The plan changed while you were looking, so nothing was reset. Try again.';
  if (code === 'not_yours' || code === 'admin_only') return 'A head setter has to reset that.';
  return 'That didn’t go through. Try again.';
}

/** Walls to reset that the day on screen doesn't show: an earlier day's plan, or no climbs up. A plan still to come is neither. */
export const leftOver = (walls: ResetWall[], date: string, today: string): ResetWall[] => walls.filter((w) => w.date !== date && (!!w.restore || (w.date !== null && w.date < today)));

/** The menu's rows: the plan on screen (`planned` walls of it), then the walls left over. */
export const resetRows = (planned: number, others: number): GlassMenuItem[] => [
  ...(planned ? [{ id: 'reset', label: 'Reset plan', detail: nWalls(planned), icon: 'history' as const }] : []),
  ...(others ? [{ id: 'reset-others', label: 'Other walls to reset', detail: nWalls(others), icon: 'arrowRightS' as const }] : []),
];

/** Each wall left over, with why, and all of them at once. */
export const leftOverRows = (walls: ResetWall[]): GlassMenuItem[] => [
  ...walls.map((w) => ({ id: `reset:${w.wallId}`, label: w.name, detail: w.restore ? 'No climbs up' : `Planned ${dayLabel(w.date!, 'weekday')}` })),
  ...(walls.length > 1 ? [{ id: 'reset:all', label: walls.length === 2 ? 'Reset both walls' : `Reset all ${walls.length} walls`, icon: 'history' as const }] : []),
];

/** The walls left over, for the menus, and the press: read, ask, send, and read everything again (the climber map too). */
export function useResetPlan(slug: string, date: string, today: string | undefined) {
  const qc = useQueryClient();
  const read = { queryKey: KEYS.resets(slug), queryFn: async () => ResetWallsSchema.parse(await call('GET', `/gyms/${slug}/plans/reset`)).walls };
  const { data } = useQuery({ ...read, retry: false, refetchInterval: 60_000 });
  const busy = useRef(false);
  const others = leftOver(data ?? [], date, today ?? date);
  const post = (walls: ResetWall[]) => {
    const asked: ResetPlan = { walls: walls.map((w) => ({ wallId: w.wallId, setId: w.setId, boulders: w.boulders, sections: w.sections, restoreId: w.restore?.setId ?? null })) };
    return call('POST', `/gyms/${slug}/plans/reset`, asked);
  };
  const reread = () => {
    void qc.invalidateQueries({ queryKey: ['setter'] });
    void qc.invalidateQueries({ queryKey: ['gym', slug] });
  };
  /** The walls left over, read now, for a screen that asks in its own words (the setting day). */
  const look = async () => leftOver(await qc.fetchQuery({ ...read, staleTime: 0 }), date, today ?? date);
  /** Resets exactly the walls the setter was shown: null once done, else why not. */
  const send = async (walls: ResetWall[]): Promise<string | null> => {
    try {
      await post(walls);
      return null;
    } catch (e) {
      if (!(e instanceof SetterError)) console.error(e);
      return resetRefusal(e);
    } finally {
      reread();
    }
  };
  /** True once the walls are reset. */
  const reset = async (wallIds: string[]): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    try {
      const walls = (await qc.fetchQuery({ ...read, staleTime: 0 })).filter((w) => wallIds.includes(w.wallId));
      if (!walls.length) return true; // someone reset them first
      const not = walls.filter((w) => !w.allowed);
      if (not.length) {
        await ask(notAllowed(not), { yes: 'OK' });
        return false;
      }
      if (!(await ask(resetAsk(walls), { yes: 'Reset', no: 'Cancel', destructive: true }))) return false;
      await post(walls);
      return true;
    } catch (e) {
      if (!(e instanceof SetterError)) console.error(e);
      void ask(resetRefusal(e), { yes: 'OK' });
      return false;
    } finally {
      busy.current = false;
      reread();
    }
  };
  /** A pick in a menu of `leftOverRows`. */
  const resetOthers = (id: string) => reset(id === 'reset:all' ? others.map((w) => w.wallId) : [id.slice(6)]);
  return { others, reset, resetOthers, look, send };
}
