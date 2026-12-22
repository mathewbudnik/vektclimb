// The setter app's calls to /api/setter and the queries the screens share.
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import {
  AssignmentSchema,
  SetterCalendarSchema,
  SetterClimbSchema,
  SetterDaySchema,
  SetterDueSchema,
  SetterFloorSchema,
  SetterGymSchema,
  SetterMeSchema,
  SetterReportClimbsSchema,
  SetterReportSettersSchema,
  SetterReportSpreadSchema,
  SetterTasksSchema,
  SetterWallSchema,
  type Assignment,
  type SetterFloor,
  type BulkTag,
  type BulkTagResult,
  type GradeTargets,
  type ClimbEdit,
  type MoveWalls,
  type SetterCalendar,
  type SetterClimb,
  type SetterDay,
  type SetterDue,
  type SetterGym,
  type SetterMe,
  type SetterReportClimbs,
  type SetterReportSetters,
  type SetterReportSpread,
  type SetterTasks,
  type TaskKind,
  type SetterWall,
} from '@vekt/shared';

/** An error the API answered with (`{error}`), e.g. `stale` when someone else saved first; `holders` names who has a slot a save would lower, `holder` who took a slot or stretch first (or whose climb it is), `count` how many climbs use a colour, `wall` the wall that already has a pending set. */
export class SetterError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly holders: string[] = [],
    readonly holder?: string,
    readonly count?: number,
    readonly wall?: string,
    /** A 400's field ("tags": a climb would pass 30 tags). */
    readonly field?: string,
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
  const json = (await res.json().catch(() => null)) as { error?: string; holders?: string[]; holder?: string; count?: number; wall?: string; field?: string } | null;
  if (!res.ok) throw new SetterError(res.status, json?.error ?? `http_${res.status}`, json?.holders, json?.holder, json?.count, json?.wall, json?.field);
  return json as T;
}

export const KEYS = {
  me: ['setter', 'me'] as const,
  gym: (slug: string) => ['setter', 'gym', slug] as const,
  day: (slug: string, date: string) => ['setter', 'day', slug, date] as const,
  jobs: (slug: string) => ['setter', 'jobs', slug] as const,
  resets: (slug: string) => ['setter', 'resets', slug] as const,
  due: (slug: string) => ['setter', 'due', slug] as const,
  floor: (slug: string) => ['setter', 'floor', slug] as const,
  wall: (id: string, set?: string) => ['setter', 'wall', id, set ?? 'current'] as const,
  climb: (id: string) => ['setter', 'climb', id] as const,
  moveWalls: (id: string) => ['setter', 'climb', id, 'walls'] as const,
  dates: (slug: string) => ['setter', 'dates', slug] as const,
  targets: (slug: string) => ['setter', 'targets', slug] as const,
  assignment: (slug: string, date: string) => ['setter', 'assignment', slug, date] as const,
  tasks: (slug: string, open: boolean) => ['setter', 'tasks', slug, open ? 'open' : 'all'] as const,
  calendar: (slug: string, from: string, to: string) => ['setter', 'calendar', slug, from, to] as const,
  report: (slug: string, name: string, range = '') => ['setter', 'report', slug, name, range] as const,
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

export { wallLabel } from './apiAdmin';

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

/** What the day poll last saw change: the data (by reference: a 204 and an equal answer keep the cached object) and when. */
export type DayPollSeen = { data: unknown; at: number };

/**
 * How long until the next poll of the day: 4 s, or 8 s once a full minute has gone by with no change in it. Any change,
 * someone else's or the setter's own (written into the cache), puts it back to 4 s at once.
 */
export function dayPollMs(seen: DayPollSeen, data: unknown, updatedAt: number, now: number): { seen: DayPollSeen; ms: number } {
  const next = data !== seen.data ? { data, at: updatedAt } : seen;
  return { seen: next, ms: next.data !== undefined && now - next.at >= 60_000 ? 8000 : 4000 };
}

/** The day, re-read every 4 seconds (8 after a quiet minute, dayPollMs) while the tab is visible; `poll: false` reads it once (the plan, which must not change under the setter). */
export function useSetterDay(slug: string, date: string, { poll = true }: { poll?: boolean } = {}) {
  const qc = useQueryClient();
  const seen = useRef<DayPollSeen>({ data: undefined, at: 0 });
  return useQuery({
    queryKey: KEYS.day(slug, date),
    queryFn: () => readDay(qc, slug, date),
    enabled: date !== '',
    retry: false,
    refetchInterval: poll
      ? (query) => {
          const next = dayPollMs(seen.current, query.state.data, query.state.dataUpdatedAt, Date.now());
          seen.current = next.seen;
          return next.ms;
        }
      : false,
    refetchIntervalInBackground: false,
  });
}

/** One read of a wall. The cached wall's `rev` rides along, and a 204 (nothing changed) answers with the cache as it stands when the reply lands. */
export async function readWall(qc: QueryClient, id: string, set?: string): Promise<SetterWall> {
  const key = KEYS.wall(id, set);
  const prev = qc.getQueryData<SetterWall>(key);
  const query = [set ? `set=${set}` : '', prev ? `rev=${encodeURIComponent(prev.rev)}` : ''].filter(Boolean).join('&');
  const res = await call('GET', `/walls/${id}${query ? `?${query}` : ''}`);
  if (res === null) {
    const now = qc.getQueryData<SetterWall>(key);
    if (now) return now;
  }
  return SetterWallSchema.parse(res);
}

/** The wall; with `poll` it is re-read every 10 seconds while the tab is visible (the wall screen, which switches it off while a sheet is open or a selection is under way). */
export function useSetterWall(id: string, set?: string, { poll = false }: { poll?: boolean } = {}) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: KEYS.wall(id, set),
    queryFn: () => readWall(qc, id, set),
    enabled: id !== '',
    retry: false,
    refetchInterval: poll ? 10_000 : false,
    refetchIntervalInBackground: false,
  });
}

