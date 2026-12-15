// One problem (/spray/problem/$problemId): the photo with the holds drawn by role, then a sheet with the send bar (grade, sends,
// tick), Add to list, Like and Save, who set it, and Activity or Comments. Edit, delete, hide (gym staff), benchmark, report, the dim
// switch and what the marks mean are under ⋯. Game-free. `ProblemViewView` is router-free.
import { useParams, useRouter, useSearch } from '@tanstack/react-router';
import { SETTER_TAGS, decodeCardHolds, footRuleLabel, gradeLabelOf, parseBrowseKey, roleCounts, type FootRuleKey, type SprayProblem, type SprayProblemCard } from '@vekt/shared';
import { AnimatePresence } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { DETENT_FRACTION, type Detent } from '../design/sheetDetents';
import { GlassSheet } from '../design/sheetKit';
import { Avatar } from '../feed/cards/parts';
import { UnderlineTabs } from '../feed/Tabs';
import { TEXT_BUTTON } from '../lists/styles';
import { useMe } from '../session';
import { BUILTIN_SETTER_TAGS, tagName } from '../setter/tags';
import { anon, dateLine, moreBy, next as nextWord, offlineCached, prev as prevWord } from './browseCopy';
import { DEFAULT_BROWSE } from './browseFilter';
import { showSetter } from './browseSession';
import { SprayBack } from './SprayBack';
import { signedOut } from './problemsApi';
import { PhotoViewer } from './PhotoViewer';
import { FOCUS_RING } from './chipStyle';
import { GLASS_PILL, GlassIconButton, GlassLayer, SprayFrame, useSprayGlass } from './glass';
import * as listsCopy from './listsCopy';
import { MoreButton } from './OverflowMenu';
import { ProblemLayer } from './ProblemLayer';
import { ProblemMenu } from './ProblemMenu';
import { holdsBounds } from './problemMarks';
import { hiddenLine, removedLine, roleSummaryText, saveError } from './problemsCopy';
import { navigateOptions, neighbours, problemHref } from './problemNav';
import { oldDraftLine, oldProblemLine, seeWallNow } from './resetCopy';
import { useBrowse } from './useBrowse';
import { useHolds } from './useHolds';
import { usePhotoUrl } from './usePhotoUrl';
import { useProblem, useProblemActions } from './useProblems';
import { BenchmarkBadge } from './BenchmarkBadge';
import { ProblemListActions } from './ProblemListActions';
import { SprayActivity } from './SprayActivity';
import { SprayComments } from './SprayComments';
import { LikeButton, SendBar } from './SprayLogPanel';
import { YourLogs } from './YourLogs';
import { activityTab, commentsTab } from './socialCopy';
import { usePendingLogs, useSocial } from './useSocial';
import { useListActions, useProblemLists } from './useSprayLists';

const DIM_KEY = 'vekt.spray.dim';

/** The "Dim the wall" choice, remembered on this phone. On unless it was turned off. */
function useDim(): [boolean, (on: boolean) => void] {
  const [dim, set] = useState(() => {
    try {
      return localStorage.getItem(DIM_KEY) !== '0';
    } catch {
      return true;
    }
  });
  return [
    dim,
    (on) => {
      set(on);
      try {
        localStorage.setItem(DIM_KEY, on ? '1' : '0');
      } catch {
        // Private mode: the choice lasts for this screen only.
      }
    },
  ];
}

function A({ href, go, className, children }: { href: string; go: (href: string) => void; className: string; children: ReactNode }) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
      className={className}
    >
      {children}
    </a>
  );
}

const Quiet = ({ children }: { children: ReactNode }) => <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;

type Mark = { id: string; role: SprayProblem['holds'][number]['role']; points: SprayProblem['holds'][number]['points']; removed: boolean; n?: number };

/**
 * The photo, framed on the problem's holds, about half the screen; `loading` and `failed` keep its place. `fill`
 * (map-first): it fills its box, the screen above the sheet, with the zoom controls at its foot.
 */
