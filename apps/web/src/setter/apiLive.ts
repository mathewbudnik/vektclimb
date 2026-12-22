// Track B's calls: the setter inbox and setter push. Kept apart from api.ts, which tracks don't edit.
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { SetterNoticesSchema, SetterPushSettingsSchema, UnreadSchema, type NoticeKind, type SetterNotices, type SetterPushSettings } from '@vekt/shared';
import { call } from './api';

export const LIVE_KEYS = {
  unread: (slug: string) => ['setter', 'live', 'unread', slug] as const,
  notices: (slug: string) => ['setter', 'live', 'notices', slug] as const,
  push: ['setter', 'live', 'push'] as const,
};

/**
 * The bell's count: the newest unread count any read of this gym brought back. It rides on the reads the app already
 * makes: the day (polled every 4 s on the board; a new notice moves its rev), due (read on every screen, again on focus),
 * the inbox list, and a mark-read (kept under LIVE_KEYS.unread). No read of its own.
 */
export function latestUnread(qc: QueryClient, slug: string): number {
  let at = -1;
  let n = 0;
  for (const q of qc.getQueryCache().findAll({ predicate: (q) => q.queryKey[0] === 'setter' && q.queryKey.includes(slug) })) {
    const d = q.state.data as unknown;
    const count = typeof d === 'number' ? d : (d as { unread?: unknown } | undefined)?.unread;
    if (typeof count === 'number' && q.state.dataUpdatedAt > at) {
      at = q.state.dataUpdatedAt;
      n = count;
    }
  }
  return n;
}

export function useUnread(slug: string): number {
  const qc = useQueryClient();
  return useSyncExternalStore(
    (cb) => qc.getQueryCache().subscribe(cb),
    () => latestUnread(qc, slug),
  );
}

export const useNotices = (slug: string, enabled: boolean) =>
  useQuery({
    queryKey: LIVE_KEYS.notices(slug),
    queryFn: async (): Promise<SetterNotices> => SetterNoticesSchema.parse(await call('GET', `/gyms/${slug}/notices`)),
    enabled,
    retry: false,
  });

/** Marks the given notices read (all of them without ids); answers with the count left. */
export const markRead = async (slug: string, ids?: string[]) => UnreadSchema.parse(await call('POST', `/gyms/${slug}/notices/read`, ids ? { ids } : {})).unread;

export const usePushSettings = (enabled = true) =>
  useQuery({ queryKey: LIVE_KEYS.push, queryFn: async (): Promise<SetterPushSettings> => SetterPushSettingsSchema.parse(await call('GET', '/push/settings')), enabled, retry: false });

export const savePushOff = async (off: NoticeKind[]) => SetterPushSettingsSchema.parse(await call('PUT', '/push/settings', { off }));
export const saveSubscription = async (endpoint: string, keys: { p256dh: string; auth: string }) => SetterPushSettingsSchema.parse(await call('POST', '/push/subscribe', { endpoint, keys }));
export const saveNativeToken = async (token: string) => SetterPushSettingsSchema.parse(await call('POST', '/push/native', { token }));
export const dropSubscription = async (body: { endpoint?: string; token?: string; allNative?: true }) => SetterPushSettingsSchema.parse(await call('POST', '/push/unsubscribe', body));
