// Tag mode on the zone page: pick one tag, then tap every climb that has it. A tap shows at once (`pending`) and is sent
// on its own (or kept on the phone with no signal, as status changes are); the wall keeps polling, and each read drops
// the taps the server now agrees with.
import type { QueryClient } from '@tanstack/react-query';
import type { BulkTag, BulkTagResult, SetterTag, SetterWall } from '@vekt/shared';
import { SetterError } from '../api';
import { tagNotice } from '../entry';
import { sendOrQueue } from '../live/offlineQueue';
import { tagName } from '../tags';

/** Climb id → has the tag after the tap. */
export type Pending = Map<string, boolean>;
export type TagMode = { tag: string | null; pending: Pending };
type Tagged = { id: string; tags: string[] };

export const hasTag = (climb: Tagged, tag: string, pending: Pending): boolean => pending.get(climb.id) ?? climb.tags.includes(tag);

/** Drops the taps the server now agrees with, and any tap whose call finished before this read was sent (`sentAfter`:
 *  a time the read is known to have been sent after) even if the read disagrees: someone else changed the tag since,
 *  and the read is the truth. A climb missing from `climbs` keeps its entry. Same map when nothing drops. */
export function settle(pending: Pending, climbs: Tagged[], tag: string, { sentAfter = 0, finishedAt = () => undefined }: { sentAfter?: number; finishedAt?: (id: string) => number | undefined } = {}): Pending {
  const done = (id: string) => {
    const at = finishedAt(id);
    return at !== undefined && sentAfter > at;
  };
  const agreed = climbs.filter((c) => pending.has(c.id) && (c.tags.includes(tag) === pending.get(c.id) || done(c.id))).map((c) => c.id);
  if (agreed.length === 0) return pending;
  const next = new Map(pending);
  for (const id of agreed) next.delete(id);
  return next;
}

/** Picking the tag already picked keeps its taps; another tag starts with none. */
export const pickTag = (mode: TagMode, tag: string): TagMode => (mode.tag === tag ? mode : { tag, pending: new Map() });

/** A card's checkbox label in tag mode, once a tag is picked; `climb` is climbName's "Red V4 on Hummingbird 7". */
export const tagModeLabel = (tag: string, tags: SetterTag[], climb: string): string => `Tag ${climb} with ${tagName(tags, tag)}`;

/** The tag mode bar's line for a tap that didn't save. */
export const tapFailLine = (tag: string, climb: string): string => `Couldn’t tag ${climb} with ${tag}. Tap it again.`;

/** The line for a tag refused because the climb has the most tags a climb can have. */
export const tapFullLine = (climb: string): string => `${climb} already has 30 tags.`;

/** The bulk Tag sheet's line for a refused save: the climb that would pass 30 tags, a tag removed meanwhile, else the
 *  general line. `climbs` are the picked ones, named. */
export function bulkTagLine(e: unknown, climbs: { name: string; tags: string[] }[], add: string[]): string {
  if (e instanceof SetterError && e.status === 400 && e.field === 'tags') {
    const full = climbs.find((c) => new Set([...c.tags, ...add]).size > 30);
    return full ? tapFullLine(full.name) : 'A climb would have more than 30 tags.';
  }
  if (e instanceof SetterError && e.code === 'unknown_tag') return 'That tag was removed. Reload the tags and try again.';
  return 'That didn’t go through. Reload and try again.';
}

/** Undoes a failed tap: the card goes back to what the server says, unless a later tap has changed it since. */
export function revert(pending: Pending, id: string, on: boolean): Pending {
  if (pending.get(id) !== on) return pending;
  const next = new Map(pending);
  next.delete(id);
  return next;
}

/** `queued`: kept on the phone until there's a connection. `notice`: the line for a skipped climb; null when the call
 *  itself failed. `full`: refused because the climb already has 30 tags. */
export type TapOutcome = { ok: true; queued: boolean } | { ok: false; notice: string | null; full?: boolean };
/** What sendOrQueue answers. */
export type Sent = { queued: true } | { queued: false; result: BulkTagResult };