function Photo({ photoId, photo, marks, alt, dim, overlay, fill = false }: { photoId: string; photo: { width: number; height: number } | null; marks: Mark[]; alt: string; dim: boolean; overlay: ReactNode; fill?: boolean }) {
  const { url, failed, retry } = usePhotoUrl(photoId);
  const [k, setK] = useState(1);
  const [zoomed, setZoomed] = useState(false);
  return (
    <div className={fill ? 'relative size-full' : 'relative h-[50dvh] w-full bg-tile'}>
      {url && photo ? (
        <PhotoViewer
          photo={photo}
          url={url}
          alt={alt}
          mode="view"
          wheel={fill ? 'always' : 'gated'}
          touch={fill || zoomed ? 'none' : 'pan-y'}
          frame={holdsBounds(marks)}
          controls={fill ? 'bottom' : 'top'}
          onSettle={(s) => {
            setK(s.k);
            setZoomed(s.zoomed);
          }}
          className="h-full w-full"
        >
          <ProblemLayer holds={marks} photo={photo} k={k} dim={dim} chosen={null} />
        </PhotoViewer>
      ) : failed ? (
        <Quiet>
          <p role="alert" className="pt-12 text-[17px] font-semibold">Couldn't load the photo.</p>
          <button type="button" onClick={retry} className={fill ? GLASS_PILL : TEXT_BUTTON}>Try again</button>
        </Quiet>
      ) : (
        <div className="grid h-full w-full place-items-center text-[15px] text-fg-muted" aria-busy="true">Loading the photo</div>
      )}
      {overlay}
    </div>
  );
}

const glassVh = () => (typeof window === 'undefined' ? 844 : window.innerHeight);

type Go = (href: string, opts?: { replace?: boolean }) => void;
type Steps = { nav: NonNullable<ReturnType<typeof neighbours>>; list: string; go: Go; more: () => Promise<string | null> };

const OVERLAY = `vekt-press grid size-11 place-items-center rounded-full bg-bg/90 text-fg ring-1 ring-inset ring-hair-strong disabled:opacity-40 ${FOCUS_RING}`;

/** Previous and Next through the list this problem was opened from, over the photo. Buttons only: the arrow keys stay with the photo's pan. */
function Step({ steps }: { steps: Steps }) {
  const { nav, list, go, more } = steps;
  const glass = useSprayGlass();
  const toNext = () => {
    if (nav.next) go(problemHref(nav.next, list), { replace: true });
    else void more().then((id) => id && go(problemHref(id, list), { replace: true }));
  };
  // Map-first: glass, at the photo's foot on the left (back is at its top left, the zoom controls at its foot on the right).
  if (glass)
    return (
      <div role="group" aria-label="Problems in this list" className="absolute bottom-2 left-2 flex gap-2" onPointerDown={(e) => e.stopPropagation()}>
        <GlassIconButton icon="arrowLeftS" label={prevWord} disabled={nav.prev === null} onClick={() => nav.prev && go(problemHref(nav.prev, list), { replace: true })} />
        <GlassIconButton icon="arrowRightS" label={nextWord} disabled={nav.next === null && !nav.needsMore} onClick={toNext} />
      </div>
    );
  return (
    <div role="group" aria-label="Problems in this list" className="absolute top-2 left-2 flex gap-2">
      <button type="button" aria-label={prevWord} disabled={nav.prev === null} onClick={() => nav.prev && go(problemHref(nav.prev, list), { replace: true })} className={OVERLAY}>
        <RemixIcon name="arrowLeft" className="size-6" />
      </button>
      <button
        type="button"
        aria-label={nextWord}
        disabled={nav.next === null && !nav.needsMore}
        onClick={() => {
          if (nav.next) go(problemHref(nav.next, list), { replace: true });
          else void more().then((id) => id && go(problemHref(id, list), { replace: true }));
        }}
        className={OVERLAY}
      >
        <RemixIcon name="arrowRightS" className="size-6" />
      </button>
    </div>
  );
}

