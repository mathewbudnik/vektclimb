// The spray problem's sheet in the map-first look (2026-12-15): the climb sheet's layout (climbsheet/ClimbSheet.tsx, which
// matches the halftone-map mock-up's climb sheet, lab/halftone-map/R7.tsx) on a spray problem, from the glass kit. Header:
// the grade chip, the problem's name, who set it and when, ⋯ and close. Tiles: Log a send, filled (it reads Sent or Flashed
// once logged), Save (the wall's Saved list: a spray problem has no project) and Like. Stats: sends, what you have done on
// it, and the grade climbers give it once 3 have voted. Rows open pages inside the sheet with a back button, as the climb
// sheet's do: your logs, comments, who sent it, the grade, other problems on this wall. Add to list, dim the wall, what the
// marks mean, edit, hide, benchmark, delete and report are under ⋯ (the kit's GlassMenu). Game-free. Router-free: links
// go through `go`.
import { useQueryClient } from '@tanstack/react-query';
import {
  REPORT_NOTE_MAX,
  SETTER_TAGS,
  browseKey,
  footRuleLabel,
  gradeLabelOf,
  roleCounts,
  type FootRuleKey,
  type ReportReason,
  type SprayProblem,
  type SprayProblemCard,
  type SprayProblemLists,
} from '@vekt/shared';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { sendsText } from '../climbsheet/climbFacts';
import { KIT_ACCENT, ON_ACCENT } from '../climbsheet/zoneTint';
import { boxOf, GlassMenu, type Box, type GlassMenuItem } from '../design/GlassMenu';
import { haptic } from '../design/haptics';
import { RemixIcon } from '../design/remixIcons';
import { GlassSheet, GlassTile, SheetHeadButton, SheetRow, SheetRows, type Detent } from '../design/sheetKit';
import { MY_REPORTS_KEY, postReport } from '../safety/api';
import { reasonsFor, thanksLine } from '../safety/ReportSheet';
import { ApiError } from '../session';
import { BUILTIN_SETTER_TAGS, tagName } from '../setter/tags';
import { FillButton, fieldInput } from '../settings/rows';
import { anon, dateLine, moreBy, offlineCached } from './browseCopy';
import { DEFAULT_BROWSE } from './browseFilter';
import { showSetter } from './browseSession';
import { GLASS_TAP, GlassConfirm, GRADE_CHIP } from './glass';
import * as listsCopy from './listsCopy';
import { GlassClimbRow } from './ProblemBrowser';
import { useAddToList } from './ProblemListActions';
import { Legend } from './ProblemLayer';
import { hasSends, hiddenLine, needsConnection, removedLine, roleSummaryText, saveError, stillSaving } from './problemsCopy';
import { problemHref } from './problemNav';
import { oldDraftLine, oldProblemLine, seeWallNow } from './resetCopy';
import { SprayActivity } from './SprayActivity';
import { SprayComments } from './SprayComments';
import { GradeSheetBody, LogSheetBody, sentState, type Done } from './SprayLogPanel';
import { crowdLine, hiddenNoLog, logError, logGroup, yourLogs } from './socialCopy';
import { useBrowse } from './useBrowse';
import { useProblemActions } from './useProblems';
import { useLike, usePendingLogs, useSocial } from './useSocial';
import { useListActions, useProblemLists } from './useSprayLists';
import { YourLogs } from './YourLogs';

/** A page pushed inside the sheet. */
export type Sub = { kind: 'log' | 'grade' | 'logs' | 'comments' | 'activity' | 'others' | 'lists' | 'marks' | 'delete' | 'report' };

/** Pages that end in a control that commits: at the lower stops it would sit below the screen, so the sheet goes to full. */
const RAISES: ReadonlySet<Sub['kind']> = new Set(['log', 'grade', 'lists', 'delete', 'report']);

const TITLE: Record<Exclude<Sub['kind'], 'comments'>, string> = {
  log: logGroup,
  grade: 'Grade',
  logs: yourLogs,
  activity: 'Who sent it',
  others: 'On this wall',
  lists: listsCopy.sheetTitle,
  marks: 'Hold marks',
  delete: 'Delete problem',
  report: 'Report problem',
};
const commentsTitle = (n: number | undefined): string => (n ? `${n} ${n === 1 ? 'comment' : 'comments'}` : 'Comments');

