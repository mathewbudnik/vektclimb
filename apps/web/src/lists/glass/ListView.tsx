// One list pushed inside the Projects sheet (map-first, 2026-12-14), from GET /api/lists/:id. The header is the pushed
// page's (Back, the name, More, Close); the climbs are grouped rows with the grade chip in the hold's colour, each opening
// its climb. More holds the owner's Rename, Remove climbs, Make private and Delete list, or a reader's Report this list,
// which pushes the report inside the sheet.
// Parked in the sheet (kept on the old page, switch off): making a list public and sharing its link.
import { gymInfo, isGymSlug, type ListPage as ListData } from '@vekt/shared';
import { useState, type FormEvent } from 'react';
import type { GlassMenuItem } from '../../design/GlassMenu';
import { haptic } from '../../design/haptics';
import { RemixIcon } from '../../design/remixIcons';
import { GlassTile, SheetRows } from '../../design/sheetKit';
import { ClimbRow, colourName, HeadMore, PushedHead, Quiet, Retry, SmallTile } from '../../feed/glass/parts';
import { countLine, errorLine } from '../copy';
import { useList, useListActions } from '../useLists';

/** What the owner is doing to the list: nothing, renaming it, removing climbs, or confirming the delete. */
export type ListMode = 'idle' | 'rename' | 'edit' | 'delete';

const gymLabel = (slug: string) => (isGymSlug(slug) ? gymInfo(slug).name : slug);

/** "By you · 4 climbs · Private", or "By Sam · 4 climbs" on someone else's public list. */
export const listSub = (list: Pick<ListData, 'own' | 'owner' | 'items' | 'public'>): string =>
  [list.own ? 'By you' : `By ${list.owner.name}`, countLine(list.items.length), list.own ? (list.public ? 'Public' : 'Private') : null].filter(Boolean).join(' · ');

/** A glass text field and its one action, for naming a list. Enter in the field does the action too (the form's one field). */
export function NameField({ label, initial, action, busy, error, onSubmit, onCancel }: { label: string; initial: string; action: string; busy: boolean; error: string; onSubmit: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial);
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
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
          className="h-11 min-w-0 flex-1 rounded-full bg-white/[0.08] px-4 text-[16px] text-fg outline-none placeholder:text-[#8E8D95] focus-visible:ring-2 focus-visible:ring-white/30"
        />
        <GlassTile name="list-name-save" onTap={() => submit()} className={`type-label h-11 shrink-0 rounded-full px-4 ${busy || !name.trim() ? 'opacity-40' : ''}`}>
          {action}
        </GlassTile>
        <GlassTile name="list-name-cancel" label="Cancel" onTap={onCancel} className="grid size-11 shrink-0 place-items-center rounded-full">
          <RemixIcon name="close" className="size-[18px] text-[#D9D8DE]" />
        </GlassTile>
      </div>
      {error && (
        <p role="alert" className="px-2 text-[13px]">
          {error}
        </p>
      )}
    </form>
  );
}

/** The pushed list's header: Back, the name and what it holds, More, Close. Report this list asks the sheet to push the report. */
export function ListHead({ id, mode, setMode, onBack, onClose, onReport }: { id: string; mode: ListMode; setMode: (m: ListMode) => void; onBack: () => void; onClose: () => void; onReport: (name: string) => void }) {
  const actions = useListActions();
  const q = useList(id);
  const list = q.data ?? null;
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
    setError('');
    if (what === 'report') {
      if (list) onReport(list.name);
      return;
    }
    if (what === 'edit') return setMode(mode === 'edit' ? 'idle' : 'edit');
    if (what === 'rename' || what === 'delete') return setMode(what);
    try {
      await actions.patch(id, { public: false });
      haptic('commit');
    } catch (e) {
      setError(errorLine(e));
    }
  }

  return (
    <PushedHead
      title={list?.name ?? 'List'}
      titleData={{ 'data-list-name': '' }}
      sub={error || (list ? listSub(list) : q.isPending ? 'Loading the list' : undefined)}
      backLabel="Back to projects"
      onBack={onBack}
      onClose={onClose}
      more={<HeadMore label="More for this list" items={items} onPick={(w) => void pick(w)} dataAttr={{ 'data-list-menu': '' }} />}
    />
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
            <GlassTile name="list-delete" label="Delete the list" onTap={() => void run(() => actions.remove(list.id), onDeleted)} className="type-label flex h-10 items-center rounded-full px-4" style={{ color: 'var(--ink-vermilion-text)' }}>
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