/** The sheet that sits over the foot of the photo. */
const Panel = ({ children }: { children: ReactNode }) => (
  <div className="relative -mt-3 flex flex-col rounded-t-2xl bg-bg pt-2">
    <span aria-hidden="true" className="mx-auto h-1 w-9 rounded-full bg-hair-strong" />
    {children}
  </div>
);

/** The loading line shows only after 150 ms, so a problem that is there at once never flashes it. It is in the page from the start, for assistive technology. */
function LoadingLine({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShown(true), 150);
    return () => clearTimeout(t);
  }, []);
  return <p className={`text-[15px] text-fg-muted ${shown ? '' : 'invisible'}`} aria-busy="true">{children}</p>;
}

const KNOWN = { presets: null, tags: SETTER_TAGS } as const;

/** What a card in the list can already show of its problem while the whole problem loads, or with no connection: the holds, the name and the rule. */
function Placeholder({ card, photoId, steps, offline }: { card: SprayProblemCard; photoId: string; steps: Steps | null; offline: boolean }) {
  const set = useHolds(photoId, true, true).data;
  const holds = new Map((set?.holds ?? []).map((h) => [h.id, h.points]));
  const marks = decodeCardHolds(card.holds).flatMap(({ h, r }) => {
    const points = holds.get(h);
    return points ? [{ id: h, role: r, points, removed: false, n: card.numbers?.[h] }] : [];
  });
  return (
    <article data-problem-placeholder={card.id} className="flex flex-col pb-6">
      <Photo photoId={photoId} photo={set ?? null} marks={marks} alt={`Photo of the wall with the holds of ${card.name}`} dim overlay={steps && <Step steps={steps} />} />
      <Panel>
        {offline && <p role="status" className="px-4 pt-2 text-[13px] text-fg-muted">{offlineCached}</p>}
        <p className="px-4 pt-2 text-[28px] leading-none font-semibold">{gradeLabelOf(card.grade, 'boulder')}</p>
        <p className="px-4 pt-3 text-[15px]">Set by {card.setter?.name ?? anon}</p>
        <p className="px-4 text-[13px] text-fg-muted">{footRuleLabel(card.footRule.key as FootRuleKey, card.footRule.text)}</p>
        {card.benchmark && <div className="px-4 pt-2"><BenchmarkBadge /></div>}
      </Panel>
    </article>
  );
}

/** Back on a direct load: the past photo's list for a problem on an old photo, the wall otherwise. */
export const problemBackFallback = (p: SprayProblem): string => `/spray/${encodeURIComponent(p.wall.id)}${p.photo.current ? '' : `/past/${encodeURIComponent(p.photo.id)}`}`;

/** A problem on a photo from before a reset says so, with the way to the wall now. Nothing on the current photo. */
export function ResetBanner({ p, go }: { p: SprayProblem; go: (href: string) => void }) {
  if (p.photo.current) return null;
  const draft = p.status === 'draft' && p.own;
  return (
    <div data-reset-banner className="flex flex-col items-start gap-1 px-4 pt-3">
      <p role="status" className="text-[15px] leading-[1.4]">{draft ? oldDraftLine : oldProblemLine(p.photo.replacedAt)}</p>
      <A href={`/spray/${encodeURIComponent(p.wall.id)}`} go={go} className={`${TEXT_BUTTON} -ml-2`}>{seeWallNow}</A>
    </div>
  );
}

type Tab = 'activity' | 'comments';

