// Previous and next through the list a problem was opened from. Pure.

type Pages = { items: { id: string }[]; nextCursor: string | null }[];

/**
 * The ids either side of `id` in the loaded pages. `needsMore` is true at the last loaded problem while the list has
 * another page. Null when `id` is not in the loaded pages.
 */
export function neighbours(pages: Pages, id: string): { prev: string | null; next: string | null; needsMore: boolean } | null {
  const ids = pages.flatMap((p) => p.items.map((i) => i.id));
  const at = ids.indexOf(id);
  if (at < 0) return null;
  const next = ids[at + 1] ?? null;
  return { prev: ids[at - 1] ?? null, next, needsMore: next === null && pages[pages.length - 1]?.nextCursor != null };
}

/** A problem's address, with the list it was opened from (`browseKey`) when there is one. */
export const problemHref = (id: string, listKey: string | null): string =>
  `/spray/problem/${encodeURIComponent(id)}${listKey ? `?list=${encodeURIComponent(listKey)}` : ''}`;

/** What the router is given for a link. Previous and Next replace the entry, so system Back leaves the list's problems in one step. */
export const navigateOptions = (href: string, opts?: { replace?: boolean }): { href: string; replace: boolean } => ({ href, replace: opts?.replace === true });
