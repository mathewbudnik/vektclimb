// Share a session (spec 2026-12-06-sessions-feed, call 8): the phone's share sheet where there is one, else copy the link.
// A cancelled share sheet is 'failed' and says nothing; the caller shows "Link copied" only for 'copied'.

export type ShareResult = 'shared' | 'copied' | 'failed';

export async function shareSession({ title, url }: { title: string; url: string }): Promise<ShareResult> {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share({ title, url });
      return 'shared';
    } catch {
      // AbortError (the climber closed the sheet) or a refusal: nothing to say.
      return 'failed';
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
