// Under the setter shell's top bar: saves kept on this phone and not sent yet, and saves the server refused on replay.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { RemixIcon } from '../../design/remixIcons';
import { glassLink } from '../fields';
import { useOfflineQueue, type QueuedSave } from './offlineQueue';

/** The browser's own idea of whether it is online, kept current. */
function useOnline() {
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export const waitingLine = (n: number, online: boolean) => (online ? `Sending ${n} saved ${n === 1 ? 'change' : 'changes'}…` : `Saved on this phone, not sent yet (${n})`);

export const failedLine = (f: QueuedSave) => `Couldn’t send: ${f.what} on ${f.climb}.${f.status === 409 ? ' Someone changed it.' : ''}`;

export function OfflineBar() {
  const { waiting, failed, dismiss } = useOfflineQueue();
  const online = useOnline();
  if (!waiting.length && !failed.length && online) return null;
  return (
    <div className="flex shrink-0 flex-col bg-white/[0.06] text-[15px]" role="status">
      {!online && !waiting.length && <p className="px-4 py-2 lg:px-6">No connection. Done and status changes are kept on this phone until it’s back.</p>}
      {waiting.length > 0 && <p className="px-4 py-2 font-semibold lg:px-6">{waitingLine(waiting.length, online)}</p>}
      {failed.map((f) => (
        <div key={f.id} className="flex items-center gap-2 border-t border-white/[0.08] px-4 py-1 lg:px-6" role="alert">
          <p className="min-w-0 flex-1">{failedLine(f)}</p>
          <Link to="/setter/$gym/climb/$climb" params={{ gym: f.slug, climb: f.climbId }} className={`${glassLink} shrink-0`} onClick={() => void dismiss(f.id)}>
            Open
          </Link>
          <button type="button" aria-label="Dismiss" className="grid min-h-11 min-w-11 shrink-0 place-items-center text-fg-muted" onClick={() => void dismiss(f.id)}>
            <RemixIcon name="close" className="size-5" />
          </button>
        </div>
      ))}
    </div>
  );
}