/** Who set it, when, on what: the way to their other problems on this wall when they have an account. */
function SetterRow({ p, go }: { p: SprayProblem; go: (href: string) => void }) {
  const name = p.setter?.name ?? anon;
  const userId = p.setter?.userId ?? null;
  const wallHref = `/spray/${encodeURIComponent(p.wall.id)}`;
  const angle = `${p.wall.angleDeg}°`;
  const facts = [
    ...(p.publishedAt === null ? [] : [dateLine(p.publishedAt, Date.now())]),
    footRuleLabel(p.footRule.key as FootRuleKey, p.footRule.text),
    p.wall.name.includes(angle) ? p.wall.name : `${p.wall.name} ${angle}`,
  ].join(' · ');
  const body = (
    <>
      <Avatar name={name} you={p.own} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-semibold">Set by {name}</span>
        <span className="text-[13px] text-fg-muted">{facts}</span>
      </span>
      {userId && <RemixIcon name="arrowRightS" className="size-5 shrink-0 text-fg-muted" />}
    </>
  );
  const row = 'flex min-h-12 items-center gap-3 px-4 py-3';
  return (
    <div data-set-by className="mt-3 border-t border-hair">
      {userId ? (
        <a
          data-more-by=""
          href={wallHref}
          aria-label={`Set by ${name}. ${moreBy(name)}`}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            // The wall page's address has no filters, so the setter travels in the session and shows as a removable chip.
            showSetter(p.wall.id, { id: userId, name }, KNOWN);
            go(wallHref);
          }}
          className={`vekt-press ${row} ${FOCUS_RING}`}
        >
          {body}
        </a>
      ) : (
        <div className={row}>{body}</div>
      )}
    </div>
  );
}

