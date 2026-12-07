// Beta clips on a climb: the list, the counts for a page of rows, upload and delete.
import { BETA_MAX_POSTER_BYTES, type BetaCounts, type BetaKind, type BetaList } from '@vekt/shared';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { API_BASE, isNative } from '../native/platform';
import { getToken } from '../native/token';
import { ApiError } from '../session';
import { clipContentType } from './media';

export const BETA_KEY = 'beta';
export const BETA_COUNTS_KEY = 'beta-counts';
export const BETA_STATUS_KEY = ['beta-status'] as const;
export const betaListKey = (climbId: string | null) => [BETA_KEY, climbId] as const;

const MAX_COUNT_IDS = 100;

/**
 * A path the app's fetch shim can't reach: a <video>/<img> src or an XHR. The iOS app loads from
 * capacitor://localhost, so those need the API's full address there; the web keeps the relative path.
 */
export const apiUrl = (path: string): string => (isNative() ? API_BASE + path : path);

async function fetchBetaStatus(): Promise<boolean> {
  const res = await fetch('/api/beta/status', { credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, `beta status ${res.status}`);
  const api = await import('@vekt/shared');
  return api.BetaStatusSchema.parse(await res.json()).enabled;
}

/** Whether beta is on here, for everyone. Loading or failed reads as off: no beta UI shows until it says on. */
export function useBetaStatus(): { enabled: boolean } {
  const status = useQuery({ queryKey: BETA_STATUS_KEY, queryFn: fetchBetaStatus, retry: false, staleTime: 5 * 60_000 });
  return { enabled: status.data === true };
}

async function fetchBetaList(climbId: string): Promise<BetaList> {
  const res = await fetch(`/api/beta/climbs/${encodeURIComponent(climbId)}`, { credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, `beta list ${res.status}`);
  const api = await import('@vekt/shared');
  return api.BetaListSchema.parse(await res.json());
}

/** The clips on one climb. Signed out, nothing loads (the server answers 401). */
export function useBetaList(climbId: string | null, signedIn: boolean) {
  return useQuery({
    queryKey: betaListKey(climbId),
    queryFn: () => fetchBetaList(climbId!),
    enabled: signedIn && climbId !== null,
    select: ownFirst,
    retry: false,
    staleTime: 30_000,
  });
}

/** Your clip leads, in the strip and in the player alike; the rest keep the server's order. */
const ownFirst = (list: BetaList): BetaList => ({ ...list, clips: [...list.clips].sort((a, b) => Number(b.own) - Number(a.own)) });

async function fetchBetaCounts(ids: string[]): Promise<BetaCounts> {
  const res = await fetch(`/api/beta/counts?climbs=${ids.map(encodeURIComponent).join(',')}`, { credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, `beta counts ${res.status}`);
  const api = await import('@vekt/shared');
  return api.BetaCountsSchema.parse(await res.json());
}

/** Clip counts for rows on screen (non-zero only). The server takes 100 ids at most. */
export function useBetaCounts(climbIds: string[], signedIn: boolean) {
  const ids = [...new Set(climbIds)].sort().slice(0, MAX_COUNT_IDS);
  return useQuery({
    queryKey: [BETA_COUNTS_KEY, ids.join()],
    queryFn: () => fetchBetaCounts(ids),
    enabled: signedIn && ids.length > 0,
    retry: false,
    staleTime: 30_000,
  });
}

/** After a post, delete, report or block: the climb's list and every count refresh. */
export function invalidateBeta(qc: QueryClient, climbId: string): Promise<unknown> {
  return Promise.all([qc.invalidateQueries({ queryKey: betaListKey(climbId) }), qc.invalidateQueries({ queryKey: [BETA_COUNTS_KEY] })]);
}

type Upload = { climbId: string; file: File; kind: BetaKind; durationMs: number; poster: Blob | null };

/** No progress for this long and the upload is given up (ApiError code `timeout`). */
export const UPLOAD_IDLE_MS = 30_000;

/**
 * PUTs the video with progress (fetch can't report upload progress), then the poster. A poster that fails is skipped.
 * Aborting `signal` stops it (ApiError code `aborted`); so does a stall of UPLOAD_IDLE_MS (code `timeout`).
 */
export async function uploadBeta(
  { climbId, file, kind, durationMs, poster }: Upload,
  onProgress: (sent: number, total: number) => void,
  signal?: AbortSignal,
): Promise<{ id: string }> {
  const type = clipContentType(file);
  if (!type) throw new ApiError(415, 'unsupported_type');
  const path = `/api/beta/climbs/${encodeURIComponent(climbId)}?kind=${kind}&durationMs=${Math.round(durationMs)}`;
  const { id } = await putWithProgress(apiUrl(path), file, type, onProgress, signal);
  if (poster && poster.size <= BETA_MAX_POSTER_BYTES && !signal?.aborted) {
    await fetch(`/api/beta/clips/${encodeURIComponent(id)}/poster`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': 'image/jpeg' },
      body: poster,
    }).catch(() => undefined);
  }
  return { id };
}

function putWithProgress(
  url: string,
  body: Blob,
  type: string,
  onProgress: (sent: number, total: number) => void,
  signal?: AbortSignal,
): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new ApiError(0, 'aborted'));
    const xhr = new XMLHttpRequest();
    let idle: ReturnType<typeof setTimeout> | undefined;
    let stalled = false;
    const done = () => {
      clearTimeout(idle);
      signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => xhr.abort();
    /** Restarted by every progress event: a stall on gym wifi ends in an error, not a sheet that never closes. */
    const arm = () => {
      clearTimeout(idle);
      idle = setTimeout(() => {
        stalled = true;
        xhr.abort();
      }, UPLOAD_IDLE_MS);
    };
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', type);
    if (isNative()) {
      const token = getToken();
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    } else {
      xhr.withCredentials = true;
    }
    xhr.upload.onprogress = (e) => {
      arm();
      onProgress(e.loaded, e.lengthComputable ? e.total : body.size);
    };
    xhr.onerror = () => {
      done();
      reject(new ApiError(0, 'network'));
    };
    xhr.onabort = () => {
      done();
      reject(new ApiError(0, stalled ? 'timeout' : 'aborted'));
    };
    xhr.ontimeout = () => {
      done();
      reject(new ApiError(0, 'timeout'));
    };
    xhr.onload = () => {
      done();
      let json: { id?: string; error?: string } = {};
      try {
        json = JSON.parse(xhr.responseText) as typeof json;
      } catch {
        // an empty or HTML body: the status says enough
      }
      if (xhr.status >= 200 && xhr.status < 300 && json.id) resolve({ id: json.id });
      else reject(new ApiError(xhr.status, json.error ?? 'failed'));
    };
    signal?.addEventListener('abort', onAbort);
    arm();
    xhr.send(body);
  });
}

export async function deleteBeta(id: string): Promise<void> {
  const res = await fetch(`/api/beta/clips/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, 'failed');
}
