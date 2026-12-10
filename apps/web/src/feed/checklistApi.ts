// (Named checklistApi: macOS ignores case, so checklist.ts and Checklist.tsx would collide on import.)
// The first-run setup list's worker calls and the two actions the card runs (Hide, Invite).
// Its key sits under ['feed'], so FollowButton's invalidation of ['feed'] refetches it with no edit there.
import { useQuery, type QueryClient } from '@tanstack/react-query';
import type { BodySize, Checklist } from '@vekt/shared';
import { ApiError, post } from '../session';
import type { ShareResult } from './share';

export const CHECKLIST_KEY = ['feed', 'checklist'] as const;

const schemas = () => import('@vekt/shared');

/** 404 means an older server without the list: no card. Any other failure throws. */
export async function fetchChecklist(): Promise<Checklist | null> {
  const res = await fetch('/api/me/checklist', { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, 'failed');
  const [body, api] = await Promise.all([res.json(), schemas()]);
  return api.ChecklistSchema.parse(body);
}

export const hideChecklist = () => post('/api/me/checklist/hide', {});
export const markInvited = () => post('/api/me/checklist/invited', {});

export async function putBodySize(b: BodySize): Promise<BodySize> {
  const res = await fetch('/api/me/body', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(b),
  });
  const json: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = json as { error?: string; field?: string };
    throw new ApiError(res.status, e.error ?? 'failed', e.field);
  }
  return (await schemas()).BodySizeSchema.parse(json);
}

/** The invite link: the site's address in the apps (as lists/copy.ts listShareUrl), the page's origin in a browser. */
export const inviteUrl = (meId: string, showName: boolean, env: { native: boolean; origin: string; apiBase: string }): string =>
  `${env.native ? env.apiBase : env.origin}${showName ? `/climber/${encodeURIComponent(meId)}` : '/'}`;

export const useChecklist = (enabled: boolean) =>
  useQuery({ queryKey: CHECKLIST_KEY, queryFn: fetchChecklist, enabled, staleTime: 0, retry: false });

export const HIDE_ERROR = "Couldn't hide it. Try again.";
export const SAVE_ERROR = "Couldn't save. Try again.";
export const INVITE_TITLE = 'Climb with me on VEKT';

/** Hide at once, then tell the server; on a failure the list comes back. Returns the error line, or '' on success. */
export async function hideAction(qc: QueryClient, hide: () => Promise<unknown> = hideChecklist): Promise<string> {
  await qc.cancelQueries({ queryKey: CHECKLIST_KEY });
  const before = qc.getQueryData<Checklist | null>(CHECKLIST_KEY);
  if (before) qc.setQueryData(CHECKLIST_KEY, { ...before, show: false });
  try {
    await hide();
    return '';
  } catch {
    qc.setQueryData(CHECKLIST_KEY, before);
    return HIDE_ERROR;
  }
}

/** Share the link; only a share or a copy counts as sent. Returns the error line, or '' on success. */
export async function inviteAction(
  qc: QueryClient,
  share: (title: string, url: string) => Promise<ShareResult>,
  url: string,
  mark: () => Promise<unknown> = markInvited,
): Promise<string> {
  const result = await share(INVITE_TITLE, url);
  if (result !== 'shared' && result !== 'copied') return '';
  try {
    await mark();
  } catch {
    return SAVE_ERROR;
  }
  await qc.invalidateQueries({ queryKey: CHECKLIST_KEY });
  return '';
}
