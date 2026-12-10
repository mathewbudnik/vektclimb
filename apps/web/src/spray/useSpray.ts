import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SPRAY_KEY, createSprayWall, fetchSprayWall, fetchSprayWalls, patchSprayWall, publishSprayPhoto, retireSprayWall, sprayListKey, sprayWallKey, uploadSprayPhoto, type WallBody } from './api';
import { prepareSprayPhoto } from './photo';

export const useSprayList = (slug: string) => useQuery({ queryKey: sprayListKey(slug), queryFn: () => fetchSprayWalls(slug), retry: false, staleTime: 30_000 });

/** `enabled` is false while signed out. The wall is refetched on mount so a published photo shows. */
export const useSprayWall = (id: string, enabled = true) => useQuery({ queryKey: sprayWallKey(id), queryFn: () => fetchSprayWall(id), enabled, retry: false, staleTime: 0 });

/** Every write refreshes the spray lists and walls it touched. Each throws the ApiError (or PhotoError) for copy.ts to word. */
export function useSprayActions() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: SPRAY_KEY });
  const create = useMutation({ mutationFn: ({ slug, body }: { slug: string; body: WallBody }) => createSprayWall(slug, body), onSuccess: done });
  const save = useMutation({ mutationFn: ({ id, body }: { id: string; body: Partial<WallBody> }) => patchSprayWall(id, body), onSuccess: done });
  const publish = useMutation({ mutationFn: ({ id, photoId }: { id: string; photoId: string }) => publishSprayPhoto(id, photoId), onSuccess: done });
  const retire = useMutation({
    mutationFn: (id: string) => retireSprayWall(id),
    onSuccess: (_v, id) => {
      qc.removeQueries({ queryKey: sprayWallKey(id) });
      return done();
    },
  });
  return {
    create: (slug: string, body: WallBody) => create.mutateAsync({ slug, body }),
    save: (id: string, body: Partial<WallBody>) => save.mutateAsync({ id, body }),
    publish: (id: string, photoId: string) => publish.mutateAsync({ id, photoId }),
    retire: (id: string) => retire.mutateAsync(id),
    /** Shrink, then send. `stage` hears "uploading" once the shrinking is done. */
    upload: async (id: string, file: File, stage: (s: 'uploading') => void) => {
      const { blob } = await prepareSprayPhoto(file);
      stage('uploading');
      await uploadSprayPhoto(id, blob);
      await done();
    },
  };
}
