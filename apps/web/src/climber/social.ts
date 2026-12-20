// Who sent a climb, and who follows whom: the reads behind the pages in SocialPages.tsx.
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../session';

async function read(path: string): Promise<unknown> {
  const res = await fetch(path, { credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, 'failed');
  return res.json();
}

export type FollowSide = 'followers' | 'following';

export function useSenders(climbId: string) {
  return useQuery({
    queryKey: ['senders', climbId],
    queryFn: async () => {
      const [body, api] = await Promise.all([read(`/api/climbs/${encodeURIComponent(climbId)}/senders`), import('@vekt/shared')]);
      return api.ClimbSendersSchema.parse(body);
    },
    retry: false,
  });
}

/** Under the climber's own key, so a follow or unfollow refreshes the list with the page's count. */
export function useFollowList(userId: string, side: FollowSide) {
  return useQuery({
    queryKey: ['climber', userId, side],
    queryFn: async () => {
      const [body, api] = await Promise.all([read(`/api/climbers/${encodeURIComponent(userId)}/${side}`), import('@vekt/shared')]);
      return api.FollowListSchema.parse(body);
    },
    retry: false,
  });
}
