// The climbs on a wall page: everyone's published problems on the wall's photo, as plain rows under a Filter pill and a name search.
// Sort lives in the filter sheet; your own are on the gym's My climbs page (on a past version, a switch in the sheet). Router-free:
// links go through `go`. Game-free.
import { SETTER_TAGS, SPRAY_SEARCH_MAX, browseKey, gradeLabelOf, type SprayProblemCard } from '@vekt/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { pill } from '../design/pill';
import { RemixIcon } from '../design/remixIcons';
import { SheetRow, SheetRows } from '../design/sheetKit';
import { FIELD, TEXT_BUTTON } from '../lists/styles';
import { isCursorRefused, sprayBrowseKey } from './browseApi';
import { BrowseFilterSheet } from './BrowseFilterSheet';
import * as copy from './browseCopy';
import { DEFAULT_BROWSE, activeCount, clearedBrowse, type BrowseState } from './browseFilter';
import { persistVisit, startVisitFor } from './browseSession';
import { FOCUS_RING } from './chipStyle';
import { ClimbRow } from './ClimbRow';
import { GLASS_TAP, GlassIconButton, useSprayGlass } from './glass';
import { problemHref } from './problemNav';
import { useBrowse, useBrowseCount, useFootRules } from './useBrowse';
import { useHolds } from './useHolds';
import { useWallLists } from './useSprayLists';

const BTN = `${pill} px-4 ${FOCUS_RING}`;
const SEARCH_DEBOUNCE_MS = 300;
const KNOWN = { presets: null, tags: SETTER_TAGS } as const;

const normal = (s: string): string | null => s.trim().slice(0, SPRAY_SEARCH_MAX) || null;

/** A chip's surface: the plain pill, or glass in the map-first look. */
const chipFace = (glass: boolean) => (glass ? 'vekt-glass' : 'bg-tile ring-1 ring-inset ring-hair-strong');

