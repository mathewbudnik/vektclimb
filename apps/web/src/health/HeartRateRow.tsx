// Your heart rate from Apple Health on your own session page, in the app only. Read on the phone, never sent anywhere.
import { useQuery } from '@tanstack/react-query';
import type { SessionDetail } from '@vekt/shared';
import { isNative } from '../native/platform';
import type { HeartRate } from './bridge';

type Detail = Pick<SessionDetail, 'id' | 'own' | 'startAt' | 'minutes'> & { climbs: { at: number }[] };

/** null when there's nothing to show: the web, someone else's session, the switch off, or no samples in Health. */
export async function loadHeartRate(d: Detail): Promise<HeartRate | null> {
  if (!isNative() || !d.own) return null;
  const [{ readLedger }, { heartWindow }, { heartRate }] = await Promise.all([import('./ledger'), import('./rules'), import('./bridge')]);
  const ledger = await readLedger();
  if (!ledger.on) return null;
  const w = heartWindow(d, ledger);
  if (!w) return null;
  const hr = await heartRate(w);
  return hr.avg != null ? hr : null;
}

export const heartLabel = (hr: HeartRate): string => (hr.max != null ? `${hr.avg} avg · ${hr.max} max` : `${hr.avg} avg`);

export function HeartRateView({ hr }: { hr: HeartRate | null }) {
  if (!hr || hr.avg == null) return null;
  return (
    <dl data-heart-rate className="flex items-baseline justify-between gap-4 px-4 pb-3.5">
      <dt className="text-[13px] leading-snug text-fg-muted">Heart rate (Apple Health)</dt>
      <dd className="text-[15px] font-semibold tabular-nums">{heartLabel(hr)} bpm</dd>
    </dl>
  );
}

export function HeartRateRow({ detail }: { detail: Detail }) {
  const q = useQuery({
    queryKey: ['health-heart-rate', detail.id],
    queryFn: () => loadHeartRate(detail).catch(() => null),
    enabled: isNative() && detail.own,
    staleTime: 60_000,
    retry: false,
  });
  return <HeartRateView hr={q.data ?? null} />;
}
