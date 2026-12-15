// The glass feed's list (map-first FeedSheet, 2026-12-14): the old feed's Following cards (GET /api/feed?view=following)
// as the mock-up's grouped rows (lab/halftone-map/R7.tsx). A caption per day; per post the person, what they sent and
// the grades in their hold colours, then Respect (the fist bump) and the comment count under a hairline. Each post is a
// group of the kit's rows (SheetRows, SheetRow). Tapping a post pushes its session inside the sheet (SessionView), where
// each send opens its climb; tapping a climber's initial goes to their profile (/climber/$id). Router-free: the sheet
// passes `onOpen` and `onPerson`.
import { useQueryClient } from '@tanstack/react-query';
import type { FeedPerson, MilestoneCard, ReactionTally, SessionCard, TogetherCard } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { haptic } from '../../design/haptics';
import { RemixIcon } from '../../design/remixIcons';
import { AvatarChip, GradeChip, SheetRow, SheetRows } from '../../design/sheetKit';
import { follow, reactFeed } from '../api';
import { milestoneTitle } from '../cards/MilestoneCard';
import { GYM_TZ, gymName, opensPage, patchCard } from '../cards/parts';
import { sessionTitle, sprayLine } from '../cards/SessionCard';
import { togetherNames } from '../cards/TogetherCard';
import { feedRespectCache, respectCount, respected, toggleRespect, type RespectCache } from '../Respect';
import { feedKey, useFeed } from '../useFeed';
import { byDay, commentsLine, congratsLine, glassCards, holdHex, rowTime, sendsLine, type GlassCard } from './feedItems';
import { ACCENT, Caption, Quiet, Retry, SmallTile } from './parts';

/** The line of actions under a post: the post's group draws the hairline above it. */
const ACTIONS = 'flex min-h-[48px] items-center gap-3 px-4 py-2';
const SUB = 'block truncate text-[13px] text-[#9A99A2]';

/** One post: a group of the kit's rows. The day's list spaces the posts, so the group's own margins are undone. */
function PostGroup({ kind, id, children }: { kind: GlassCard['type']; id: string; children: ReactNode }) {
  return (
    <article data-feed-post={kind} data-feed-post-id={id}>
      <SheetRows className="mx-0! mt-0!">{children}</SheetRows>
    </article>
  );
}

/** A climber's initial; a tap opens their profile (/climber/$id) when there is one to open (not yours, not hidden). */
function Face({ person, you, onPerson }: { person: FeedPerson; you: boolean; onPerson?: (userId: string) => void }) {
  const avatar = <AvatarChip name={person.name} size="md" />;
  if (!onPerson || !opensPage(person, you)) return avatar;
  return (
    <button type="button" data-person={person.userId} aria-label={`Open ${person.name}'s profile`} onClick={() => onPerson(person.userId)} className="vekt-press shrink-0 rounded-full">
      {avatar}
    </button>
  );
}

/**
 * A fist bump on a session (RESPECT in the API), named as the glass session sheet names it. Your own session shows the
 * count alone (you can't fist-bump yourself).
 */
export function RespectTile({ sessionId, tally, own, name, cache }: { sessionId: string; tally: ReactionTally; own: boolean; name: string; cache: RespectCache }) {
  const qc = useQueryClient();
  const [error, setError] = useState(false);
  const on = respected(tally);
  const n = respectCount(tally);
  if (own)
    return n > 0 ? (
      <span data-respect="own" className="flex items-center gap-1.5 text-[13px] text-[#9A99A2] tabular-nums">
        <RemixIcon name="thumbUp" className="size-[17px]" />
        {n} {n === 1 ? 'fist bump' : 'fist bumps'}
      </span>
    ) : null;
  return (
    <span className="flex items-center gap-2">
      <SmallTile
        name="respect"
        icon="thumbUp"
        filled={on}
        colour={on ? ACCENT : undefined}
        label={on ? `Take back your fist bump for ${name}` : `Give ${name} a fist bump`}
        dataAttr={{ 'data-respect': on ? 'on' : 'off' }}
        onTap={async () => {
          haptic('commit');
          setError(false);
          if (!(await toggleRespect(qc, cache, sessionId))) setError(true);
        }}
      >
        {n > 0 ? n : 'Fist bump'}
      </SmallTile>
      {error && (
        <span role="alert" className="text-[13px]">
          Not saved. Try again.
        </span>
      )}
    </span>
  );
}

