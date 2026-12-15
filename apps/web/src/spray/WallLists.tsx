// "Lists" on a wall page: the gym's lists (Benchmarks first, then circuits and gym lists in the gym's order), Saved, and your own.
// Router-free: links go through `go`. Staff also make gym lists and circuits and put them in order. Game-free.
import { SPRAY_CIRCUIT_COLORS, type SprayCircuitColor, type SprayListCreate, type SprayListSummary, type SprayWallLists } from '@vekt/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { pill } from '../design/pill';
import { FIELD, TEXT_BUTTON } from '../lists/styles';
import { FOCUS_RING } from './chipStyle';
import { BenchmarkBadge } from './BenchmarkBadge';
import { CircuitProgress } from './CircuitProgress';
import { ListLink } from './ListLink';
import { ListOrderEditor } from './ListOrderEditor';
import * as copy from './listsCopy';
import { useListActions, useWallLists } from './useSprayLists';
import { GLASS_TAP, sprayTextButton, useSprayGlass } from './glass';
import { GLASS_GROUP, LinkRow, Radio } from './glassRows';
import { SheetRows } from '../design/sheetKit';
import { fieldInput, fieldLabel } from '../settings/rows';

const BTN = `${pill} px-4 disabled:opacity-40 ${FOCUS_RING}`;
const ROW = `vekt-press flex min-h-11 w-full flex-col justify-center gap-0.5 px-4 py-2 ${FOCUS_RING}`;
const RADIO = `vekt-press inline-flex min-h-11 shrink-0 items-center rounded-full border border-hair-strong px-4 text-[15px] font-semibold ${FOCUS_RING} aria-checked:border-fg aria-checked:bg-fg aria-checked:text-bg aria-checked:focus-visible:outline-bg aria-checked:focus-visible:ring-2 aria-checked:focus-visible:ring-fg`;

type NewKind = 'personal' | 'official' | 'circuit';
type Fields = { name: string; description: string; color: SprayCircuitColor | null };

/** The body the worker takes. A personal list has no description or colour, a gym list no colour, a circuit no description. */
export function createBody(kind: NewKind, id: string, f: Fields): SprayListCreate {
  const description = kind === 'official' ? f.description.trim() || null : null;
  return { id, kind, name: f.name.trim(), public: false, description, color: kind === 'circuit' ? f.color : null };
}

const href = (id: string) => `/spray/list/${encodeURIComponent(id)}`;

function secondLine(l: SprayListSummary) {
  if (l.kind === 'circuit' && l.color)
    return (
      <>
        <span className="text-[13px] text-fg-muted">{copy.circuitLine(l.color)}</span>
        <CircuitProgress sent={l.sent} count={l.count} />
      </>
    );
  if (l.kind === 'benchmarks')
    return (
      <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-fg-muted">
        <BenchmarkBadge size="sm" />
        <span>{copy.benchLine(l.count, l.sent, l.pastCount)}</span>
      </span>
    );
  return <span className="text-[13px] text-fg-muted">{l.kind === 'personal' ? copy.mineLine(l.count, l.sent, l.public) : copy.problemsLine(l.count, l.sent)}</span>;
}

function Row({ to, name, go, children }: { to: string; name: string; go: (href: string) => void; children: React.ReactNode }) {
  // Map-first: the kit's row, its second line quiet under the name.
  if (useSprayGlass())
    return (
      <li>
        <LinkRow href={to} go={go} title={name} sub={children} />
      </li>
    );
  return (
    <li>
      <ListLink href={to} go={go} className={ROW}>
        <span className="truncate text-[16px] font-medium">{name}</span>
        {children}
      </ListLink>
    </li>
  );
}

