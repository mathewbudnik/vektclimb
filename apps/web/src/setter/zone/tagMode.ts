// Tag mode on the zone page: pick one tag, then tap every climb that has it. A tap shows at once (`pending`) and is sent
// on its own; the wall keeps polling, and each read drops the taps the server now agrees with.
import type { BulkTag, BulkTagResult } from '@vekt/shared';
import { tagNotice } from '../entry';

/** Climb id → has the tag after the tap. */
export type Pending = Map<string, boolean>;
export type TagMode = { tag: string | null; pending: Pending };
type Tagged = { id: string; tags: string[] };

export const hasTag = (climb: Tagged, tag: string, pending: Pending): boolean => pending.get(climb.id) ?? climb.tags.includes(tag);

/** Drops the taps the server now agrees with. A climb missing from `climbs` keeps its entry. Same map when nothing drops. */
export function settle(pending: Pending, climbs: Tagged[], tag: string): Pending {
  const agreed = climbs.filter((c) => pending.has(c.id) && c.tags.includes(tag) === pending.get(c.id)).map((c) => c.id);
  if (agreed.length === 0) return pending;
  const next = new Map(pending);
  for (const id of agreed) next.delete(id);
  return next;
}

/** Undoes a failed tap: the card goes back to what the server says, unless a later tap has changed it since. */
export function revert(pending: Pending, id: string, on: boolean): Pending {
  if (pending.get(id) !== on) return pending;
  const next = new Map(pending);
  next.delete(id);
  return next;
}

/** `notice`: the line for a skipped climb; null when the call itself failed. */
export type TapOutcome = { ok: true } | { ok: false; notice: string | null };

/** Sends each tap as its own call; calls for one climb go one after another. */
export function createTapper(send: (body: BulkTag) => Promise<BulkTagResult>) {
  const chains = new Map<string, Promise<TapOutcome>>();
  return {
    busy: (id: string) => chains.has(id),
    /** A tap on a card in `shown`: the new pending at once and the call's outcome later. Null when the tap does nothing. */
    tap(mode: TagMode, climb: Tagged, shown: ReadonlySet<string>): { pending: Pending; on: boolean; done: Promise<TapOutcome> } | null {
      const { tag } = mode;
      if (tag === null || !shown.has(climb.id)) return null;
      const on = !hasTag(climb, tag, mode.pending);
      const body = { ids: [climb.id], add: on ? [tag] : [], remove: on ? [] : [tag] };
      const done = (chains.get(climb.id) ?? Promise.resolve()).then(() => send(body)).then(
        (res): TapOutcome => (res.skipped.some((s) => s.id === climb.id) ? { ok: false, notice: tagNotice(res) } : { ok: true }),
        (): TapOutcome => ({ ok: false, notice: null }),
      );
      chains.set(climb.id, done);
      void done.then(() => {
        if (chains.get(climb.id) === done) chains.delete(climb.id);
      });
      return { pending: new Map(mode.pending).set(climb.id, on), on, done };
    },
  };
}