const QUIET = 'text-[15px] text-[#9A99A2]';
const TILE = 'type-label flex h-[60px] flex-col items-center justify-center gap-1 rounded-[16px]';

/** The header: grade chip and name, who set it and when, then ⋯ and close (the climb sheet's header). */
function MainHeader({ grade, name, sub, more, onClose }: { grade: string; name: string; sub: string; more: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-start gap-3 px-5 pt-3 pb-1">
      <div className="min-w-0 flex-1">
        <h1 className="type-title">
          <span data-grade-chip className="mr-2 inline-grid h-[26px] min-w-[38px] -translate-y-[3px] place-items-center rounded-[9px] px-1.5 align-middle text-[14px] font-semibold tabular-nums" style={GRADE_CHIP}>
            {grade}
          </span>
          {name}
        </h1>
        <p className="mt-1 min-h-[1lh] text-[15px] text-[#9A99A2]">{sub}</p>
      </div>
      <div className="flex gap-2 pt-1">
        {more}
        <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
      </div>
    </div>
  );
}

/** Who set it and when: "Set by Quiet Otter · 12 Dec". A draft has no published day. */
const setLine = (setter: string, at: number | null, draft: boolean): string => [`Set by ${setter}`, at === null ? (draft ? 'Draft' : null) : dateLine(at, Date.now())].filter(Boolean).join(' · ');

/** The rule for feet and the wall, then benchmark and styles: one quiet line under the stats. */
function aboutLine(o: { footRule: SprayProblem['footRule']; wall?: SprayProblem['wall']; benchmark: boolean; tags?: string[] }): string {
  const wall = o.wall ? (o.wall.name.includes(`${o.wall.angleDeg}°`) ? o.wall.name : `${o.wall.name} ${o.wall.angleDeg}°`) : null;
  return [footRuleLabel(o.footRule.key as FootRuleKey, o.footRule.text), wall, o.benchmark ? 'Benchmark' : null, ...(o.tags ?? []).map((t) => tagName(BUILTIN_SETTER_TAGS, t))].filter(Boolean).join(' · ');
}

type Props = {
  /** The problem, or null while it loads (the list's card stands in). */
  p: SprayProblem | null;
  card: SprayProblemCard | null;
  offline: boolean;
  go: (href: string) => void;
  /** Close: leaves the problem, as back does. */
  onClose: () => void;
  detent: Detent;
  setDetent: (d: Detent) => void;
  dim: boolean;
  setDim: (on: boolean) => void;
};

