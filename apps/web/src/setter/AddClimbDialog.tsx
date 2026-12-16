// + on the zone page: Plastic's "Select colour & grade" dialog. Pick a colour circle (UD, undecided, first) and a grade,
// OK makes the climb in the set shown. Then the new climb's dot shows bright above the wall with the others faded, and the
// setter taps the spot along the wall where it goes, or closes the sheet and places it later from the climb's Location
// row: the climb is already made, so closing after OK keeps it, unplaced.
import { useRef, useState } from 'react';
import { SetterClimbSchema, type SetterClimb } from '@vekt/shared';
import { call, editOf, saveClimb, useRefreshSetter, useSetterGym, useSetterWall } from './api';
import { useWallKind } from './apiRopes';
import { ColourGradePicker } from './climb/ColourGradePicker';
import { Btn } from './fields';
import { gradeLabel } from './grades';
import { Sheet } from './Sheet';
import { PLASTIC_ANGLE } from './GymFloorMap';
import { WallView3D, zoneAccent } from './WallView3D';

type Props = { slug: string; wallId: string; setId: string | null; onDone: (climbId: string) => void; onClose: () => void };
type Pt = [number, number];

/** POST /climbs: a new climb in the set, with its colour and grade (either may be left undecided). */
export const addClimb = async (setId: string, colorId: string | null, grade: number | null): Promise<SetterClimb> =>
  SetterClimbSchema.parse(await call('POST', '/climbs', { setId, colorId, grade }));

export function AddClimbDialog({ slug, wallId, setId, onDone, onClose }: Props) {
  const gym = useSetterGym(slug);
  const wall = useSetterWall(wallId);
  const kind = useWallKind(slug, wallId);
  const refresh = useRefreshSetter();
  const [colorId, setColorId] = useState<string | null>(null);
  const [grade, setGrade] = useState<number | null>(null);
  const [made, setMade] = useState<SetterClimb | null>(null);
  const [pin, setPin] = useState<Pt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A second tap on OK before the first answer would make a second climb.
  const adding = useRef(false);

  const ok = async () => {
    if (!setId || adding.current) return;
    adding.current = true;
    setBusy(true);
    setError(null);
    try {
      setMade(await addClimb(setId, colorId, grade));
      void refresh();
    } catch {
      setError('That climb didn’t add. Try again.');
      adding.current = false;
    }
    setBusy(false);
  };

  const place = async () => {
    if (!made || !pin) return;
    setBusy(true);
    setError(null);
    try {
      await saveClimb(made.id, { ...editOf(made), pin });
      await refresh().catch(() => undefined);
      onDone(made.id);
    } catch {
      setError('That spot didn’t save. Try again, or close this and place it later from Location.');
      setBusy(false);
    }
  };

  const colors = gym.data?.colors ?? [];

  if (!made) {
    return (
      <Sheet
        label="Select colour & grade"
        onClose={onClose}
        footer={
          <Btn kind="fill" className="w-full" disabled={!setId || busy || !gym.data} onClick={() => void ok()}>
            OK
          </Btn>
        }
      >
        <h2 className="type-title">Select colour & grade</h2>
        {gym.data ? (
          <ColourGradePicker colors={colors} kind={kind} colorId={colorId} grade={grade} onColor={setColorId} onGrade={setGrade} />
        ) : (
          <p className="text-[15px] text-fg-muted">{gym.isError ? 'The gym’s colours couldn’t be loaded.' : 'Loading…'}</p>
        )}
        {!setId && <p className="text-[15px] text-fg-muted">This wall has no set to add a climb to yet.</p>}
        {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
      </Sheet>
    );
  }

  const set = [wall.data?.current, wall.data?.pending].find((s) => s?.id === made.setId);
  const dotOf = (c: Pick<SetterClimb, 'id' | 'colorId' | 'grade'>, at: Pt | null) => {
    const k = colors.find((x) => x.id === c.colorId);
    return { id: c.id, pin: at, hex: k?.hex ?? '#888888', hex2: k?.hex2 ?? null, label: gradeLabel(c.grade, kind) };
  };
  const others = (set?.climbs ?? []).filter((x) => x.id !== made.id && !x.stripped).map((x) => dotOf(x, x.pin));
  // Closing without a spot keeps the climb, unplaced (it was made at OK).
  const leave = () => onDone(made.id);

  return (
    <Sheet
      label="Place the climb"
      onClose={leave}
      footer={
        <Btn kind="fill" className="w-full" disabled={busy || !pin} onClick={() => void place()}>
          Done
        </Btn>
      }
    >
      <h2 className="type-title">Tap where it goes</h2>
      <p className="text-[15px] text-fg-muted">The new climb’s dot is the bright one. Tap the spot along the wall where it starts. Close to place it later from Location.</p>
      {wall.data ? (
        <div className="-mx-5">
          <WallView3D
            compact
            polyline={wall.data.polyline}
            zone={wall.data.zone}
            pads={wall.data.pads}
            parts={wall.data.parts}
            angle={PLASTIC_ANGLE}
            accent={zoneAccent(slug, wall.data.name)}
            focusClimbId={made.id}
            climbs={[...others, dotOf(made, pin)]}
            onPick={setPin}
          />
        </div>
      ) : (
        <p className="text-[15px] text-fg-muted">Loading the wall…</p>
      )}
      {error && <p className="text-[15px] text-ink-vermilion-text" role="alert">{error}</p>}
    </Sheet>
  );
}
