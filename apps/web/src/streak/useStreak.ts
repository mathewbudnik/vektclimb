// The climber's streak (GET /api/me/streak), one month of their calendar (GET /api/me/calendar), and pausing and resuming.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Calendar, StreakAnswer } from '@vekt/shared';
import { post } from '../session';

export const STREAK_KEY = ['streak'] as const;
export const CALENDAR_KEY = ['calendar'] as const;
/** `month` is YYYY-MM. */
export const calendarKey = (month: string) => [...CALENDAR_KEY, month] as const;

async function read(url: string): Promise<unknown> {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}
const asStreak = async (json: unknown): Promise<StreakAnswer> => (await import('@vekt/shared')).StreakAnswerSchema.parse(json);

export const useStreak = () => useQuery({ networkMode: 'always', refetchOnReconnect: true, queryKey: STREAK_KEY, queryFn: async () => asStreak(await read('/api/me/streak')), retry: false, staleTime: 30_000 });

export function useCalendar(month: string, enabled: boolean) {
  const queryFn = async (): Promise<Calendar> => {
    const json = await read(`/api/me/calendar?month=${month}`);
    return (await import('@vekt/shared')).CalendarSchema.parse(json);
  };
  return useQuery({ networkMode: 'always', refetchOnReconnect: true, queryKey: calendarKey(month), queryFn, enabled, retry: false, staleTime: 30_000 });
}

/** Both writes answer with the new streak, so the page shows it at once. */
function useStreakWrite<T>(write: (arg: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always', // offline it fails and says so, and never goes out later by itself
    mutationFn: async (arg: T) => asStreak(await write(arg)),
    // A read already on its way would put the old answer back.
    onMutate: () => qc.cancelQueries({ queryKey: STREAK_KEY }),
    onSuccess: (answer) => qc.setQueryData(STREAK_KEY, answer),
    // Refused: paused or resumed on another device, say. Show what is true.
    onError: () => void qc.invalidateQueries({ queryKey: STREAK_KEY }),
  });
}
export const usePause = () => useStreakWrite((weeks: number) => post('/api/me/streak/pause', { weeks }));
export const useResume = () => useStreakWrite((_: void) => post('/api/me/streak/resume', {}));