function CommentCount({ n }: { n: number }) {
  const line = commentsLine(n);
  if (!line) return null;
  return (
    <span data-comment-count={n} className="flex items-center gap-1.5 text-[13px] text-[#9A99A2] tabular-nums">
      <RemixIcon name="chat" className="size-[17px]" />
      {line}
    </span>
  );
}

/** The grades of a session in their hold colours, then "+N" for the rest. */
function Grades({ grades, more }: { grades: SessionCard['grades']; more: number }) {
  if (grades.length === 0) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {grades.map((g, i) => (
        <GradeChip key={i} grade={g.grade} colour={holdHex(g.hold)} size="sm" named />
      ))}
      {more > 0 && <span className="text-[13px] text-[#9A99A2] tabular-nums">+{more}</span>}
    </span>
  );
}

/** A post's static head (a climb together, a milestone): the initial or initials, a title and a quiet line. */
function Who({ avatar, title, meta }: { avatar: ReactNode; title: string; meta: string }) {
  return (
    <div className="flex w-full items-center gap-3 px-4 py-3">
      {avatar}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{title}</span>
        <span className={SUB}>{meta}</span>
      </span>
    </div>
  );
}

type Nav = { onOpen: (id: string) => void; onPerson?: (userId: string) => void };

function SessionPost({ card, now, onOpen, onPerson }: { card: SessionCard; now: number } & Nav) {
  const name = card.own ? 'You' : card.person.name;
  const meta = [gymName(card.gym), rowTime(card.at, now, GYM_TZ), card.private ? 'Only you see this' : null].filter(Boolean).join(' · ');
  const took = card.pieceNames.length > 0 ? sessionTitle(card) : null;
  const spray = sprayLine(card);
  return (
    <PostGroup kind="session" id={card.id}>
      {/* The initial is its own target (their profile); the rest of the post is the kit's row (the session). */}
      <div className="flex items-start">
        <span className="shrink-0 pt-3 pl-4">
          <Face person={card.person} you={card.own} onPerson={onPerson} />
        </span>
        <div className="min-w-0 flex-1">
          <SheetRow
            title={name}
            sub={
              <>
                <span className="block truncate">{meta}</span>
                <span className="mt-1.5 block text-[15px] text-[#F2F2F3] tabular-nums">{sendsLine(card)}</span>
                {took && <span className="mt-0.5 block">{took}</span>}
                {spray && <span className="mt-0.5 block">{spray}</span>}
                {card.grades.length > 0 && (
                  <span className="mt-2 mb-1 block">
                    <Grades grades={card.grades} more={card.moreGrades} />
                  </span>
                )}
              </>
            }
            onTap={() => onOpen(card.id)}
          />
        </div>
      </div>
      {(!card.own || respectCount(card.reactions) > 0 || card.comments > 0) && (
        <div className={ACTIONS}>
          <RespectTile sessionId={card.id} tally={card.reactions} own={card.own} name={card.person.name} cache={feedRespectCache('following')} />
          <CommentCount n={card.comments} />
        </div>
      )}
    </PostGroup>
  );
}

