// Send to Plastic (owner only): whether to show the way in, what each wall would send, and one wall's send.
import { useQuery } from '@tanstack/react-query';
import { PlasticDayPreviewSchema, PlasticSendResultSchema, type PlasticDayPreview, type PlasticSendBody, type PlasticSendResult } from '@vekt/shared';

export const PLASTIC_KEY = (slug: string, date: string) => ['setter', 'plastic', slug, date] as const;

/** A refusal with the server's code and, for Plastic's own trouble, its words. */
export class PlasticSendError extends Error {
  constructor(readonly code: string, readonly detail: string | null) {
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
  if (!res.ok) throw new PlasticSendError(json?.error ?? `http_${res.status}`, json?.message ?? null);
  return json;
}

/** Only an owner gets an answer; anyone else gets a 404 and sees nothing. */
export const usePlasticAccess = (slug: string) =>
  useQuery({
    queryKey: ['setter', 'plastic-access', slug],
    queryFn: async () => (await plasticCall('GET', `/gyms/${slug}/plastic`)) as { enabled: boolean; runByVekt: boolean },
    retry: false,
    staleTime: Infinity,
  });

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

/** What a refusal means, in words for the owner. */
export function refusalText(e: unknown): string {
  const code = e instanceof PlasticSendError ? e.code : '';
  const detail = e instanceof PlasticSendError ? e.detail : null;
  switch (code) {
    case 'stale':
      return 'The board changed since this page loaded. Check the list again, then send.';
    case 'plastic_changed':
      return 'This wall changed in Plastic since this page loaded. Check the list again, then send.';
    case 'already_sent':
      return 'This wall was sent to Plastic already.';
    case 'already_in_plastic':
      return 'Plastic already has a set from VEKT for this day on this wall. Nothing was sent.';
    case 'busy':
      return 'A send for this wall is already running.';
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
      return 'That didn’t go through. Try again.';
  }
}
