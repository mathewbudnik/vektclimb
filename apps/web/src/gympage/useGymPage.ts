import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { GymPage } from '@vekt/shared';
import { deletePost, fetchGymPage, gymPageKey, postToGym } from './api';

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