function TogetherPost({ card, now, meId, onOpen }: { card: TogetherCard; now: number; meId: string | null } & Nav) {
  const isYou = (id: string) => id === meId;
  const others = card.people.filter((p) => !isYou(p.person.userId));
  const rows = [...others, ...card.people.filter((p) => isYou(p.person.userId))];
  const youThere = rows.length > others.length;
  const title = card.pieceNames.length > 0 ? `Took ${card.pieceNames.join(', ')} together` : 'Climbed together';
  return (
    <PostGroup kind="together" id={card.id}>
      <Who
        avatar={
          <span className="flex shrink-0 -space-x-0.5">
            {rows.slice(0, 3).map((p) => (
              // A solid disc under each chip, so the overlapping chips (white at 8 %) don't show through each other.
              <span key={p.person.userId} className="rounded-full bg-[#28282D] ring-2 ring-[#28282D]">
                <AvatarChip name={p.person.name} size="sm" />
              </span>
            ))}
          </span>
        }
        title={togetherNames(
          others.map((p) => p.person.name),
          youThere,
        )}
        meta={`${title} · ${gymName(card.gym)} · ${rowTime(card.at, now, GYM_TZ)}`}
      />
      {rows.map((p) => {
        const you = isYou(p.person.userId);
        return (
          <div key={p.sessionId} data-together-row={p.sessionId} className="flex items-center pr-3">
            <div className="min-w-0 flex-1">
              <SheetRow title={you ? 'You' : p.person.name} sub={sendsLine(p)} onTap={() => onOpen(p.sessionId)} />
            </div>
            <RespectTile sessionId={p.sessionId} tally={p.reactions} own={you} name={p.person.name} cache={feedRespectCache('following')} />
          </div>
        );
      })}
    </PostGroup>
  );
}

function MilestonePost({ card, now, meId, onPerson }: { card: MilestoneCard; now: number; meId: string | null; onPerson?: (userId: string) => void }) {
  const qc = useQueryClient();
  const [error, setError] = useState(false);
  const you = card.person.userId === meId;
  const line = congratsLine(card.congrats);

  async function toggle() {
    haptic('commit');
    setError(false);
    const key = feedKey('following');
    const before = qc.getQueryData(key);
    patchCard(qc, 'following', card.id, (c) => (c.type === 'milestone' ? { ...c, mine: !c.mine, congrats: Math.max(0, c.congrats + (c.mine ? -1 : 1)) } : c));
    try {
      await reactFeed({ targetType: 'milestone', targetId: card.id, kind: 'RESPECT' });
    } catch {
      qc.setQueryData(key, before);
      setError(true);
    }
    void qc.invalidateQueries({ queryKey: key });
  }

  return (
    <PostGroup kind="milestone" id={card.id}>
      <Who avatar={<Face person={card.person} you={you} onPerson={onPerson} />} title={milestoneTitle(card, you)} meta={[card.detail, rowTime(card.at, now, GYM_TZ)].filter(Boolean).join(' · ')} />
      {(!you || line) && (
        <div className={ACTIONS}>
          {!you && (
            <SmallTile
              name="congratulate"
              icon="handHeart"
              colour={card.mine ? ACCENT : undefined}
              label={card.mine ? `Take back your congratulations to ${card.person.name}` : `Congratulate ${card.person.name}`}
              dataAttr={{ 'data-congratulate': card.mine ? 'on' : 'off' }}
              onTap={() => void toggle()}
            >
              {card.mine ? 'Congratulated' : 'Congratulate'}
            </SmallTile>
          )}
          {line && <span className="text-[13px] text-[#9A99A2] tabular-nums">{line}</span>}
          {error && (
            <span role="alert" className="text-[13px]">
              Not saved. Try again.
            </span>
          )}
        </div>
      )}
    </PostGroup>
  );
}

function Post({ card, now, meId, onOpen, onPerson }: { card: GlassCard; now: number; meId: string | null } & Nav) {
  if (card.type === 'session') return <SessionPost card={card} now={now} onOpen={onOpen} onPerson={onPerson} />;
  if (card.type === 'together') return <TogetherPost card={card} now={now} meId={meId} onOpen={onOpen} />;
  return <MilestonePost card={card} now={now} meId={meId} onPerson={onPerson} />;
}