/** The sheet for one problem. Next and Previous change `p` under it: the pages go and the sheet stays where it is. */
export function ProblemSheet({ p, card, offline, go, onClose, detent, setDetent, dim, setDim }: Props) {
  const id = p?.id ?? card?.id ?? '';
  const [nav, setNav] = useState<{ id: string; stack: Sub[]; dir: 1 | -1 }>({ id, stack: [], dir: 1 });
  if (nav.id !== id) setNav({ id, stack: [], dir: 1 });
  const top = nav.id === id ? nav.stack.at(-1) : undefined;
  const still = useReducedMotion() ?? false;

  // A page that ends in a control that commits raises the sheet to full; once no such page is open it goes back.
  const [before, setBefore] = useState<Detent | null>(null);
  const raised = nav.stack.some((s) => RAISES.has(s.kind));
  // In an effect, not during render: the detent is the screen's state (GlassProblem), and React refuses a parent's update mid-render.
  useLayoutEffect(() => {
    if (!before || raised) return;
    setBefore(null);
    setDetent(before);
  }, [before, raised, setDetent]);
  const push = useCallback(
    (s: Sub) => {
      if (RAISES.has(s.kind) && detent !== 'full') {
        setBefore((b) => b ?? detent);
        setDetent('full');
      }
      setNav((n) => ({ ...n, stack: [...n.stack, s], dir: 1 }));
    },
    [detent, setDetent],
  );
  const pop = useCallback(() => setNav((n) => ({ ...n, stack: n.stack.slice(0, -1), dir: -1 })), []);

  // Escape steps back a page. An open menu (its [data-menu-scrim]) takes its own Escape; the problem stays open.
  useEffect(() => {
    if (!top) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[data-menu-scrim]')) return;
      e.preventDefault();
      pop();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [top, pop]);

  // The next problem, and each page, starts at the top of the sheet.
  const box = useRef<HTMLDivElement>(null);
  const pageKey = top ? top.kind : `main-${id}`;
  useLayoutEffect(() => {
    const scroller = box.current?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, [pageKey]);

  return (
    <AnimatePresence>
      {p ? (
        <Loaded key="sheet" p={p} top={top} nav={nav} still={still} push={push} pop={pop} box={box} pageKey={pageKey} offline={offline} go={go} onClose={onClose} detent={detent} setDetent={setDetent} dim={dim} setDim={setDim} />
      ) : (
        <GlassSheet
          key="sheet"
          name="problem"
          detent={detent}
          setDetent={setDetent}
          onClose={onClose}
          header={<MainHeader grade={gradeLabelOf(card?.grade ?? null, 'boulder')} name={card?.name ?? ''} sub={card ? setLine(card.setter?.name ?? anon, card.publishedAt, card.status === 'draft') : ''} more={null} onClose={onClose} />}
          accent={KIT_ACCENT}
        >
          <div ref={box}>
            {card && (
              <article data-problem-placeholder={card.id} className="pb-6">
                {offline && <p role="status" className="mx-5 mt-3 text-[13px] text-[#9A99A2]">{offlineCached}</p>}
                <p className={`mx-5 mt-4 ${QUIET}`}>{aboutLine({ footRule: card.footRule, benchmark: card.benchmark ?? false })}</p>
              </article>
            )}
          </div>
        </GlassSheet>
      )}
    </AnimatePresence>
  );
}

type LoadedProps = Omit<Props, 'p' | 'card'> & {
  p: SprayProblem;
  top: Sub | undefined;
  nav: { stack: Sub[]; dir: 1 | -1 };
  still: boolean;
  push: (s: Sub) => void;
  pop: () => void;
  box: React.RefObject<HTMLDivElement | null>;
  pageKey: string;
};

function Loaded({ p, top, nav, still, push, pop, box, pageKey, offline, go, onClose, detent, setDetent, dim, setDim }: LoadedProps) {
  const published = p.status === 'published';
  const open = published && !p.hidden;
  const wallHref = `/spray/${encodeURIComponent(p.wall.id)}`;
  const actions = useProblemActions();
  const social = useSocial(p.id, open).data;
  const pending = usePendingLogs(p.id);
  const lists = useProblemLists(p.id, published);
  const listActions = useListActions();
  const likes = useLike(p.id);
  const [done, setDone] = useState<Done>(null);
  const [saved, setSaved] = useState<boolean>();
  const [benchmark, setBenchmark] = useState<boolean>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<Box | null>(null);
  const moreEl = useRef<HTMLElement | null>(null);
  // Once the server's own state arrives it carries Sent; the tap's stand-in goes (as the send bar does).
  useEffect(() => {
    if (social) setDone(null);
  }, [social]);

  const listData: SprayProblemLists | null = lists.data ? { ...lists.data, ...(saved === undefined ? {} : { saved }), ...(benchmark === undefined ? {} : { benchmark }) } : null;
  const { sent, result } = sentState(social, pending.rows, done);
  const flashed = sent && result === 'flash';
  const tried = (social?.you.logs.length ?? 0) > 0 || pending.rows.length > 0;
  const you = social || pending.rows.length > 0 || done ? (flashed ? 'Flashed' : sent ? 'Sent' : tried ? 'Tried' : 'Not yet') : '–';
  const liked = social?.you.liked ?? false;
  const logCount = (social?.you.logs.length ?? 0) + pending.rows.length;
  const removed = p.holds.filter((h) => h.removed).length;
  const setterName = p.setter?.name ?? anon;
  const setterId = p.setter?.userId ?? null;
  const accent = KIT_ACCENT;

  async function run(job: () => Promise<unknown>, message: (e: unknown) => string = saveError) {
    if (busy) return;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      await job();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  const onSave = () => {
    if (offline) return setError(listsCopy.offlineLists);
    if (!listData || busy) return;
    haptic('commit');
    void run(async () => setSaved((await listActions.save(p.id, !listData.saved)).saved), (e) => listsCopy.listError(e));
  };
  const onLike = () => {
    if (likes.busy) return;
    haptic('commit');
    setError('');
    likes.set(!liked).catch((e: unknown) => setError(logError(e)));
  };

  // ----- ⋯ -----
  const why = offline ? needsConnection : busy ? stillSaving : undefined;
  const groups: GlassMenuItem[][] = [
    published && listData ? [{ id: 'list', label: listsCopy.addToList, icon: 'add' as const }] : [],
    [
      { id: 'dim', label: 'Dim the wall', on: dim },
      { id: 'marks', label: 'What the marks mean', icon: 'question' as const },
    ],
    [
      ...(p.canEdit && !(p.own && p.hidden) ? [{ id: 'edit', label: 'Edit', icon: 'edit' as const }] : []),
      ...(p.canHide ? [{ id: 'hide', label: p.hidden ? 'Show again' : 'Hide', icon: p.hidden ? ('eye' as const) : ('eyeOff' as const), detail: why }] : []),
      ...(listData?.canBenchmark ? [{ id: 'benchmark', label: listsCopy.benchmarkWord, on: listData.benchmark, detail: why }] : []),
      ...(p.canDelete ? [{ id: 'delete', label: 'Delete', icon: 'deleteBin' as const }] : []),
    ],
    !p.own ? [{ id: 'report', label: 'Report', icon: 'flag' as const }] : [],
  ].filter((g) => g.length > 0);
  const closeMenu = () => {
    setMenu(null);
    moreEl.current?.focus();
  };
  const onPick = (pick: string) => {
    closeMenu();
    if (pick === 'list') push({ kind: 'lists' });
    else if (pick === 'dim') setDim(!dim);
    else if (pick === 'marks') push({ kind: 'marks' });
    else if (pick === 'edit') go(`/spray/problem/${encodeURIComponent(p.id)}/edit`);
    else if (pick === 'hide' && !why) void run(() => actions.hide(p.id, !p.hidden));
    else if (pick === 'benchmark' && !why && listData)
      void run(async () => {
        const a = await listActions.benchmark(p.id, !listData.benchmark);
        setBenchmark(a.benchmark);
        setStatus(listsCopy.benchmarkStatus(a.benchmark));
      }, listsCopy.listError);
    else if (pick === 'delete') push({ kind: 'delete' });
    else if (pick === 'report') push({ kind: 'report' });
  };
  const openMenu = (el: HTMLElement) => {
    moreEl.current = el;
    setMenu(boxOf(el));
  };

  // ----- header -----
  const header = top ? (
    <div className="flex items-center gap-3 px-5 pt-3 pb-1">
      <SheetHeadButton name="back" icon="arrowLeftS" label="Back" onTap={pop} />
      <h2 data-sheet-title className="type-title min-w-0 flex-1 truncate">
        {top.kind === 'comments' ? commentsTitle(social?.comments) : TITLE[top.kind]}
      </h2>
      <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
    </div>
  ) : (
    <MainHeader
      grade={gradeLabelOf(p.grade, 'boulder')}
      name={p.name}
      sub={setLine(setterName, p.publishedAt, p.status === 'draft')}
      more={<SheetHeadButton name="more" icon="dotsThree" label="More" onTap={openMenu} onHold={openMenu} forced={menu ? 'down' : undefined} />}
      onClose={onClose}
    />
  );

  // ----- body -----
  let body: ReactNode;
  if (top) body = <Page sub={top} p={p} social={social} pending={pending} done={done} setDone={setDone} listData={listData} offline={offline} busy={busy} error={error} go={go} pop={pop} onDelete={() => void run(async () => { await actions.remove(p.id); go(wallHref); })} />;
  else {
    const logLabel = flashed ? 'Flashed' : sent ? 'Sent' : 'Log a send';
    const crowd = social && social.crowd.grade !== null ? gradeLabelOf(social.crowd.grade, 'boulder') : null;
    const stats: [string, string, string][] = published
      ? [['sends', 'All time', social ? sendsText(social.sends) : '–'], ['you', 'You', you], ...(crowd ? [['crowd', 'Climbers say', crowd] as [string, string, string]] : [])]
      : [];
    const gradeValue = social ? (social.you.vote !== null ? `You said ${gradeLabelOf(social.you.vote, 'boulder')}` : (crowdLine(social.crowd)?.replace(/^Climbers say /, '') ?? (social.you.canVote ? 'Vote' : ''))) : '';
    body = (
      <div data-problem-page={p.id} data-you={you}>
        <Notes p={p} offline={offline} go={go} />
        {published && (
          <div className="mt-4 grid grid-cols-3 gap-2 px-5" data-send-bar data-accent={accent} data-log-state={flashed ? 'flashed' : sent ? 'sent' : 'none'}>
            {open && (
              <GlassTile name="log" fill label={sent ? `${logLabel}. Log again` : 'Log a send'} onTap={() => push({ kind: 'log' })} className={TILE} style={{ background: accent, color: ON_ACCENT }}>
                <motion.span key={logLabel} className="grid place-items-center" initial={still ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 22 }}>
                  <RemixIcon name={flashed ? 'flashlight' : 'check'} className="size-[22px]" />
                </motion.span>
                {logLabel}
              </GlassTile>
            )}
            <GlassTile name="save" label={listData?.saved ? `${listsCopy.savedWord}. Tap to take it out` : listsCopy.saveWord} onTap={onSave} className={`${TILE} ${listData && !offline ? '' : 'opacity-40'}`} style={{ color: accent }}>
              <RemixIcon name="bookmark" filled={listData?.saved ?? false} className="size-[21px]" />
              {listData?.saved ? listsCopy.savedWord : listsCopy.saveWord}
            </GlassTile>
            {open && (
              <GlassTile name="like" label={liked ? 'Liked. Tap to take it back' : 'Like'} onTap={onLike} className={`${TILE} ${likes.busy ? 'opacity-40' : ''}`} style={{ color: accent }}>
                <RemixIcon name="thumbUp" filled={liked} className="size-[21px]" />
                {liked ? 'Liked' : 'Like'}
              </GlassTile>
            )}
          </div>
        )}
        {p.hidden && published && <p data-hidden-no-log role="status" className="mx-5 mt-3 text-[15px] leading-[1.4]">{hiddenNoLog}</p>}
        {status && <p role="status" className="mx-5 mt-3 text-[15px]">{status}</p>}
        {error && <p role="alert" className="mx-5 mt-3 text-[15px] leading-[1.4]">{error}</p>}
        {stats.length > 0 && (
          <div className="mt-5 grid grid-cols-3 px-5">
            {stats.map(([key, label, value], i) => (
              <div key={key} data-problem-stat={key} className={`px-3 first:pl-0 ${i ? 'border-l border-white/[0.1]' : ''}`}>
                <div className="type-caption text-[#8E8D95]">{label}</div>
                <div className="mt-0.5 text-[17px] font-semibold tabular-nums">{value}</div>
              </div>
            ))}
          </div>
        )}
        <p className={`mx-5 mt-4 ${QUIET}`}>{aboutLine(p)}</p>
        {p.description && <p className="mx-5 mt-2 text-[15px] leading-[1.45] whitespace-pre-line">{p.description}</p>}
        {removed > 0 && <p className="mx-5 mt-2 text-[15px] leading-[1.4] text-[#9A99A2]">{removedLine(removed)}</p>}
        {p.own && !p.canDelete && <p data-has-sends className="mx-5 mt-2 text-[13px] leading-[1.4] text-[#9A99A2]">{hasSends}</p>}
        <p data-role-list className="sr-only">{roleSummaryText(roleCounts(p.holds.map((h) => ({ r: h.role }))))}</p>
        {open && (
          <SheetRows>
            <SheetRow title={yourLogs} value={String(logCount)} onTap={() => push({ kind: 'logs' })} data="logs" />
            <SheetRow title="Comments" value={social ? String(social.comments) : ''} onTap={() => push({ kind: 'comments' })} data="comments" />
            <SheetRow title="Who sent it" value={social ? String(social.sends) : ''} onTap={() => push({ kind: 'activity' })} data="activity" />
            <SheetRow title="Grade" value={gradeValue} onTap={() => push({ kind: 'grade' })} data="grade" />
          </SheetRows>
        )}
        <SheetRows>
          <OthersRow p={p} onTap={() => push({ kind: 'others' })} />
          {setterId && (
            <SheetRow
              title={moreBy(setterName)}
              onTap={() => {
                // The wall page's address has no filters, so the setter travels in the session and shows as a removable chip.
                showSetter(p.wall.id, { id: setterId, name: setterName }, { presets: null, tags: SETTER_TAGS });
                go(wallHref);
              }}
              data="more-by"
              attrs={{ 'data-more-by': '', 'data-set-by': '' }}
            />
          )}
        </SheetRows>
      </div>
    );
  }

  return (
    <>
      <GlassSheet name="problem" detent={detent} setDetent={setDetent} onClose={onClose} header={header} accent={accent}>
        <div ref={box}>
          <AnimatePresence initial={false} mode="wait" custom={nav.dir}>
            <motion.div
              key={pageKey}
              custom={nav.dir}
              initial={still ? { opacity: 0 } : { opacity: 0, x: 28 * nav.dir }}
              animate={{ opacity: 1, x: 0 }}
              exit={still ? { opacity: 0 } : { opacity: 0, x: -28 * nav.dir }}
              transition={still ? { duration: 0.12 } : { type: 'spring', stiffness: 520, damping: 44 }}
            >
              {body}
            </motion.div>
          </AnimatePresence>
        </div>
      </GlassSheet>
      <AnimatePresence>
        {menu && <GlassMenu key="more" from={menu} label="More" groups={groups} align="right" onPick={onPick} onClose={closeMenu} dataAttr={{ 'data-problem-menu': '' }} />}
      </AnimatePresence>
    </>
  );
}

/** Lines above the tiles: an old photo (with the way to the wall now), offline, a draft, hidden by the gym. */
function Notes({ p, offline, go }: { p: SprayProblem; offline: boolean; go: (href: string) => void }) {
  const wallHref = `/spray/${encodeURIComponent(p.wall.id)}`;
  return (
    <>
      {!p.photo.current && (
        <div data-reset-banner className="mx-5 mt-3 flex flex-col items-start gap-2">
          <p role="status" className="text-[15px] leading-[1.4]">{p.status === 'draft' && p.own ? oldDraftLine : oldProblemLine(p.photo.replacedAt)}</p>
          <a
            href={wallHref}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              go(wallHref);
            }}
            className={GLASS_TAP}
          >
            {seeWallNow}
          </a>
        </div>
      )}
      {offline && <p role="status" className="mx-5 mt-3 text-[13px] text-[#9A99A2]">{offlineCached}</p>}
      {p.status === 'draft' && <p data-draft className="mx-5 mt-3 text-[13px] text-[#9A99A2]">Draft</p>}
      {p.hidden && p.status !== 'published' && <p data-hidden role="status" className="mx-5 mt-3 text-[15px]">{hiddenLine}</p>}
    </>
  );
}

