// One list (/spray/list/$listId) and a wall's Saved page (/spray/$wallId/saved): the problems on it you can see, each with its grade,
// and for the owner (or the gym's staff) rename, public, share, order, remove and delete. Game-free. The views are router-free.
import { useParams, useRouter } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { footRuleLabel, gradeLabelOf, type FootRuleKey, type SprayListItem, type SprayListPage } from '@vekt/shared';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { navigateOptions } from './problemNav';
import { GLASS_FILL_TAP, GLASS_TAP, SprayFrame, sprayTextButton, sprayTitleWeight, useSprayGlass } from './glass';
import { GlassConfirm } from '../design/confirm';
import { GLASS_GROUP, LinkRow } from './glassRows';
import { SwitchRow, fieldInput, fieldLabel } from '../settings/rows';
import { pill } from '../design/pill';
import { GradeChip } from '../design/sheetKit';
import { ShareNote, useShare } from '../feed/ShareNote';
import { FIELD, TEXT_BUTTON } from '../lists/styles';
import { API_BASE, isNative } from '../native/platform';
import { SpraySheet } from './SpraySheet';
import { GlassReport } from './GlassReport';
import { ReportSheet } from '../safety/ReportSheet';
import { useMe } from '../session';
import { signedOut } from './api';
import { BenchmarkBadge } from './BenchmarkBadge';
import { showList } from './browseSession';
import { FOCUS_RING } from './chipStyle';
import { CircuitProgress } from './CircuitProgress';
import { ListLink } from './ListLink';
import { ListOrderEditor } from './ListOrderEditor';
import { sprayListShareUrl } from './listsApi';
import * as copy from './listsCopy';
import { SprayBack, useSprayDone } from './SprayBack';
import { refreshLists, useListActions, useSaved, useSprayList } from './useSprayLists';

const BTN = `${pill} px-4 disabled:opacity-40 ${FOCUS_RING}`;
const KNOWN = { presets: null, tags: [] } as const;
const wallHref = (id: string) => `/spray/${encodeURIComponent(id)}`;
/** `replace` swaps this entry out, so a deleted or retired page isn't left one Back away. */
type Go = (href: string, opts?: { replace?: boolean }) => void;

const Quiet = ({ children }: { children: ReactNode }) => <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;

