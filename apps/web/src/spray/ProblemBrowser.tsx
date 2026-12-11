// "Problems" on a wall page: everyone's published problems on the wall's current photo, or just yours, with a name search, a sort,
// a filter sheet and a cut-out photo on every card. Router-free: links go through `go`. Game-free.
import { SETTER_TAGS, SPRAY_BROWSE_SORTS, SPRAY_SEARCH_MAX, browseKey, type Pt, type SprayBrowseSort } from '@vekt/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Segmented } from '../design/Segmented';
import { pill } from '../design/pill';
import { FIELD, TEXT_BUTTON } from '../lists/styles';
import { isCursorRefused, sprayBrowseKey } from './browseApi';
import { BrowseFilterSheet } from './BrowseFilterSheet';
import * as copy from './browseCopy';
import { DEFAULT_BROWSE, activeCount, clearedBrowse, type BrowseState } from './browseFilter';
import { persistVisit, startVisitFor } from './browseSession';
import { FOCUS_RING } from './chipStyle';
import { ProblemCard } from './ProblemCard';
import { problemHref } from './problemNav';
import { useBrowse, useBrowseCount, useFootRules } from './useBrowse';
import { useHolds } from './useHolds';
import { useWallLists } from './useSprayLists';

const BTN = `${pill} px-4 ${FOCUS_RING}`;
const SEARCH_DEBOUNCE_MS = 300;
const KNOWN = { presets: null, tags: SETTER_TAGS } as const;

const normal = (s: string): string | null => s.trim().slice(0, SPRAY_SEARCH_MAX) || null;

