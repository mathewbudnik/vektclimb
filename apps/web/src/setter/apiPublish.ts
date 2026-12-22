// Track P's calls (round 4): publishing a wall, and what a refusal names. Kept apart from api.ts.
import { NotReadySchema, problemsText, type NotReady } from '@vekt/shared';
import { SetterError } from './api';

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

/** The wall screen's publish; a climb with no grade or colour refuses it by name. */
/** The map board's publish of one wall: refused not_ready, with nothing written, if any boulder on it is no longer finished. */
export const publishFinishedWall = (setId: string) => post(`/sets/${setId}/publish`, { allFinished: true });
export const publishWall = (setId: string, finishedOnly: boolean) => post(`/sets/${setId}/publish`, finishedOnly ? { finishedOnly: true } : {});

/** "Not published: purple V? has no grade." for a refused publish; null for any other error. */
export const notReadyLine = (e: unknown): string | null =>
  e instanceof NotReadyError
    ? `Not published: ${e.climbs.map((c) => `${c.text} ${c.problems[0] === 'not_complete' && c.problems.length === 1 ? 'is' : 'has'} ${problemsText(c.problems)}`).join('; ')}.`
    : null;