/** One climb as a kit row (the map-first look): name, setter and date, the grade and a tick when you've sent it. */
export function GlassClimbRow({ card, href, go }: { card: SprayProblemCard; href: string; go: (href: string) => void }) {
  const sub = [
    card.setter?.name ?? copy.anon,
    card.sends > 0 ? (card.sends === 1 ? '1 send' : `${card.sends} sends`) : null,
    copy.dateLine(card.publishedAt ?? card.updatedAt, Date.now()),
    card.benchmark ? 'Benchmark' : null,
    card.status === 'draft' ? copy.draft : card.hidden ? copy.hidden : null,
    card.gone > 0 ? copy.goneLine(card.gone) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  // data-sent sits on the check inside the card, as on the old row (e2e reads it as a descendant of the card).
  const grade = (
    <span className="inline-flex items-center gap-1.5 text-[17px] font-semibold text-fg">
      {card.sent && (
        <span data-sent="" className="inline-flex">
          <RemixIcon name="check" className="size-4 text-yours" />
          <span className="sr-only">Sent by you</span>
        </span>
      )}
      {gradeLabelOf(card.grade, 'boulder')}
    </span>
  );
  return (
    <div data-problem-card={card.id}>
      <SheetRow title={card.name} sub={sub} value={grade} onTap={() => go(href)} data={`problem-${card.id}`} />
    </div>
  );
}

/** A chip's clear mark: the Remix close in the map-first look, the old × off. */
const ClearMark = ({ glass }: { glass: boolean }) => (glass ? <RemixIcon name="closeSmall" className="size-5" /> : <span aria-hidden="true" className="text-[20px] leading-none">×</span>);

/** One narrowing choice on the wall page, with a button that clears just it. */
function FilterChip({ attr, label, onClear }: { attr: string; label: string; onClear: () => void }) {
  const glass = useSprayGlass();
  return (
    <span {...{ [attr]: '' }} className={`inline-flex min-h-11 items-center gap-1 rounded-full pl-4 text-[15px] ${chipFace(glass)}`}>
      {label}
      <button type="button" aria-label={`Clear ${label}`} onClick={onClear} className={`vekt-press grid min-h-11 min-w-11 place-items-center rounded-full ${FOCUS_RING}`}>
        <ClearMark glass={glass} />
      </button>
    </span>
  );
}

export function ProblemBrowser({
  wall,
  photo,
  url,
  go,
  userId,
  remember = true,
  holdRequest = null,
  action = null,
  filterSlot,
}: {
  wall: { id: string };
  photo: { id: string; width: number; height: number };
  /** The photo, for the sheet's hold picker. */
  url: string | null;
  go: (href: string) => void;
  /** Whose remembered filters these are. */
  userId?: string;
  /** False on a past version: the list starts from the defaults and neither keeps its filters nor changes the wall's remembered ones. */
  remember?: boolean;
  /** Staff's `Show these problems` on the hold use readout: the list narrows to this hold. `n` makes the same hold ask again. */
  holdRequest?: { hold: string; n: number } | null;
  /** Sits between the search and the list (the wall page's Create new climb). */
  action?: ReactNode;
  /** Map-first wall page: where the Filter control goes (the glass controls over the photo); null until it is mounted. */
  filterSlot?: HTMLElement | null;
}) {
  const glass = useSprayGlass();
  const tb = glass ? GLASS_TAP : TEXT_BUTTON;
  const btn = glass ? `${GLASS_TAP} ${FOCUS_RING}` : BTN;
  const [visit] = useState(() => startVisitFor(remember, wall.id, KNOWN, userId, photo.id));
  // The wall page has no control for Yours, so a remembered Yours choice must not stick.
  const [state, setState] = useState<BrowseState>(() => (remember ? { ...visit.state, view: 'all' } : visit.state));
  const key = browseKey(photo.id, state);
  const [setterName, setSetterName] = useState(visit.setterName);
  const [text, setText] = useState(visit.state.q ?? '');
  const [sheet, setSheet] = useState(false);
  const [draft, setDraft] = useState<BrowseState | null>(null);
  const [focusAt, setFocusAt] = useState<number | null>(null);
  const filtersButton = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLElement>(null);
  const section = useRef<HTMLElement>(null);

  const browse = useBrowse(photo.id, state);
  const rules = useFootRules(wall.id);
  // Fetched now so a problem opened later with no connection still draws its holds.
  useHolds(photo.id, true, true);
  const wallLists = useWallLists(wall.id, true).data;
  const lists = wallLists ? { gym: wallLists.gym.map(({ id, name }) => ({ id, name })), mine: wallLists.mine.map(({ id, name }) => ({ id, name })) } : undefined;
  const listName = lists ? [...lists.gym, ...lists.mine].find((l) => l.id === state.inList)?.name : undefined;
  const count = useBrowseCount(photo.id, sheet ? (draft ?? state) : null);
  const qc = useQueryClient();
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  // The previous list stays on screen while a new filter loads online; with no connection it is not this filter's list, so it goes.
  const stale = browse.isPlaceholderData && (offline || browse.fetchStatus === 'paused');
  const pages = stale ? undefined : browse.data?.pages;
  // Cards link with the key of the list they came from, which is the previous one while a placeholder shows.
  const shownKey = useRef(key);
  if (!browse.isPlaceholderData) shownKey.current = key;
  const items = pages?.flatMap((p) => p.items) ?? [];
  const total = pages?.[0]?.total ?? null;
  // What the list looks like is kept for the visit (going back from a problem) and the filters for next time.
  useEffect(() => {
    persistVisit(remember, wall.id, state, setterName, userId, photo.id);
  }, [remember, wall.id, state, setterName, userId, photo.id]);

  // A hold belongs to one photo: when the wall gets a new photo (a reset while this is open), the hold filter goes.
  const shownPhoto = useRef(photo.id);
  useEffect(() => {
    if (shownPhoto.current === photo.id) return;
    shownPhoto.current = photo.id;
    setState((s) => (s.hold === null ? s : { ...s, hold: null }));
  }, [photo.id]);

  // The hold use readout asks for the problems that use one hold: every other narrowing choice is dropped, and the list scrolls into view.
  useEffect(() => {
    if (!holdRequest) return;
    setState((s) => ({ ...clearedBrowse({ ...DEFAULT_BROWSE, view: 'all', sort: s.sort }), hold: holdRequest.hold }));
    setText('');
    setSetterName(null);
    section.current?.scrollIntoView?.({ block: 'start' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdRequest?.n]);

  // The search is applied 300 ms after the last keystroke.
  useEffect(() => {
    const q = normal(text);
    if (q === state.q) return;
    const timer = setTimeout(() => setState((s) => ({ ...s, q })), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, state.q]);

  // A remembered gym foot rule that the gym has since removed is dropped, but only once the gym's rules have really loaded.
  useEffect(() => {
    const presets = rules.data?.presets;
    if (!presets || !state.foot?.startsWith('p:')) return;
    if (!presets.some((p) => `p:${p.id}` === state.foot)) setState((s) => ({ ...s, foot: null }));
  }, [rules.data, state.foot]);

  // A list that has since been deleted (or isn't the player's to see) is dropped, but only once the wall's lists have really loaded.
  useEffect(() => {
    if (lists && state.inList && listName === undefined) setState((s) => ({ ...s, inList: null }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallLists, state.inList]);

  // The problem page opens from here, so its code is fetched now: a card opened later with no connection still opens.
  useEffect(() => {
    void import('./ProblemView');
  }, []);

  useEffect(() => {
    if (focusAt === null) return;
    if (browse.isFetchNextPageError) return setFocusAt(null);
    if (items.length > focusAt) {
      list.current?.querySelectorAll<HTMLElement>(glass ? 'button' : 'a')[focusAt]?.focus();
      setFocusAt(null);
    }
  }, [focusAt, items.length, browse.isFetchNextPageError]);

  const closeSheet = () => {
    setSheet(false);
    setDraft(null);
    filtersButton.current?.focus();
  };
  const filters = activeCount(state);
  const narrowed = filters > 0 || state.q !== null;

  let body;
  if (pages) {
    body =
      items.length === 0 ? (
        <div className="flex flex-col items-start gap-1 px-4 py-2">
          {state.view === 'mine' && !narrowed ? (
            <p className="text-[15px] text-fg-muted">{copy.emptyYours}</p>
          ) : narrowed ? (
            <>
              <p className="text-[15px]">{state.inList ? copy.emptyIn : state.bench ? copy.emptyBench : copy.emptyFilter}</p>
              {state.inList && (
                <a href={`/spray/list/${encodeURIComponent(state.inList)}`} onClick={(e) => (e.preventDefault(), go(`/spray/list/${encodeURIComponent(state.inList!)}`))} className={tb}>{copy.openList}</a>
              )}
              <button
                type="button"
                onClick={() => {
                  setState(clearedBrowse(state));
                  setText('');
                  setSetterName(null);
                }}
                className={tb}
              >
                {copy.clearFilters}
              </button>
            </>
          ) : (
            <p className="text-[15px] text-fg-muted">{copy.emptyWall}</p>
          )}
        </div>
      ) : glass ? (
        <div ref={(el) => void (list.current = el)} data-problem-list role="group" aria-labelledby="problems-h" aria-busy={browse.isPlaceholderData} className={`-mt-3 ${browse.isPlaceholderData ? 'opacity-50' : ''}`}>
          <SheetRows>
            {items.map((c) => <GlassClimbRow key={c.id} card={c} href={problemHref(c.id, shownKey.current)} go={go} />)}
          </SheetRows>
        </div>
      ) : (
        <ul ref={(el) => void (list.current = el)} data-problem-list aria-labelledby="problems-h" aria-busy={browse.isPlaceholderData} className={`flex flex-col ${browse.isPlaceholderData ? 'opacity-50' : ''}`}>
          {items.map((c) => <ClimbRow key={c.id} card={c} href={problemHref(c.id, shownKey.current)} go={go} />)}
        </ul>
      );
  } else if (browse.isPending || !browse.isError) {
    body =
      offline || browse.fetchStatus === 'paused' ? (
        <div className="flex flex-col items-start gap-1 px-4">
          <p role="status" className="text-[15px] text-fg-muted">{copy.offlineMissing}</p>
          <button type="button" onClick={() => void browse.refetch()} className={tb}>{copy.tryAgain}</button>
        </div>
      ) : (
        <p role="status" className="px-4 py-2 text-[15px] text-fg-muted" aria-busy="true">{copy.loading}</p>
      );
  } else {
    body =
      offline || browse.error instanceof TypeError ? (
        <div className="flex flex-col items-start gap-1 px-4">
          <p role="status" className="text-[15px]">{copy.offlineMissing}</p>
          <button type="button" onClick={() => void browse.refetch()} className={tb}>{copy.tryAgain}</button>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-1 px-4">
          <p role="alert" className="text-[15px]">{copy.loadError}</p>
          <button type="button" onClick={() => void browse.refetch()} className={tb}>{copy.tryAgain}</button>
        </div>
      );
  }

  const openFilters = () => {
    setDraft(state);
    setSheet(true);
  };
  // Map-first: Filter is a glass control, over the photo when the page gives it a place (the wall page), else next to the search.
  const glassFilter = glass && (
    <GlassIconButton ref={filtersButton} icon="filter" label={copy.filtersButton(filters)} haspopup="dialog" count={filters} onClick={openFilters} data-open-filters="" />
  );
  const search = glass ? (
    <div className="vekt-glass min-w-0 flex-1 rounded-full">
      <div className="flex h-11 items-center">
        <RemixIcon name="search" className="ml-3.5 size-[18px] shrink-0 text-fg-muted" />
        <input
          type="search"
          aria-label={copy.searchLabel}
          placeholder={copy.searchLabel}
          value={text}
          maxLength={SPRAY_SEARCH_MAX}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          enterKeyHint="search"
          className="h-11 min-w-0 flex-1 bg-transparent px-2.5 text-[16px] text-fg outline-hidden placeholder:text-fg-muted [&::-webkit-search-cancel-button]:hidden"
        />
        {text !== '' && (
          <button type="button" aria-label={copy.clearSearch} onClick={() => setText('')} className={`grid size-11 shrink-0 place-items-center rounded-full text-fg-muted ${FOCUS_RING}`}>
            <RemixIcon name="closeSmall" className="size-5" />
          </button>
        )}
      </div>
    </div>
  ) : null;

  return (
    <section ref={section} data-problems className="flex flex-col">
      <h2 id="problems-h" className="sr-only">Climbs</h2>
      <span role="status" data-count className="sr-only">{total === null ? '' : `· ${total}`}</span>
      {glass && filterSlot ? createPortal(glassFilter, filterSlot) : null}
      {glass ? (
        <div className="flex items-center gap-3 px-4 pt-2 pb-3">
          {filterSlot === undefined && glassFilter}
          {search}
        </div>
      ) : (
      <div className="flex items-center gap-3 px-4 pt-4 pb-3">
        <button
          ref={filtersButton}
          type="button"
          data-open-filters
          aria-haspopup="dialog"
          onClick={openFilters}
          className={BTN}
        >
          {copy.filtersButton(filters)}
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            type="search"
            aria-label={copy.searchLabel}
            placeholder={copy.searchLabel}
            value={text}
            maxLength={SPRAY_SEARCH_MAX}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            enterKeyHint="search"
            className={`${FIELD} min-h-11 pr-11 [&::-webkit-search-cancel-button]:hidden ${FOCUS_RING}`}
          />
          {text !== '' && (
            <button type="button" aria-label={copy.clearSearch} onClick={() => setText('')} className={`vekt-press absolute inset-y-0 right-0 grid min-h-11 min-w-11 place-items-center text-fg-muted ${FOCUS_RING}`}>
              <span aria-hidden="true" className="text-[20px] leading-none">×</span>
            </button>
          )}
        </div>
      </div>
      )}
      {filters + (state.view === 'mine' ? 1 : 0) > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 empty:hidden">
          {state.view === 'mine' && <FilterChip attr="data-mine-chip" label={copy.mineOnly} onClear={() => setState({ ...state, view: 'all' })} />}
          {state.setter && (
            <span data-setter-chip className={`inline-flex min-h-11 items-center gap-1 rounded-full pl-4 text-[15px] ${chipFace(glass)}`}>
              {copy.setterChip(setterName ?? copy.anon)}
              <button
                type="button"
                aria-label={`Remove ${copy.setterChip(setterName ?? copy.anon)}`}
                onClick={() => {
                  setState({ ...state, setter: null });
                  setSetterName(null);
                }}
                className={`vekt-press grid min-h-11 min-w-11 place-items-center rounded-full ${FOCUS_RING}`}
              >
                <ClearMark glass={glass} />
              </button>
            </span>
          )}
          {state.bench && <FilterChip attr="data-bench-chip" label={copy.benchChip} onClear={() => setState({ ...state, bench: false })} />}
          {state.saved && <FilterChip attr="data-saved-chip" label={copy.savedChip} onClear={() => setState({ ...state, saved: false })} />}
          {state.inList && <FilterChip attr="data-list-chip" label={listName ? copy.inListChip(listName) : copy.inListRow} onClear={() => setState({ ...state, inList: null })} />}
          {state.hold && (
            <span data-hold-chip className={`inline-flex min-h-11 items-center gap-1 rounded-full pl-4 text-[15px] ${chipFace(glass)}`}>
              {copy.holdChip}
              <button type="button" aria-label={`Remove ${copy.holdChip}`} onClick={() => setState({ ...state, hold: null })} className={`vekt-press grid min-h-11 min-w-11 place-items-center rounded-full ${FOCUS_RING}`}>
                <ClearMark glass={glass} />
              </button>
            </span>
          )}
        </div>
      )}
      {action && <div className="flex px-4 pb-4">{action}</div>}
      {!glass && <div className="border-t border-hair" />}
      {pages && (offline || (browse.isError && browse.error instanceof TypeError)) && <p role="status" className="px-4 pb-2 text-[13px] text-fg-muted">{copy.offlineCached}</p>}
      {body}
      {pages && browse.hasNextPage && (
        <div className={`flex flex-col items-start gap-1 px-4 ${glass ? 'pt-4' : 'pt-2'}`}>
          {browse.isFetchNextPageError && <p role="alert" className="text-[15px]">{copy.moreError}</p>}
          {browse.isFetchNextPageError && isCursorRefused(browse.error) ? (
            // The list changed under the cursor: start again from page 1.
            <button type="button" data-restart onClick={() => void qc.resetQueries({ queryKey: sprayBrowseKey(photo.id, key) })} className={btn}>
              {copy.tryAgain}
            </button>
          ) : (
            <button
              type="button"
              disabled={browse.isFetchingNextPage}
              onClick={() => {
                setFocusAt(items.length);
                void browse.fetchNextPage();
              }}
              className={btn}
            >
              {copy.showMore}
            </button>
          )}
        </div>
      )}
      {sheet && (
        <BrowseFilterSheet
          state={state}
          presets={rules.data?.presets ?? []}
          count={count}
          photo={photo}
          url={url}
          lists={lists}
          mineRow={!remember}
          onDraft={setDraft}
          onClose={closeSheet}
          onApply={(s) => {
            setState(s);
            closeSheet();
          }}
        />
      )}
    </section>
  );
}
