// Pieces every feed card shares, in the Strava pass: no box, a 40 px round avatar with name and a muted meta line,
// a 17/600 title, label-over-number stats. Cards sit edge to edge, split by the list's 8 px tile band.
import { useQueryClient } from '@tanstack/react-query';
import { HIDDEN_GREY, defaultInk, gymInfo, inkHex, type FeedPerson, type FeedResponse, type FeedView, type GymSlug } from '@vekt/shared';
import type { InfiniteData } from '@tanstack/react-query';
import { useState, type MouseEvent, type ReactNode } from 'react';
import { pill } from '../../design/pill';
import { HIDDEN_NAME } from '../../safety/useNameFor';
import { follow } from '../api';
import { feedKey } from '../useFeed';
import { when } from '../time';

export const card = 'flex flex-col pt-3.5';
export const num = 'tabular-nums';
export const quiet = 'text-[13px] text-fg-muted';
export const title = 'px-4 pt-2.5 text-[17px] leading-snug font-semibold';
export { pill } from '../../design/pill';

/** All three gyms are in Houston; the gym payload carries no zone of its own yet. */
export const GYM_TZ = 'America/Chicago';

export type CardProps<T> = { card: T; view: FeedView; now: number };

export const gymName = (slug: GymSlug) => gymInfo(slug).name;
export const age = (at: number, now: number) => when(at, now, GYM_TZ);

/** "Thursday" for a YYYY-MM-DD gym day, read in UTC so it stays that day. */
export const weekday = (day: string) => new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(Date.parse(`${day}T12:00:00Z`));

/** Your own colour is always indigo to you; a hidden name is grey; everyone else their ink. Used in wall drawings only. */
export const inkOf = (p: FeedPerson, you: boolean): string =>
  you ? 'var(--accent-mark)' : p.name === HIDDEN_NAME ? HIDDEN_GREY : inkHex(p.ink ?? defaultInk(p.userId));

/** "Comp Wall 15", "Comp Wall 15 and Geo 20", "Comp Wall 15, Geo 20 and Geo 21". */
export const list = (names: string[]): string =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** "LK" for "Lena K.", "B" for "Boodnik". */
export const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

/** Swap one card in the cached pages of a view. */
export function patchCard(qc: ReturnType<typeof useQueryClient>, view: FeedView, id: string, fn: (c: FeedResponse['cards'][number]) => FeedResponse['cards'][number]) {
  qc.setQueryData<InfiniteData<FeedResponse>>(feedKey(view), (d) =>
    d && { ...d, pages: d.pages.map((p) => ({ ...p, cards: p.cards.map((c) => (c.id === id ? fn(c) : c)) })) },
  );
}

/** A round avatar: initials on the tile, or a white initial on indigo when it's you. */
export function Avatar({ name, you, size = 40 }: { name: string; you: boolean; size?: number }) {
  return (
    <span
      aria-hidden="true"
      data-avatar={you ? 'you' : undefined}
      className={`grid shrink-0 place-items-center rounded-full font-semibold ${you ? 'bg-indigo text-on-accent' : 'bg-tile text-fg-muted'}`}
      style={{ width: size, height: size, fontSize: size >= 40 ? 14 : 13 }}
    >
      {initials(name)}
    </span>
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
        className={pill}
      >
        Follow
      </button>
      {error && (
        <span role="alert" className="text-[12px] text-fg">
          Could not follow. Try again.
        </span>
      )}
    </span>
  );
}

/** A card's header: a 40 px avatar, a 15/600 name over a muted 13 px meta line, and anything at the right. */
export function Header({ avatar, name, meta, right }: { avatar: ReactNode; name: ReactNode; meta: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4">
      {avatar}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Room around the name so a link's focus ring and 44 px hit area aren't clipped by the truncate. */}
        <span className="-mx-0.5 -my-[11px] truncate px-0.5 py-[11px] text-[15px] font-semibold">{name}</span>
        <span className={`${quiet} truncate`}>{meta}</span>
      </div>
      {right}
    </div>
  );
}

export const climberPath = (id: string) => `/climber/${encodeURIComponent(id)}`;

/** Whether a feed person has a page to open: not you, not "A climber" (Rulings: no page). */
export const opensPage = (person: FeedPerson, you: boolean) => !you && person.name !== HIDDEN_NAME;

/** A plain click opens the page through `go`; modifier keys and middle click fall through to the browser. */
const open = (href: string, go: (href: string) => void) => (e: MouseEvent<HTMLAnchorElement>) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  go(href);
};

/** A person's name in a feed card: a link to their climber page when `opensPage` and `go` is given, plain text otherwise. */
export function PersonName({ person, you, go }: { person: FeedPerson; you: boolean; go?: (href: string) => void }) {
  if (you) return <>You</>;
  if (!go || !opensPage(person, you)) return <>{person.name}</>;
  const href = climberPath(person.userId);
  return (
    <a
      href={href}
      data-climber-link={person.userId}
      onClick={open(href, go)}
      className="-my-[11px] inline-block max-w-full py-[11px] align-top text-fg hover:underline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg"
    >
      {person.name}
    </a>
  );
}

/** The same, around the avatar: a 40 px tap target that doesn't get clipped. */
export function PersonAvatarLink({ person, you, go, children }: { person: FeedPerson; you: boolean; go?: (href: string) => void; children: ReactNode }) {
  if (!go || !opensPage(person, you)) return <>{children}</>;
  const href = climberPath(person.userId);
  return (
    <a href={href} data-climber-link={person.userId} tabIndex={-1} aria-hidden="true" onClick={open(href, go)} className="relative shrink-0 after:absolute after:-inset-1.5 after:content-['']">
      {children}
    </a>
  );
}

/** Avatar, then the name over "Silver Street · 2h ago"; Follow or the ⋯ at the right. */
export function Who({ person, you, gym, at, now, extra, right, go }: { person: FeedPerson; you: boolean; gym: GymSlug; at: number; now: number; extra?: ReactNode; right?: ReactNode; go?: (href: string) => void }) {
  return (
    <Header
      avatar={
        <PersonAvatarLink person={person} you={you} go={go}>
          <Avatar name={person.name} you={you} />
        </PersonAvatarLink>
      }
      name={<PersonName person={person} you={you} go={go} />}
      meta={
        <>
          {gymName(gym)} · {age(at, now)}
          {extra}
        </>
      }
      right={right}
    />
  );
}

/** Up to three stats, a small muted label over a 22/600 number, no boxes. */
export function Stats({ items }: { items: [string, string | number][] }) {
  return (
    <dl className="grid grid-cols-3 gap-2 px-4 pt-3 pb-3.5">
      {items.map(([k, v]) => (
        <div key={k} className="flex flex-col">
          <dt className={quiet}>{k}</dt>
          <dd className={`${num} text-[22px] leading-tight font-semibold`}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