/** The problems on the same photo, as the wall's list (newest first). */
function useOthers(p: SprayProblem) {
  const q = useBrowse(p.photo.id, DEFAULT_BROWSE);
  const items = (q.data?.pages ?? []).flatMap((pg) => pg.items);
  const others = items.filter((c) => c.id !== p.id);
  const total = q.data?.pages[0]?.total ?? null;
  // Exact once every page is in; before that, the total less this problem when it is one of them.
  const count = total === null ? null : q.hasNextPage ? Math.max(0, total - (p.status === 'published' && !p.hidden ? 1 : 0)) : others.length;
  return { q, others, count, key: browseKey(p.photo.id, DEFAULT_BROWSE) };
}

function OthersRow({ p, onTap }: { p: SprayProblem; onTap: () => void }) {
  const { count } = useOthers(p);
  return <SheetRow title="Other problems on this wall" value={count === null ? '' : String(count)} onTap={onTap} data="other-problems" />;
}

function OthersPage({ p, go }: { p: SprayProblem; go: (href: string) => void }) {
  const { q, others, key } = useOthers(p);
  if (q.isPending) return <p className={`mx-5 mt-3 ${QUIET}`} aria-busy="true">Loading problems</p>;
  if (q.isError && others.length === 0)
    return (
      <div className="mx-5 mt-3 flex flex-col items-start gap-3">
        <p role="alert" className="text-[15px]">Couldn't load the problems.</p>
        <button type="button" onClick={() => void q.refetch()} className={GLASS_TAP}>Try again</button>
      </div>
    );
  if (others.length === 0) return <p className={`mx-5 mt-3 ${QUIET}`}>No other problems on this wall yet.</p>;
  return (
    <div data-other-problems>
      <SheetRows>
        {others.map((c) => (
          <GlassClimbRow key={c.id} card={c} href={problemHref(c.id, key)} go={go} />
        ))}
      </SheetRows>
      {q.hasNextPage && (
        <div className="mx-5 mt-4">
          <button type="button" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} className={GLASS_TAP}>Show more</button>
        </div>
      )}
    </div>
  );
}

