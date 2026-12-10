import { useCallback, useEffect, useState } from 'react';
import { fetchSprayPhotoBlob } from './api';

/** A spray photo as an object URL, so the fetch carries the app's credentials. Revoked on change and unmount. */
export function usePhotoUrl(photoId: string | null): { url: string | null; failed: boolean; retry: () => void } {
  const [state, setState] = useState<{ id: string; url: string } | { id: string; failed: true } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!photoId) return;
    let live = true;
    let made: string | null = null;
    fetchSprayPhotoBlob(photoId).then(
      (blob) => {
        if (!live) return;
        made = URL.createObjectURL(blob);
        setState({ id: photoId, url: made });
      },
      () => live && setState({ id: photoId, failed: true }),
    );
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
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
