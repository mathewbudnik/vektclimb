// Feed queries: the paged feed per view, who you follow, and which of your sessions are private.
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { FeedView } from '@vekt/shared';
import { fetchFeed, fetchFollowing, fetchSessionPrivacy } from './api';

export const feedKey = (view: FeedView) => ['feed', view] as const;
export const FOLLOWING_KEY = ['feed', 'following-list'] as const;
export const SESSION_PRIVACY_KEY = ['feed', 'session-privacy'] as const;

export function useFeed(view: FeedView) {
  return useInfiniteQuery({
    queryKey: feedKey(view),
    queryFn: ({ pageParam }) => fetchFeed(view, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextBefore,
    staleTime: 15_000,
  });
}

export const useFollowing = () => useQuery({ queryKey: FOLLOWING_KEY, queryFn: fetchFollowing, staleTime: 30_000 });
export const useSessionPrivacy = () => useQuery({ queryKey: SESSION_PRIVACY_KEY, queryFn: fetchSessionPrivacy, staleTime: 30_000 });