type PageProps = {
  sub: Sub;
  p: SprayProblem;
  social: ReturnType<typeof useSocial>['data'];
  pending: ReturnType<typeof usePendingLogs>;
  done: Done;
  setDone: (d: Done) => void;
  listData: SprayProblemLists | null;
  offline: boolean;
  busy: boolean;
  error: string;
  go: (href: string) => void;
  pop: () => void;
  onDelete: () => void;
};

function Page({ sub, p, social, pending, done, setDone, listData, offline, busy, error, go, pop, onDelete }: PageProps) {
  switch (sub.kind) {
    case 'log':
      return (
        <div className="pt-2">
          <LogSheetBody problem={p} social={social} pending={pending.rows} done={done} onDone={setDone} onClose={pop} onQueued={pending.reload} />
        </div>
      );
    case 'grade':
      return social ? (
        <div className="px-5 pt-4">
          <GradeSheetBody problem={p} social={social} />
        </div>
      ) : (
        <p className={`mx-5 mt-3 ${QUIET}`} aria-busy="true">Loading</p>
      );
    case 'logs':
      return pending.rows.length + (social?.you.logs.length ?? 0) === 0 ? (
        <p className={`mx-5 mt-3 ${QUIET}`}>No logs yet. Tap Log a send when you send it or try it.</p>
      ) : (
        <div className="-mt-3">
          <YourLogs logs={social?.you.logs ?? []} pending={pending.rows} problemId={p.id} publishedAt={p.publishedAt} onQueueChange={pending.reload} />
        </div>
      );
    case 'comments':
      return (
        <div className="pt-2">
          <SprayComments problemId={p.id} canPost />
        </div>
      );
    case 'activity':
      return <SprayActivity problemId={p.id} />;
    case 'others':
      return <OthersPage p={p} go={go} />;
    case 'lists':
      return listData ? <ListsPage data={listData} problemId={p.id} wallId={p.wall.id} offline={offline} /> : <p className={`mx-5 mt-3 ${QUIET}`} aria-busy="true">Loading</p>;
    case 'marks':
      return (
        <div data-marks className="pt-2">
          <Legend />
          <p className={`mx-5 mt-2 ${QUIET}`}>{roleSummaryText(roleCounts(p.holds.map((h) => ({ r: h.role }))))}</p>
        </div>
      );
    case 'delete':
      return (
        <div data-delete-step className="px-5 pt-1">
          <p className="text-[17px] leading-[1.4]">Delete this problem? It will be taken off the wall for everyone.</p>
          <p className={`mt-2 ${QUIET}`}>This can’t be undone.</p>
          {error && (
            <p role="alert" className="mt-2 text-[15px]">
              {error}
            </p>
          )}
          <div className="mt-4">
            <GlassConfirm yes="Delete" no="Cancel" yesLabel="Delete problem" busy={busy || offline} onYes={onDelete} onNo={pop} />
          </div>
          {offline && <p className={`mt-3 ${QUIET}`}>{needsConnection}</p>}
        </div>
      );
    case 'report':
      return <ReportPage problemId={p.id} onDone={pop} onSent={() => go(`/spray/${encodeURIComponent(p.wall.id)}`)} />;
  }
}

