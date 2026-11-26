// The signed-in player's notifications (GET /api/me/inbox) and the "seen" marker.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Inbox } from '@vekt/shared';

export const INBOX_KEY = ['inbox'] as const;

async function fetchInbox(): Promise<Inbox> {
  const res = await fetch('/api/me/inbox', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/me/inbox → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.InboxSchema.parse(await res.json());
}

export function useInbox(enabled: boolean) {
  return useQuery({ queryKey: INBOX_KEY, queryFn: fetchInbox, enabled, retry: false, staleTime: 30_000 });
}

/** Marks everything read, then zeroes the unread count in the cache (the list stays). */
export function useMarkSeen() {
  const qc = useQueryClient();
  return async () => {
    const res = await fetch('/api/me/inbox/seen', { method: 'POST', credentials: 'same-origin' });
    if (!res.ok) return;
    qc.setQueryData<Inbox>(INBOX_KEY, (old) => (old ? { ...old, unread: 0 } : old));
  };
}
