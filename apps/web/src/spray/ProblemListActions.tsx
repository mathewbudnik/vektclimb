// The row under a published problem's send bar: Add to list, Like, Save. (Benchmark is under the page's More.) The Add to list
// sheet toggles it in your lists (and the gym's, for staff) and makes a new private list. Game-free. `ProblemListActionsView` is router-free.
import type { SprayProblemLists } from '@vekt/shared';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { GlassButton } from '../design/GlassButton';
import { pill } from '../design/pill';
import { RemixIcon } from '../design/remixIcons';
import { FIELD } from '../lists/styles';
import { SpraySheet } from './SpraySheet';
import { FOCUS_RING } from './chipStyle';
import * as copy from './listsCopy';
import { useListActions, useProblemLists } from './useSprayLists';
import { GLASS_PILL, useSprayGlass } from './glass';

const BTN = `${pill} px-4 disabled:opacity-40 ${FOCUS_RING}`;
const ROW = `${BTN} w-full justify-center whitespace-nowrap`;
/** Map-first: the same row of actions in glass. */
const GLASS_ROW = `${GLASS_PILL} w-full whitespace-nowrap`;
const PRESSED = 'aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg aria-pressed:focus-visible:outline-bg aria-pressed:focus-visible:ring-2 aria-pressed:focus-visible:ring-fg';
const BOX = 'size-5 shrink-0 accent-[var(--fg)] outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg';