/** Add to list as a page: your lists and (staff) the gym's as check rows, then a new list. */
function ListsPage({ data, problemId, wallId, offline }: { data: SprayProblemLists; problemId: string; wallId: string; offline: boolean }) {
  const { mine, gym, checked, toggle, make, name, setName, busy, error } = useAddToList(data, problemId, wallId, offline);
  const off = offline || busy !== null;
  return (
    <div data-add-to-list>
      <h3 className="type-label mx-8 mt-5 -mb-3 text-[#8E8D95]">{listsCopy.yourLists}</h3>
      {mine.length > 0 ? (
        <div role="group" aria-label={listsCopy.yourLists}>
          <SheetRows>
            {mine.map((r) => (
              <SheetRow key={r.id} title={r.name} checked={checked(r)} onTap={() => !off && void toggle(r)} data={`list-${r.id}`} />
            ))}
          </SheetRows>
        </div>
      ) : (
        <p className={`mx-5 mt-5 ${QUIET}`}>{listsCopy.sheetEmpty}</p>
      )}
      {data.canBenchmark && gym.length > 0 && (
        <>
          <h3 className="type-label mx-8 mt-7 -mb-3 text-[#8E8D95]">{listsCopy.gymLists}</h3>
          <div role="group" aria-label={listsCopy.gymLists}>
            <SheetRows>
              {gym.map((r) => (
                <SheetRow key={r.id} title={r.name} checked={checked(r)} onTap={() => !off && void toggle(r)} data={`list-${r.id}`} />
              ))}
            </SheetRows>
          </div>
        </>
      )}
      <form onSubmit={(e) => void make(e)} className="mx-4 mt-6 flex flex-col gap-2">
        <label htmlFor="atl-new" className="type-label px-1 text-[#9A99A2]">{listsCopy.newListName}</label>
        <input id="atl-new" value={name} maxLength={40} autoComplete="off" onChange={(e) => setName(e.target.value)} className={fieldInput} />
        <FillButton type="submit" name="make-list" disabled={busy !== null || offline || !name.trim()} className="mt-2">
          {listsCopy.makeList}
        </FillButton>
      </form>
      {offline && <p role="status" className={`mx-5 mt-3 text-[13px] text-[#9A99A2]`}>{listsCopy.offlineLists}</p>}
      {error && <p role="alert" className="mx-5 mt-3 text-[15px]">{error}</p>}
    </div>
  );
}

