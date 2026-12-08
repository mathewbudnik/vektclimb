// Change your own climb's colour and grade together: the gym's colours, then the wall's grades, the current pair picked.
import { useState } from 'react';
import { ROPE_GRADES, type SetterClimb, type SetterColor, type SetterDay, type SetterRopes } from '@vekt/shared';
import { SetterError, useRefreshSetter, useSetterDay, useSetterGym } from '../api';
import { changePair } from '../apiSwaps';
import { kindOf, useSetterRopes } from '../apiRopes';
import { chipTall } from '../fields';
import { GRADES, gradeLabel } from '../grades';
import { Sheet } from '../Sheet';
import { primary } from '../SetterShell';
import { GradeDot, Swatch } from '../Swatch';
import { startColour, swapError } from './swaps';

type Props = { slug: string; date: string; climb: SetterClimb; onClose: () => void; onDone: () => void };

const chipWithSwatch = `${chipTall} inline-flex items-center gap-2`;

export function ChangePairSheet(props: Props) {
  const { data: day } = useSetterDay(props.slug, props.date);
  const gym = useSetterGym(props.slug);
  const ropes = useSetterRopes(props.slug);
  // Wait for the gym's colours (the sheet offers only the colours the gym still has) and the wall kinds (a rope wall's grades are not V grades).
  // A failed read falls back: the day's colours, boulder grades.
  if (!day || gym.isPending || ropes.isPending) return null;
  return <ChangePairForm {...props} day={day} colors={gym.data?.colors ?? day.colors} ropes={ropes.data} />;
}

function ChangePairForm({ climb, day, colors, ropes, onClose, onDone }: Props & { day: SetterDay; colors: SetterColor[]; ropes: SetterRopes | undefined }) {
  const refresh = useRefreshSetter();
  // The day's own copy carries the version the save is sent with; it moves on with every poll.
  const mine = day.walls.flatMap((w) => w.set?.climbs ?? []).find((c) => c.id === climb.id) ?? climb;
  const [colorId, setColorId] = useState<string | null>(() => startColour(colors, mine.colorId));
  const [grade, setGrade] = useState<number | null>(mine.grade);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kind = kindOf(ropes, mine.wallId);
  const grades = kind === 'rope' ? ROPE_GRADES.map((_, g) => g) : GRADES;
  const unchanged = colorId === mine.colorId && grade === mine.grade;

  const save = async () => {
    if (!colorId) return;
    setBusy(true);
    setError(null);
    try {
      await changePair(mine.id, { version: mine.version, colorId, grade });
      await refresh();
      onDone();
    } catch (e) {
      setError(swapError(e, 'change'));
      if (e instanceof SetterError && (e.status === 409 || e.status === 404)) await refresh();
    } finally {
      setBusy(false);
    }
  };

  const footer = (
    <div className="flex items-center justify-between gap-3">
      <GradeDot color={colors.find((c) => c.id === colorId)} grade={grade} kind={kind} size="md" />
      <button type="button" className={primary} disabled={busy || !colorId || unchanged} onClick={() => void save()}>
        Save
      </button>
    </div>
  );

  return (
    <Sheet label="Change" onClose={onClose} footer={footer}>
      <h2 className="flex items-center gap-2 text-[17px] font-semibold">
        <GradeDot color={day.colors.find((c) => c.id === mine.colorId) ?? colors.find((c) => c.id === mine.colorId)} grade={mine.grade} kind={kind} size="md" />
        Change
      </h2>
      {error && <p className="text-[15px] font-semibold text-ink-vermilion-text" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Colour">
        {colors.map((c) => (
          <button key={c.id} type="button" className={chipWithSwatch} aria-pressed={c.id === colorId} onClick={() => setColorId(c.id)}>
            <Swatch color={c} small />
            {c.name.toLowerCase()}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Grade">
        {grades.map((g) => (
          <button key={g} type="button" className={chipTall} aria-pressed={g === grade} onClick={() => setGrade(g)}>
            {gradeLabel(g, kind)}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