function Switch({ label, on, disabled, onToggle }: { label: string; on: boolean; disabled: boolean; onToggle: () => void }) {
  // Map-first: the one glass switch (settings/rows.tsx), in a kit row.
  if (useSprayGlass())
    return (
      <div className="overflow-hidden rounded-[14px] bg-white/[0.06]">
        <SwitchRow label={label} on={on} busy={disabled} onToggle={onToggle} />
      </div>
    );
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={onToggle} className={`vekt-press flex min-h-11 items-center justify-between gap-3 text-[15px] disabled:opacity-40 ${FOCUS_RING}`}>
      {label}
      <span aria-hidden="true" className={`relative h-6 w-10 shrink-0 rounded-full ring-1 ring-inset ring-hair-strong ${on ? 'bg-fg' : 'bg-tile'}`}>
        <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-bg shadow-[0_1px_3px_rgb(0_0_0/0.3)] motion-safe:transition-transform motion-safe:duration-100 ${on ? 'translate-x-4' : ''}`} />
      </span>
    </button>
  );
}

function Row({ item, n, go, onRemove, busy }: { item: SprayListItem; n: number | null; go: (href: string) => void; onRemove: (() => void) | null; busy: boolean }) {
  if (useSprayGlass()) {
    // Map-first: the climb sheet's row in the kit's card; a circuit's number before the chip, Remove a quiet glass pill.
    const sub = [
      footRuleLabel(item.footRule.key as FootRuleKey, item.footRule.text),
      item.benchmark ? 'Benchmark' : null,
      !item.current ? copy.pastVersion : null,
      item.hidden ? copy.hiddenWord : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const leading = (
      <span className="flex shrink-0 items-center gap-2">
        {n !== null && <span aria-hidden="true" className="w-5 text-[15px] text-fg-muted tabular-nums">{n}.</span>}
        <GradeChip grade={gradeLabelOf(item.grade, 'boulder')} colour={null} size="md" />
      </span>
    );
    return (
      <li data-list-item={item.id} className="flex items-center">
        <LinkRow href={`/spray/problem/${encodeURIComponent(item.id)}`} go={go} title={item.name} sub={sub} leading={leading} value={item.sent ? copy.sentWord : undefined} data={`problem-${item.id}`} />
        {onRemove && (
          <button type="button" aria-label={copy.removeLabel(item.name)} disabled={busy} onClick={onRemove} className={sprayTextButton(TEXT_BUTTON)}>Remove</button>
        )}
      </li>
    );
  }
  return (
    <li data-list-item={item.id} className="flex items-center border-t border-hair first:border-t-0">
      <ListLink href={`/spray/problem/${encodeURIComponent(item.id)}`} go={go} className={`vekt-press flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 ${FOCUS_RING}`}>
        {n !== null && <span aria-hidden="true" className="w-6 shrink-0 text-[15px] text-fg-muted tabular-nums">{n}.</span>}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-[16px] font-medium">{item.name}</span>
          <span className="truncate text-[15px]">{gradeLabelOf(item.grade, 'boulder')} · {footRuleLabel(item.footRule.key as FootRuleKey, item.footRule.text)}</span>
          {(item.benchmark || !item.current || item.sent || item.hidden) && (
            <span className="flex flex-wrap items-center gap-x-3 text-[13px] text-fg-muted">
              {item.benchmark && <BenchmarkBadge size="sm" />}
              {!item.current && <span>{copy.pastVersion}</span>}
              {item.sent && <span>{copy.sentWord}</span>}
              {item.hidden && <span>{copy.hiddenWord}</span>}
            </span>
          )}
        </span>
      </ListLink>
      {onRemove && (
        <button type="button" aria-label={copy.removeLabel(item.name)} disabled={busy} onClick={onRemove} className={sprayTextButton(`${TEXT_BUTTON} shrink-0 text-fg-muted disabled:opacity-40`)}>Remove</button>
      )}
    </li>
  );
}

type Step = 'idle' | 'rename' | 'delete';

function Controls({ page, offline, go, onOrder }: { page: SprayListPage; offline: boolean; go: Go; onOrder: () => void }) {
  const actions = useListActions();
  const leaveTo = useSprayDone(go);
  // Map-first: the kit's field, glass pills (Save filled) and the red glass confirm for Delete. Off: unchanged.
  const glass = useSprayGlass();
  const [step, setStep] = useState<Step>('idle');
  const [name, setName] = useState(page.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = page.id!;
  const benchmarks = page.kind === 'benchmarks';
  const personal = page.kind === 'personal';
  const off = offline || busy;

  async function run(job: () => Promise<unknown>, then?: () => void) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await job();
      then?.();
    } catch (e) {
      setError(copy.listError(e, !personal));
    } finally {
      setBusy(false);
    }
  }

  const rename = (e: FormEvent) => {
    e.preventDefault();
    const next = name.trim();
    if (next) void run(() => actions.patch(id, { name: next }), () => setStep('idle'));
  };

  if (step === 'rename')
    return (
      <form onSubmit={rename} className={glass ? 'flex flex-col gap-2 px-4 pt-2 pb-3' : 'flex flex-col gap-2 px-4 pb-3'}>
        <label htmlFor="list-rename" className={glass ? fieldLabel : 'text-[15px] font-medium'}>{copy.listNameLabel}</label>
        <input id="list-rename" value={name} maxLength={40} autoComplete="off" onChange={(e) => setName(e.target.value)} className={glass ? fieldInput : `${FIELD} min-h-11`} />
        {error && <p role="alert" className="text-[15px]">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={off || !name.trim()} className={glass ? GLASS_FILL_TAP : `${BTN} bg-fg text-bg`}>{copy.saveWord}</button>
          <button type="button" disabled={busy} onClick={() => { setStep('idle'); setError(''); }} className={glass ? GLASS_TAP : BTN}>{copy.cancel}</button>
        </div>
      </form>
    );
  if (step === 'delete' && glass)
    return (
      <div role="alert" className="flex flex-col gap-3 px-4 pt-1 pb-3">
        <p className="text-[15px] leading-[1.4]">{copy.deleteAsk(benchmarks)}</p>
        {error && <p className="text-[15px]">{error}</p>}
        <GlassConfirm
          yes={copy.deleteWord}
          no={copy.cancel}
          busy={busy}
          onYes={() => {
            if (!offline) void run(() => actions.remove(id), () => leaveTo(wallHref(page.wall.id)));
          }}
          onNo={() => {
            setStep('idle');
            setError('');
          }}
        />
      </div>
    );
  if (step === 'delete')
    return (
      <div role="alert" className="flex flex-col items-start gap-1 border-y border-hair px-4 py-2">
        <p className="text-[15px] leading-[1.4]">{copy.deleteAsk(benchmarks)}</p>
        {error && <p className="text-[15px]">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={off} onClick={() => void run(() => actions.remove(id), () => leaveTo(wallHref(page.wall.id)))} className={BTN}>{copy.deleteWord}</button>
          <button type="button" disabled={busy} onClick={() => { setStep('idle'); setError(''); }} className={BTN}>{copy.cancel}</button>
        </div>
      </div>
    );
  return (
    <div data-list-controls className="flex flex-col px-4 pb-3">
      <div className="flex flex-wrap items-center gap-1">
        {!benchmarks && <button type="button" disabled={off} onClick={() => { setName(page.name); setStep('rename'); }} className={sprayTextButton(`${TEXT_BUTTON} disabled:opacity-40`)}>{copy.renameWord}</button>}
        {page.items.length > 1 && <button type="button" disabled={off} onClick={onOrder} className={sprayTextButton(`${TEXT_BUTTON} disabled:opacity-40`)}>{copy.changeOrder}</button>}
        <button type="button" disabled={off} onClick={() => setStep('delete')} className={sprayTextButton(`${TEXT_BUTTON} disabled:opacity-40`)}>{copy.deleteList}</button>
      </div>
      {personal && <Switch label={copy.publicWord} on={page.public} disabled={off} onToggle={() => void run(() => actions.patch(id, { public: !page.public }))} />}
      {error && <p role="alert" className="text-[15px]">{error}</p>}
    </div>
  );
}

export function SprayListPageView({ page, offline, go }: { page: SprayListPage; offline: boolean; go: Go }) {
  const actions = useListActions();
  const qc = useQueryClient();
  const { note, share } = useShare();
  const heading = useRef<HTMLHeadingElement>(null);
  const [ordering, setOrdering] = useState(false);
  const [notice, setNotice] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);
  const [report, setReport] = useState(false);
  const [reported, setReported] = useState(false);
  const glass = useSprayGlass();
  const saved = page.kind === 'saved';
  const circuit = page.kind === 'circuit';
  const id = page.id;
  const kind = copy.kindLine(page);
  const canShare = id !== null && (page.kind === 'personal' ? page.public : !saved);
  const privateOwn = page.kind === 'personal' && page.own && !page.public;
  const closeReport = () => {
    setReport(false);
    if (reported) go(wallHref(page.wall.id));
  };

  async function remove(item: SprayListItem) {
    if (id === null || removing) return;
    setRemoving(item.id);
    setNotice('');
    try {
      await actions.setIn(id, item.id, false);
      heading.current?.focus();
    } catch (e) {
      setNotice(copy.listError(e, page.kind !== 'personal'));
    } finally {
      setRemoving(null);
    }
  }

  async function saveOrder(ids: string[]) {
    if (id === null) return;
    try {
      await actions.order(id, ids);
      setOrdering(false);
    } catch (e) {
      // The list changed under the editor: it closes, the list is read again, and the page says so.
      if (!copy.refetchAfter(e)) throw e;
      setOrdering(false);
      setNotice(copy.listError(e));
      void refreshLists(qc);
    }
  }

  return (
    <article data-spray-list={id ?? 'saved'} className="flex flex-col pb-6">
      {/* Map-first, the frame's title already shows the name: the heading stays for screen readers and as Remove's focus target. */}
      <h2 ref={heading} tabIndex={-1} className={glass ? 'sr-only' : `px-4 pt-3 text-[22px] leading-tight ${sprayTitleWeight()} outline-hidden`}>{saved ? copy.savedTitle : page.name}</h2>
      <p className="px-4 pb-1 text-[15px] text-fg-muted">
        {page.wall.name} · {page.wall.angleDeg}°
      </p>
      {kind && <p className="px-4 text-[15px]">{kind}</p>}
      {page.description && <p className="px-4 pt-1 text-[15px] leading-[1.4] whitespace-pre-line">{page.description}</p>}
      {circuit && (
        <div className="px-4 pt-2">
          <CircuitProgress sent={page.sent} count={page.count} />
        </div>
      )}
      {privateOwn && <p className="px-4 pt-1 text-[13px] text-fg-muted">{copy.privateNote}</p>}
      <div className="flex flex-wrap items-center gap-1 px-2 pt-1">
        <ListLink
          href={wallHref(page.wall.id)}
          go={(h) => {
            showList(page.wall.id, saved || id === null ? 'saved' : { inList: id }, KNOWN);
            go(h);
          }}
          className={sprayTextButton(TEXT_BUTTON)}
          data-open-in-problems=""
        >
          {copy.openInProblems}
        </ListLink>
        {canShare && id && (
          <button type="button" onClick={() => void share(page.name, sprayListShareUrl(id, { native: isNative(), origin: location.origin, apiBase: API_BASE }))} className={sprayTextButton(TEXT_BUTTON)}>{copy.shareWord}</button>
        )}
      </div>
      <ShareNote note={note} label="List link" />
      {offline && <p role="status" className="px-4 pb-1 text-[13px] text-fg-muted">{copy.offlineLists}</p>}
      {page.canEdit && id !== null && !ordering && <Controls page={page} offline={offline} go={go} onOrder={() => setOrdering(true)} />}
      {notice && <p role="alert" className="px-4 py-1 text-[15px]">{notice}</p>}
      {ordering ? (
        <ListOrderEditor items={page.items.map((i) => ({ id: i.id, name: i.name }))} onSave={saveOrder} onCancel={() => setOrdering(false)} />
      ) : page.items.length === 0 ? (
        <p className="px-4 pt-2 text-[15px] text-fg-muted">{saved ? copy.emptySaved : copy.emptyList}</p>
      ) : (
        <ol className={glass ? `${GLASS_GROUP} mt-3` : 'flex flex-col border-y border-hair'}>
          {page.items.map((it, i) => (
            <Row key={it.id} item={it} n={circuit ? i + 1 : null} go={go} busy={offline || removing !== null} onRemove={page.canEdit && id !== null ? () => void remove(it) : null} />
          ))}
        </ol>
      )}
      {page.kind === 'personal' && !page.own && id && (
        <div className="flex flex-col items-start px-2 pt-4">
          <button type="button" onClick={() => setReport(true)} className={sprayTextButton(`${TEXT_BUTTON} text-fg-muted`)}>{copy.reportWord}</button>
        </div>
      )}
      {report && id && (
        <SpraySheet detent="full" title="Report list" onClose={glass ? closeReport : () => setReport(false)}>
          {glass ? (
            // Map-first: the glass form, out of the modal's padding (it brings the kit's margins). The thanks line shows, and Done
            // or close then goes to the wall (the safety sheet goes at once).
            <div className="-mx-4">
              <GlassReport target={{ type: 'spray_list', id }} onDone={closeReport} onSent={() => setReported(true)} />
            </div>
          ) : (
          <ReportSheet target={{ type: 'spray_list', id }} onDone={() => setReport(false)} onSent={() => go(wallHref(page.wall.id))} />
          )}
        </SpraySheet>
      )}
    </article>
  );
}

type ListQuery = { isPending: boolean; isError: boolean; data: SprayListPage | null | undefined; error: unknown; refetch: () => unknown };

/** The states around a list page, for a list and for Saved: signed out, offline, missing, loading, error, then the page. */
function ListScreen({ q, go, back, name, missing }: { q: ListQuery; go: Go; back?: ReactNode; name: string; missing: { href: string; label: string } }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const ok = user?.profileComplete === true;
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || q.error instanceof TypeError;

  let body: ReactNode;
  if ((!me.isPending && !me.isError && !ok) || signedOut(q.error))
    body = (
      <Quiet>
        <p className="text-[17px] leading-[1.4]">{copy.signInList}</p>
        <ListLink href="/onboarding" go={go} className={sprayTextButton('vekt-cta text-[15px]')}>{user ? 'Finish profile' : 'Sign in'}</ListLink>
      </Quiet>
    );
  else if (q.data) body = <SprayListPageView page={q.data} offline={offline} go={go} />;
  else if (q.data === null)
    body = (
      <Quiet>
        <p data-list-missing className="text-[17px] leading-[1.4]">{copy.missingList}</p>
        <ListLink href={missing.href} go={go} className={sprayTextButton(TEXT_BUTTON)}>{missing.label}</ListLink>
      </Quiet>
    );
  else if (offline)
    body = (
      <Quiet>
        <p role="status" className="text-[17px] leading-[1.4]">{copy.offlineLists}</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>{copy.tryAgain}</button>
      </Quiet>
    );
  else if (me.isPending || q.isPending) body = <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">{copy.loadingList}</p></Quiet>;
  else
    body = (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">{copy.listLoadError}</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>{copy.tryAgain}</button>
      </Quiet>
    );

  return (
    <SprayFrame name="list" title={q.data?.kind === 'saved' ? copy.savedTitle : (q.data?.name ?? name)} back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
    </SprayFrame>
  );
}

/** One list by id. Router-free: links go through `go`, the back control comes in as `back`. A list that isn't there goes back to the map: its wall isn't known. */
export function SprayListView({ listId, go, back }: { listId: string; go: Go; back?: ReactNode }) {
  const q = useSprayList(listId);
  return <ListScreen q={q} go={go} back={back} name="List" missing={{ href: '/', label: copy.backToMap }} />;
}

/** The player's saved problems on one wall. */
export function SavedView({ wallId, go, back }: { wallId: string; go: Go; back?: ReactNode }) {
  const q = useSaved(wallId);
  return <ListScreen q={q} go={go} back={back} name={copy.savedTitle} missing={{ href: wallHref(wallId), label: copy.backToWall }} />;
}

export function SprayListScreen() {
  const router = useRouter();
  const { listId } = useParams({ from: '/spray/list/$listId' });
  const go: Go = (href, opts) => void router.navigate(navigateOptions(href, opts));
  // With no earlier screen in the app (a shared link), back goes to the list's wall once it is known, else the map.
  const known = useSprayList(listId).data;
  return <SprayListView listId={listId} go={go} back={<SprayBack go={go} fallback={known ? wallHref(known.wall.id) : '/'} />} />;
}

export function SavedScreen() {
  const router = useRouter();
  const { wallId } = useParams({ from: '/spray/$wallId/saved' });
  const go: Go = (href, opts) => void router.navigate(navigateOptions(href, opts));
  return <SavedView wallId={wallId} go={go} back={<SprayBack go={go} fallback={wallHref(wallId)} />} />;
}
