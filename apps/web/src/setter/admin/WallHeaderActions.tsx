// The wall screen's set header (track A): "Add one climb" for the set shown, and for admins "Delete this plan" or "Delete
// this set" behind a typed confirm.
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { DELETE_WORD, type SetterRole, type SetterSet, type SetterWall } from '@vekt/shared';
import { SetterError, call, useSetterGym } from '../api';
import { deleteSet, wallLabel } from '../apiAdmin';
import { input } from '../fields';
import { nClimbs } from '../grades';
import { primary } from '../SetterShell';
import { Sheet } from '../Sheet';

/** `part`: 'add' is the header's Add one climb; 'delete' is the delete button, kept at the foot of the page away from the everyday buttons. */
type Props = { slug: string; role: SetterRole; wall: SetterWall; set: SetterSet | null; refresh: () => void; part?: 'add' | 'delete' };

const pill = 'inline-flex min-h-11 items-center rounded-full border border-hair-strong px-4 text-[15px] font-semibold disabled:opacity-40';

/** What deleting does to this set, in words, for the confirm. */
export function deleteWords(set: SetterSet, wallName: string): { title: string; body: string } {
  const up = set.climbs.filter((c) => !c.stripped).length;
  if (set.status === 'pending')
    return { title: 'Delete this plan', body: `The planned set “${set.name}” and its ${nClimbs(set.climbs.length)} are removed from ${wallName}. It can’t be deleted while someone holds a slot.` };
  if (set.status === 'current')
    return {
      title: 'Delete this set',
      body: `Use this for a set that went up by mistake. Its ${nClimbs(up)} come off the climber map now and ${wallName} shows as stripped. The climbs stay in VEKT’s records.`,
    };
  return { title: 'Delete this set', body: `The past set “${set.name}” is marked deleted. Nothing changes on the climber map.` };
}

function DeleteSheet({ set, wallName, onDone, onClose }: { set: SetterSet; wallName: string; onDone: () => void; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const words = deleteWords(set, wallName);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteSet(set.id, typed);
      onDone();
    } catch (e) {
      const code = e instanceof SetterError ? e.code : '';
      setError(
        code === 'slot_taken' ? `${(e as SetterError).holders.join(', ')} ${(e as SetterError).holders.length === 1 ? 'holds' : 'hold'} slots in this plan. Release them first.`
        : code === 'changed' ? 'Someone took a slot or published this plan just now. Look again.'
        : 'That didn’t go through. Try again.',
      );
      setBusy(false);
    }
  };
  return (
    <Sheet label={words.title} onClose={onClose}>
      <h2 className="text-[17px] font-semibold">{words.title}?</h2>
      <p className="text-[15px] text-fg-muted">{words.body}</p>
      <label className="flex flex-col gap-1 text-[15px] font-semibold">
        Type “{DELETE_WORD}” to confirm
        <input className={input} value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />
      </label>
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      <button type="button" className={`${primary} !bg-ink-vermilion-text`} disabled={busy || typed.trim().toLowerCase() !== DELETE_WORD} onClick={() => void go()}>
        {words.title}
      </button>
      <button type="button" className="min-h-11 text-[15px] font-semibold text-fg-muted" onClick={onClose}>
        Cancel
      </button>
    </Sheet>
  );
}

export function WallHeaderActions({ slug, role, wall, set, refresh, part }: Props) {
  const gym = useSetterGym(slug);
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!gym.data?.runByVekt || !set) return null;
  const name = wallLabel(slug, wall.name);

  const addOne = async () => {
    setBusy(true);
    setError(null);
    try {
      const made = await call<{ id: string }>('POST', '/climbs', { setId: set.id, colorId: null, grade: null });
      refresh();
      void navigate({ to: '/setter/$gym/climb/$climb', params: { gym: slug, climb: made.id } });
    } catch {
      setError('That climb didn’t add. Try again.');
      setBusy(false);
    }
  };

  return (
    <>
      {part !== 'delete' && set.status !== 'past' && (
        <button type="button" className={pill} disabled={busy} onClick={() => void addOne()}>
          Add one climb
        </button>
      )}
      {part !== 'add' && role === 'admin' && (
        <button type="button" className={`${pill} text-ink-vermilion-text`} onClick={() => setDeleting(true)}>
          {set.status === 'pending' ? 'Delete this plan' : 'Delete this set'}
        </button>
      )}
      {error && <span className="text-[13px] text-ink-vermilion-text" role="alert">{error}</span>}
      {deleting && (
        <DeleteSheet
          set={set}
          wallName={name}
          onClose={() => setDeleting(false)}
          onDone={() => {
            setDeleting(false);
            refresh();
            void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: wall.id }, search: {} });
          }}
        />
      )}
    </>
  );
}
