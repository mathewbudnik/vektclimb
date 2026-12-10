// "Add to list" on the climb page: a sheet with your lists as check rows, and a field to make a new one.
// Online only. A tap flips the row at once and puts it back, with a line, if the worker refuses.
import { useId, useState, type FormEvent } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { Sheet } from '../safety/PersonMenu';
import { useMe } from '../session';
import { errorLine } from './copy';
import { FIELD, FOCUS, MUTED, TEXT_BUTTON } from './styles';
import { useListActions, useMyLists } from './useLists';

/** Only for a climber with a finished profile. */
export function ListsGate({ climbId }: { climbId: string }) {
  const me = useMe();
  return me.data?.profileComplete ? <AddToList climbId={climbId} /> : null;
}

/** The text button on the climb page. The lists load when the sheet opens, not before. */
export function AddToList({ climbId }: { climbId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col items-start px-2 pt-1">
      <button type="button" data-add-to-list aria-haspopup="dialog" onClick={() => setOpen(true)} className={`vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-semibold underline underline-offset-4 ${FOCUS}`}>
        Add to list
      </button>
      {open && (
        <Sheet title="Add to list" onClose={() => setOpen(false)}>
          <ListRows climbId={climbId} />
        </Sheet>
      )}
    </div>
  );
}

/** The sheet's body: one check row per list, then the new-list field. */
export function ListRows({ climbId }: { climbId: string }) {
  const q = useMyLists(climbId);
  const actions = useListActions();
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const nameId = useId();
  const lists = q.data?.lists;

  async function toggle(id: string, has: boolean) {
    if (id in pending) return;
    setError('');
    setPending((p) => ({ ...p, [id]: !has }));
    try {
      await (has ? actions.removeItem(id, climbId) : actions.add(id, climbId));
    } catch (e) {
      setError(errorLine(e));
    } finally {
      setPending(({ [id]: _drop, ...rest }) => rest);
    }
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    setError('');
    let made: { id: string } | null = null;
    try {
      made = await actions.create({ name: trimmed, public: false });
      setName('');
      await actions.add(made.id, climbId);
    } catch (err) {
      setError(errorLine(err)); // the typed name stays when the create itself failed
    } finally {
      setCreating(false);
    }
  }

  let body;
  if (q.isPending) body = <p className={`${MUTED} py-3`} aria-busy="true">Loading your lists</p>;
  else if (!lists)
    body = (
      <div className="flex flex-col items-start gap-1 py-3">
        <p role="alert" className="text-[15px]">Couldn't load your lists.</p>
        <button type="button" onClick={() => void q.refetch()} className={TEXT_BUTTON}>Try again</button>
      </div>
    );
  else if (lists.length === 0) body = <p className="py-3 text-[15px] text-fg-muted">No lists yet. Name one below.</p>;
  else
    body = (
      <ul data-add-to-list-rows>
        {lists.map((l) => {
          const has = pending[l.id] ?? l.has === true;
          return (
            <li key={l.id} className="border-t border-hair">
              <button
                type="button"
                role="checkbox"
                aria-checked={has}
                data-list-choice={l.id}
                onClick={() => void toggle(l.id, has)}
                className={`vekt-press flex min-h-[52px] w-full items-center gap-3 px-2 py-1 text-left text-[16px] font-medium ${FOCUS}`}
              >
                <span className="min-w-0 flex-1 truncate">{l.name}</span>
                {has && <RemixIcon name="check" className="size-5 shrink-0" />}
              </button>
            </li>
          );
        })}
      </ul>
    );

  return (
    <div className="flex flex-col pb-2">
      {body}
      <form onSubmit={(e) => void create(e)} className="flex flex-col gap-1.5 border-t border-hair pt-3">
        <label htmlFor={nameId} className={MUTED}>New list</label>
        <input id={nameId} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className={FIELD} />
        <div className="flex justify-end">
          <button type="submit" disabled={!name.trim() || creating} className={`${TEXT_BUTTON} disabled:opacity-40 disabled:no-underline`}>
            Create and add
          </button>
        </div>
      </form>
      {error && <p role="alert" className="pt-1 text-[15px]">{error}</p>}
    </div>
  );
}
