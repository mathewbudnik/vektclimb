// Track P's calls (round 4): what is ready on a day, publishing the day, publishing one climb. Kept apart from api.ts.
import { useQuery } from '@tanstack/react-query';
import { DayReadySchema, NotReadySchema, PublishDayResultSchema, SetterClimbSchema, problemsText, type DayReady, type NotReady, type PublishDayResult, type ReadyRow, type SetterClimb } from '@vekt/shared';
import { SetterError, call } from './api';
import { nClimbs } from './grades';

export const READY_KEY = (slug: string, date: string) => ['setter', 'ready', slug, date] as const;

/** A publish refused because climbs aren't ready: each one named, with what it is missing. */
export class NotReadyError extends Error {
  constructor(readonly climbs: NotReady['climbs']) {
    super('not_ready');
  }
}

/** A POST whose refusal may name climbs (409 `not_ready`); other refusals are SetterErrors, as `call` throws them. */
async function post(path: string, body: unknown = {}): Promise<unknown> {
  const res = await fetch(`/api/setter${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => null)) as { error?: string; holders?: string[]; holder?: string } | null;
  if (res.ok) return json;
  const named = NotReadySchema.safeParse(json);
  if (named.success) throw new NotReadyError(named.data.climbs);
  throw new SetterError(res.status, json?.error ?? `http_${res.status}`, json?.holders, json?.holder);
}

/** The day's readiness. `poll` re-reads it every 10 s while the tab is visible (the fix list). */
export const useDayReady = (slug: string, date: string, { poll = false }: { poll?: boolean } = {}) =>
  useQuery({
    queryKey: READY_KEY(slug, date),
    queryFn: async (): Promise<DayReady> => DayReadySchema.parse(await call('GET', `/gyms/${slug}/day/${date}/ready`)),
    enabled: date !== '',
    retry: false,
    refetchInterval: poll ? 10_000 : false,
    refetchIntervalInBackground: false,
  });

export const publishDay = async (slug: string, date: string): Promise<PublishDayResult> => PublishDayResultSchema.parse(await post(`/gyms/${slug}/day/${date}/publish`));
export const publishClimb = async (id: string): Promise<SetterClimb> => SetterClimbSchema.parse(await post(`/climbs/${id}/publish`));
/** The wall screen's publish; a climb with no grade or colour refuses it by name. */
/** The map board's publish of one wall: refused not_ready, with nothing written, if any boulder on it is no longer finished. */
export const publishFinishedWall = (setId: string) => post(`/sets/${setId}/publish`, { allFinished: true });
export const publishWall = (setId: string, finishedOnly: boolean) => post(`/sets/${setId}/publish`, finishedOnly ? { finishedOnly: true } : {});

export type ReadyCounts = {
  walls: string[]; // planned walls that would go live
  climbs: number; // climbs one press would put on the map
  staying: string[]; // planned walls with nothing ready
  notReady: number; // climbs of planned walls that would be kept back
  unpublished: number; // climbs of walls already up that are not on the map
};

export function readyCounts(r: DayReady): ReadyCounts {
  const planned = r.walls.filter((w) => w.status === 'pending');
  return {
    walls: planned.filter((w) => w.ready > 0).map((w) => w.wallName),
    climbs: planned.reduce((n, w) => n + w.ready, 0),
    staying: planned.filter((w) => w.ready === 0).map((w) => w.wallName),
    notReady: planned.reduce((n, w) => n + w.problems.filter((p) => p.problems.length > 0).length, 0),
    unpublished: r.walls.filter((w) => w.status === 'current').reduce((n, w) => n + w.problems.length, 0),
  };
}

/** The line that leads to the fix list: what is off the map once the day is up, else what isn't ready; null when nothing is. */
export const fixLine = (c: ReadyCounts): { text: string; urgent: boolean } | null =>
  c.unpublished > 0 ? { text: `${nClimbs(c.unpublished)} not published`, urgent: true } : c.notReady > 0 ? { text: `${nClimbs(c.notReady)} not ready`, urgent: false } : null;

/** "Not published: purple V? has no grade." for a refused publish; null for any other error. */
export const notReadyLine = (e: unknown): string | null =>
  e instanceof NotReadyError
    ? `Not published: ${e.climbs.map((c) => `${c.text} ${c.problems[0] === 'not_complete' && c.problems.length === 1 ? 'is' : 'has'} ${problemsText(c.problems)}`).join('; ')}.`
    : null;

/** Where a fix-list row leads: the finish sheet, or, when its grade or colour is missing, the place that can set one. */
export const rowTarget = (row: ReadyRow, status: 'pending' | 'current'): 'sheet' | 'plan' | 'editor' =>
  row.problems.some((p) => p === 'no_grade' || p === 'no_colour') ? (status === 'pending' ? 'plan' : 'editor') : 'sheet';
