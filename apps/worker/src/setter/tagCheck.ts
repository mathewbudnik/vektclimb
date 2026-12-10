// A climb's tags are skill ids or the gym's own tag keys. New keys must be live tags at the gym; keys a climb
// already has stay (a retired tag, or an old key, doesn't stop the climb saving).
import { isBuiltinKey } from '@vekt/shared';
import { listTags } from './tags';

/** The first key in `next` that is neither a live gym tag nor already in `had`, or null. */
export async function checkTags(db: D1Database, gymId: string, next: string[], had: string[]): Promise<string | null> {
  // The 18 skills are always live at every gym, so only other keys need the gym's list.
  const fresh = next.filter((t) => !had.includes(t) && !isBuiltinKey(t));
  if (fresh.length === 0) return null;
  const live = new Set((await listTags(db, gymId)).filter((t) => !t.retired).map((t) => t.key));
  return fresh.find((t) => !live.has(t)) ?? null;
}
