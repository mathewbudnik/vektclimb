// What a sweep's new inbox items read as on the lock screen (spec C2 push notifications): one push per kind,
// the inbox's own titles, and where a tap opens.
import { SOCIAL_KINDS, type InboxItem } from '@vekt/shared';
import type { SourcedItem } from '../inbox/items';
import { safeZone } from './newSetDue';

export type Push = {
  kind: InboxItem['kind'];
  ids: string[];
  payload: { title: 'VEKT'; body: string; url: string; tag: string };
};

/** Comments, replies, Respect, follows and friends' grades: from other climbers, not tied to a gym's map. */
export const isSocial = (kind: InboxItem['kind']): boolean => (SOCIAL_KINDS as readonly string[]).includes(kind);

const QUIET_FROM_HOUR = 22;
const QUIET_UNTIL_HOUR = 8;

/** Gym names in first-seen order: "A", "A and B", "A, B and C". */
const joinNames = (names: string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

const bodyOf = (kind: InboxItem['kind'], items: SourcedItem[], gymNames: Map<string, string>): string => {
  const first = items[0]!;
  const nameOf = (slug: string) => gymNames.get(slug) ?? slug;
  if (kind === 'new_set') {
    if (items.length === 1) return first.detail ? `${first.title}: ${first.detail}` : first.title;
    return `${items.length} new sets at ${joinNames([...new Set(items.map((i) => nameOf(i.gymSlug)))])}`;
  }
  if (items.length === 1) return (kind === 'league_week' || kind === 'bounty_paid') && first.detail ? `${first.title} · ${first.detail}` : first.title;
  return `${first.title} and ${items.length - 1} more`;
};

/** Where a push, or a tap on the notification, opens. A single wall_taken opens that wall. */
export const urlOf = (kind: InboxItem['kind'], gymSlug: string, group: SourcedItem[]): string => {
  if (isSocial(kind)) return group.length === 1 ? (group[0]!.url ?? '/inbox') : '/inbox';
  if (kind === 'crew_send') return '/inbox';
  if (kind === 'league_week') return `/stack?gym=${gymSlug}`;
  const wallId = group[0]!.wallId;
  if (kind === 'new_set') {
    if (new Set(group.map((i) => i.gymSlug)).size > 1) return '/inbox';
    if (group.length === 1 && wallId) return `/?gym=${gymSlug}&wall=${encodeURIComponent(wallId)}`;
    return `/?gym=${gymSlug}`;
  }
  if (kind === 'wall_taken' && group.length === 1 && wallId) return `/?gym=${gymSlug}&wall=${encodeURIComponent(wallId)}`;
  return `/?gym=${gymSlug}`;
};

/** Items come newest first; each push leads with its kind's newest item. */
export const composePushes = (items: SourcedItem[], ctx: { gymNames: Map<string, string> }): Push[] => {
  const byKind = new Map<InboxItem['kind'], SourcedItem[]>();
  for (const item of items) byKind.set(item.kind, [...(byKind.get(item.kind) ?? []), item]);
  return [...byKind].map(([kind, group]) => {
    const gymSlug = group[0]!.gymSlug;
    const perGym = kind !== 'wall_taken' && kind !== 'new_set' && kind !== 'crew_send' && !isSocial(kind);
    return {
      kind,
      ids: group.map((i) => i.id),
      payload: {
        title: 'VEKT',
        body: bodyOf(kind, group, ctx.gymNames),
        url: urlOf(kind, gymSlug, group),
        tag: perGym ? `${kind}:${gymSlug}` : kind,
      },
    };
  });
};

/** 22:00 up to (not including) 08:00 in `timeZone`. */
export const isQuiet = (now: number, timeZone: string): boolean => {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: safeZone(timeZone), hour: 'numeric', hourCycle: 'h23' }).format(now));
  return hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR;
};