/** Sends a tap now, or keeps it on the phone when there's no connection. `what` and `climb` name it in the offline list. */
export const sendTap = (body: BulkTag, about: { what: string; climb: string; slug: string }): Promise<Sent> =>
  sendOrQueue<BulkTagResult>({ method: 'POST', path: '/climbs/tag', body, climbId: body.ids[0]!, ...about });

/** Sends each tap as its own call; calls for one climb go one after another. `onSaved` gets each saved answer before
 *  the tap counts as finished, so the page's copy of the climb is up to date before a read can settle the tap. A tap
 *  kept on the phone never counts as finished: only a read that agrees with it settles it. */
export function createTapper(send: (body: BulkTag) => Promise<Sent>, { onSaved }: { onSaved?: (res: BulkTagResult) => void } = {}) {
  const chains = new Map<string, Promise<TapOutcome>>();
  const finished = new Map<string, number>();
  return {
    busy: (id: string) => chains.has(id),
    /** When the last call for the climb finished. */
    finishedAt: (id: string) => finished.get(id),
    /** A tap on a card in `shown`: the new pending at once and the call's outcome later. Null when the tap does nothing. */
    tap(mode: TagMode, climb: Tagged, shown: ReadonlySet<string>): { pending: Pending; on: boolean; done: Promise<TapOutcome> } | null {
      const { tag } = mode;
      if (tag === null || !shown.has(climb.id)) return null;
      const on = !hasTag(climb, tag, mode.pending);
      const body = { ids: [climb.id], add: on ? [tag] : [], remove: on ? [] : [tag] };
      const done = (chains.get(climb.id) ?? Promise.resolve()).then(() => send(body)).then(
        (sent): TapOutcome => {
          if (sent.queued) return { ok: true, queued: true };
          // The save landed whatever the page does with it: a throw here must not turn the tap into a failure.
          try {
            onSaved?.(sent.result);
          } catch {
            /* the next read brings the cache up to date */
          }
          return sent.result.skipped.some((s) => s.id === climb.id) ? { ok: false, notice: tagNotice(sent.result) } : { ok: true, queued: false };
        },
        (e): TapOutcome => ({ ok: false, notice: null, full: e instanceof SetterError && e.status === 400 && e.field === 'tags' }),
      );
      chains.set(climb.id, done);
      void done.then((out) => {
        if (chains.get(climb.id) !== done) return;
        chains.delete(climb.id);
        if (out.ok && out.queued) finished.delete(climb.id);
        else finished.set(climb.id, Date.now());
      });
      return { pending: new Map(mode.pending).set(climb.id, on), on, done };
    },
  };
}

/** The wall with each saved climb's new version and tags, in whichever of the current and planned sets holds it. A cached
 *  climb already at that version or newer (a read brought in someone else's edit) is kept. The same wall when nothing
 *  changes. */
export function withSavedTags(wall: SetterWall, saved: BulkTagResult['saved']): SetterWall {
  const byId = new Map(saved.map((x) => [x.id, x]));
  const newer = (c: { id: string; version: number }) => byId.has(c.id) && byId.get(c.id)!.version > c.version;
  const patch = (set: SetterWall['current']) => {
    if (!set || !set.climbs.some(newer)) return set;
    return { ...set, climbs: set.climbs.map((c) => (newer(c) ? { ...c, version: byId.get(c.id)!.version, tags: byId.get(c.id)!.tags } : c)) };
  };
  const current = patch(wall.current);
  const pending = patch(wall.pending);
  return current === wall.current && pending === wall.pending ? wall : { ...wall, current, pending };
}

/** Puts saved climbs into every cached read of a wall. A poll on its way is cancelled (it may have left before the save),
 *  and each read keeps its time, so tag mode doesn't take the write for a new read of the server. */
export function writeSavedTags(qc: QueryClient, saved: BulkTagResult['saved']): void {
  if (saved.length === 0) return;
  for (const [key, wall] of qc.getQueriesData<SetterWall>({ queryKey: ['setter', 'wall'] })) {
    if (!wall) continue;
    const next = withSavedTags(wall, saved);
    if (next === wall) continue;
    void qc.cancelQueries({ queryKey: key, exact: true });
    qc.setQueryData(key, next, { updatedAt: qc.getQueryState(key)?.dataUpdatedAt });
  }
}
