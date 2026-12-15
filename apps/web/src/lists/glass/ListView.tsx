// One list pushed inside the Projects sheet (map-first, 2026-12-14), from GET /api/lists/:id. The header is the kit's
// (back, the name, More, close); the climbs are grouped rows with the grade chip in the hold's colour, each opening its
// climb. More holds the owner's Rename, Remove climbs, Make private and Delete list, or a reader's Report this list.
// Parked in the sheet (kept on the old page, switch off): making a list public and sharing its link.
import { useQueryClient } from '@tanstack/react-query';
import { gymInfo, isGymSlug, type ListPage as ListData } from '@vekt/shared';
import { useState, type FormEvent } from 'react';
import { boxOf, GlassMenu, type Box, type GlassMenuItem } from '../../design/GlassMenu';
import { haptic } from '../../design/haptics';
import { RemixIcon } from '../../design/remixIcons';
import { GlassTile, SheetHeadButton, SheetRows } from '../../design/sheetKit';
import { ClimbRow, colourName, Quiet, Retry, SmallTile } from '../../feed/glass/parts';
import { Sheet } from '../../safety/PersonMenu';
import { ReportSheet } from '../../safety/ReportSheet';
import { listKey } from '../api';
import { countLine, errorLine } from '../copy';
import { useList, useListActions } from '../useLists';

/** What the owner is doing to the list: nothing, renaming it, removing climbs, or confirming the delete. */
export type ListMode = 'idle' | 'rename' | 'edit' | 'delete';

const gymLabel = (slug: string) => (isGymSlug(slug) ? gymInfo(slug).name : slug);

/** "By you · 4 climbs · Private", or "By Sam · 4 climbs" on someone else's public list. */
export const listSub = (list: Pick<ListData, 'own' | 'owner' | 'items' | 'public'>): string =>
  [list.own ? 'By you' : `By ${list.owner.name}`, countLine(list.items.length), list.own ? (list.public ? 'Public' : 'Private') : null].filter(Boolean).join(' · ');

