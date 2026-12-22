// One gym's page (/gym/$slug): a post box for its staff, News (staff posts and new sets), New this week, and Classics.
// Game-free. `GymPageView` is router-free (tests render it).
import { useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter, useRouterState } from '@tanstack/react-router';
import { gymInfo, holdName, isGymSlug, type GymClimbRow, type GymNewsItem, type GymNewsPost, type GymPage as GymData } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { mapHref } from '../climb/ClimbScreen';
import { GradeSquircle } from '../design/GradeSquircle';
import { GlassBack, SprayFrame, sprayTextButton, sprayTitleWeight, useSprayGlass } from '../spray/glass';
import { PhotoHeader } from '../design/Photo';
import { shortDate } from '../map/territoryCopy';
import { FOCUS, MUTED, TEXT_BUTTON } from '../lists/styles';
import { SpraySheet } from '../spray/SpraySheet';
import { ReportSheet } from '../safety/ReportSheet';
import { useMe } from '../session';
import { gymPageKey, signedOut } from './api';
import { climbsLine, deleteErrorLine, moreLine, pushLine, setLine } from './copy';
import { BackButton } from './GymPageLoading';
import { PostBox } from './PostBox';
import { SpraySection } from './SpraySection';
import { useFollowGym, useGymPage, usePostActions } from './useGymPage';

/** A same-tab link that goes through the router on a plain click. */
function A({ href, go, className, children, ...rest }: { href: string; go: (href: string) => void; className: string; children: ReactNode } & Record<`data-${string}`, string | undefined>) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
      className={className}
      {...rest}
    >
      {children}
    </a>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;
}

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col border-t-8 border-tile px-4 pt-4 pb-2">
      <h2 id={id} className={`text-[22px] leading-tight ${sprayTitleWeight()}`}>{title}</h2>
      {note && <p className={`${MUTED} pt-0.5`}>{note}</p>}
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="py-3 text-[15px] leading-[1.4] text-fg-muted">{children}</p>;

