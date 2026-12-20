// The wall screen's set header (track A), Plastic-shaped since 2026-12-08: the + icon is "Add one climb" for the set
// shown and opens Plastic's colour-and-grade dialog, and for admins the ⋮ pop-up's More ends with "Delete this plan" or "Delete this set" behind a typed confirm.
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { DELETE_WORD, type SetterSet, type SetterWall } from '@vekt/shared';
import { AddClimbDialog } from '../AddClimbDialog';
import { shownSetName } from '../assignment';
import { dayOfMs } from '../calendar';
import { SetterError, useSetterGym } from '../api';
import { deleteSet, wallLabel } from '../apiAdmin';
import { Btn, Field, input } from '../fields';
import { AddButton } from '../frame';
import { nClimbs } from '../grades';
import { Sheet } from '../Sheet';

/** What deleting does to this set, in words, for the confirm. */
export function deleteWords(set: SetterSet, wallName: string): { title: string; body: string } {
  const up = set.climbs.filter((c) => !c.stripped).length;
  if (set.status === 'pending')
    return { title: 'Delete this plan', body: `The planned set “${shownSetName(set.name, dayOfMs(set.setDate))}” and its ${nClimbs(set.climbs.length)} are removed from ${wallName}. It can’t be deleted while someone holds a slot.` };
  if (set.status === 'current')
    return {
      title: 'Delete this set',
      body: `Use this for a set that went up by mistake. Its ${nClimbs(up)} come off the climber map now and ${wallName} shows as stripped. The climbs stay in VEKT’s records.`,
    };
  return { title: 'Delete this set', body: `The past set “${set.name}” is marked deleted. Nothing changes on the climber map.` };
}

export function DeleteSheet({ set, wallName, onDone, onClose }: { set: SetterSet; wallName: string; onDone: () => void; onClose: () => void }) {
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
      <h2 className="type-title">{words.title}?</h2>
      <p className="text-[15px] text-fg-muted">{words.body}</p>
      <Field label={`Type “${DELETE_WORD}” to confirm`}>
        <input className={input} value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />
      </Field>
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      <div className="flex gap-2">
        <Btn kind="danger" className="flex-1" disabled={busy || typed.trim().toLowerCase() !== DELETE_WORD} onClick={() => void go()}>
          {words.title}
        </Btn>
      </div>
    </Sheet>
  );
}

/** The round + beside the wall's name: one climb for the set shown. */
export function WallHeaderActions({ slug, wall, set, refresh }: { slug: string; wall: SetterWall; set: SetterSet | null; refresh: () => void }) {
  const gym = useSetterGym(slug);
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  if (!gym.data?.runByVekt || !set) return null;
  return (
    <>
      {set.status !== 'past' && <AddButton label="Add one climb" onClick={() => setAdding(true)} />}
      {adding && (
        <AddClimbDialog
          slug={slug}
          wallId={wall.id}
          setId={set.id}
          onClose={() => setAdding(false)}
          onDone={(climb) => {
            setAdding(false);
            refresh();
            void navigate({ to: '/setter/$gym/climb/$climb', params: { gym: slug, climb } });
          }}
        />
      )}
    </>
  );
}
