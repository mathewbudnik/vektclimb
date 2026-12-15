// Data for the settings sheet: the account's email and an optimistic switch for a saved setting.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useRefreshMe } from '../session';

export const ACCOUNT_EMAIL_KEY = ['account-email'] as const;

/** The email of the signed-in account, from Better Auth's own session route. null when unknown: the row hides then. */
export async function fetchAccountEmail(fetcher: typeof fetch = fetch): Promise<string | null> {
  const res = await fetcher('/api/auth/get-session', { credentials: 'same-origin' });
  if (!res.ok) return null;
  const body = (await res.json().catch(() => null)) as { user?: { email?: unknown } } | null;
  const email = body?.user?.email;
  return typeof email === 'string' && email.includes('@') ? email : null;
}

export function useAccountEmail(enabled: boolean): string | null {
  return useQuery({ queryKey: ACCOUNT_EMAIL_KEY, queryFn: () => fetchAccountEmail(), enabled, retry: false, staleTime: 60_000 }).data ?? null;
}

/** A switch that saves at once: flips first, rolls back and says so when the save fails, then refreshes /api/me. */
export function useSavedSwitch(value: boolean, save: (on: boolean) => Promise<void>) {
  const refresh = useRefreshMe();
  const [on, setOn] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function toggle() {
    const next = !on;
    setOn(next);
    setBusy(true);
    setError('');
    try {
      await save(next);
      await refresh();
    } catch {
      setOn(!next);
      setError('Couldn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return { on, busy, error, toggle: () => void toggle() };
}