/** One narrowing choice on the wall page, with a button that clears just it. */
function FilterChip({ attr, label, onClear }: { attr: string; label: string; onClear: () => void }) {
  return (
    <span {...{ [attr]: '' }} className="inline-flex min-h-11 items-center gap-1 rounded-full bg-tile pl-4 text-[15px] ring-1 ring-inset ring-hair-strong">
      {label}
      <button type="button" aria-label={`Clear ${label}`} onClick={onClear} className={`vekt-press grid min-h-11 min-w-11 place-items-center rounded-full ${FOCUS_RING}`}>
        <span aria-hidden="true" className="text-[20px] leading-none">×</span>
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
  canSet = true,
  holdRequest = null,
}: {
  wall: { id: string };
  gym: { slug: string; name: string };
  photo: { id: string; width: number; height: number };
  url: string | null;
  go: (href: string) => void;
  /** Whose remembered filters these are. */
  userId?: string;
  /** False on a past version: the list starts from the defaults and neither keeps its filters nor changes the wall's remembered ones. */
  remember?: boolean;
  /** False on a past version: an empty list has no `Set a problem` link. */
  canSet?: boolean;
  /** Staff's `Show these problems` on the hold use readout: the list narrows to this hold. `n` makes the same hold ask again. */
  holdRequest?: { hold: string; n: number } | null;
}) {
  const [visit] = useState(() => startVisitFor(remember, wall.id, KNOWN, userId, photo.id));
  const [state, setState] = useState<BrowseState>(visit.state);
  const key = browseKey(photo.id, state);
  const [setterName, setSetterName] = useState(visit.setterName);
  const [text, setText] = useState(visit.state.q ?? '');
  const [sheet, setSheet] = useState(false);
  const [draft, setDraft] = useState<BrowseState | null>(null);
  const [focusAt, setFocusAt] = useState<number | null>(null);
  const filtersButton = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const section = useRef<HTMLElement>(null);

  const browse = useBrowse(photo.id, state);
  const rules = useFootRules(wall.id);
  const holds = useHolds(photo.id, true, true);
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
  const holdMap = useMemo(() => new Map<string, Pt[]>((holds.data?.holds ?? []).map((h) => [h.id, h.points as Pt[]])), [holds.data]);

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
      list.current?.querySelectorAll<HTMLElement>('a')[focusAt]?.focus();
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
                <a href={`/spray/list/${encodeURIComponent(state.inList)}`} onClick={(e) => (e.preventDefault(), go(`/spray/list/${encodeURIComponent(state.inList!)}`))} className={TEXT_BUTTON}>{copy.openList}</a>
              )}
              <button
                type="button"
                onClick={() => {
                  setState(clearedBrowse(state));
                  setText('');
                  setSetterName(null);
                }}
                className={TEXT_BUTTON}
              >
                {copy.clearFilters}
              </button>
            </>
          ) : (
            <>
              <p className="text-[15px] text-fg-muted">{copy.emptyWall}</p>
              {canSet && <a href={`/spray/${encodeURIComponent(wall.id)}/new`} onClick={(e) => (e.preventDefault(), go(`/spray/${encodeURIComponent(wall.id)}/new`))} className={TEXT_BUTTON}>Set a problem</a>}
            </>
          )}
        </div>
      ) : (
        <ul ref={list} data-problem-list aria-labelledby="problems-h" aria-busy={browse.isPlaceholderData} className={`flex flex-col ${browse.isPlaceholderData ? 'opacity-50' : ''}`}>
          {items.map((c) => (
            <ProblemCard key={c.id} card={c} href={problemHref(c.id, shownKey.current)} holds={holdMap} photo={photo} url={url} go={go} view={state.view} />
          ))}
        </ul>
      );
  } else if (browse.isPending || !browse.isError) {
    body =
      offline || browse.fetchStatus === 'paused' ? (
        <div className="flex flex-col items-start gap-1 px-4">
          <p role="status" className="text-[15px] text-fg-muted">{copy.offlineMissing}</p>
          <button type="button" onClick={() => void browse.refetch()} className={TEXT_BUTTON}>{copy.tryAgain}</button>
        </div>
      ) : (
        <p role="status" className="px-4 py-2 text-[15px] text-fg-muted" aria-busy="true">{copy.loading}</p>
      );
  } else {
    body =
      offline || browse.error instanceof TypeError ? (
        <div className="flex flex-col items-start gap-1 px-4">
          <p role="status" className="text-[15px]">{copy.offlineMissing}</p>
          <button type="button" onClick={() => void browse.refetch()} className={TEXT_BUTTON}>{copy.tryAgain}</button>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-1 px-4">
          <p role="alert" className="text-[15px]">{copy.loadError}</p>
          <button type="button" onClick={() => void browse.refetch()} className={TEXT_BUTTON}>{copy.tryAgain}</button>
        </div>
      );
  }

  return (
    <section ref={section} data-problems className="flex flex-col pt-4">
      <div className="flex items-baseline gap-2 px-4 pb-2">
        <h2 id="problems-h" className="text-[17px] font-semibold">Problems</h2>
        <span role="status" data-count className="text-[15px] text-fg-muted">{total === null ? '' : `· ${total}`}</span>
      </div>
      <div className="flex flex-col gap-2 px-4 pb-2">
        <Segmented label="Show" value={state.view} options={copy.views} onChange={(view) => setState({ ...state, view })} />
        <div className="relative">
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
        <div className="flex flex-wrap items-center gap-2">
          {state.view === 'all' && (
            <label className="flex items-center gap-2 text-[13px] text-fg-muted">
              {copy.sortLabel}
              <select aria-label={copy.sortLabel} value={state.sort} onChange={(e) => setState({ ...state, sort: e.target.value as SprayBrowseSort })} className={`${FIELD} min-h-11 w-auto ${FOCUS_RING}`}>
                {SPRAY_BROWSE_SORTS.map((s) => (
                  <option key={s} value={s}>{copy.sortLabels[s]}</option>
                ))}
              </select>
            </label>
          )}
          <button
            ref={filtersButton}
            type="button"
            data-open-filters
            aria-haspopup="dialog"
            onClick={() => {
              setDraft(state);
              setSheet(true);
            }}
            className={BTN}
          >
            {copy.filtersButton(filters)}
          </button>
          {state.setter && (
            <span data-setter-chip className="inline-flex min-h-11 items-center gap-1 rounded-full bg-tile pl-4 text-[15px] ring-1 ring-inset ring-hair-strong">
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
                <span aria-hidden="true" className="text-[20px] leading-none">×</span>
              </button>
            </span>
          )}
          {state.bench && <FilterChip attr="data-bench-chip" label={copy.benchChip} onClear={() => setState({ ...state, bench: false })} />}
          {state.saved && <FilterChip attr="data-saved-chip" label={copy.savedChip} onClear={() => setState({ ...state, saved: false })} />}
          {state.inList && <FilterChip attr="data-list-chip" label={listName ? copy.inListChip(listName) : copy.inListRow} onClear={() => setState({ ...state, inList: null })} />}
          {state.hold && (
            <span data-hold-chip className="inline-flex min-h-11 items-center gap-1 rounded-full bg-tile pl-4 text-[15px] ring-1 ring-inset ring-hair-strong">
              {copy.holdChip}
              <button type="button" aria-label={`Remove ${copy.holdChip}`} onClick={() => setState({ ...state, hold: null })} className={`vekt-press grid min-h-11 min-w-11 place-items-center rounded-full ${FOCUS_RING}`}>
                <span aria-hidden="true" className="text-[20px] leading-none">×</span>
              </button>
            </span>
          )}
        </div>
      </div>
      {pages && (offline || (browse.isError && browse.error instanceof TypeError)) && <p role="status" className="px-4 pb-2 text-[13px] text-fg-muted">{copy.offlineCached}</p>}
      {body}
      {pages && browse.hasNextPage && (
        <div className="flex flex-col items-start gap-1 px-4 pt-2">
          {browse.isFetchNextPageError && <p role="alert" className="text-[15px]">{copy.moreError}</p>}
          {browse.isFetchNextPageError && isCursorRefused(browse.error) ? (
            // The list changed under the cursor: start again from page 1.
            <button type="button" data-restart onClick={() => void qc.resetQueries({ queryKey: sprayBrowseKey(photo.id, key) })} className={BTN}>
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
              className={BTN}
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
