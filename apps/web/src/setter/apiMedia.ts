// Setter photos and video: whether media is on, a climb's and a set's media, upload and delete. Without the worker's
// SETTER_MEDIA binding the status says off and every media component renders nothing.
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { SetterMediaItemSchema, SetterMediaListSchema, SetterMediaStatusSchema, type SetterMediaItem } from '@vekt/shared';
import { SetterError, call } from './api';

export const MEDIA_KEYS = {
  status: ['setter', 'media', 'status'] as const,
  climb: (id: string) => ['setter', 'media', 'climb', id] as const,
  set: (id: string) => ['setter', 'media', 'set', id] as const,
};

/** True once the worker says media is on; false while asking, when off, or when the ask fails. */
export function useMediaEnabled(): boolean {
  const q = useQuery({
    queryKey: MEDIA_KEYS.status,
    // no-store: a cached answer from before the binding went away would show controls whose routes answer 503
    queryFn: async () => {
      const res = await fetch('/api/setter/media/status', { credentials: 'same-origin', cache: 'no-store' });
      return res.ok && SetterMediaStatusSchema.parse(await res.json()).enabled;
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
  return q.data === true;
}

/** A list read; a `media_off` answer (the binding went away since the status was read) switches every media control off. */
export async function readList(qc: QueryClient, path: string): Promise<SetterMediaItem[]> {
  try {
    return SetterMediaListSchema.parse(await call('GET', path)).items;
  } catch (e) {
    if (e instanceof SetterError && e.code === 'media_off') {
      qc.setQueryData(MEDIA_KEYS.status, false);
      return [];
    }
    throw e;
  }
}

export const useClimbMedia = (climbId: string, enabled: boolean) => {
  const qc = useQueryClient();
  return useQuery({
    queryKey: MEDIA_KEYS.climb(climbId),
    queryFn: () => readList(qc, `/climbs/${climbId}/media`),
    enabled: enabled && climbId !== '',
    retry: false,
  });
};

/** Everything on a set: its own photos and its climbs' media. Every row thumbnail on a wall shares this one read. */
export const useSetMedia = (setId: string | null | undefined, enabled: boolean) => {
  const qc = useQueryClient();
  return useQuery({
    queryKey: MEDIA_KEYS.set(setId ?? ''),
    queryFn: () => readList(qc, `/sets/${setId}/media`),
    enabled: enabled && !!setId,
    staleTime: 30_000,
    retry: false,
  });
};

export type UploadTarget = { climbId: string; setId: string; kind: 'photo' | 'video' } | { setId: string; kind: 'set' };
export type UploadMeta = { width?: number; height?: number; durationS?: number };

/** PUT the file as the raw body. Resolves to the stored item; a refusal throws a SetterError with the worker's code. */
export async function uploadMedia(target: UploadTarget, file: Blob, meta: UploadMeta): Promise<SetterMediaItem> {
  const q = new URLSearchParams();
  if (target.kind !== 'set') q.set('kind', target.kind);
  for (const [k, v] of Object.entries(meta)) if (v != null) q.set(k, String(Math.round(v * 10) / 10));
  const path = target.kind === 'set' ? `/sets/${target.setId}/media` : `/climbs/${target.climbId}/media`;
  const res = await fetch(`/api/setter${path}?${q}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': file.type || 'application/octet-stream' },
    body: file,
  });
  const json = (await res.json().catch(() => null)) as { error?: string; holder?: string } | null;
  if (!res.ok) throw new SetterError(res.status, json?.error ?? `http_${res.status}`, [], json?.holder);
  return SetterMediaItemSchema.parse(json);
}

export const deleteMedia = (id: string) => call('DELETE', `/media/${id}`);

/** Re-read the lists an item shows in. */
export function refreshMedia(qc: QueryClient, ids: { climbId?: string | null; setId?: string | null }) {
  if (ids.climbId) void qc.invalidateQueries({ queryKey: MEDIA_KEYS.climb(ids.climbId) });
  if (ids.setId) void qc.invalidateQueries({ queryKey: MEDIA_KEYS.set(ids.setId) });
}

export const useRefreshMedia = () => {
  const qc = useQueryClient();
  return (ids: { climbId?: string | null; setId?: string | null }) => refreshMedia(qc, ids);
};

/** The plain line for a refused upload or delete. */
export function mediaErrorLine(e: unknown): string {
  const code = e instanceof SetterError ? e.code : '';
  switch (code) {
    case 'too_large':
      return 'That file is too big. Photos can be up to 12 MB, videos up to 100 MB.';
    case 'too_long':
      return 'That video is over 60 seconds. Trim it and try again.';
    case 'unsupported_type':
      return 'That file type can’t be added. Use a JPEG, PNG, WebP or HEIC photo, or an MP4, MOV or WebM video.';
    case 'unreadable':
      return 'This phone couldn’t read that video’s length. Try an .mp4 or .mov.';
    case 'too_many':
      return 'This already has as many photos as it can hold. Delete one first.';
    case 'not_yours':
      return e instanceof SetterError && e.holder ? `${e.holder} has this climb. Only they or an admin can change its photos.` : 'Only the setter who has this climb or an admin can change its photos.';
    case 'read_only':
      return 'This climb is stripped, so its photos can’t change.';
    case 'media_off':
      return 'Photos and video are switched off here.';
    default:
      return 'The upload didn’t go through. Check the connection and try again.';
  }
}
