// One list (/lists/$id): its name, who made it, and its climbs. The owner renames it, makes it public or private,
// shares it and deletes it. Anyone else signed in can open a public list, share it and report it.
// Retired climbs stay on the list and say so. Game-free. `ListView` is router-free (tests render it).
import { useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from '@tanstack/react-router';
import { gymInfo, holdFill, holdName, isGymSlug, type ListItem, type ListPage as ListData } from '@vekt/shared';
import { useState, type FormEvent, type ReactNode } from 'react';
import { dotColours } from '../climb/ClimbScreen';
import { Frame } from '../design/Frame';
import { RemixIcon } from '../design/remixIcons';
import { pill } from '../design/pill';
import { ShareNote, useShare } from '../feed/ShareNote';
import { mapFirstOn } from '../map/mapFirst';
import { ProjectsSheetPage } from '../mapfirst/sheets/ProjectsSheet';
import { Switch } from '../push/NotificationSettings';
import { Sheet } from '../safety/PersonMenu';
import { ReportSheet } from '../safety/ReportSheet';
import { useMe } from '../session';
import { listKey, listShareUrl, signedOut } from './api';
import { errorLine, listVisibility } from './copy';
import { FIELD, FOCUS, MUTED, TEXT_BUTTON } from './styles';
import { useList, useListActions } from './useLists';

const gymLabel = (slug: string) => (isGymSlug(slug) ? gymInfo(slug).name : slug);

/** A same-tab link that goes through the router on a plain click. */
function A({ href, go, className, children, ...rest }: { href: string; go: (href: string) => void; className: string; children: ReactNode } & Record<`data-${string}`, string | undefined>) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
      className={className}
      {...rest}
    >
      {children}
    </a>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;
}

function Row({ item, manyGyms, own, go, onRemove }: { item: ListItem; manyGyms: boolean; own: boolean; go: (href: string) => void; onRemove: (climbId: string) => void }) {
  const name = [item.grade, holdName(item.holdColor)].filter(Boolean).join(' ');
  const where = [item.wallName, manyGyms ? gymLabel(item.gymSlug) : null, item.youSent ? 'Sent' : null].filter(Boolean).join(' · ');
  return (
    <li data-list-item={item.climbId} className="flex items-center border-t border-hair">
      <A href={`/climb/${encodeURIComponent(item.climbId)}`} go={go} className={`vekt-press flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2.5 ${FOCUS}`}>
        <span className="flex shrink-0 -space-x-1.5" aria-hidden="true">
          {dotColours(item.holdColor, item.holdColor2).map((hex) => (
            <span key={hex} data-hold-dot className="size-5 rounded-full ring-1 ring-fg/50" style={{ backgroundColor: holdFill(hex) ?? hex }} />
          ))}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[16px] font-semibold">{name}</span>
          {item.live ? (
            <span className={`truncate ${MUTED}`}>{where}</span>
          ) : (
            <span data-list-retired className={`truncate ${MUTED}`}>No longer on the wall</span>
          )}
        </span>
      </A>
      {own && (
        <button type="button" aria-label={`Remove ${name} from this list`} onClick={() => onRemove(item.climbId)} className={`${TEXT_BUTTON} shrink-0 text-fg-muted`}>
          Remove
        </button>
      )}
    </li>
  );
}

type Step = 'idle' | 'rename' | 'confirmDelete';

function OwnerControls({ list, go }: { list: ListData; go: (href: string) => void }) {
  const actions = useListActions();
  const { note, share } = useShare();
  const [step, setStep] = useState<Step>('idle');
  const [name, setName] = useState(list.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(fn: () => Promise<void>, after?: () => void) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await fn();
      after?.();
    } catch (e) {
      setError(errorLine(e)); // the typed name stays in the box
    } finally {
      setBusy(false);
    }
  }

  const rename = (e: FormEvent) => {
    e.preventDefault();
    const next = name.trim();
    if (next) void run(() => actions.patch(list.id, { name: next }), () => setStep('idle'));
  };

  return (
    <div data-list-controls className="flex flex-col gap-1 px-4 pb-3">
      {step === 'rename' ? (
        <form onSubmit={rename} className="flex flex-col gap-1.5">
          <label htmlFor="list-rename" className={MUTED}>Name</label>
          <input id="list-rename" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className={FIELD} />
          <div className="flex items-center gap-2">
            <button type="submit" disabled={busy || !name.trim()} className={`${pill} disabled:opacity-40`}>Save</button>
            <button type="button" disabled={busy} onClick={() => { setStep('idle'); setError(''); }} className={TEXT_BUTTON}>Cancel</button>
          </div>
        </form>
      ) : step === 'confirmDelete' ? (
        <div role="group" aria-label="Delete this list" className="flex flex-col gap-1">
          <p className="text-[15px] font-semibold">Delete this list? This can't be undone.</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => actions.remove(list.id), () => go('/lists'))}
              className="vekt-press inline-flex min-h-11 items-center rounded-full border border-red px-4 text-[15px] font-semibold text-red disabled:opacity-40"
            >
              Delete
            </button>
            <button type="button" disabled={busy} onClick={() => { setStep('idle'); setError(''); }} className={TEXT_BUTTON}>Cancel</button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1">
            {list.public && (
              <button type="button" onClick={() => void share(list.name, listShareUrl(list.id))} className={TEXT_BUTTON}>Share</button>
            )}
            <button type="button" onClick={() => { setName(list.name); setStep('rename'); }} className={TEXT_BUTTON}>Rename</button>
            <button type="button" onClick={() => setStep('confirmDelete')} className={TEXT_BUTTON}>Delete</button>
          </div>
          <Switch label="Public" on={list.public} disabled={busy} onToggle={() => void run(() => actions.patch(list.id, { public: !list.public }))} />
          <p className={MUTED}>{list.public ? "Anyone with the link who's signed in to VEKT can see it." : 'Only you can see this list. Make it public to share it.'}</p>
          <ShareNote note={note} label="List link" />
        </>
      )}
      {error && <p role="alert" className="text-[15px]">{error}</p>}
    </div>
  );
}