function FollowTile({ person }: { person: FeedPerson }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (!person.followable || person.following) return null;
  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <SmallTile
        name="follow"
        icon="add"
        label={`Follow ${person.name}`}
        dataAttr={{ 'data-follow': person.userId }}
        onTap={async () => {
          if (busy) return;
          haptic('commit');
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
      >
        Follow
      </SmallTile>
      {error && (
        <span role="alert" className="text-[12px]">
          Not followed. Try again.
        </span>
      )}
    </span>
  );
}

/** Nobody followed yet: what to do, then up to five climbers to follow. A climber's row opens their profile. */
function NoFollows({ people, onPerson }: { people: FeedPerson[]; onPerson?: (userId: string) => void }) {
  return (
    <section data-feed-empty>
      <Quiet>You don't follow anyone yet. Follow climbers from your gym and their sends show up here.</Quiet>
      {people.length > 0 && (
        <SheetRows>
          {people.map((p) => (
            <div key={p.userId} data-suggestion={p.userId} className="flex items-center pr-3">
              <div className="min-w-0 flex-1">
                <SheetRow
                  title={p.name}
                  sub={p.grade ? `Climbs ${p.grade}` : undefined}
                  leading={<AvatarChip name={p.name} size="md" />}
                  chevron={false}
                  onTap={onPerson ? () => onPerson(p.userId) : undefined}
                  attrs={{ 'aria-label': `Open ${p.name}'s profile` }}
                />
              </div>
              <FollowTile person={p} />
            </div>
          ))}
        </SheetRows>
      )}
    </section>
  );
}

/** The Following feed in the sheet: loading, error, nobody followed, the posts by day, and its ending. */
export function FeedPosts({ meId, onOpen, onPerson }: { meId: string | null; onOpen: (sessionId: string) => void; onPerson?: (userId: string) => void }) {
  const feed = useFeed('following');
  const [now] = useState(() => Date.now());

  if (feed.isPending) return <Quiet busy>Loading the feed</Quiet>;
  if (feed.isError) return <Retry text="The feed didn't load." onRetry={() => void feed.refetch()} />;

  const pages = feed.data.pages;
  const last = pages[pages.length - 1];
  const suggestions = pages[0]?.suggestions ?? null;
  const shown = glassCards(
    pages.flatMap((p) => p.cards),
    meId,
  );
  const days = byDay(shown, now, GYM_TZ);

  return (
    <div data-feed-posts className="flex flex-col">
      {suggestions !== null && <NoFollows people={suggestions} onPerson={onPerson} />}
      {days.map((d) => (
        <section key={d.label} data-feed-day={d.label}>
          <Caption>{d.label}</Caption>
          <div className="mx-4 mt-5 flex flex-col gap-3">
            {d.items.map((c) => (
              <Post key={c.id} card={c} now={now} meId={meId} onOpen={onOpen} onPerson={onPerson} />
            ))}
          </div>
        </section>
      ))}
      {suggestions === null && shown.length === 0 && last?.caughtUp && <Quiet dataAttr={{ 'data-feed-none': '' }}>No sends from people you follow in the last four weeks. When they log one, it shows here.</Quiet>}
      {last?.caughtUp
        ? shown.length > 0 && <Quiet dataAttr={{ 'data-feed-end': '' }}>That's everything from the last four weeks.</Quiet>
        : feed.hasNextPage && (
            <div className="flex justify-center pt-5">
              <SmallTile name="older" icon="history" dataAttr={{ 'data-feed-older': '' }} onTap={() => !feed.isFetchingNextPage && void feed.fetchNextPage()}>
                {feed.isFetchingNextPage ? 'Loading' : 'Show older'}
              </SmallTile>
            </div>
          )}
    </div>
  );
}