/** The new list form, inline under the section. The id is made when the form opens and kept, so a retry after a lost answer can't make two. */
export function NewListForm({ kind, wallId, onDone, onCancel }: { kind: NewKind; wallId: string; onDone: () => void; onCancel: () => void }) {
  const actions = useListActions();
  // Map-first: the kit's fields, the colour as check rows (no wall of pills), glass pills with Make list filled. Off: unchanged.
  const glass = useSprayGlass();
  const label = glass ? fieldLabel : 'text-[15px] font-medium';
  const field = glass ? fieldInput : `${FIELD} min-h-11`;
  const id = useRef<string>(crypto.randomUUID());
  const first = useRef<HTMLInputElement>(null);
  const [f, setF] = useState<Fields>({ name: '', description: '', color: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => first.current?.focus(), []);
  const ready = f.name.trim() !== '' && (kind !== 'circuit' || f.color !== null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setError('');
    try {
      await actions.create(wallId, createBody(kind, id.current, f));
      onDone();
    } catch (err) {
      setError(copy.listError(err, kind !== 'personal'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form data-new-list={kind} onSubmit={(e) => void submit(e)} className="flex flex-col gap-2 px-4 py-3">
      <label htmlFor={`new-list-${kind}-${wallId}`} className={label}>{copy.listNameLabel}</label>
      <input ref={first} id={`new-list-${kind}-${wallId}`} value={f.name} maxLength={40} autoComplete="off" onChange={(e) => setF({ ...f, name: e.target.value })} className={field} />
      {kind === 'official' && (
        <>
          <label htmlFor={`new-list-description-${wallId}`} className={label}>{copy.descriptionLabel}</label>
          <input id={`new-list-description-${wallId}`} value={f.description} maxLength={200} autoComplete="off" onChange={(e) => setF({ ...f, description: e.target.value })} className={field} />
        </>
      )}
      {kind === 'circuit' && (
        <div className="flex flex-col gap-2">
          <p className={label}>{copy.colourLegend}</p>
          {glass ? (
            <div role="radiogroup" aria-label={copy.colourLegend}>
              <SheetRows className="mx-0! mt-0!">
                {SPRAY_CIRCUIT_COLORS.map((c) => (
                  <Radio key={c} title={copy.colourName(c)} on={f.color === c} onTap={() => setF({ ...f, color: c })} data={`colour-${c}`} />
                ))}
              </SheetRows>
            </div>
          ) : (
            <div role="radiogroup" aria-label={copy.colourLegend} className="flex flex-wrap gap-2">
              {SPRAY_CIRCUIT_COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={f.color === c} onClick={() => setF({ ...f, color: c })} className={RADIO}>{copy.colourName(c)}</button>
              ))}
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-[15px]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || !ready} className={glass ? `${GLASS_TAP} vekt-glass-fill` : `${BTN} bg-fg text-bg`}>{copy.makeList}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={glass ? GLASS_TAP : BTN}>{copy.cancel}</button>
      </div>
    </form>
  );
}

export function WallListsView({ wallId, data, offline, go, title = copy.listsTitle }: { wallId: string; data: SprayWallLists; offline: boolean; go: (href: string) => void; title?: string }) {
  const actions = useListActions();
  const [mode, setMode] = useState<NewKind | 'order' | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const glass = useSprayGlass();
  const btn = sprayTextButton(BTN);
  const close = () => {
    setMode(null);
    // The form or editor is gone: the focus goes back to the button that opened it.
    queueMicrotask(() => opener.current?.focus());
  };
  const open = (m: NewKind | 'order') => (e: React.MouseEvent<HTMLButtonElement>) => {
    opener.current = e.currentTarget;
    setMode(m);
  };
  const orderable = data.gym.filter((l) => l.kind !== 'benchmarks');
  const empty = data.gym.length === 0 && data.saved.count === 0 && data.mine.length === 0;

  return (
    <section data-wall-lists aria-labelledby={`lists-h-${wallId}`} className="flex flex-col pt-4">
      {/* Map-first: the wall's name as the kit's group label over its card of lists. */}
      <h2 id={`lists-h-${wallId}`} className={glass ? 'type-label px-8 pt-3 pb-2 text-[#9A99A2]' : 'px-4 pb-1 text-[17px] font-semibold'}>{title}</h2>
      {empty ? (
        <p className="px-4 pb-2 text-[15px] text-fg-muted">{copy.emptyLists}</p>
      ) : (
        <ul className={glass ? GLASS_GROUP : 'flex flex-col'}>
          {data.gym.map((l) => (
            <Row key={l.id} to={href(l.id)} name={l.name} go={go}>{secondLine(l)}</Row>
          ))}
          <Row to={`/spray/${encodeURIComponent(wallId)}/saved`} name={copy.savedTitle} go={go}>
            <span className="text-[13px] text-fg-muted">{copy.savedLine(data.saved.count)}</span>
          </Row>
          {data.mine.map((l) => (
            <Row key={l.id} to={href(l.id)} name={l.name} go={go}>{secondLine(l)}</Row>
          ))}
        </ul>
      )}
      {offline && <p role="status" className="px-4 pt-1 text-[13px] text-fg-muted">{copy.offlineLists}</p>}
      {mode === null && (
        <div className={`flex flex-wrap gap-2 px-4 ${glass ? 'pt-3' : 'pt-2'}`}>
          <button type="button" disabled={offline} onClick={open('personal')} className={btn}>{copy.newList}</button>
          {data.canEdit && (
            <>
              <button type="button" disabled={offline} onClick={open('official')} className={btn}>{copy.newGymList}</button>
              <button type="button" disabled={offline} onClick={open('circuit')} className={btn}>{copy.newCircuit}</button>
              {orderable.length > 1 && <button type="button" disabled={offline} onClick={open('order')} className={btn}>{copy.changeOrder}</button>}
            </>
          )}
        </div>
      )}
      {(mode === 'personal' || mode === 'official' || mode === 'circuit') && <NewListForm kind={mode} wallId={wallId} onDone={close} onCancel={close} />}
      {mode === 'order' && (
        <ListOrderEditor
          items={orderable.map((l) => ({ id: l.id, name: l.name }))}
          note={copy.benchFirst}
          onSave={async (ids) => {
            await actions.gymOrder(wallId, ids);
            close();
          }}
          onCancel={close}
        />
      )}
    </section>
  );
}

/** The section for a published wall with a photo. Nothing for a wall whose lists aren't there. */
export function WallLists({ wallId, offline, go, title = copy.listsTitle }: { wallId: string; offline: boolean; go: (href: string) => void; title?: string }) {
  const q = useWallLists(wallId, true);
  if (q.data) return <WallListsView wallId={wallId} data={q.data} offline={offline} go={go} title={title} />;
  if (q.data === null) return null;
  return (
    <section data-wall-lists aria-labelledby={`lists-h-${wallId}`} className="flex flex-col pt-4">
      <h2 id={`lists-h-${wallId}`} className="px-4 pb-1 text-[17px] font-semibold">{title}</h2>
      {q.isError ? (
        <div className="flex flex-col items-start gap-1 px-4">
          <p role="alert" className="text-[15px]">{copy.listsLoadError}</p>
          <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>{copy.tryAgain}</button>
        </div>
      ) : (
        <p role="status" aria-busy="true" className="px-4 py-2 text-[15px] text-fg-muted">{copy.loadingLists}</p>
      )}
    </section>
  );
}
