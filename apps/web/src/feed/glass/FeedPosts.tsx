// The glass feed's list (map-first FeedSheet, 2026-12-14): the old feed's Following cards (GET /api/feed?view=following)
// as the mock-up's grouped rows (lab/halftone-map/R7.tsx). A caption per day; per post the person, what they sent and
// the grades in their hold colours, then Respect (the fist bump) and the comment count under a hairline. Tapping a post
// pushes its session inside the sheet (SessionView), where each send opens its climb. Router-free: the sheet passes
// `onOpen`.
import { useQueryClient } from '@tanstack/react-query';
import type { FeedPerson, MilestoneCard, ReactionTally, SessionCard, TogetherCard } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { haptic } from '../../design/haptics';
import { RemixIcon } from '../../design/remixIcons';
import { SheetRows } from '../../design/sheetKit';
import { follow, reactFeed } from '../api';
import { milestoneTitle } from '../cards/MilestoneCard';
import { GYM_TZ, gymName, patchCard } from '../cards/parts';
import { sessionTitle, sprayLine } from '../cards/SessionCard';
import { togetherNames } from '../cards/TogetherCard';
import { feedRespectCache, respectCount, respected, toggleRespect, type RespectCache } from '../Respect';
import { feedKey, useFeed } from '../useFeed';
import { byDay, commentsLine, congratsLine, glassCards, rowTime, sendsLine, type GlassCard } from './feedItems';
import { ACCENT, Caption, GlassAvatar, GradeChip, Quiet, Retry, ROW, rowLight, SmallTile } from './parts';

/** One post: a grouped-list block, like the kit's SheetRows. */
const POST = 'overflow-hidden rounded-[14px] bg-white/[0.06]';
/** The line of actions under a post. */
const ACTIONS = 'flex min-h-[48px] items-center gap-3 border-t border-white/[0.08] px-4 py-2';
const SUB = 'block truncate text-[13px] text-[#9A99A2]';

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
        <GradeChip key={i} grade={g.grade} colour={g.hold} small />
      ))}
      {more > 0 && <span className="text-[13px] text-[#9A99A2] tabular-nums">+{more}</span>}
    </span>
  );
}

function Who({ avatar, title, meta, chevron }: { avatar: ReactNode; title: string; meta: string; chevron?: boolean }) {
  return (
    <span className="flex w-full items-center gap-3">
      {avatar}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{title}</span>
        <span className={SUB}>{meta}</span>
      </span>
      {chevron && <RemixIcon name="arrowRightS" className="size-5 shrink-0 text-[#6F6E76]" />}
    </span>
  );
}

function SessionPost({ card, now, onOpen }: { card: SessionCard; now: number; onOpen: (id: string) => void }) {
  const name = card.own ? 'You' : card.person.name;
  const meta = [gymName(card.gym), rowTime(card.at, now, GYM_TZ), card.private ? 'Only you see this' : null].filter(Boolean).join(' · ');
  const took = card.pieceNames.length > 0 ? sessionTitle(card) : null;
  const spray = sprayLine(card);
  return (
    <article data-feed-post="session" data-feed-post-id={card.id} className={POST}>
      <button type="button" onClick={() => onOpen(card.id)} {...rowLight} className={`${ROW} flex-col items-start gap-2 py-3`}>
        <Who avatar={<GlassAvatar name={card.person.name} />} title={name} meta={meta} chevron />
        <span className="text-[15px] tabular-nums">{sendsLine(card)}</span>
        {took && <span className="-mt-1 text-[13px] text-[#9A99A2]">{took}</span>}
        {spray && <span className="-mt-1 text-[13px] text-[#9A99A2]">{spray}</span>}
        <Grades grades={card.grades} more={card.moreGrades} />
      </button>
      {(!card.own || respectCount(card.reactions) > 0 || card.comments > 0) && (
        <div className={ACTIONS}>
          <RespectTile sessionId={card.id} tally={card.reactions} own={card.own} name={card.person.name} cache={feedRespectCache('following')} />
          <CommentCount n={card.comments} />
        </div>
      )}
    </article>
  );
}

