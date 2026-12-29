// The wall's race on the climb page, above Log send (territory-core plan, step 3): "2 sends take the Arch from Lena",
// "You hold the Arch · Lena needs 1 send", "Open · one send takes the Arch". Game on and signed in only; one read
// of the gym's state, no live socket on this page.
import { GymStateSchema, isGymSlug, withThe, type GymSlug } from '@vekt/shared';
import { useQuery } from '@tanstack/react-query';
import { fetchGym, noRetryIfMissing } from '../gym/fetchGym';
import { useGameOn } from '../gym/useGameOn';
import { hideNames } from '../log/wallStake';
import { useMyReports } from '../safety/useNameFor';
import { useMe } from '../session';
import { wallLine } from './sendResult';

/** The gym's territory as /state has it; the climb page refreshes it after a send. */
export const gymStateKey = (slug: string) => ['gym-state', slug] as const;

async function fetchState(slug: string) {
  const res = await fetch(`/api/gyms/${slug}/state`);
  if (!res.ok) throw new Error(`state ${res.status}`);
  return GymStateSchema.parse(await res.json());
}

export function ClimbRaceLine({ wallId, wallName, gymSlug }: { wallId: string; wallName: string; gymSlug: string }) {
  const gameOn = useGameOn();
  const me = useMe().data;
  const reported = useMyReports(me?.profileComplete === true);
  const on = gameOn && Boolean(me) && isGymSlug(gymSlug);
  const gym = useQuery({ queryKey: ['gym', gymSlug], queryFn: () => fetchGym(gymSlug as GymSlug), retry: noRetryIfMissing, staleTime: 60_000, enabled: on });
  const state = useQuery({ queryKey: gymStateKey(gymSlug), queryFn: () => fetchState(gymSlug), staleTime: 30_000, enabled: on });
  const wall = gym.data?.walls.find((w) => w.id === wallId);
  // A fresh set isn't raced until it is broken in, and a stripped wall has nothing to race.
  if (!on || !me || !state.data || !gym.data || wall?.setStatus !== 'turf') return null;
  const layer = state.data.layers.find((l) => l.unit === wallId);
  const hidden = new Set([...reported.player].filter((id) => id !== me.id));
  const line = wallLine(layer && hideNames(layer, hidden), withThe(wallName), me.id, gym.data.gym.config.atTierPoints, false, gym.data.gym.config.handicap?.step);
  return line ? (
    <p data-climb-race className="text-[14px] text-fg tabular-nums">
      {line}
    </p>
  ) : null;
}
