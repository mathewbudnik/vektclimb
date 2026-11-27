import { ApiError } from '../session';

/** Private mode: false hides your name from people outside your crew. */
export async function postPrivacy(showName: boolean): Promise<void> {
  const res = await fetch('/api/me/privacy', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ showName }),
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
    throw new ApiError(res.status, json.error ?? 'failed', json.field);
  }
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

/** GET /api/me/export, saved as the JSON file the server names. */
export async function downloadMyData(): Promise<void> {
  const res = await fetch('/api/me/export', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(String(res.status));
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'vekt-export.json';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
