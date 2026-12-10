/** Which row of the climb page to open after a status change, as Plastic does: an unplaced climb moving past status 1 goes to Location, a finished one (status 5 and up) with no tags goes to Tags. */
export function afterStatus(c: { status: number; pin: unknown; tags: string[] }, next: number): 'location' | 'tags' | null {
  if (next > 1 && !c.pin) return 'location';
  if (next >= 5 && c.tags.length === 0) return 'tags';
  return null;
}
