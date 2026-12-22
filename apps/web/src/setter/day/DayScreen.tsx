// The gym's today on the setting-day board: its reads, and the shell round it. Today's plan made ahead stays at ?board=1, a link from here.
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useMemo, useState, type ComponentProps } from 'react';
import type { GymSlug } from '@vekt/shared';
import { fetchGym, noRetryIfMissing } from '../../gym/fetchGym';
import { climbsByWall } from '../../map/model';
import { planPins } from '../../map/viewWalls';
import { kindOf, useSetterRopes } from '../apiRopes';
import { usePhone } from '../usePhone';
import { useSetterDay, useSetterFloor, useSetterGym } from '../api';
import { wallLabel } from '../apiAdmin';
import { useResetPlan } from '../board/ResetPlan';
import { Note, SetterShell } from '../SetterShell';
import { DayBoard } from './DayBoard';

export function DayScreen({ slug, date, shell, onDays }: { slug: string; date: string; onDays?: () => void; shell: NonNullable<ComponentProps<typeof SetterShell>['gym']> }) {
  const floor = useSetterFloor(slug);
  const ropes = useSetterRopes(slug);
  const info = useSetterGym(slug);
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug as GymSlug), retry: noRetryIfMissing });
  const plan = useSetterDay(slug, date, { poll: false });
  const { others, look, send } = useResetPlan(slug, date, date);
  const [open, setOpen] = useState(false);
  const desktop = !usePhone();
  const pins = useMemo(() => {
    const by = climbsByWall(gym.data?.climbs ?? []);
    return new Map((gym.data?.walls ?? []).flatMap((w) => { const at = planPins(w); return (by.get(w.id) ?? []).flatMap((c, i) => (at[i] ? [[c.id, at[i]!] as const] : [])); }));
  }, [gym.data]);
  const boulder = useMemo(() => (id: string) => kindOf(ropes.data, id) !== 'rope', [ropes.data]);
  const ready = floor.data && gym.data && info.data && !ropes.isPending;
  const failed = floor.isError || gym.isError || info.isError;
  const plans = useMemo(() => (plan.data?.walls ?? []).filter((w) => w.set?.status === 'pending').map((w) => wallLabel(slug, w.name)), [plan.data, slug]);
  const navigate = useNavigate();
  const onPlan = () => void navigate({ to: '/setter/$gym/day/$date', params: { gym: slug, date }, search: { board: 1 } });
  return (
    <SetterShell gym={shell} title="Today" bare float={{ focus: open }}>
      {ready ? (
        <DayBoard viewOnly={!info.data.runByVekt} slug={slug} floor={floor.data} gym={gym.data} gymAt={gym.dataUpdatedAt} colors={info.data.colors} boulder={boulder} pins={pins} plans={plans} onPlan={onPlan} old={others} lookOld={look} resetOld={send} desktop={desktop} onOpen={setOpen} onDays={onDays} />
      ) : (
        <div className="pt-16"><Note key={String(failed)}>{failed ? 'The map didn’t load. Reload and try again.' : 'Loading…'}</Note></div>
      )}
    </SetterShell>
  );
}