const PAIR = 'h-[50px] rounded-full text-[16px] font-semibold';
/** A note field on the sheet, as the climb sheet's report form. */
const FIELD = 'w-full rounded-[14px] bg-white/[0.06] px-4 text-[16px] text-fg placeholder:text-[#8E8D95] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30';

/**
 * Report a problem: the climb sheet's report form (climbsheet/pages.tsx ReportForm, not exported) on a spray problem: the
 * reasons as a pick list, a note for "Something else", Send; then the thanks line. The same call and refresh as the safety sheet.
 */
function ReportPage({ problemId, onDone, onSent }: { problemId: string; onDone: () => void; onSent: () => void }) {
  const qc = useQueryClient();
  const reasons = reasonsFor('spray_problem');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function send() {
    if (!reason || busy) return;
    setBusy(true);
    setError('');
    try {
      const text = note.trim();
      await postReport({ targetType: 'spray_problem', targetId: problemId, reason, ...(text && reason === 'other' ? { note: text } : {}) });
      haptic('commit');
      setSent(true);
      void qc.invalidateQueries({ queryKey: MY_REPORTS_KEY });
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'rate_limited' ? 'Too many reports today. Try again tomorrow.' : 'Couldn’t send. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <div data-report-sent className="px-5 pt-1">
        <p role="status" className="text-[17px] leading-[1.4]">
          {thanksLine('spray_problem')}
        </p>
        <div className="mt-4 grid">
          <GlassTile
            name="report-done"
            label="Done"
            onTap={() => {
              onDone();
              onSent();
            }}
            className={PAIR}
          >
            Done
          </GlassTile>
        </div>
      </div>
    );

  return (
    <div data-report-form="spray_problem">
      <div role="group" aria-label="Why are you reporting this?">
        <SheetRows>
          {reasons.map((r) => (
            <SheetRow key={r.value} title={r.label} checked={reason === r.value} onTap={() => setReason(r.value as ReportReason)} data={`reason-${r.value}`} />
          ))}
        </SheetRows>
      </div>
      {reason === 'other' && (
        <div className="mx-4 mt-3">
          <textarea aria-label="Note" value={note} maxLength={REPORT_NOTE_MAX} rows={3} onChange={(e) => setNote(e.target.value)} placeholder="What happened? (optional)" className={`${FIELD} resize-none py-3 leading-[1.4]`} />
          <p className="type-caption pr-1 text-right text-[#9A99A2] tabular-nums">
            {note.length}/{REPORT_NOTE_MAX}
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="px-5 pt-2 text-[15px]">
          {error}
        </p>
      )}
      <div className="mx-4 mt-4 grid">
        <GlassTile name="report-send" label="Send report" onTap={() => void send()} className={`${PAIR} ${!reason || busy ? 'opacity-40' : ''}`}>
          Send
        </GlassTile>
      </div>
    </div>
  );
}
