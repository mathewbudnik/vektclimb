import { useCallback, useEffect, useState } from 'react';
import { fetchSprayPhotoBlob } from './api';

/** Photos kept as object URLs for the session: the wall photo, every thumbnail and the problem page share one fetch each. */
export const PHOTO_CACHE_MAX = 3;

type Entry = { promise: Promise<string>; url: string | null };
// Insertion order is use order: the first entry is the least recently used.
const cache = new Map<string, Entry>();

/** The photo as an object URL, fetched once per session (with the app's credentials). A failed fetch is not kept. */
export function photoUrlFor(photoId: string): Promise<string> {
  const have = cache.get(photoId);
  if (have) {
    cache.delete(photoId);
    cache.set(photoId, have);
    return have.promise;
  }
  const entry: Entry = {
    url: null,
    promise: fetchSprayPhotoBlob(photoId).then(
      (blob) => (entry.url = URL.createObjectURL(blob)),
      (e: unknown) => {
        if (cache.get(photoId) === entry) cache.delete(photoId);
        throw e;
      },
    ),
  };
  cache.set(photoId, entry);
  for (const [id, old] of cache) {
    if (cache.size <= PHOTO_CACHE_MAX) break;
    if (id === photoId || old.url === null) continue;
    cache.delete(id);
    URL.revokeObjectURL(old.url);
  }
  return entry.promise;
}

export function dropPhotoUrl(photoId: string): void {
  const entry = cache.get(photoId);
  if (!entry) return;
  cache.delete(photoId);
  if (entry.url) URL.revokeObjectURL(entry.url);
}

/** Sign-out: no photo URL outlives the player who fetched it. */
export function dropAllPhotoUrls(): void {
  for (const id of [...cache.keys()]) dropPhotoUrl(id);
}

/** A spray photo as an object URL from the session cache. */
export function usePhotoUrl(photoId: string | null): { url: string | null; failed: boolean; retry: () => void } {
  const [state, setState] = useState<{ id: string; url: string } | { id: string; failed: true } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!photoId) return;
    let live = true;
    photoUrlFor(photoId).then(
      (url) => live && setState({ id: photoId, url }),
      () => live && setState({ id: photoId, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [photoId, attempt]);
  const retry = useCallback(() => {
    setState(null);
    setAttempt((n) => n + 1);
  }, []);
  // A result for an earlier photo id is not this photo's.
  const mine = photoId && state?.id === photoId ? state : null;
  return { url: mine && 'url' in mine ? mine.url : null, failed: mine !== null && 'failed' in mine, retry };
}
