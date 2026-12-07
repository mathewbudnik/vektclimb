// The setter app's calls to /api/setter and the queries the screens share.
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  AssignmentSchema,
  SetterClimbSchema,
  SetterDaySchema,
  SetterDueSchema,
  SetterGymSchema,
  SetterMeSchema,
  SetterWallSchema,
  pieceName,
  type Assignment,
  type BulkTag,
  type BulkTagResult,
  type GradeTargets,
  type GymSlug,
  type ClimbEdit,
  type SetterClimb,
  type SetterDay,
  type SetterDue,
  type SetterGym,
  type SetterMe,
  type SetterWall,
} from '@vekt/shared';

/** An error the API answered with (`{error}`), e.g. `stale` when someone else saved first; `holders` names who has a slot a save would lower, `holder` who took a slot or stretch first. */
export class SetterError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly holders: string[] = [],
    readonly holder?: string,
  ) {
    super(code);
  }
}

export async function call<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/setter${path}`, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as { error?: string; holders?: string[]; holder?: string } | null;
  if (!res.ok) throw new SetterError(res.status, json?.error ?? `http_${res.status}`, json?.holders, json?.holder);
  return json as T;
}

export const KEYS = {
  me: ['setter', 'me'] as const,
  gym: (slug: string) => ['setter', 'gym', slug] as const,
  day: (slug: string, date: string) => ['setter', 'day', slug, date] as const,
  due: (slug: string) => ['setter', 'due', slug] as const,
  wall: (id: string, set?: string) => ['setter', 'wall', id, set ?? 'current'] as const,
  climb: (id: string) => ['setter', 'climb', id] as const,
  dates: (slug: string) => ['setter', 'dates', slug] as const,
  targets: (slug: string) => ['setter', 'targets', slug] as const,
  assignment: (slug: string, date: string) => ['setter', 'assignment', slug, date] as const,
};

/** null when signed out. */
export function useSetterMe() {
  return useQuery({
    queryKey: KEYS.me,
    queryFn: async (): Promise<SetterMe | null> => {
      try {
        return SetterMeSchema.parse(await call('GET', '/me'));
      } catch (e) {
        if (e instanceof SetterError && e.status === 401) return null;
        throw e;
      }
    },
    retry: false,
  });
}

export const useSetterGym = (slug: string) =>
  useQuery({ queryKey: KEYS.gym(slug), queryFn: async (): Promise<SetterGym> => SetterGymSchema.parse(await call('GET', `/gyms/${slug}`)), retry: false });

export const useSetterDue = (slug: string) =>
  useQuery({ queryKey: KEYS.due(slug), queryFn: async (): Promise<SetterDue> => SetterDueSchema.parse(await call('GET', `/gyms/${slug}/due`)), retry: false });

/** The day, re-read every 4 seconds while the tab is visible. The server answers 204 when `rev` hasn't moved, and the cached day stays. */
/** A wall's name as climbers say it ("Zone 21" -> "Geo 21"); stored names stay Plastic's. */
export const wallLabel = (slug: string, name: string): string => pieceName(slug as GymSlug, name);

/** One poll of the day. A 204 means `rev` hasn't moved, so the answer is the cache as it stands when the reply lands: a
 *  mutation result written while this request was out must not be overwritten by the older object read at the start. */
export async function readDay(qc: QueryClient, slug: string, date: string): Promise<SetterDay> {
  const key = KEYS.day(slug, date);
  const prev = qc.getQueryData<SetterDay>(key);
  const res = await call('GET', `/gyms/${slug}/day/${date}${prev ? `?rev=${encodeURIComponent(prev.rev)}` : ''}`);
  if (res === null) {
    const now = qc.getQueryData<SetterDay>(key);
    if (now) return now;
  }
  return SetterDaySchema.parse(res);
}

/** The day, re-read every 4 seconds while the tab is visible. */
export function useSetterDay(slug: string, date: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: KEYS.day(slug, date),
    queryFn: () => readDay(qc, slug, date),
    enabled: date !== '',
    retry: false,
    refetchInterval: 4000,
    refetchIntervalInBackground: false,
  });
}

export const useSetterWall = (id: string, set?: string) =>
  useQuery({
    queryKey: KEYS.wall(id, set),
    queryFn: async (): Promise<SetterWall> => SetterWallSchema.parse(await call('GET', `/walls/${id}${set ? `?set=${set}` : ''}`)),
    enabled: id !== '',
    retry: false,
  });

export const useSetterClimb = (id: string) =>
  useQuery({ queryKey: KEYS.climb(id), queryFn: async (): Promise<SetterClimb> => SetterClimbSchema.parse(await call('GET', `/climbs/${id}`)), retry: false });

export const useSetDates = (slug: string) =>
  useQuery({ queryKey: KEYS.dates(slug), queryFn: () => call<string[]>('GET', `/gyms/${slug}/set-dates`), retry: false });

export const useAssignment = (slug: string, date: string) =>
  useQuery({
    queryKey: KEYS.assignment(slug, date),
    queryFn: async (): Promise<Assignment> => AssignmentSchema.parse(await call('GET', `/gyms/${slug}/assignment?date=${date}`)),
    enabled: date !== '',
    retry: false,
  });

export type TargetsView = { gym: GradeTargets | null; walls: { id: string; name: string; targets: GradeTargets | null; rotationWeeks: number | null; stretchSize: number }[] };

export const useTargets = (slug: string, enabled = true) =>
  useQuery({ queryKey: KEYS.targets(slug), queryFn: () => call<TargetsView>('GET', `/gyms/${slug}/targets`), enabled, retry: false });

export const saveClimb = async (id: string, edit: ClimbEdit) => SetterClimbSchema.parse(await call('PUT', `/climbs/${id}`, edit));

/** Adds and removes style tags on many climbs in one request; climbs that aren't the caller's come back in `skipped`. */
export const tagClimbs = (body: BulkTag) => call<BulkTagResult>('POST', '/climbs/tag', body);

/** Refreshes every setter query: after a write, the gym, wall and climb views all reload. */
export function useRefreshSetter() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['setter'] });
}

export const editOf = (c: SetterClimb): ClimbEdit => ({
  version: c.version,
  colorId: c.colorId,
  grade: c.grade,
  status: c.status,
  setterIds: c.setterIds,
  tags: c.tags,
  risk: c.risk,
  intensity: c.intensity,
  complexity: c.complexity,
  notes: c.notes,
  name: c.name,
  gem: c.gem,
  benchmark: c.benchmark,
  points: c.points,
  pin: c.pin,
  dateSet: c.dateSet,
});

/** "12 Nov 2026" in the viewer's time zone. */
export const day = (ms: number | null) =>
  ms == null ? '' : new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