/** The page keys it by problem, so Next and Previous start fresh. */
function Loaded({ p, go, steps, offline, menu, onCloseMenu, glass }: { p: SprayProblem; go: (href: string) => void; steps: Steps | null; offline: boolean; menu: boolean; onCloseMenu: () => void; glass?: { back: ReactNode; more: ReactNode } }) {
  const published = p.status === 'published';
  const open = published && !p.hidden;
  const actions = useProblemActions();
  const social = useSocial(p.id, open).data;
  const pending = usePendingLogs(p.id);
  const lists = useProblemLists(p.id, published);
  const listActions = useListActions();
  const [dim, setDim] = useDim();
  const [tab, setTab] = useState<Tab>('activity');
  const [benchmark, setBenchmark] = useState<boolean>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const removed = p.holds.filter((h) => h.removed).length;
  const wallHref = `/spray/${encodeURIComponent(p.wall.id)}`;
  const [detent, setDetent] = useState<Detent>('half');

  async function run(job: () => Promise<unknown>, message: (e: unknown) => string = saveError) {
    if (busy) return;
    setBusy(true);
    setError('');
    setStatus('');
    if (menu) onCloseMenu();
    try {
      await job();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  const panel = (
    <>
      <ResetBanner p={p} go={go} />
      {offline && <p role="status" className="px-4 pt-2 text-[13px] text-fg-muted">{offlineCached}</p>}
      {p.status === 'draft' && <p data-draft className="px-4 pt-2 text-[13px] text-fg-muted">Draft</p>}
      {p.hidden && !published && <p data-hidden role="status" className="px-4 pt-2 text-[15px]">{hiddenLine}</p>}
      <SendBar problem={p} social={social} pending={pending.rows} onQueued={pending.reload} />
      {published && <ProblemListActions problemId={p.id} wallId={p.wall.id} like={p.hidden ? null : <LikeButton problemId={p.id} social={social} onError={setError} />} />}
      {status && <p role="status" className="px-4 pt-2 text-[15px]">{status}</p>}
      {error && <p role="alert" className="px-4 pt-2 text-[15px] leading-[1.4]">{error}</p>}
      {removed > 0 && <p className="px-4 pt-3 text-[15px] leading-[1.4] text-fg-muted">{removedLine(removed)}</p>}
      <SetterRow p={p} go={go} />
      <p data-role-list className="sr-only">{roleSummaryText(roleCounts(p.holds.map((h) => ({ r: h.role }))))}</p>
      {(p.benchmark || p.tags.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-2">
          {p.benchmark && <BenchmarkBadge />}
          {p.tags.length > 0 && (
            <ul className="flex flex-wrap gap-x-3 text-[13px] text-fg-muted">
              {p.tags.map((t) => (
                <li key={t}>{tagName(BUILTIN_SETTER_TAGS, t)}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {p.description && <p className="px-4 pb-3 text-[15px] leading-[1.4] whitespace-pre-line">{p.description}</p>}
      {open && (
        <>
          <UnderlineTabs
            label="Show"
            value={tab}
            options={[
              { value: 'activity', label: activityTab },
              { value: 'comments', label: commentsTab(social?.comments ?? 0) },
            ]}
            onChange={setTab}
          />
          {tab === 'activity' ? (
            <>
              <YourLogs logs={social?.you.logs ?? []} pending={pending.rows} problemId={p.id} publishedAt={p.publishedAt} onQueueChange={pending.reload} />
              <SprayActivity problemId={p.id} />
            </>
          ) : (
            <SprayComments problemId={p.id} canPost />
          )}
        </>
      )}
    </>
  );
  const menuSheet = menu && (
      <ProblemMenu
        p={p}
        go={go}
        dim={dim}
        onDim={setDim}
        busy={busy}
        offline={offline}
        lists={lists.data ? { benchmark: benchmark ?? lists.data.benchmark, canBenchmark: lists.data.canBenchmark } : undefined}
        onClose={onCloseMenu}
        onBenchmark={(on) =>
          void run(async () => {
            const a = await listActions.benchmark(p.id, on);
            setBenchmark(a.benchmark);
            setStatus(listsCopy.benchmarkStatus(a.benchmark));
          }, listsCopy.listError)
        }
        onHide={(hidden) => void run(() => actions.hide(p.id, hidden))}
        onDelete={() => void run(async () => {
          await actions.remove(p.id);
          go(wallHref);
        })}
      />
  );

  // Map-first: the photo fills the screen above a glass sheet that holds the panel; it refits as the sheet moves.
  if (glass)
    return (
      <>
        <div data-problem-backdrop className="absolute inset-x-0 top-0 motion-safe:transition-[height] motion-safe:duration-300 lg:bottom-0 lg:left-[432px] lg:h-auto!" style={{ height: Math.round(glassVh() * (1 - DETENT_FRACTION[detent])) }}>
          <Photo
            fill
            photoId={p.photo.id}
            photo={p.photo}
            marks={p.holds}
            alt={`Photo of ${p.wall.name}, the ${p.wall.angleDeg}° spray wall at ${p.gym.name}, with the holds of ${p.name}`}
            dim={dim}
            overlay={steps && <Step steps={steps} />}
          />
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pt-[max(14px,env(safe-area-inset-top))]">
          <div className="pointer-events-auto">{glass.back}</div>
          <div className="pointer-events-auto">{glass.more}</div>
        </div>
        <AnimatePresence>
          <GlassSheet
            name="problem"
            detent={detent}
            setDetent={setDetent}
            onClose={() => setDetent('small')}
            header={
              <div className="px-5 pt-3 pb-1">
                <h1 className="type-title truncate">{p.name}</h1>
                <p className="mt-1 text-[15px] text-[#9A99A2]">
                  {p.publishedAt === null ? p.wall.name : `${p.wall.name} · ${dateLine(p.publishedAt, Date.now())}`}
                </p>
              </div>
            }
          >
            <article data-problem-page={p.id} className="flex flex-col pb-6">
              {panel}
            </article>
          </GlassSheet>
        </AnimatePresence>
        {menuSheet}
      </>
    );

  return (
    <article data-problem-page={p.id} className="flex flex-col pb-6">
      <Photo
        photoId={p.photo.id}
        photo={p.photo}
        marks={p.holds}
        alt={`Photo of ${p.wall.name}, the ${p.wall.angleDeg}° spray wall at ${p.gym.name}, with the holds of ${p.name}`}
        dim={dim}
        overlay={steps && <Step steps={steps} />}
      />
      <Panel>{panel}</Panel>
      {menuSheet}
    </article>
  );
}

/** The screen for one problem id. Router-free: links go through `go`, the back control comes in as `back`. `list` is the list it was opened from. */
export function ProblemViewView({ problemId, list, go, back }: { problemId: string; list?: string; go: Go; back?: ReactNode }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const ok = user?.profileComplete === true;
  const q = useProblem(problemId, ok);
  const [menu, setMenu] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  // The sheet goes with the focus in it, so it is handed back to the button that opened it.
  const closeMenu = () => {
    setMenu(false);
    more.current?.focus();
  };
  const parsed = list ? parseBrowseKey(list) : null;
  const browse = useBrowse(parsed?.photoId ?? null, parsed?.query ?? DEFAULT_BROWSE, ok && parsed !== null);
  const pages = parsed ? (browse.data?.pages ?? []) : [];
  const nav = list ? neighbours(pages, problemId) : null;
  const card = pages.flatMap((pg) => pg.items).find((i) => i.id === problemId) ?? null;
  const steps: Steps | null =
    nav && list
      ? {
          nav,
          list,
          go,
          more: async () => {
            const r = await browse.fetchNextPage();
            return neighbours(r.data?.pages ?? [], problemId)?.next ?? null;
          },
        }
      : null;
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || q.error instanceof TypeError;
  const glass = useSprayGlass();
  const tb = glass ? GLASS_PILL : TEXT_BUTTON;
  const moreButton = ok && q.data ? <MoreButton ref={more} onClick={() => setMenu(true)} /> : undefined;

  let body: ReactNode;
  if ((!me.isPending && !me.isError && !ok) || signedOut(q.error))
    body = (
      <Quiet>
        <p className="text-[17px] leading-[1.4]">Sign in to see this problem.</p>
        <A href="/onboarding" go={go} className={glass ? GLASS_PILL : 'vekt-cta text-[15px]'}>{user ? 'Finish profile' : 'Sign in'}</A>
      </Quiet>
    );
  else if (q.data) {
    if (glass)
      return (
        <GlassLayer name="problem">
          <Loaded key={q.data.id} p={q.data} go={go} steps={steps} offline={offline} menu={menu} onCloseMenu={closeMenu} glass={{ back, more: moreButton }} />
        </GlassLayer>
      );
    body = <Loaded key={q.data.id} p={q.data} go={go} steps={steps} offline={offline} menu={menu} onCloseMenu={closeMenu} />;
  }
  else if (q.data === null)
    body = (
      <Quiet>
        <p data-problem-missing className="text-[17px] leading-[1.4]">This problem isn't available.</p>
        <A href="/" go={go} className={tb}>Back to the map</A>
      </Quiet>
    );
  else if (card && parsed && (offline || q.isPending)) body = <Placeholder card={card} photoId={parsed.photoId} steps={steps} offline={offline} />;
  else if (offline)
    body = (
      <Quiet>
        <p role="status" className="text-[17px] leading-[1.4]">You're offline. Problems need a connection.</p>
        <button type="button" onClick={() => void q.refetch()} className={tb}>Try again</button>
      </Quiet>
    );
  else if (me.isPending || q.isPending) body = <Quiet><LoadingLine>Loading the problem</LoadingLine></Quiet>;
  else
    body = (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load this problem.</p>
        <button type="button" onClick={() => void q.refetch()} className={tb}>Try again</button>
      </Quiet>
    );

  return (
    <SprayFrame name="problem" title={q.data?.name ?? card?.name ?? 'Problem'} back={back} action={moreButton}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
    </SprayFrame>
  );
}

export function ProblemViewScreen() {
  const router = useRouter();
  const { problemId } = useParams({ from: '/spray/problem/$problemId' });
  const { list } = useSearch({ from: '/spray/problem/$problemId' });
  const go: Go = (href, opts) => void router.navigate(navigateOptions(href, opts));
  // With no earlier screen in the app (a shared link), back goes to this problem's wall (its past version, on an old photo) once it is known, else the map.
  const known = useProblem(problemId, false).data;
  return <ProblemViewView problemId={problemId} list={list} go={go} back={<SprayBack go={go} fallback={known ? problemBackFallback(known) : '/'} />} />;
}