export const useSetterClimb = (id: string) =>
  useQuery({ queryKey: KEYS.climb(id), queryFn: async (): Promise<SetterClimb> => SetterClimbSchema.parse(await call('GET', `/climbs/${id}`)), retry: false });

/** The walls a climb can move to: the gym's other walls with a set from the same day (the worker decides). */
export const useMoveWalls = (id: string, enabled = true) =>
  useQuery({ queryKey: KEYS.moveWalls(id), queryFn: () => call<MoveWalls>('GET', `/climbs/${id}/walls`), enabled, retry: false });

export const useSetDates = (slug: string) =>
  useQuery({ queryKey: KEYS.dates(slug), queryFn: () => call<string[]>('GET', `/gyms/${slug}/set-dates`), retry: false });

export const useAssignment = (slug: string, date: string) =>
  useQuery({
    queryKey: KEYS.assignment(slug, date),
    queryFn: async (): Promise<Assignment> => AssignmentSchema.parse(await call('GET', `/gyms/${slug}/assignment?date=${date}`)),
    enabled: date !== '',
    retry: false,
  });

export type TargetsView = { gym: GradeTargets | null; staleWeeks: number; walls: { id: string; name: string; targets: GradeTargets | null; rotationWeeks: number | null; stretchSize: number }[] };

export const useTargets = (slug: string) =>
  useQuery({ queryKey: KEYS.targets(slug), queryFn: () => call<TargetsView>('GET', `/gyms/${slug}/targets`), retry: false });

/** The crew's tasks, already in the server's order; `open` leaves out the done ones. */
export const useTasks = (slug: string, open = false) =>
  useQuery({
    queryKey: KEYS.tasks(slug, open),
    queryFn: async (): Promise<SetterTasks> => SetterTasksSchema.parse(await call('GET', `/gyms/${slug}/tasks${open ? '?open=1' : ''}`)),
    retry: false,
  });

/** What's on each day from `from` to `to` (at most 62 days): sets, who is off, tasks due, conflicts. */
export const useCalendar = (slug: string, from: string, to: string) =>
  useQuery({
    queryKey: KEYS.calendar(slug, from, to),
    queryFn: async (): Promise<SetterCalendar> => SetterCalendarSchema.parse(await call('GET', `/gyms/${slug}/calendar?from=${from}&to=${to}`)),
    retry: false,
  });

/** What each setter set from `from` to `to` (YYYY-MM-DD, at most 366 days). */
export const useSettersReport = (slug: string, from: string, to: string, enabled = true) =>
  useQuery({
    queryKey: KEYS.report(slug, 'setters', `${from}:${to}`),
    queryFn: async (): Promise<SetterReportSetters> => SetterReportSettersSchema.parse(await call('GET', `/gyms/${slug}/reports/setters?from=${from}&to=${to}`)),
    enabled,
    retry: false,
  });

/** The gym's live climbs by grade, colour and style, and by wall. */
export const useSpreadReport = (slug: string) =>
  useQuery({ queryKey: KEYS.report(slug, 'spread'), queryFn: async (): Promise<SetterReportSpread> => SetterReportSpreadSchema.parse(await call('GET', `/gyms/${slug}/reports/spread`)), retry: false });

/** Each live climb's sends, tries and the climbers' grade against the setter's. */
export const useClimbsReport = (slug: string) =>
  useQuery({ queryKey: KEYS.report(slug, 'climbs'), queryFn: async (): Promise<SetterReportClimbs> => SetterReportClimbsSchema.parse(await call('GET', `/gyms/${slug}/reports/climbs`)), retry: false });

export const TASK_KINDS: { kind: TaskKind; label: string }[] = [
  { kind: 'strip', label: 'Strip' },
  { kind: 'wash', label: 'Wash holds' },
  { kind: 'inspect', label: 'Inspect' },
  { kind: 'other', label: 'Other' },
];

/** The signed-in setter's staff id in this gym, from their email. */
export const myStaffId = (email: string | undefined, staff: { id: string; email: string }[]): string | undefined =>
  email ? staff.find((s) => s.email.toLowerCase() === email.toLowerCase())?.id : undefined;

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
  wallId: c.wallId,
});

/** "12 Nov 2026" in the viewer's time zone. */
export const day = (ms: number | null) =>
  ms == null ? '' : new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** The gym map: every wall's drawing, its set date and its current climbs' spots. Re-read every 30 seconds while shown. */
export const useSetterFloor = (slug: string) =>
  useQuery({ queryKey: KEYS.floor(slug), queryFn: async (): Promise<SetterFloor> => SetterFloorSchema.parse(await call('GET', `/gyms/${slug}/floor`)), retry: false, refetchInterval: 30_000 });
