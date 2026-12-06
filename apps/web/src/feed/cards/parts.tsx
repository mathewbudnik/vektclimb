// Pieces every feed card shares: the card shell, the person row, the three stats, and the card's age line.
import { useQueryClient } from '@tanstack/react-query';
import { HIDDEN_GREY, defaultInk, gymInfo, inkHex, type FeedPerson, type FeedResponse, type FeedView, type GymSlug } from '@vekt/shared';
import type { InfiniteData } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { HIDDEN_NAME } from '../../safety/useNameFor';
import { follow } from '../api';
import { feedKey } from '../useFeed';
import { when } from '../time';

export const card = 'flex flex-col gap-3 rounded-xl border border-hair bg-tile px-4 py-3.5';
export const num = 'tabular-nums';
export const quiet = 'text-[13px] text-fg-muted';

/** All three gyms are in Houston; the gym payload carries no zone of its own yet. */
export const GYM_TZ = 'America/Chicago';

export type CardProps<T> = { card: T; view: FeedView; now: number };

export const gymName = (slug: GymSlug) => gymInfo(slug).name;
export const age = (at: number, now: number) => when(at, now, GYM_TZ);

/** Your own colour is always indigo to you; a hidden name is grey; everyone else their ink. */
export const inkOf = (p: FeedPerson, you: boolean): string =>
  you ? 'var(--indigo)' : p.name === HIDDEN_NAME ? HIDDEN_GREY : inkHex(p.ink ?? defaultInk(p.userId));

/** "Comp Wall 15", "Comp Wall 15 and Geo 20", "Comp Wall 15, Geo 20 and Geo 21". */
export const list = (names: string[]): string =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** Swap one card in the cached pages of a view. */
export function patchCard(qc: ReturnType<typeof useQueryClient>, view: FeedView, id: string, fn: (c: FeedResponse['cards'][number]) => FeedResponse['cards'][number]) {
  qc.setQueryData<InfiniteData<FeedResponse>>(feedKey(view), (d) =>
    d && { ...d, pages: d.pages.map((p) => ({ ...p, cards: p.cards.map((c) => (c.id === id ? fn(c) : c)) })) },
  );
}

export function FollowButton({ person }: { person: FeedPerson }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (!person.followable || person.following) return null;
  return (
    <span className="flex shrink-0 flex-col items-end">
      <button
        type="button"
        data-follow={person.userId}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(false);
          try {
            await follow(person.userId);
            await qc.invalidateQueries({ queryKey: ['feed'] });
          } catch {
            setError(true);
          } finally {
            setBusy(false);
          }
        }}
        className="vekt-press min-h-11 rounded-full border border-hair-strong px-4 text-[14px] font-semibold disabled:opacity-40"
      >
        Follow
      </button>
      {error && (
        <span role="alert" className="text-[12px] font-medium">
          Could not follow. Try again.
        </span>
      )}
    </span>
  );
}

/** Ink dot, name and grade, gym and age; the Follow button or a menu at the right. */
export function Who({ person, you, gym, at, now, extra, right }: { person: FeedPerson; you: boolean; gym: GymSlug; at: number; now: number; extra?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="size-9 shrink-0 rounded-full" style={{ background: inkOf(person, you) }} aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-baseline gap-1.5 text-[15px] font-bold">
          <span className="truncate">{you ? 'You' : person.name}</span>
          {person.grade && <span className={`${num} shrink-0 rounded border border-fg/40 px-1 text-[11px] leading-[1.4] font-bold`}>{person.grade}</span>}
          {extra}
        </span>
        <span className={quiet}>
          {gymName(gym)}, {age(at, now)}
        </span>
      </div>
      {right}
    </div>
  );
}

export function Stats({ items }: { items: [string, string | number][] }) {
  return (
    <dl className="grid grid-cols-3 gap-2">
      {items.map(([k, v]) => (
        <div key={k} className="flex flex-col">
          <dt className="text-[12px] text-fg-muted">{k}</dt>
          <dd className={`${num} text-[20px] leading-tight font-bold`}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
