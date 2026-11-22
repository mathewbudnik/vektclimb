// The sync loop around the offline queue: flush on app load, on `online`, and after each LOG;
// retry with exponential backoff (capped at 60 s) on network errors and rate limits.
import type { GeoFix, LogAccepted, LogRequest, LogResponse, LogSend } from '@vekt/shared';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ME_KEY } from '../session';
import { backoffMs, logQueue, type LogQueue } from './queue';

const schemas = () => import('@vekt/shared');

/** POST /api/log. Throws on network errors and non-2xx answers, so the sends stay queued. */
export async function postLog(req: LogRequest): Promise<LogResponse> {
  const res = await fetch('/api/log', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
  });
  if (!res.ok) throw new Error(`/api/log → ${res.status}`);
  const [body, api] = await Promise.all([res.json(), schemas()]);
  return api.LogResponseSchema.parse(body);
}

/**
 * The phone's position for the location check, asked for only at LOG. Denied, no GPS, or no
 * fix within 4 s → null, and the server saves the sends unverified.
 */
export function getFix(): Promise<GeoFix | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    // Backstop for browsers that never call back (the 4 s timeout doesn't run during a permission prompt).
    const backstop = setTimeout(() => resolve(null), 15_000);
    const done = (fix: GeoFix | null) => {
      clearTimeout(backstop);
      resolve(fix);
    };
    navigator.geolocation.getCurrentPosition(
      (p) => done({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => done(null),
      { timeout: 4000, maximumAge: 30_000 },
    );
  });
}

/** This LOG's answer from the server, or `queued` when it couldn't reach it (yet). */
export type LogOutcome =
  | { status: 'synced'; accepted: LogAccepted[]; rejected: LogResponse['rejected'] }
  | { status: 'queued' };

type Ctx = { waiting: number; log: (sends: LogSend[]) => Promise<LogOutcome> };

const LogQueueContext = createContext<Ctx | null>(null);

export function LogQueueProvider({ children, queue = logQueue }: { children: ReactNode; queue?: LogQueue }) {
  const qc = useQueryClient();
  const [waiting, setWaiting] = useState(0);
  const attempt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const refresh = useCallback(async () => setWaiting((await queue.pending()).length), [queue]);

  /** One flush, then: more to send → go again now; only rate-limited or failed → back off. */
  const sync = useCallback(async (): Promise<LogResponse | null> => {
    clearTimeout(timer.current);
    const retry = () => {
      timer.current = setTimeout(() => void sync(), backoffMs(attempt.current));
      attempt.current++;
    };
    try {
      const res = await queue.flush(postLog);
      if (res) qc.invalidateQueries({ queryKey: ME_KEY }); // the tier may have moved
      const left = (await queue.pending()).length;
      setWaiting(left);
      const progressed = res && res.rejected.length + res.accepted.length > res.rejected.filter((r) => r.reason === 'rate_limited').length;
      if (left > 0) {
        if (progressed) void sync();
        else retry();
      } else attempt.current = 0;
      return res;
    } catch {
      await refresh().catch(() => undefined);
      retry();
      return null;
    }
  }, [queue, qc, refresh]);

  useEffect(() => {
    void sync();
    const online = () => {
      attempt.current = 0;
      void sync();
    };
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('online', online);
      clearTimeout(timer.current);
    };
  }, [sync]);

  const log = useCallback(
    async (sends: LogSend[]): Promise<LogOutcome> => {
      for (const s of sends) await queue.enqueue(s);
      await refresh();
      attempt.current = 0;
      const res = await sync();
      if (!res) return { status: 'queued' };
      const ids = new Set(sends.map((s) => s.clientId));
      const accepted = res.accepted.filter((a) => ids.has(a.clientId));
      const rejected = res.rejected.filter((r) => ids.has(r.clientId));
      // Not all of this LOG answered yet (rate limited, or behind an older backlog): still queued.
      if (accepted.length + rejected.length < ids.size || rejected.some((r) => r.reason === 'rate_limited')) {
        return { status: 'queued' };
      }
      return { status: 'synced', accepted, rejected };
    },
    [queue, refresh, sync],
  );

  const value = useMemo(() => ({ waiting, log }), [waiting, log]);
  return <LogQueueContext.Provider value={value}>{children}</LogQueueContext.Provider>;
}

export function useLogQueue(): Ctx {
  const ctx = useContext(LogQueueContext);
  if (!ctx) throw new Error('useLogQueue outside LogQueueProvider');
  return ctx;
}

/**
 * "N SENDS WAITING TO SYNC" while the queue isn't empty: a strip on top of the tab bar on
 * phones, at the foot of the rail on desktop. It floats (absolute), so showing it never
 * resizes the screen above, and it fits in the frame's bottom padding.
 */
export function QueueBanner() {
  const { waiting } = useLogQueue();
  if (waiting === 0) return null;
  return (
    <p
      role="status"
      data-queue-banner
      className={[
        'vekt-mono absolute inset-x-0 bottom-full z-20 flex h-6 items-center gap-2 border-t border-hair bg-bg px-4',
        'text-[11px] tracking-[0.08em] whitespace-nowrap lg:inset-x-4 lg:bottom-6 lg:h-9 lg:border lg:px-3 lg:tracking-[0.04em]',
      ].join(' ')}
    >
      <span aria-hidden="true" className="size-1.5 shrink-0 bg-vermilion" />
      {waiting} {waiting === 1 ? 'SEND' : 'SENDS'} WAITING TO SYNC
    </p>
  );
}