function TogetherPost({ card, now, meId, onOpen }: { card: TogetherCard; now: number; meId: string | null; onOpen: (id: string) => void }) {
  const isYou = (id: string) => id === meId;
  const others = card.people.filter((p) => !isYou(p.person.userId));
  const rows = [...others, ...card.people.filter((p) => isYou(p.person.userId))];
  const youThere = rows.length > others.length;
  const title = card.pieceNames.length > 0 ? `Took ${card.pieceNames.join(', ')} together` : 'Climbed together';
  return (
    <article data-feed-post="together" data-feed-post-id={card.id} className={POST}>
      <div className="px-4 py-3">
        <Who
          avatar={
            <span className="flex shrink-0 -space-x-0.5">
              {rows.slice(0, 3).map((p) => (
                <span key={p.person.userId} className="rounded-full ring-2 ring-[#28282D]">
                  <GlassAvatar name={p.person.name} size={30} />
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
      </div>
      {rows.map((p) => {
        const you = isYou(p.person.userId);
        return (
          <div key={p.sessionId} data-together-row={p.sessionId} className="flex items-center border-t border-white/[0.08] pr-3">
            <button type="button" onClick={() => onOpen(p.sessionId)} {...rowLight} className={`${ROW} min-h-[56px] min-w-0 flex-1 py-2`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px]">{you ? 'You' : p.person.name}</span>
                <span className={`${SUB} tabular-nums`}>{sendsLine(p)}</span>
              </span>
              <RemixIcon name="arrowRightS" className="size-5 shrink-0 text-[#6F6E76]" />
            </button>
            <RespectTile sessionId={p.sessionId} tally={p.reactions} own={you} name={p.person.name} cache={feedRespectCache('following')} />
          </div>
        );
      })}
    </article>
  );
}

function MilestonePost({ card, now, meId }: { card: MilestoneCard; now: number; meId: string | null }) {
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
    <article data-feed-post="milestone" data-feed-post-id={card.id} className={POST}>
      <div className="px-4 py-3">
        <Who avatar={<GlassAvatar name={card.person.name} />} title={milestoneTitle(card, you)} meta={[card.detail, rowTime(card.at, now, GYM_TZ)].filter(Boolean).join(' · ')} />
      </div>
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
    </article>
  );
}

function Post({ card, now, meId, onOpen }: { card: GlassCard; now: number; meId: string | null; onOpen: (id: string) => void }) {
  if (card.type === 'session') return <SessionPost card={card} now={now} onOpen={onOpen} />;
  if (card.type === 'together') return <TogetherPost card={card} now={now} meId={meId} onOpen={onOpen} />;
  return <MilestonePost card={card} now={now} meId={meId} />;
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

/** Nobody followed yet: what to do, then up to five climbers to follow. */
function NoFollows({ people }: { people: FeedPerson[] }) {
  return (
    <section data-feed-empty>
      <Quiet>You don't follow anyone yet. Follow climbers from your gym and their sends show up here.</Quiet>
      {people.length > 0 && (
        <SheetRows>
          {people.map((p) => (
            <div key={p.userId} data-suggestion={p.userId} className="flex min-h-[60px] items-center gap-3 px-4 py-2">
              <GlassAvatar name={p.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px]">{p.name}</span>
                {p.grade && <span className={`${SUB} tabular-nums`}>Climbs {p.grade}</span>}
              </span>
              <FollowTile person={p} />
            </div>
          ))}
        </SheetRows>
      )}
    </section>
  );
}

/** The Following feed in the sheet: loading, error, nobody followed, the posts by day, and its ending. */
export function FeedPosts({ meId, onOpen }: { meId: string | null; onOpen: (sessionId: string) => void }) {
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
      {suggestions !== null && <NoFollows people={suggestions} />}
      {days.map((d) => (
        <section key={d.label} data-feed-day={d.label}>
          <Caption>{d.label}</Caption>
          <div className="mx-4 mt-5 flex flex-col gap-3">
            {d.items.map((c) => (
              <Post key={c.id} card={c} now={now} meId={meId} onOpen={onOpen} />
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