/** A glass text field and its one action, for naming a list. */
export function NameField({ label, initial, action, busy, error, onSubmit, onCancel }: { label: string; initial: string; action: string; busy: boolean; error: string; onSubmit: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = name.trim();
    if (next && !busy) onSubmit(next);
  };
  return (
    <form data-list-name-form onSubmit={submit} className="mx-4 mt-4 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
        <input
          autoFocus
          aria-label={label}
          placeholder={label}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-full bg-white/[0.08] px-4 text-[16px] text-[#F2F2F3] outline-none placeholder:text-[#8E8D95] focus-visible:ring-2 focus-visible:ring-white/30"
        />
        <button type="submit" disabled={busy || !name.trim()} className="vekt-glass grid h-11 shrink-0 place-items-center rounded-full px-4 text-[15px] font-semibold disabled:opacity-40">
          {action}
        </button>
        <button type="button" aria-label="Cancel" onClick={onCancel} className="vekt-glass grid size-11 shrink-0 place-items-center rounded-full">
          <RemixIcon name="close" className="size-[18px] text-[#D9D8DE]" />
        </button>
      </div>
      {error && (
        <p role="alert" className="px-2 text-[13px]">
          {error}
        </p>
      )}
    </form>
  );
}

/** The pushed list's header: back, name and what it holds, More, close. */
export function ListHead({ id, mode, setMode, onBack, onClose }: { id: string; mode: ListMode; setMode: (m: ListMode) => void; onBack: () => void; onClose: () => void }) {
  const qc = useQueryClient();
  const actions = useListActions();
  const list = useList(id).data ?? null;
  const [menu, setMenu] = useState<Box | null>(null);
  const [report, setReport] = useState<'open' | 'sent' | null>(null);
  const [error, setError] = useState('');
  const items: GlassMenuItem[] = !list
    ? []
    : list.own
      ? [
          { id: 'rename', label: 'Rename', icon: 'edit' },
          ...(list.items.length > 0 ? [{ id: 'edit', label: mode === 'edit' ? 'Done removing' : 'Remove climbs', icon: 'closeSmall' as const }] : []),
          ...(list.public ? [{ id: 'private', label: 'Make private', icon: 'lock' as const }] : []),
          { id: 'delete', label: 'Delete list', icon: 'deleteBin' },
        ]
      : [{ id: 'report', label: 'Report this list', icon: 'flag' }];

  async function pick(what: string) {
    setMenu(null);
    setError('');
    if (what === 'report') return setReport('open');
    if (what === 'edit') return setMode(mode === 'edit' ? 'idle' : 'edit');
    if (what === 'rename' || what === 'delete') return setMode(what);
    try {
      await actions.patch(id, { public: false });
      haptic('commit');
    } catch (e) {
      setError(errorLine(e));
    }
  }
  // A report hides the list from you: refresh once its sheet is closed, so the thanks line stays up until then.
  const closeReport = () => {
    if (report === 'sent') void qc.invalidateQueries({ queryKey: listKey(id) });
    setReport(null);
  };

  return (
    <div className="flex items-center gap-3 px-5 pt-3 pb-1">
      <SheetHeadButton name="list-back" icon="arrowLeftS" label="Back to projects" onTap={onBack} />
      <span className="min-w-0 flex-1">
        <span data-list-name className="block truncate text-[20px] leading-tight font-semibold">
          {list?.name ?? 'List'}
        </span>
        <span className="block truncate text-[14px] text-[#9A99A2]">{error || (list ? listSub(list) : 'Loading the list')}</span>
      </span>
      {items.length > 0 && <SheetHeadButton name="list-more" icon="dotsThree" label="More for this list" onTap={(el) => setMenu(boxOf(el))} />}
      <SheetHeadButton name="list-close" icon="close" label="Close" onTap={onClose} />
      {menu && <GlassMenu from={menu} label="More for this list" groups={[items]} kind="menu" align="right" onPick={(w) => void pick(w)} onClose={() => setMenu(null)} dataAttr={{ 'data-list-menu': '' }} />}
      {report && (
        <Sheet title="Report this list" onClose={closeReport}>
          <ReportSheet target={{ type: 'list', id }} onDone={closeReport} onSent={() => setReport('sent')} />
        </Sheet>
      )}
    </div>
  );
}

/** The pushed list's body: the rename field or delete confirm when asked, then its climbs. */
export function ListBody({ id, mode, setMode, onClimb, onDeleted }: { id: string; mode: ListMode; setMode: (m: ListMode) => void; onClimb: (climbId: string, gym: string) => void; onDeleted: () => void }) {
  const q = useList(id);
  const actions = useListActions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(fn: () => Promise<void>, after?: () => void) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await fn();
      haptic('commit');
      after?.();
    } catch (e) {
      setError(errorLine(e));
    } finally {
      setBusy(false);
    }
  }

  if (q.isPending) return <Quiet busy>Loading the list</Quiet>;
  if (q.isError) return <Retry text="The list didn't load." onRetry={() => void q.refetch()} />;
  const list = q.data;
  if (!list) return <Quiet dataAttr={{ 'data-list-gone': '' }}>This list isn't available. It may be private now, or deleted.</Quiet>;
  const manyGyms = new Set(list.items.map((i) => i.gymSlug)).size > 1;
  const editing = list.own && mode === 'edit';

  return (
    <div data-list-page={list.id} data-list-own={list.own || undefined}>
      {list.own && mode === 'rename' && (
        <NameField label="List name" initial={list.name} action="Save" busy={busy} error={error} onSubmit={(name) => void run(() => actions.patch(list.id, { name }), () => setMode('idle'))} onCancel={() => setMode('idle')} />
      )}
      {list.own && mode === 'delete' && (
        <div role="group" aria-label="Delete this list" data-list-delete className="mx-4 mt-4 flex flex-col gap-3 rounded-[14px] bg-white/[0.06] px-4 py-3.5">
          <p className="text-[16px] font-semibold">Delete this list? This can't be undone.</p>
          <div className="flex items-center gap-2">
            <GlassTile name="list-delete" label="Delete the list" onTap={() => void run(() => actions.remove(list.id), onDeleted)} className="type-label flex h-8 items-center rounded-full px-4" style={{ color: 'var(--red)' }}>
              Delete
            </GlassTile>
            <SmallTile name="list-delete-cancel" icon="close" onTap={() => setMode('idle')}>
              Cancel
            </SmallTile>
          </div>
          {error && (
            <p role="alert" className="text-[13px]">
              {error}
            </p>
          )}
        </div>
      )}
      {mode !== 'rename' && mode !== 'delete' && error && (
        <p role="alert" className="px-5 pt-4 text-[13px]">
          {error}
        </p>
      )}
      {list.items.length === 0 ? (
        <Quiet>{list.own ? 'No climbs yet. Open a climb on the map and add it to this list.' : 'No climbs in this list.'}</Quiet>
      ) : (
        <SheetRows>
          {list.items.map((i) => {
            const title = colourName(i.holdColor) ?? i.grade;
            const where = [i.wallName, manyGyms ? gymLabel(i.gymSlug) : null, i.youSent ? 'Sent' : null].filter(Boolean).join(' · ');
            return (
              <div key={i.climbId} data-list-item={i.climbId} className="flex items-center">
                <div className="min-w-0 flex-1">
                  <ClimbRow
                    grade={i.grade}
                    colour={i.holdColor}
                    title={title}
                    sub={i.live ? where : 'No longer on the wall'}
                    label={`Open the ${i.grade} ${title.toLowerCase()}${i.live ? ` on ${i.wallName}` : ''}`}
                    onTap={editing ? undefined : () => onClimb(i.climbId, i.gymSlug)}
                    dataAttr={i.live ? {} : { 'data-list-retired': '' }}
                  />
                </div>
                {editing && (
                  <span className="pr-3">
                    <SmallTile name="list-remove" icon="closeSmall" label={`Remove the ${i.grade} ${title.toLowerCase()} from this list`} onTap={() => void run(() => actions.removeItem(list.id, i.climbId))}>
                      Remove
                    </SmallTile>
                  </span>
                )}
              </div>
            );
          })}
        </SheetRows>
      )}
    </div>
  );
}
