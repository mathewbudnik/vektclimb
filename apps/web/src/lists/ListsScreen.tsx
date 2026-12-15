// Lists (from You): your named lists of climbs, private or public. A row opens the list.
import { Link, useRouter } from '@tanstack/react-router';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { RemixIcon } from '../design/remixIcons';
import { pill } from '../design/pill';
import { mapFirstOn } from '../map/mapFirst';
import { ProjectsSheetPage } from '../mapfirst/sheets/ProjectsSheet';
import { useMe } from '../session';
import { errorLine, listPath, listVisibility } from './copy';
import { FIELD, FOCUS, MUTED, TEXT_BUTTON } from './styles';
import { useListActions, useMyLists } from './useLists';

function BackButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => (window.history.length > 1 ? router.history.back() : void router.navigate({ to: '/profile' }))}
      className="vekt-press grid size-11 place-items-center"
    >
      <RemixIcon name="arrowLeft" className="size-6" />
    </button>
  );
}

function Line({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-[15px] leading-[1.4] text-fg-muted lg:px-8">{children}</p>;
}

function NewListForm({ onDone }: { onDone: () => void }) {
  const actions = useListActions();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const id = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError('');
    try {
      await actions.create({ name: trimmed, public: false });
      onDone();
    } catch (err) {
      setError(errorLine(err)); // the name stays in the box
      setBusy(false);
    }
  }

  return (
    <form data-new-list-form onSubmit={(e) => void submit(e)} className="flex flex-col gap-1.5 px-4 pb-4 lg:px-8">
      <label htmlFor={id} className={MUTED}>Name</label>
      {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
      <input id={id} autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className={FIELD} />
      <p className={MUTED}>Only you can see it until you make it public.</p>
      {error && <p role="alert" className="text-[15px]">{error}</p>}
      <div className="flex items-center gap-2">
        <button type="submit" disabled={!name.trim() || busy} className={`${pill} disabled:opacity-40`}>Create</button>
        <button type="button" onClick={onDone} className={TEXT_BUTTON}>Cancel</button>
      </div>
    </form>
  );
}

/** Map-first (switch on): lists live in the Projects sheet, which /lists shows in place. Switch off: the page as before. */
export function ListsScreen() {
  return mapFirstOn() ? <ProjectsSheetPage /> : <ListsPage />;
}

function ListsPage() {
  const me = useMe();
  const router = useRouter();
  const signedIn = me.data?.profileComplete === true;
  const q = useMyLists(undefined, signedIn);
  const [making, setMaking] = useState(false);
  const lists = q.data?.lists;

  let body: ReactNode;
  if (me.isPending || (signedIn && q.isPending)) body = <p className={`px-4 py-6 lg:px-8 ${MUTED}`} aria-busy="true">Loading your lists</p>;
  else if (!signedIn)
    body = (
      <div className="flex flex-col items-start gap-2 px-4 py-6 lg:px-8">
        <p className="text-[15px] leading-[1.4]">Sign in to keep lists.</p>
        <Link to="/onboarding" className={TEXT_BUTTON}>{me.data ? 'Finish profile' : 'Sign in'}</Link>
      </div>
    );
  else if (!lists)
    body = (
      <div className="flex flex-col items-start gap-2 px-4 py-6 lg:px-8">
        <p role="alert" className="text-[15px]">Couldn't load your lists.</p>
        <button type="button" onClick={() => void q.refetch()} className={TEXT_BUTTON}>Try again</button>
      </div>
    );
  else
    body = (
      <div data-lists className="lg:max-w-[720px]">
        <div className="px-4 py-4 lg:px-8">
          {!making && (
            <button type="button" data-new-list onClick={() => setMaking(true)} className={pill}>New list</button>
          )}
        </div>
        {making && <NewListForm onDone={() => setMaking(false)} />}
        {lists.length === 0 ? (
          <p data-lists-empty className="px-4 pb-6 text-[15px] leading-[1.4] lg:px-8">No lists yet. Make one here, or add a climb to a list from its page.</p>
        ) : (
          <ul className="px-4 lg:px-8">
            {lists.map((l) => (
              <li key={l.id} data-list-row={l.id} className="border-t border-hair">
                <a
                  href={listPath(l.id)}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    e.preventDefault();
                    void router.navigate({ href: listPath(l.id) });
                  }}
                  className={`vekt-press flex min-h-14 items-center gap-3 py-2.5 ${FOCUS}`}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[16px] font-semibold">{l.name}</span>
                    <span className={`truncate ${MUTED}`}>{listVisibility(l.count, l.public)}</span>
                  </span>
                  <RemixIcon name="caretDown" className="size-5 shrink-0 -rotate-90 text-fg-muted" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    );

  return (
    <Frame title="Lists" back={<BackButton />}>
      <div className="absolute inset-0 overflow-y-auto">{body}</div>
    </Frame>
  );
}
