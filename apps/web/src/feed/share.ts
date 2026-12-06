// Share a session (spec 2026-12-06-sessions-feed, call 8): the phone's share sheet where there is one, else copy the link.
// A closed share sheet is 'cancelled' and says nothing; 'copied' says "Link copied"; 'failed' shows the link to copy by hand.

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

export async function shareSession({ title, url }: { title: string; url: string }): Promise<ShareResult> {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share({ title, url });
      return 'shared';
    } catch (err) {
      // The climber closed the sheet: nothing to say. A refusal falls through to copying.
      if (isAbort(err)) return 'cancelled';
    }
  }
  try {
    if (!nav?.clipboard) return 'failed';
    await nav.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** The session page's address, as the share sheet and the copied link carry it. */
export const sessionPath = (id: string) => `/session/${encodeURIComponent(id)}`;