function PostItem({ item, slug, canPost }: { item: GymNewsPost; slug: string; canPost: boolean }) {
  const qc = useQueryClient();
  const actions = usePostActions(slug);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reported, setReported] = useState(false);
  // Refresh only once the sheet is closed: the report hides the post from you, which would unmount the sheet and its thanks line.
  const closeReport = () => {
    setReportOpen(false);
    if (reported) void qc.invalidateQueries({ queryKey: gymPageKey(slug) });
  };
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await actions.remove(item.id);
    } catch (e) {
      setError(deleteErrorLine(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <li data-news-post={item.id} className="flex flex-col border-t border-hair py-3">
      <p className="text-[15px]">
        <span className="font-semibold">{item.author}</span>
        {!item.fromGym && <span className="text-fg-muted"> · Staff</span>}
        <span className="text-fg-muted"> · {shortDate(item.at)}</span>
      </p>
      <p className="pt-1 text-[16px] leading-[1.4] break-words whitespace-pre-line">{item.body}</p>
      {item.canDelete &&
        (confirming ? (
          <div role="group" aria-label="Delete this post" className="flex flex-col gap-1 pt-1">
            <p className="text-[15px] font-semibold">Delete this post? This can't be undone.</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void remove()}
                className={`vekt-press inline-flex min-h-11 items-center rounded-full border border-red px-4 text-[15px] font-semibold text-red disabled:opacity-40 ${FOCUS}`}
              >
                Delete
              </button>
              <button type="button" disabled={busy} onClick={() => { setConfirming(false); setError(''); }} className={sprayTextButton(TEXT_BUTTON)}>Cancel</button>
            </div>
          </div>
        ) : (
          <div>
            <button type="button" aria-label="Delete this post" onClick={() => setConfirming(true)} className={sprayTextButton(`${TEXT_BUTTON} -ml-2 text-fg-muted`)}>Delete</button>
          </div>
        ))}
      {error && <p role="alert" className="text-[15px]">{error}</p>}
      {!canPost && (
        <div>
          <button type="button" onClick={() => setReportOpen(true)} className={sprayTextButton(`${TEXT_BUTTON} -ml-2 text-fg-muted`)}>Report</button>
        </div>
      )}
      {reportOpen && (
        <SpraySheet detent="full" title="Report this post" onClose={closeReport}>
          <ReportSheet target={{ type: 'gym_post', id: item.id }} onDone={closeReport} onSent={() => setReported(true)} />
        </SpraySheet>
      )}
    </li>
  );
}

type GymNewsSet = Extract<GymNewsItem, { kind: 'set' }>;

function SetItem({ item, slug, go }: { item: GymNewsSet; slug: string; go: (href: string) => void }) {
  return (
    <li data-news-set={item.wallId} className="border-t border-hair">
      <A href={mapHref(item.wallId, slug)} go={go} className={`vekt-press flex min-h-14 flex-col justify-center py-2.5 ${FOCUS}`}>
        <span className="text-[16px] font-semibold">{setLine(item)}</span>
        <span className={MUTED}>{climbsLine(item.climbs)} · {shortDate(item.at)}</span>
      </A>
    </li>
  );
}

function ClimbRow({ row, attr, go }: { row: GymClimbRow; attr: 'data-new-climb' | 'data-classic'; go: (href: string) => void }) {
  const name = [row.grade, holdName(row.holdColor)].filter(Boolean).join(' ');
  return (
    <li {...{ [attr]: row.climbId }} className="border-t border-hair">
      <A href={`/climb/${encodeURIComponent(row.climbId)}`} go={go} className={`vekt-press flex min-h-14 items-center gap-3 py-2.5 ${FOCUS}`}>
        <span aria-hidden="true" className="flex shrink-0">
          <GradeSquircle grade={row.grade} hold={row.holdColor} hold2={row.holdColor2} />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[16px] font-semibold">
            <span className="sr-only">{row.grade} </span>
            {holdName(row.holdColor) || name}
          </span>
          <span className={`truncate ${MUTED}`}>{row.wallName} · Set {shortDate(row.setDate)}</span>
        </span>
      </A>
    </li>
  );
}

function FollowRow({ page, slug }: { page: GymData; slug: string }) {
  const { follow, busy, error } = useFollowGym(slug);
  if (page.home)
    return (
      <div data-gym-home className="flex min-h-11 items-center px-4">
        <p className={MUTED}>Home gym</p>
      </div>
    );
  return (
    <div className="flex flex-col items-start gap-1 px-4 pt-3">
      <button
        type="button"
        aria-pressed={page.following}
        disabled={busy}
        onClick={() => follow(!page.following)}
        className={`vekt-press inline-flex min-h-11 items-center rounded-full border px-5 text-[15px] font-semibold disabled:opacity-40 ${page.following ? 'border-hair-strong text-fg' : 'border-fg bg-fg text-bg'} ${FOCUS}`}
      >
        {page.following ? 'Following' : 'Follow'}
      </button>
      {!page.following && <p className={MUTED}>{pushLine}</p>}
      {error && <p role="alert" className="text-[15px]">{error}</p>}
    </div>
  );
}

function Loaded({ page, slug, go }: { page: GymData; slug: string; go: (href: string) => void }) {
  return (
    <article data-gym-page-body={slug} className="flex flex-col pb-6">
      <PhotoHeader photo="hand-sloper" className="h-[180px]" />
      <FollowRow page={page} slug={slug} />
      {page.canPost && <PostBox slug={slug} gymName={page.gym.name} />}
      <Section id="gym-spray" title="Spray walls">
        <SpraySection slug={slug} gymName={page.gym.name} go={go} />
      </Section>
      <Section id="gym-news" title="News">
        {page.news.length === 0 ? (
          <Empty>No news in the last 30 days.</Empty>
        ) : (
          <ol className="pt-1">
            {page.news.map((n) =>
              n.kind === 'post' ? <PostItem key={`p${n.id}`} item={n} slug={slug} canPost={page.canPost} /> : <SetItem key={`s${n.id}`} item={n} slug={slug} go={go} />,
            )}
          </ol>
        )}
      </Section>
      <Section id="gym-new" title="New this week">
        {page.newThisWeek.length === 0 ? (
          <Empty>Nothing new set in the last 7 days.</Empty>
        ) : (
          <>
            <ol className="pt-1">
              {page.newThisWeek.map((r) => <ClimbRow key={r.climbId} row={r} attr="data-new-climb" go={go} />)}
            </ol>
            {page.newThisWeekTotal > page.newThisWeek.length && <p className={`${MUTED} py-3`}>{moreLine(page.newThisWeekTotal, page.newThisWeek.length)}</p>}
          </>
        )}
      </Section>
      <Section id="gym-classics" title="Classics" note="Climbs that at least 3 climbers who sent them rated 4 stars or more.">
        {page.classics.length === 0 ? (
          <Empty>No classics yet. A climb joins once at least 3 climbers who sent it rate it 4 stars or more.</Empty>
        ) : (
          <ol className="pt-1">
            {page.classics.map((r) => <ClimbRow key={r.climbId} row={r} attr="data-classic" go={go} />)}
          </ol>
        )}
      </Section>
    </article>
  );
}

/** The page for one gym slug. Router-free: links go through `go`, the back control comes in as `back`. */
export function GymPageView({ slug, go, back }: { slug: string; go: (href: string) => void; back?: ReactNode }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const ok = user?.profileComplete === true;
  const known = isGymSlug(slug);
  const q = useGymPage(slug, ok && known);

  // Who is signed in could not be read (API down): the page query never runs, so it would load for good.
  const meFailed = me.isError && !me.data;
  let body: ReactNode;
  if ((!me.isPending && !me.isError && !ok) || signedOut(q.error))
    body = (
      <Quiet>
        <p className="text-[17px] leading-[1.4]">Sign in to see this gym's page.</p>
        <A href="/onboarding" go={go} className="vekt-cta text-[15px]">{user ? 'Finish profile' : 'Sign in'}</A>
      </Quiet>
    );
  else if (!known || q.data === null)
    body = (
      <Quiet>
        <p data-gym-missing className="text-[17px] leading-[1.4]">This gym isn't available.</p>
        <A href="/" go={go} className={sprayTextButton(TEXT_BUTTON)}>Back to the map</A>
      </Quiet>
    );
  else if (me.isPending || (q.isPending && !meFailed))
    body = <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the gym page</p></Quiet>;
  else if (q.isError || me.isError || q.data === undefined)
    body = (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load the gym page.</p>
        <button type="button" onClick={() => void (meFailed ? me.refetch() : q.refetch())} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </Quiet>
    );
  else body = <Loaded page={q.data} slug={slug} go={go} />;

  return (
    <SprayFrame name="gym-page" title={known ? gymInfo(slug).name : 'Gym'} back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
    </SprayFrame>
  );
}

export function GymPageScreen() {
  const router = useRouter();
  const { slug } = useParams({ from: '/gym/$slug' });
  // Opened from the Gym tab it is a tab's own page: no back arrow.
  const fromTab = useRouterState({ select: (s) => (s.location.state as { fromTab?: boolean } | undefined)?.fromTab === true });
  const go = (href: string) => void router.navigate({ href });
  // Map-first has no old tab page: from a tab it is the glass page too, with back to the map (the home with no tab bar).
  const glass = useSprayGlass();
  const back = !fromTab ? <BackButton go={go} /> : glass ? <GlassBack label="Back to the map" onBack={() => go('/')} /> : undefined;
  return <GymPageView slug={slug} go={go} back={back} />;
}
