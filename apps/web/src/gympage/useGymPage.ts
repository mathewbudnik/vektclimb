import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GymPage } from '@vekt/shared';
import { followErrorLine } from './copy';
import { deletePost, fetchGymPage, followGym, gymPageKey, postToGym } from './api';

/** `enabled` is false while signed out or for a slug that isn't a gym. */
export function useGymPage(slug: string, enabled = true) {
  return useQuery({ queryKey: gymPageKey(slug), queryFn: () => fetchGymPage(slug), enabled, retry: false, staleTime: 30_000 });
}

/** Post and delete refresh the page. Each throws the ApiError. */
export function usePostActions(slug: string) {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: gymPageKey(slug) });
  return {
    post: async (body: string) => {
      await postToGym(slug, { body });
      await done();
    },
    remove: async (id: string) => {
      await deletePost(slug, id);
      // Gone at once; the refetch below only confirms it, and its failure can't bring the post back.
      qc.setQueryData<GymPage | null>(gymPageKey(slug), (old) => (old ? { ...old, news: old.news.filter((n) => !(n.kind === 'post' && n.id === id)) } : old));
      await done();
    },
  };
}

/** Follow or unfollow. The cached page flips on success and refetches on settle; on failure nothing changes and `error` has the line. */
export function useFollowGym(slug: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (on: boolean) => followGym(slug, on),
    onSuccess: (following) => qc.setQueryData<GymPage | null>(gymPageKey(slug), (old) => (old ? { ...old, following } : old)),
    onSettled: () => qc.invalidateQueries({ queryKey: gymPageKey(slug) }),
  });
  return { follow: (on: boolean) => m.mutate(on), busy: m.isPending, error: m.isError ? followErrorLine(m.error) : '' };
}
