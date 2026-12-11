// One problem (/spray/problem/$problemId): the photo with the holds drawn by role, the legend, the same facts as text, and what you
// can do with it (edit and delete your own, hide as gym staff, report someone else's). Game-free. `ProblemViewView` is router-free.
import { useParams, useRouter, useSearch } from '@tanstack/react-router';
import { SETTER_TAGS, decodeCardHolds, footRuleLabel, gradeLabelOf, parseBrowseKey, roleCounts, type FootRuleKey, type SprayProblem, type SprayProblemCard } from '@vekt/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { Segmented } from '../design/Segmented';
import { pill } from '../design/pill';
import { TEXT_BUTTON } from '../lists/styles';
import { Sheet } from '../safety/PersonMenu';
import { ReportSheet } from '../safety/ReportSheet';
import { useMe } from '../session';
import { BUILTIN_SETTER_TAGS, tagName } from '../setter/tags';
import { anon, moreBy, next as nextWord, offlineCached, prev as prevWord } from './browseCopy';
import { DEFAULT_BROWSE } from './browseFilter';
import { showSetter } from './browseSession';
import { SprayBack } from './SprayBack';
import { signedOut } from './problemsApi';
import { PhotoViewer } from './PhotoViewer';
import { Legend, ProblemLayer } from './ProblemLayer';
import { hasSends, hiddenLine, removedLine, roleSummaryText, saveError } from './problemsCopy';
import { navigateOptions, neighbours, problemHref } from './problemNav';
import { oldDraftLine, oldProblemLine, seeWallNow } from './resetCopy';
import { useBrowse } from './useBrowse';
import { useHolds } from './useHolds';
import { usePhotoUrl } from './usePhotoUrl';
import { useProblem, useProblemActions } from './useProblems';
import { BenchmarkBadge } from './BenchmarkBadge';
import { CrowdGrade } from './CrowdGrade';
import { ProblemListActions } from './ProblemListActions';
import { SprayActivity } from './SprayActivity';
import { SprayComments } from './SprayComments';
import { SprayLogPanel } from './SprayLogPanel';
import { YourLogs } from './YourLogs';
import { activityTab, commentsTab } from './socialCopy';
import { usePendingLogs, useSocial } from './useSocial';

const RING = 'outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';
const BTN = `${pill} px-4 ${RING}`;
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

function Photo({ p, dim, onSettle, k }: { p: SprayProblem; dim: boolean; k: number; onSettle: (s: { k: number; zoomed: boolean }) => void }) {
  const { url, failed, retry } = usePhotoUrl(p.photo.id);
  const [zoomed, setZoomed] = useState(false);
  const ratio = { aspectRatio: `${p.photo.width} / ${p.photo.height}`, maxHeight: '70dvh' };
  if (url)
    return (
      <PhotoViewer
        photo={p.photo}
        url={url}
        alt={`Photo of ${p.wall.name}, the ${p.wall.angleDeg}° spray wall at ${p.gym.name}, with the holds of ${p.name}`}
        mode="view"
        wheel="gated"
        touch={zoomed ? 'none' : 'pan-y'}
        onSettle={(s) => {
          setZoomed(s.zoomed);
          onSettle(s);
        }}
        className="w-full bg-tile"
        style={ratio}
      >
        <ProblemLayer holds={p.holds} photo={p.photo} k={k} dim={dim} chosen={null} />
      </PhotoViewer>
    );
  if (failed)
    return (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load the photo.</p>
        <button type="button" onClick={retry} className={TEXT_BUTTON}>Try again</button>
      </Quiet>
    );
  return (
    <div className="grid w-full place-items-center bg-tile text-[15px] text-fg-muted" style={ratio} aria-busy="true">
      Loading the photo
    </div>
  );
}

function DimSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className={`vekt-press flex min-h-11 items-center gap-3 px-4 text-[15px] ${RING}`}>
      Dim the wall
      <span aria-hidden="true" className={`relative h-6 w-10 shrink-0 rounded-full ring-1 ring-inset ring-hair-strong ${on ? 'bg-fg' : 'bg-tile'}`}>
        <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-bg shadow-[0_1px_3px_rgb(0_0_0/0.3)] motion-safe:transition-transform motion-safe:duration-100 ${on ? 'translate-x-4' : ''}`} />
      </span>
    </button>
  );
}

function Ask({ text, yes, no, onYes, onNo }: { text: string; yes: string; no: string; onYes: () => void; onNo: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-1 border-y border-hair px-4 py-2">
      <p className="text-[15px] leading-[1.4]">{text}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onYes} className={BTN}>{yes}</button>
        <button type="button" onClick={onNo} className={BTN}>{no}</button>
      </div>
    </div>
  );
}

type Go = (href: string, opts?: { replace?: boolean }) => void;
type Steps = { nav: NonNullable<ReturnType<typeof neighbours>>; list: string; go: Go; more: () => Promise<string | null> };

/** Previous and Next through the list this problem was opened from. Buttons only: the arrow keys stay with the photo's pan. */
function StepRow({ steps }: { steps: Steps }) {
  const { nav, list, go, more } = steps;
  return (
    <div role="group" aria-label="Problems in this list" className="flex gap-2 px-4 pb-2">
      <button type="button" disabled={nav.prev === null} onClick={() => nav.prev && go(problemHref(nav.prev, list), { replace: true })} className={BTN}>{prevWord}</button>
      <button
        type="button"
        disabled={nav.next === null && !nav.needsMore}
        onClick={() => {
          if (nav.next) go(problemHref(nav.next, list), { replace: true });
          else void more().then((id) => id && go(problemHref(id, list), { replace: true }));
        }}
        className={BTN}
      >
        {nextWord}
      </button>
    </div>
  );
}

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
  const { url, failed, retry } = usePhotoUrl(photoId);
  const [k, setK] = useState(1);
  const holds = new Map((set?.holds ?? []).map((h) => [h.id, h.points]));
  const marks = decodeCardHolds(card.holds).flatMap(({ h, r }) => {
    const points = holds.get(h);
    return points ? [{ id: h, role: r, points, removed: false }] : [];
  });
  const ratio = { aspectRatio: set ? `${set.width} / ${set.height}` : '4 / 3', maxHeight: '70dvh' };
  return (
    <article data-problem-placeholder={card.id} className="flex flex-col pb-6">
      <p className="px-4 pt-3 pb-3 text-[15px] text-fg-muted">
        {gradeLabelOf(card.grade, 'boulder')} · {footRuleLabel(card.footRule.key as FootRuleKey, card.footRule.text)}
      </p>
      {card.benchmark && <div className="px-4 pb-2"><BenchmarkBadge /></div>}
      {offline && <p role="status" className="px-4 pb-2 text-[13px] text-fg-muted">{offlineCached}</p>}
      {steps && <StepRow steps={steps} />}
      {url && set ? (
        <PhotoViewer photo={set} url={url} alt={`Photo of the wall with the holds of ${card.name}`} mode="view" wheel="gated" touch="pan-y" onSettle={(v) => setK(v.k)} className="w-full bg-tile" style={ratio}>
          <ProblemLayer holds={marks} photo={set} k={k} dim chosen={null} />
        </PhotoViewer>
      ) : failed ? (
        <Quiet>
          <p role="alert" className="text-[17px] font-semibold">Couldn't load the photo.</p>
          <button type="button" onClick={retry} className={TEXT_BUTTON}>Try again</button>
        </Quiet>
      ) : (
        <div className="grid w-full place-items-center bg-tile text-[15px] text-fg-muted" style={ratio} aria-busy="true">Loading the photo</div>
      )}
      <p className="px-4 pt-3 text-[13px] text-fg-muted">Set by {card.setter?.name ?? anon}</p>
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

/** Logging, your logs, the grade, and Activity / Comments for a published problem. The page keys it by problem, so Next and Previous start fresh. */
function SocialPanels({ p }: { p: SprayProblem }) {
  const social = useSocial(p.id, !p.hidden).data;
  const pending = usePendingLogs(p.id);
  const [tab, setTab] = useState<Tab>('activity');
  return (
    <>
      <SprayLogPanel problem={p} social={social} pending={pending.rows} onQueued={pending.reload} />
      {!p.hidden && (
        <>
          <YourLogs logs={social?.you.logs ?? []} pending={pending.rows} problemId={p.id} publishedAt={p.publishedAt} onQueueChange={pending.reload} />
          {social && <CrowdGrade grade={p.grade} crowd={social.crowd} history={social.history} voted={social.you.vote} />}
          <div className="flex px-4 pt-4 pb-2">
            <Segmented
              label="Show"
              value={tab}
              options={[
                { value: 'activity', label: activityTab },
                { value: 'comments', label: commentsTab(social?.comments ?? 0) },
              ]}
              onChange={setTab}
            />
          </div>
          {tab === 'activity' ? <SprayActivity problemId={p.id} /> : <SprayComments problemId={p.id} canPost />}
        </>
      )}
    </>
  );
}

function Loaded({ p, go, steps, offline }: { p: SprayProblem; go: (href: string) => void; steps: Steps | null; offline: boolean }) {
  const actions = useProblemActions();
  const [dim, setDim] = useDim();
  const [k, setK] = useState(1);
  const [ask, setAsk] = useState<'delete' | null>(null);
  const [report, setReport] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const removed = p.holds.filter((h) => h.removed).length;
  const rule = footRuleLabel(p.footRule.key as FootRuleKey, p.footRule.text);
  const wallHref = `/spray/${encodeURIComponent(p.wall.id)}`;

  async function run(job: () => Promise<unknown>, then?: () => void) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await job();
      then?.();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article data-problem-page={p.id} className="flex flex-col pb-6">
      <p className="px-4 pt-3 pb-3 text-[15px] text-fg-muted">
        {gradeLabelOf(p.grade, 'boulder')} · {rule} · {p.wall.name} {p.wall.angleDeg}°
      </p>
      {p.benchmark && <div className="px-4 pb-2"><BenchmarkBadge /></div>}
      {offline && <p role="status" className="px-4 pb-2 text-[13px] text-fg-muted">{offlineCached}</p>}
      {steps && <StepRow steps={steps} />}
      <Photo p={p} dim={dim} k={k} onSettle={(s) => setK(s.k)} />
      <ResetBanner p={p} go={go} />
      <DimSwitch on={dim} onChange={setDim} />
      <Legend />
      <p data-role-list className="px-4 text-[15px] leading-[1.4]">{roleSummaryText(roleCounts(p.holds.map((h) => ({ r: h.role }))))}</p>
      {removed > 0 && <p className="px-4 pt-1 text-[15px] leading-[1.4] text-fg-muted">{removedLine(removed)}</p>}
      {p.tags.length > 0 && (
        <ul className="flex flex-wrap gap-2 px-4 pt-3">
          {p.tags.map((t) => (
            <li key={t} className="inline-flex min-h-8 items-center rounded-full border border-hair-strong px-3 text-[13px]">{tagName(BUILTIN_SETTER_TAGS, t)}</li>
          ))}
        </ul>
      )}
      {p.description && <p className="px-4 pt-3 text-[15px] leading-[1.4] whitespace-pre-line">{p.description}</p>}
      <p className="px-4 pt-3 text-[13px] text-fg-muted">Set by {p.setter?.name ?? anon}</p>
      {p.setter?.userId && (
        <div className="px-2">
          <a
            data-more-by=""
            href={wallHref}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              // The wall page's address has no filters, so the setter travels in the session and shows as a removable chip.
              showSetter(p.wall.id, { id: p.setter!.userId!, name: p.setter!.name }, KNOWN);
              go(wallHref);
            }}
            className={TEXT_BUTTON}
          >
            {moreBy(p.setter.name)}
          </a>
        </div>
      )}
      {p.status === 'draft' && <p data-draft className="px-4 pt-1 text-[13px] text-fg-muted">Draft</p>}
      {p.hidden && p.status !== 'published' && <p data-hidden role="status" className="px-4 pt-1 text-[15px]">{hiddenLine}</p>}
      {p.status === 'published' && <SocialPanels key={p.id} p={p} />}
      {p.status === 'published' && <ProblemListActions key={p.id} problemId={p.id} wallId={p.wall.id} />}
      {error !== null && <p role="alert" className="px-4 pt-3 text-[15px]">{saveError(error)}</p>}
      {ask === 'delete' && (
        <Ask
          text="Delete this problem? It will be taken off the wall for everyone."
          yes="Delete"
          no="Cancel"
          onYes={() => {
            setAsk(null);
            void run(() => actions.remove(p.id), () => go(wallHref));
          }}
          onNo={() => setAsk(null)}
        />
      )}
      {p.own && !p.canDelete && <p data-has-sends className="px-4 pt-3 text-[15px] leading-[1.4] text-fg-muted">{hasSends}</p>}
      <div className="flex flex-wrap gap-2 px-4 pt-4">
        {p.canEdit && !(p.own && p.hidden) && (
          <A href={`/spray/problem/${encodeURIComponent(p.id)}/edit`} go={go} className={BTN}>Edit</A>
        )}
        {p.canDelete && ask === null && (
          <button type="button" disabled={busy} onClick={() => setAsk('delete')} className={BTN}>Delete</button>
        )}
        {p.canHide && (
          <button type="button" disabled={busy} onClick={() => void run(() => actions.hide(p.id, !p.hidden))} className={BTN}>{p.hidden ? 'Show again' : 'Hide'}</button>
        )}
        {!p.own && (
          <button type="button" onClick={() => setReport(true)} className={BTN}>Report</button>
        )}
      </div>
      {report && (
        <Sheet title="Report problem" onClose={() => setReport(false)}>
          <ReportSheet target={{ type: 'spray_problem', id: p.id }} onDone={() => setReport(false)} onSent={() => go(wallHref)} />
        </Sheet>
      )}
    </article>
  );
}

/** The screen for one problem id. Router-free: links go through `go`, the back control comes in as `back`. `list` is the list it was opened from. */
export function ProblemViewView({ problemId, list, go, back }: { problemId: string; list?: string; go: Go; back?: ReactNode }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const ok = user?.profileComplete === true;
  const q = useProblem(problemId, ok);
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

  let body: ReactNode;
  if ((!me.isPending && !me.isError && !ok) || signedOut(q.error))
    body = (
      <Quiet>
        <p className="text-[17px] leading-[1.4]">Sign in to see this problem.</p>
        <A href="/onboarding" go={go} className="vekt-cta text-[15px]">{user ? 'Finish profile' : 'Sign in'}</A>
      </Quiet>
    );
  else if (q.data) body = <Loaded p={q.data} go={go} steps={steps} offline={offline} />;
  else if (q.data === null)
    body = (
      <Quiet>
        <p data-problem-missing className="text-[17px] leading-[1.4]">This problem isn't available.</p>
        <A href="/" go={go} className={TEXT_BUTTON}>Back to the map</A>
      </Quiet>
    );
  else if (card && parsed && (offline || q.isPending)) body = <Placeholder card={card} photoId={parsed.photoId} steps={steps} offline={offline} />;
  else if (offline)
    body = (
      <Quiet>
        <p role="status" className="text-[17px] leading-[1.4]">You're offline. Problems need a connection.</p>
        <button type="button" onClick={() => void q.refetch()} className={TEXT_BUTTON}>Try again</button>
      </Quiet>
    );
  else if (me.isPending || q.isPending) body = <Quiet><LoadingLine>Loading the problem</LoadingLine></Quiet>;
  else
    body = (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load this problem.</p>
        <button type="button" onClick={() => void q.refetch()} className={TEXT_BUTTON}>Try again</button>
      </Quiet>
    );

  return (
    <Frame title={q.data?.name ?? card?.name ?? 'Problem'} back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
    </Frame>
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
