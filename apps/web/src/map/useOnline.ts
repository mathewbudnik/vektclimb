// Whether the connection is down, as opposed to the server answering with an error: the map's Offline pill (D24).
import { useEffect, useState } from 'react';

/** The browser says it is offline, or the failing request never reached the server (fetch threw a TypeError). */
export const networkDown = (onLine: boolean, error: unknown): boolean => !onLine || error instanceof TypeError;

/** navigator.onLine, kept current by the window's online and offline events. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}
