// Track B's calls: the setter inbox and setter push. Kept apart from api.ts, which tracks don't edit.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { SetterNoticesSchema, SetterPushSettingsSchema, UnreadSchema, type NoticeKind, type SetterNotices, type SetterPushSettings } from '@vekt/shared';
import { call } from './api';

export const LIVE_KEYS = {
  unread: (slug: string) => ['setter', 'live', 'unread', slug] as const,
  notices: (slug: string) => ['setter', 'live', 'notices', slug] as const,
  push: ['setter', 'live', 'push'] as const,
};

/** Reads that are the bell's own: their answers don't mean anything new happened. */
const isOwn = (key: readonly unknown[]) => key[0] === 'setter' && key[1] === 'live';

/**
 * The unread count. It rides on the reads the app already makes: it is read again when the window gets focus, and
 * when any other setter read (the board's 4-second poll, the tasks list, the wall) comes back with something new.
 * A read that comes back unchanged keeps its old data object, so it costs nothing. Screens that read nothing on their
 * own (Tasks, Calendar) would never see a new notice, so the count is also re-read every 30 s while the tab is visible.
 */
export function useUnread(slug: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: LIVE_KEYS.unread(slug),
    queryFn: async () => UnreadSchema.parse(await call('GET', `/gyms/${slug}/notices/unread`)).unread,
    enabled: slug !== '',
    retry: false,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
  useEffect(() => {
    if (!slug) return;
    const seen = new WeakMap<object, unknown>();
    let last = 0;
    return qc.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return;
      const { queryKey, state } = event.query;
      if (queryKey[0] !== 'setter' || isOwn(queryKey)) return;
      if (seen.get(event.query) === state.data) return; // a 204 or an unchanged answer
      seen.set(event.query, state.data);
      if (Date.now() - last < 2000) return;
      last = Date.now();
      void qc.invalidateQueries({ queryKey: LIVE_KEYS.unread(slug) });
    });
  }, [qc, slug]);
  return query;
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
export const dropSubscription = async (body: { endpoint?: string; token?: string }) => SetterPushSettingsSchema.parse(await call('POST', '/push/unsubscribe', body));
