import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SPRAY_GC_MS } from './browseApi';
import { SPRAY_KEY, createSprayWall, fetchSprayWall, fetchSprayWalls, patchSprayWall, publishSprayPhoto, retireSprayWall, sprayListKey, sprayWallKey, uploadSprayPhoto, type WallBody } from './api';
import { prepareSprayPhoto } from './photo';

export const useSprayList = (slug: string) => useQuery({ queryKey: sprayListKey(slug), queryFn: () => fetchSprayWalls(slug), retry: false, staleTime: 30_000, gcTime: SPRAY_GC_MS });

/** `enabled` is false while signed out. The wall is refetched on mount so a published photo shows; `live` false stops refetching on focus and reconnect (the hold editor). */
export const useSprayWall = (id: string, enabled = true, live = true) =>
  useQuery({ queryKey: sprayWallKey(id), queryFn: () => fetchSprayWall(id), enabled, retry: false, staleTime: 0, gcTime: SPRAY_GC_MS, refetchOnWindowFocus: live, refetchOnReconnect: live });

/** Every write refreshes the spray lists and walls it touched. Each throws the ApiError (or PhotoError) for copy.ts to word. */
export function useSprayActions() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: SPRAY_KEY });
  const create = useMutation({ mutationFn: ({ slug, body }: { slug: string; body: WallBody }) => createSprayWall(slug, body), onSuccess: done });
  const save = useMutation({ mutationFn: ({ id, body }: { id: string; body: Partial<WallBody> }) => patchSprayWall(id, body), onSuccess: done });
  const publish = useMutation({ mutationFn: ({ id, photoId }: { id: string; photoId: string }) => publishSprayPhoto(id, photoId), onSuccess: done });
  const retire = useMutation({ mutationFn: (id: string) => retireSprayWall(id) });
  return {
    create: (slug: string, body: WallBody) => create.mutateAsync({ slug, body }),
    save: (id: string, body: Partial<WallBody>) => save.mutateAsync({ id, body }),
    publish: (id: string, photoId: string) => publish.mutateAsync({ id, photoId }),
    retire: (id: string) => retire.mutateAsync(id),
    /** After the screen has left a retired wall: refresh the lists. The wall's own query is left alone, so nothing flashes "isn't available". */
    retired: () => qc.invalidateQueries({ queryKey: ['spray', 'walls'] }),
    /** Shrink, then send. `stage` hears "uploading" once the shrinking is done. */
    upload: async (id: string, file: File, stage: (s: 'uploading') => void, signal?: AbortSignal) => {
      const { blob } = await prepareSprayPhoto(file);
      stage('uploading');
      await uploadSprayPhoto(id, blob, signal);
      await done();
    },
  };
}
