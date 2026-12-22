// Send to Plastic (owner only): whether to show the way in, what each wall would send, and one wall's send.
import { useQuery } from '@tanstack/react-query';
import { PlasticDayPreviewSchema, PlasticSendResultSchema, type PlasticDayPreview, type PlasticSendBody, type PlasticSendResult } from '@vekt/shared';
import { useSetterMe } from '../api';

export const PLASTIC_KEY = (slug: string, date: string) => ['setter', 'plastic', slug, date] as const;

/** A refusal with the server's code and, for Plastic's own trouble, its words. */
export class PlasticSendError extends Error {
  constructor(readonly code: string, readonly detail: string | null, readonly status?: number) {
    super(code);
  }
}

async function plasticCall(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> {
  const res = await fetch(`/api/setter${path}`, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
  if (!res.ok) throw new PlasticSendError(json?.error ?? `http_${res.status}`, json?.message ?? null, res.status);
  return json;
}

export type PlasticAccess = { enabled: boolean; runByVekt: boolean };

/**
 * Only an owner gets an answer; anyone else gets a 404, kept as `null` so it is asked once, not on every mount and focus.
 * Asked only for an admin (`enabled`), and kept per signed-in user, so on a shared phone the next person never sees the
 * owner's answer.
 */
export const plasticAccessQuery = (slug: string, user: string | undefined, enabled: boolean) => ({
  queryKey: ['setter', 'plastic-access', slug, user ?? ''] as const,
  queryFn: async (): Promise<PlasticAccess | null> => {
    try {
      return (await plasticCall('GET', `/gyms/${slug}/plastic`)) as PlasticAccess;
    } catch (e) {
      if (e instanceof PlasticSendError && e.status === 404) return null;
      throw e;
    }
  },
  enabled: enabled && !!user,
  retry: false,
  staleTime: Infinity,
});

export const usePlasticAccess = (slug: string, enabled = true) => useQuery(plasticAccessQuery(slug, useSetterMe().data?.email, enabled));

/** Reads Plastic live each time: walls, colours, grades, and each wall's live set. */
export const usePlasticPreview = (slug: string, date: string) =>
  useQuery({
    queryKey: PLASTIC_KEY(slug, date),
    queryFn: async (): Promise<PlasticDayPreview> => PlasticDayPreviewSchema.parse(await plasticCall('GET', `/gyms/${slug}/day/${date}/plastic`)),
    retry: false,
    refetchOnWindowFocus: false,
  });

export const sendPlasticWall = async (slug: string, date: string, wallId: string, body: PlasticSendBody): Promise<PlasticSendResult> =>
  PlasticSendResultSchema.parse(await plasticCall('POST', `/gyms/${slug}/day/${date}/plastic/${wallId}`, body));

/** What a refusal means, in words for the owner. `other`: the words for a failure with no code the server named. */
export function refusalText(e: unknown, other = 'That didn’t go through. Try again.'): string {
  const code = e instanceof PlasticSendError ? e.code : '';
  const detail = e instanceof PlasticSendError ? e.detail : null;
  switch (code) {
    case 'stale':
      return 'This wall changed since this page loaded, in VEKT or in Plastic. Check its list again, then send.';
    case 'already_sent':
      return 'This wall was sent to Plastic already.';
    case 'already_in_plastic':
      return 'Plastic already has a set from VEKT for this day on this wall. Nothing was sent.';
    case 'busy':
    case 'stopped':
    case 'too_many':
    case 'other_mode':
    case 'live_unfinished':
    case 'nothing_taken':
    case 'no_plastic_wall':
      return detail ? `${detail[0]!.toUpperCase()}${detail.slice(1)}.` : 'This wall can’t be sent that way.';
    case 'plastic_off':
      return 'Plastic isn’t connected on the server.';
    case 'not_run_by_vekt':
      return 'Sending is off while Plastic runs this gym.';
    case 'plastic_sign_in':
      return 'Plastic refused the sign-in. Nothing was sent.';
    case 'plastic_failed':
    case 'send_stopped':
      return `Plastic stopped the send${detail ? `: ${detail}` : ''}. Open this page again to see what got there.`;
    default:
      return other;
  }
}

/** What a failed send means. A refusal the server named says why; anything else (no connection, a server error, an answer that
 *  can't be read) may have got partway to Plastic, so it says to look rather than to try again. */
export const sendFailureText = (e: unknown): string => refusalText(e, refusalText(new PlasticSendError('send_stopped', null)));
