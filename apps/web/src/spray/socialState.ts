// The pure parts of the problem page's social side: the log request, who may flash, the tick, optimistic like and vote state,
// the vote chips' arrow keys and how pages of comments merge. No React, no game wording.
import { MAX_BOULDER_GRADE, type SprayComment, type SprayCommentsPage, type SprayLikeAnswer, type SprayLogCreate, type SprayLogResult, type SpraySocial, type SprayVoteAnswer } from '@vekt/shared';
import { GYM_TZ } from '../feed/cards/parts';
import { gymToday, type LogWhen } from '../log/checkIn';
import type { PendingLog } from './logQueue';
import { sentLine } from './socialCopy';

export const VOTE_GRADES: readonly number[] = Array.from({ length: MAX_BOULDER_GRADE + 1 }, (_, i) => i);

/**
 * The request for one tap. It always carries the gym's day of the tap (`now`), so a log that waits on the phone past midnight still
 * lands on the day it was tapped. An earlier day is sent as picked.
 */
export function logBody(i: { clientId: string; result: SprayLogResult; when: LogWhen; now: number }): SprayLogCreate {
  return { clientId: i.clientId, result: i.result, day: i.when === 'today' ? gymToday(GYM_TZ, i.now) : i.when };
}

/** Which vote control a climber gets on the page: Vote, or Change vote with a way to take it back. null when they can't vote. */
export function voteControls(you: Pick<SpraySocial['you'], 'canVote' | 'vote'>): { label: 'Vote' | 'Change vote'; canRemove: boolean } | null {
  if (!you.canVote) return null;
  return you.vote === null ? { label: 'Vote', canRemove: false } : { label: 'Change vote', canRemove: true };
}

/** The try-count box keeps whole numbers only. */
export const wholeNumber = (text: string): string => text.replace(/\D/g, '');

/** Flash is offered only with no log of yours on the problem, sent or waiting on this phone. */
export const canFlash = (social: SpraySocial | undefined, pending: PendingLog[]): boolean => (social?.you.logs.length ?? 0) === 0 && pending.length === 0;

/** What the page shows right after a send or flash. An attempt has no tick. */
export function tickOf(i: { result: SprayLogResult; own: boolean; voted: boolean }): { line: string; askVote: boolean } | null {
  if (i.result === 'attempt') return null;
  return { line: sentLine(i.result), askVote: !i.own && !i.voted };
}

/** The like as the phone shows it before the server answers. Already in that state: nothing moves. */
export function optimisticLike(s: SpraySocial, want: boolean): SpraySocial {
  if (s.you.liked === want) return s;
  return { ...s, likes: Math.max(0, s.likes + (want ? 1 : -1)), you: { ...s.you, liked: want } };
}
export const withLike = (s: SpraySocial, a: SprayLikeAnswer): SpraySocial => ({ ...s, likes: a.likes, you: { ...s.you, liked: a.liked } });
export const withVote = (s: SpraySocial, a: SprayVoteAnswer): SpraySocial => ({ ...s, crowd: a.crowd, you: { ...s.you, vote: a.vote } });

/** The chip to focus after an arrow key (the group wraps), or null for any other key. */
export function radioStep(index: number, key: string, count: number): number | null {
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0;
  return step === 0 ? null : (index + step + count) % count;
}

export type CommentPages = { pages: SprayCommentsPage[]; pageParams: string[] };

/** Every row in page order, a repeated id shown once (a new comment can shift a page boundary). */
export function rowsOf(data: CommentPages | undefined): SprayComment[] {
  if (!data) return [];
  const seen = new Set<string>();
  return data.pages.flatMap((p) => p.items).filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}

const withTotal = (data: CommentPages, total: number, map: (items: SprayComment[], first: boolean) => SprayComment[]): CommentPages => ({
  ...data,
  pages: data.pages.map((p, i) => ({ ...p, total, items: map(p.items, i === 0) })),
});

/** The list with a new comment on top and the total one higher. The same id twice changes nothing. */
export function postedInto(data: CommentPages | undefined, c: SprayComment): CommentPages | undefined {
  if (!data || data.pages.length === 0 || rowsOf(data).some((r) => r.id === c.id)) return data;
  return withTotal(data, (data.pages[0]?.total ?? 0) + 1, (items, first) => (first ? [c, ...items] : items));
}

/** The list without one comment and the total one lower. An id that isn't there changes nothing. */
export function removedFrom(data: CommentPages | undefined, id: string): CommentPages | undefined {
  if (!data || !rowsOf(data).some((r) => r.id === id)) return data;
  return withTotal(data, Math.max(0, (data.pages[0]?.total ?? 1) - 1), (items) => items.filter((r) => r.id !== id));
}

/** The list with one comment replaced by its edited copy. */
export function editedIn(data: CommentPages | undefined, c: SprayComment): CommentPages | undefined {
  if (!data) return data;
  return { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.map((r) => (r.id === c.id ? c : r)) })) };
}
