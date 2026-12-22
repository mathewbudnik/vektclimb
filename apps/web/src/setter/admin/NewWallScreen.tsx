// /setter/$gym/walls/new (admins, gyms run in VEKT): name a wall and tap its line on the gym floor, two taps or more.
import { useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { SetterError, useRefreshSetter, useSetterGym } from '../api';
import { createWall, useGymDrawing } from '../apiAdmin';
import { Btn, Field, caption, input } from '../fields';
import { BottomAction } from '../../design/foot';
import { Note, SetterShell } from '../SetterShell';
import { GymDrawing } from './GymDrawing';

type Pt = [number, number];

export function NewWallScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const isAdmin = gym.data?.role === 'admin';
  const drawing = useGymDrawing(slug, isAdmin);
  const refresh = useRefreshSetter();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [line, setLine] = useState<Pt[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = { to: `/setter/${slug}/walls`, label: 'Back to walls' };
  if (gym.isPending) return <SetterShell column="lg:max-w-3xl" title="Add a wall" back={back}><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell column="lg:max-w-3xl" title="Add a wall"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!isAdmin) return <SetterShell column="lg:max-w-3xl" gym={shell} title="Add a wall" back={back}><Note>Only admins can add walls.</Note></SetterShell>;
  if (!g.runByVekt) return <SetterShell column="lg:max-w-3xl" gym={shell} title="Add a wall" back={back}><Note>This gym is still run in Plastic. Walls can be added once VEKT runs it.</Note></SetterShell>;
  if (!drawing.data) return <SetterShell column="lg:max-w-3xl" gym={shell} title="Add a wall" back={back}><Note>{drawing.isError ? 'The gym floor didn’t load. Try again.' : 'Loading…'}</Note></SetterShell>;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const { id } = await createWall(slug, name.trim(), line);
      await refresh();
      void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: id } });
    } catch (e) {
      const code = e instanceof SetterError ? e.code : '';
      setError(
        code === 'name_taken' ? 'Another wall already has that name.'
        : code === 'line_too_short' ? 'The line is too short to be a wall. Tap points further apart.'
        : 'That didn’t save. Try again.',
      );
      setBusy(false);
    }
  };
  const hint = line.length === 0 ? 'Tap where the wall starts.' : line.length === 1 ? 'Tap where it ends, or where it turns.' : `${line.length} points. Tap again to add a turn.`;

  return (
    <SetterShell column="lg:max-w-3xl" gym={shell} title="Add a wall" back={back}>
      <div className="flex flex-col gap-4 px-4 py-4 lg:max-w-3xl lg:px-8">
        <Field label="Name">
          <input className={input} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Training wall" />
        </Field>
        <div className="flex flex-col gap-2">
          <p className={caption}>Its line on the floor</p>
          <p className="text-[15px] text-fg-muted" aria-live="polite">{hint} Climbs spread along the line in the order you tap.</p>
          <GymDrawing drawing={drawing.data} line={line} onTap={(p) => setLine((l) => (l.length >= 20 ? l : [...l, p]))} />
          <div className="flex gap-2">
            <Btn disabled={line.length === 0} onClick={() => setLine((l) => l.slice(0, -1))}>
              Undo last point
            </Btn>
            <Btn disabled={line.length === 0} onClick={() => setLine([])}>
              Clear
            </Btn>
          </div>
        </div>
        {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
        <BottomAction>
          <Btn kind="fill" className="w-full" disabled={busy || !name.trim() || line.length < 2} onClick={() => void save()}>
            Add wall
          </Btn>
        </BottomAction>
        <p className="text-[13px] text-fg-muted">The wall shows in the setter app straight away. Climbers see its climbs once its first set is published.</p>
      </div>
    </SetterShell>
  );
}
