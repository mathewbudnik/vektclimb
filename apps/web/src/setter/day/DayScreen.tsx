// The gym's today on the setting-day board: its reads, and the shell round it. The plan boards of before stay at ?board=1.
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ComponentProps } from 'react';
import type { GymSlug } from '@vekt/shared';
import { fetchGym, noRetryIfMissing } from '../../gym/fetchGym';
import { climbsByWall } from '../../map/model';
import { planPins } from '../../map/viewWalls';
import { kindOf, useSetterRopes } from '../apiRopes';
import { usePhone } from '../usePhone';
import { useSetterDay, useSetterFloor, useSetterGym } from '../api';
import { useResetPlan } from '../board/ResetPlan';
import { Note, SetterShell } from '../SetterShell';
import { DayBoard } from './DayBoard';

export function DayScreen({ slug, date, shell, onDays }: { slug: string; date: string; onDays?: () => void; shell: NonNullable<ComponentProps<typeof SetterShell>['gym']> }) {
  const floor = useSetterFloor(slug);
  const ropes = useSetterRopes(slug);
  const info = useSetterGym(slug);
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug as GymSlug), retry: noRetryIfMissing });
  const plan = useSetterDay(slug, date, { poll: false });
  const { others } = useResetPlan(slug, date, date);
  const [open, setOpen] = useState(false);
  const desktop = !usePhone();
  const pins = useMemo(() => {
    const by = climbsByWall(gym.data?.climbs ?? []);
    return new Map((gym.data?.walls ?? []).flatMap((w) => { const at = planPins(w); return (by.get(w.id) ?? []).flatMap((c, i) => (at[i] ? [[c.id, at[i]!] as const] : [])); }));
  }, [gym.data]);
  const boulder = useMemo(() => (id: string) => kindOf(ropes.data, id) !== 'rope', [ropes.data]);
  const ready = floor.data && gym.data && info.data && !ropes.isPending;
  const failed = floor.isError || gym.isError || info.isError;
  const plans = plan.data?.walls.some((w) => w.set?.status === 'pending') ? 'See today’s plan' : others.length ? `${others.length} old ${others.length === 1 ? 'plan' : 'plans'} to reset` : null;
  return (
    <SetterShell gym={shell} title="Today" bare float={{ focus: open }}>
      {ready ? (
        <DayBoard slug={slug} date={date} floor={floor.data} gym={gym.data} gymAt={gym.dataUpdatedAt} colors={info.data.colors} boulder={boulder} pins={pins} plans={plans} desktop={desktop} onOpen={setOpen} onDays={onDays} />
      ) : (
        <div className="pt-16"><Note key={String(failed)}>{failed ? 'The map didn’t load. Reload and try again.' : 'Loading…'}</Note></div>
      )}
    </SetterShell>
  );
}
