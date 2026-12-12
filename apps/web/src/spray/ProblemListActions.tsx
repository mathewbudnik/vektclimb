// What you can do with a published problem about lists: Save it, Add it to a list, and (gym staff) mark it a Benchmark. The Add to list
// sheet toggles it in your lists (and the gym's, for staff) and makes a new private list. Game-free. `ProblemListActionsView` is router-free.
import type { SprayProblemLists } from '@vekt/shared';
import { useRef, useState, type FormEvent } from 'react';
import { pill } from '../design/pill';
import { FIELD } from '../lists/styles';
import { Sheet } from '../safety/PersonMenu';
import { FOCUS_RING } from './chipStyle';
import * as copy from './listsCopy';
import { useListActions, useProblemLists } from './useSprayLists';

const BTN = `${pill} px-4 disabled:opacity-40 ${FOCUS_RING}`;
const PRESSED = 'aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg aria-pressed:focus-visible:outline-bg aria-pressed:focus-visible:ring-2 aria-pressed:focus-visible:ring-fg';
const TOGGLE = `vekt-press inline-flex min-h-11 items-center justify-center rounded-full border border-hair-strong px-4 text-[15px] font-semibold disabled:opacity-40 ${FOCUS_RING} ${PRESSED}`;
const BOX = 'size-5 shrink-0 accent-[var(--fg)] outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg';

export function ProblemListActionsView({
  data,
  offline,
  busy,
  onSave,
  onBenchmark,
  onOpenSheet,
}: {
  data: SprayProblemLists;
  offline: boolean;
  busy: boolean;
  onSave: (on: boolean) => void;
  onBenchmark: (on: boolean) => void;
  onOpenSheet: () => void;
}) {
  const off = offline || busy;
  return (
    <div data-list-actions className="flex flex-col gap-1 px-4 pt-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={data.saved} disabled={off} onClick={() => onSave(!data.saved)} className={TOGGLE}>{data.saved ? copy.savedWord : copy.saveWord}</button>
        <button type="button" aria-haspopup="dialog" disabled={off} onClick={onOpenSheet} className={BTN}>{copy.addToList}</button>
        {data.canBenchmark && (
          <button type="button" aria-pressed={data.benchmark} disabled={off} onClick={() => onBenchmark(!data.benchmark)} className={TOGGLE}>{copy.benchmarkWord}</button>
        )}
      </div>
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

/** The Add to list sheet. A tap on a row adds or takes out at once; the row shows the answer. */
export function AddToListSheet({ data, problemId, wallId, offline, onClose }: { data: SprayProblemLists; problemId: string; wallId: string; offline: boolean; onClose: () => void }) {
  const actions = useListActions();
  const [has, setHas] = useState<Record<string, boolean>>({});
  const [made, setMade] = useState<Row[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  // The id of a new list is made once, so a retry after a lost answer can't make two.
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

  async function make(e: FormEvent) {
    e.preventDefault();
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

  return (
    <Sheet title={copy.sheetTitle} onClose={onClose}>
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
    </Sheet>
  );
}

/** For a published problem. Nothing until its lists have loaded, and nothing when they can't be (the rest of the page stands). */
export function ProblemListActions({ problemId, wallId }: { problemId: string; wallId: string }) {
  const q = useProblemLists(problemId, true);
  const actions = useListActions();
  const [local, setLocal] = useState<{ saved?: boolean; benchmark?: boolean }>({});
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const opener = useRef<HTMLElement | null>(null);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (!q.data) return null;
  const data: SprayProblemLists = { ...q.data, ...local };

  // A disabled button drops the focus: it goes back to the one that was pressed once the answer is in.
  async function run(job: () => Promise<void>) {
    if (busy) return;
    const pressed = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setBusy(true);
    setError('');
    setStatus('');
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
        onSave={(on) =>
          void run(async () => {
            const a = await actions.save(problemId, on);
            setLocal((l) => ({ ...l, saved: a.saved }));
          })
        }
        onBenchmark={(on) =>
          void run(async () => {
            const a = await actions.benchmark(problemId, on);
            setLocal((l) => ({ ...l, benchmark: a.benchmark }));
            setStatus(copy.benchmarkStatus(a.benchmark));
          })
        }
        onOpenSheet={() => {
          opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setSheet(true);
        }}
      />
      {status && <p role="status" className="px-4 pt-1 text-[15px]">{status}</p>}
      {error && <p role="alert" className="px-4 pt-1 text-[15px]">{error}</p>}
      {sheet && <AddToListSheet data={data} problemId={problemId} wallId={wallId} offline={offline} onClose={close} />}
    </>
  );
}