function ReaderControls({ list }: { list: ListData }) {
  const qc = useQueryClient();
  const { note, share } = useShare();
  const [open, setOpen] = useState(false);
  const [reported, setReported] = useState(false);
  // Refresh only once the sheet is closed: the report hides the list from you, which would unmount the sheet and its thanks line.
  const close = () => {
    setOpen(false);
    if (reported) void qc.invalidateQueries({ queryKey: listKey(list.id) });
  };
  return (
    <>
      <div data-list-controls className="flex flex-col px-4 pb-3">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => void share(list.name, listShareUrl(list.id))} className={TEXT_BUTTON}>Share</button>
        </div>
        <ShareNote note={note} label="List link" />
      </div>
      <div data-list-report className="flex flex-col items-start px-4 pt-4">
        <button type="button" onClick={() => setOpen(true)} className={`${TEXT_BUTTON} text-fg-muted`}>Report this list</button>
      </div>
      {open && (
        <Sheet title="Report this list" onClose={close}>
          <ReportSheet target={{ type: 'list', id: list.id }} onDone={close} onSent={() => setReported(true)} />
        </Sheet>
      )}
    </>
  );
}

function Items({ list, go }: { list: ListData; go: (href: string) => void }) {
  const actions = useListActions();
  const [error, setError] = useState('');
  const manyGyms = new Set(list.items.map((i) => i.gymSlug)).size > 1;
  async function remove(climbId: string) {
    setError('');
    try {
      await actions.removeItem(list.id, climbId);
    } catch (e) {
      setError(errorLine(e));
    }
  }
  if (list.items.length === 0)
    return <p className="px-4 py-4 text-[15px] leading-[1.4] text-fg-muted">{list.own ? 'No climbs yet. Open a climb and tap Add to list.' : 'No climbs in this list.'}</p>;
  return (
    <>
      <ol className="px-4">
        {list.items.map((i) => (
          <Row key={i.climbId} item={i} manyGyms={manyGyms} own={list.own} go={go} onRemove={(id) => void remove(id)} />
        ))}
      </ol>
      {error && <p role="alert" className="px-4 pt-2 text-[15px]">{error}</p>}
    </>
  );
}

function Loaded({ list, go }: { list: ListData; go: (href: string) => void }) {
  return (
    <article data-list-page={list.id} className="flex flex-col pb-6">
      <div className="flex flex-col gap-0.5 px-4 pt-5 pb-3">
        <h2 className="text-[22px] leading-tight font-semibold break-words">{list.name}</h2>
        <p className="text-[15px]">
          {list.own ? 'By you' : list.owner.id ? (
            <>
              By{' '}
              <A href={`/climber/${encodeURIComponent(list.owner.id)}`} go={go} className={`underline underline-offset-4 ${FOCUS}`}>{list.owner.name}</A>
            </>
          ) : (
            `By ${list.owner.name}`
          )}
        </p>
        <p className={MUTED}>{listVisibility(list.items.length, list.public)}</p>
      </div>
      {list.own ? <OwnerControls list={list} go={go} /> : <ReaderControls list={list} />}
      <div className="h-2 shrink-0 bg-tile" aria-hidden="true" />
      <Items list={list} go={go} />
    </article>
  );
}

/** The page for one list id. Router-free: links go through `go`, the back control comes in as `back`. */
export function ListView({ id, go, back }: { id: string; go: (href: string) => void; back?: ReactNode }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const ok = user?.profileComplete === true;
  const q = useList(id, ok);

  let body: ReactNode;
  if ((!me.isPending && !me.isError && !ok) || signedOut(q.error))
    body = (
      <Quiet>
        <p className="text-[17px] leading-[1.4]">Sign in to see this list.</p>
        <A href="/onboarding" go={go} className="vekt-cta text-[15px]">{user ? 'Finish profile' : 'Sign in'}</A>
      </Quiet>
    );
  else if (me.isPending || q.isPending)
    body = <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the list</p></Quiet>;
  else if (q.isError || me.isError || q.data === undefined)
    body = (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load this list.</p>
        <button type="button" onClick={() => void q.refetch()} className={TEXT_BUTTON}>Try again</button>
      </Quiet>
    );
  else if (q.data === null)
    body = (
      <Quiet>
        <p data-list-missing className="text-[17px] leading-[1.4]">This list isn't available.</p>
        <A href="/profile" go={go} className={TEXT_BUTTON}>Back to You</A>
      </Quiet>
    );
  else body = <Loaded list={q.data} go={go} />;

  return (
    <Frame title="List" back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
      </div>
    </Frame>
  );
}

function BackButton({ go }: { go: (href: string) => void }) {
  const router = useRouter();
  return (
    <button type="button" aria-label="Back" onClick={() => (window.history.length > 1 ? router.history.back() : go('/lists'))} className="vekt-press grid size-11 place-items-center">
      <RemixIcon name="arrowLeft" className="size-6" />
    </button>
  );
}

export function ListPage() {
  const router = useRouter();
  const { id } = useParams({ from: '/lists/$id' });
  const go = (href: string) => void router.navigate({ href });
  // Map-first (switch on): the list opens inside the Projects sheet. Switch off: the page as before.
  if (mapFirstOn()) return <ProjectsSheetPage list={id} />;
  return <ListView id={id} go={go} back={<BackButton go={go} />} />;
}