export function ProblemListActionsView({
  data,
  offline,
  busy,
  onSave,
  onOpenSheet,
  like,
}: {
  /** Null until the lists have loaded: Add to list and Save wait, Like doesn't. */
  data: SprayProblemLists | null;
  offline: boolean;
  busy: boolean;
  onSave: (on: boolean) => void;
  onOpenSheet: () => void;
  like: ReactNode;
}) {
  const off = offline || busy || data === null;
  const glass = useSprayGlass();
  return (
    <div data-list-actions className="flex flex-col gap-1 px-4 pt-3">
      {glass ? (
        // Map-first: glass with the kit's press; Saved carries a check.
        <div className={`grid gap-2 ${like ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <GlassButton shape="capsule" lens={false} aria-haspopup="dialog" disabled={off} onClick={onOpenSheet} className={GLASS_ROW}>{copy.addToList}</GlassButton>
          {like}
          <GlassButton shape="capsule" lens={false} aria-pressed={data?.saved ?? false} disabled={off} onClick={() => data && onSave(!data.saved)} className={`${GLASS_ROW} gap-1.5`}>
            {data?.saved && <RemixIcon name="check" className="size-4" />}
            {data?.saved ? copy.savedWord : copy.saveWord}
          </GlassButton>
        </div>
      ) : (
      <div className={`grid gap-2 ${like ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <button type="button" aria-haspopup="dialog" disabled={off} onClick={onOpenSheet} className={ROW}>{copy.addToList}</button>
        {like}
        <button type="button" aria-pressed={data?.saved ?? false} disabled={off} onClick={() => data && onSave(!data.saved)} className={`${ROW} ${PRESSED}`}>{data?.saved ? copy.savedWord : copy.saveWord}</button>
      </div>
      )}
      {offline && <p role="status" className="text-[13px] text-fg-muted">{copy.offlineLists}</p>}
    </div>
  );
}

type Row = SprayProblemLists['lists'][number];

function ListRows({ rows, has, busy, onToggle }: { rows: Row[]; has: (r: Row) => boolean; busy: string | null; onToggle: (r: Row) => void }) {
  return (
    <ul className="flex flex-col">
      {rows.map((r) => (
        <li key={r.id}>
          <label className="vekt-press flex min-h-11 items-center gap-3 text-[16px]">
            <input type="checkbox" checked={has(r)} disabled={busy !== null} onChange={() => onToggle(r)} className={BOX} />
            <span className="min-w-0 flex-1 truncate">{r.name}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

/** The climber's lists plus the ones just made here; a refetch brings those back, so each shows once. */
export const ownRows = (rows: Row[], made: Row[]): Row[] => [...rows, ...made.filter((m) => !rows.some((r) => r.id === m.id))];

/**
 * The Add to list state and calls: the plain sheet's and the map-first page's (ProblemSheet.tsx). A tap on a row adds or
 * takes out at once; the row shows the answer. The id of a new list is made once, so a retry after a lost answer can't make two.
 */
export function useAddToList(data: SprayProblemLists, problemId: string, wallId: string, offline: boolean) {
  const actions = useListActions();
  const [has, setHas] = useState<Record<string, boolean>>({});
  const [made, setMade] = useState<Row[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const newId = useRef<string>(crypto.randomUUID());
  const rows = data.lists.filter((l) => l.kind !== 'benchmarks');
  const mine = ownRows(rows.filter((l) => l.kind === 'personal'), made);
  const gym = rows.filter((l) => l.kind !== 'personal');
  const checked = (r: Row) => has[r.id] ?? r.has;

  async function toggle(r: Row) {
    if (busy) return;
    const pressed = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setBusy(r.id);
    setError('');
    try {
      await actions.setIn(r.id, problemId, !checked(r));
      setHas((h) => ({ ...h, [r.id]: !checked(r) }));
    } catch (e) {
      setError(copy.listError(e, r.kind !== 'personal'));
    } finally {
      setBusy(null);
      requestAnimationFrame(() => pressed?.focus()); // a disabled box drops the focus
    }
  }

  async function make(e?: FormEvent) {
    e?.preventDefault();
    const n = name.trim();
    if (busy || !n || offline) return;
    setBusy('new');
    setError('');
    try {
      const list = await actions.create(wallId, { id: newId.current, kind: 'personal', name: n, public: false, description: null, color: null });
      await actions.setIn(list.id, problemId, true);
      setMade((m) => [...m, { id: list.id, kind: 'personal', name: list.name, has: true }]);
      setHas((h) => ({ ...h, [list.id]: true }));
      setName('');
      newId.current = crypto.randomUUID();
    } catch (err) {
      setError(copy.listError(err));
    } finally {
      setBusy(null);
    }
  }

  return { mine, gym, checked, toggle, make, name, setName, busy, error };
}

/** The Add to list sheet. */
export function AddToListSheet({ data, problemId, wallId, offline, onClose }: { data: SprayProblemLists; problemId: string; wallId: string; offline: boolean; onClose: () => void }) {
  const { mine, gym, checked, toggle, make, name, setName, busy, error } = useAddToList(data, problemId, wallId, offline);

  return (
    <SpraySheet title={copy.sheetTitle} onClose={onClose}>
      <div className="flex max-h-[calc(85dvh-5rem)] flex-col gap-4 overflow-y-auto pb-2">
        {mine.length > 0 ? (
          <section aria-labelledby="atl-mine" className="flex flex-col">
            <h3 id="atl-mine" className="pb-1 text-[15px] font-medium">{copy.yourLists}</h3>
            <ListRows rows={mine} has={checked} busy={offline ? 'offline' : busy} onToggle={(r) => void toggle(r)} />
          </section>
        ) : (
          <p className="text-[15px] text-fg-muted">{copy.sheetEmpty}</p>
        )}
        {data.canBenchmark && gym.length > 0 && (
          <section aria-labelledby="atl-gym" className="flex flex-col">
            <h3 id="atl-gym" className="pb-1 text-[15px] font-medium">{copy.gymLists}</h3>
            <ListRows rows={gym} has={checked} busy={offline ? 'offline' : busy} onToggle={(r) => void toggle(r)} />
          </section>
        )}
        <form onSubmit={(e) => void make(e)} className="flex flex-col gap-2">
          <label htmlFor="atl-new" className="text-[15px] font-medium">{copy.newListName}</label>
          <input id="atl-new" value={name} maxLength={40} autoComplete="off" onChange={(e) => setName(e.target.value)} className={`${FIELD} min-h-11`} />
          <div>
            <button type="submit" disabled={busy !== null || offline || !name.trim()} className={`${BTN} bg-fg text-bg`}>{copy.makeList}</button>
          </div>
        </form>
        {offline && <p role="status" className="text-[13px] text-fg-muted">{copy.offlineLists}</p>}
        {error && <p role="alert" className="text-[15px]">{error}</p>}
      </div>
    </SpraySheet>
  );
}

/** For a published problem. */
export function ProblemListActions({ problemId, wallId, like }: { problemId: string; wallId: string; like: ReactNode }) {
  const q = useProblemLists(problemId, true);
  const actions = useListActions();
  const [saved, setSaved] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [error, setError] = useState('');
  const opener = useRef<HTMLElement | null>(null);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const data: SprayProblemLists | null = q.data ? { ...q.data, ...(saved === undefined ? {} : { saved }) } : null;

  // A disabled button drops the focus: it goes back to the one that was pressed once the answer is in.
  async function run(job: () => Promise<void>) {
    if (busy) return;
    const pressed = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setBusy(true);
    setError('');
    try {
      await job();
    } catch (e) {
      setError(copy.listError(e));
    } finally {
      setBusy(false);
      requestAnimationFrame(() => pressed?.focus());
    }
  }

  const close = () => {
    setSheet(false);
    opener.current?.focus();
  };

  return (
    <>
      <ProblemListActionsView
        data={data}
        offline={offline}
        busy={busy}
        like={like}
        onSave={(on) => void run(async () => setSaved((await actions.save(problemId, on)).saved))}
        onOpenSheet={() => {
          opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setSheet(true);
        }}
      />
      {error && <p role="alert" className="px-4 pt-1 text-[15px]">{error}</p>}
      {sheet && data && <AddToListSheet data={data} problemId={problemId} wallId={wallId} offline={offline} onClose={close} />}
    </>
  );
}
