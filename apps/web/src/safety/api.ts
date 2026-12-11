import { IMPORT_MAX_BYTES, type AdminAction, type AdminReports, type ImportList, type ImportPreview, type ImportResult, type Report, type ReportTarget } from '@vekt/shared';
import { ApiError } from '../session';
import { fileNameFrom } from './exportFile';

async function postPrivacyKey(body: { showName: boolean } | { privateAccount: boolean }): Promise<void> {
  const res = await fetch('/api/me/privacy', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
    throw new ApiError(res.status, json.error ?? 'failed', json.field);
  }
}

/** Private mode: false hides your name from people outside your crew. */
export const postPrivacy = (showName: boolean) => postPrivacyKey({ showName });

/** Private account: true cuts your climber page down to your name for everyone else. */
export const postPrivateAccount = (on: boolean) => postPrivacyKey({ privateAccount: on });

async function send(url: string, method: 'POST' | 'DELETE', body: unknown): Promise<void> {
  const res = await fetch(url, { method, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
    throw new ApiError(res.status, json.error ?? 'failed', json.field);
  }
}

// ---------- block and report ----------

export const BLOCKS_KEY = ['blocks'] as const;
export const MY_REPORTS_KEY = ['reports', 'mine'] as const;

export const blockPlayer = (userId: string) => send('/api/blocks', 'POST', { userId });
export const unblockPlayer = (userId: string) => send(`/api/blocks/${encodeURIComponent(userId)}`, 'DELETE', {});
export const postReport = (report: Report) => send('/api/reports', 'POST', report);

/** The players you blocked, with their names (yours to see, since you chose to block them). */
export async function fetchBlocks(): Promise<{ userId: string; displayName: string }[]> {
  const res = await fetch('/api/blocks', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/blocks → ${res.status}`);
  return ((await res.json()) as { blocked: { userId: string; displayName: string }[] }).blocked;
}

/** What you reported, by kind: each reads hidden for you at once ("A climber", "A crew", no FA name). */
/** A climb report hides nothing, and a comment or list is hidden server-side, so none of those is kept here. */
export type MyReportIds = Record<Exclude<ReportTarget, 'climb' | 'climb_comment' | 'list' | 'gym_post' | 'missing_climb' | 'spray_problem' | 'spray_comment' | 'spray_list'>, ReadonlySet<string>>;

export async function fetchMyReports(): Promise<MyReportIds> {
  const res = await fetch('/api/reports/mine', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/reports/mine → ${res.status}`);
  const { MyReportsSchema } = await import('@vekt/shared');
  const { items } = MyReportsSchema.parse(await res.json());
  const ids = (type: ReportTarget) => new Set(items.filter((i) => i.targetType === type).map((i) => i.targetId));
  return { player: ids('player'), crew: ids('crew'), fa: ids('fa'), comment: ids('comment'), clip: ids('clip') };
}

async function postEmpty(url: string): Promise<void> {
  const res = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{}' });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(res.status, json.error ?? 'failed');
  }
}

/** Deletes the account and signs out everywhere. Signing back in within 30 days can restore it. */
export const deleteAccount = () => postEmpty('/api/me/delete');

/** Undoes a delete within 30 days; ApiError `gone` (410) after that. */
export const restoreAccount = () => postEmpty('/api/me/restore');

/** GET path, saved as the file the server names. `capped` is the row limit when the server cut the file short. */
export async function saveDownload(path: string, fallbackName: string): Promise<{ capped: number | null }> {
  const res = await fetch(path, { credentials: 'same-origin' });
  if (res.status === 429) throw new Error('rate_limited');
  if (!res.ok) throw new Error(String(res.status));
  const header = res.headers.get('x-vekt-capped');
  const capped = header && Number.isFinite(Number(header)) ? Number(header) : null;
  const name = fileNameFrom(res.headers.get('content-disposition'), fallbackName);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return { capped };
}

export const downloadMyData = () => saveDownload('/api/me/export', 'vekt-export.json');
export const downloadMyClimbsCsv = () => saveDownload('/api/me/export/ascents.csv', 'vekt-ascents.csv');

// ---------- K24: import a past logbook ----------

export const IMPORTS_KEY = ['imports'] as const;

/** Every failure is `Error(code)` with the server's JSON body on `cause` (`bad_header` carries its message there). */
async function importFailure(res: Response): Promise<Error> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  const code = body?.error ?? (res.status === 413 ? 'too_large' : res.status === 429 ? 'rate_limited' : res.status === 403 ? 'suspended' : String(res.status));
  return new Error(code, { cause: body });
}

async function postCsv<T>(url: string, file: File): Promise<T> {
  if (file.size > IMPORT_MAX_BYTES) throw new Error('too_large');
  const res = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'text/csv' }, body: file });
  if (!res.ok) throw await importFailure(res);
  return (await res.json()) as T;
}

/** What the file would do. Writes nothing. */
export const previewImport = (file: File) => postCsv<ImportPreview>('/api/me/imports/preview', file);
/** Adds the file's climbs, all or none. */
export const commitImport = (file: File) => postCsv<ImportResult>('/api/me/imports', file);

export async function fetchImports(): Promise<ImportList['imports']> {
  const res = await fetch('/api/me/imports', { credentials: 'same-origin' });
  if (!res.ok) throw await importFailure(res);
  return ((await res.json()) as ImportList).imports;
}

export async function removeImport(id: string): Promise<void> {
  const res = await fetch(`/api/me/imports/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok) throw await importFailure(res);
}

// ---------- the owner's review page (/admin/reports) ----------

/** null when this account isn't on the owner list (the server answers 404, as for a page that doesn't exist). */
export async function fetchAdminReports(): Promise<AdminReports | null> {
  const res = await fetch('/api/admin/reports', { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`/api/admin/reports → ${res.status}`);
  const { AdminReportsSchema } = await import('@vekt/shared');
  return AdminReportsSchema.parse(await res.json());
}

export async function resolveReport(targetType: ReportTarget, targetId: string, action: AdminAction): Promise<void> {
  const res = await fetch('/api/admin/reports/resolve', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ targetType, targetId, action }),
  });
  if (!res.ok) throw new ApiError(res.status, 'failed');
}
