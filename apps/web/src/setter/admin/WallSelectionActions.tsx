// The wall screen's selection bar (track A): "Edit" opens bulk edit for the picked climbs.
import { useState, type ReactNode } from 'react';
import type { SetterRole, SetterSet, SetterWall } from '@vekt/shared';
import { SetterError, useSetterGym } from '../api';
import { editMany } from '../apiAdmin';
import { Btn } from '../fields';
import { BulkEditSheet, type Change } from './BulkEditSheet';
import { useWallKind } from '../apiRopes';

type Props = { slug: string; role: SetterRole; wall: SetterWall; set: SetterSet | null; selectedIds: string[]; clearSelection: () => void; refresh: () => void; /** Its own button in place of "Edit picked" (the phone wall page's bottom bar). */ trigger?: (open: () => void, disabled: boolean) => ReactNode };


export const editError = (e: unknown): string => {
  const code = e instanceof SetterError ? e.code : '';
  if (code === 'stale') return 'Someone saved one of these climbs just now. Nothing was changed. Look again and retry.';
  if (code === 'not_yours') return `${(e as SetterError).holder ?? 'Someone'} holds one of these slots. Only they or an admin can edit it.`;
  if (code === 'planned_in_day') return 'Color and grade come from the plan in a planned set.';
  if (code === 'not_editable') return 'Stripped climbs and climbs in past sets can’t be edited.';
  return 'That didn’t save. Try again.';
};

export function WallSelectionActions({ slug, wall, set, selectedIds, clearSelection, refresh, trigger }: Props) {
  const gym = useSetterGym(slug);
  const kind = useWallKind(slug, wall.id);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!set || set.status === 'past' || !gym.data) return null;
  const picked = set.climbs.filter((c) => selectedIds.includes(c.id) && !c.stripped);

  const apply = async (change: Change) => {
    setBusy(true);
    setError(null);
    try {
      await editMany({ climbs: picked.map((c) => ({ id: c.id, version: c.version })), set: change });
      setOpen(false);
      clearSelection();
      refresh();
    } catch (e) {
      setError(editError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {trigger ? (
        trigger(() => (setError(null), setOpen(true)), picked.length === 0)
      ) : (
        <Btn disabled={picked.length === 0} onClick={() => { setError(null); setOpen(true); }}>
          Edit picked
        </Btn>
      )}
      {open && (
        <BulkEditSheet
          count={picked.length}
          planned={set.status === 'pending'}
          colors={gym.data.colors}
          staff={gym.data.staff}
          busy={busy}
          error={error}
          onApply={(c) => void apply(c)}
          onClose={() => setOpen(false)}
          kind={kind}
        />
      )}
    </>
  );
}
