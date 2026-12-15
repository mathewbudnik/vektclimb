// Map-first (owner 2026-12-14): which sheet an address opens over the map, and the pure maths of closing one.
// The table is the registry contract in README.md; the host (SheetHost.tsx) renders the sheet a path names.
import { DETENT_FRACTION, FLING_MS, detentOffset, type Detent } from '../design/sheetDetents';

export type SheetRoute =
  | { kind: 'you' }
  | { kind: 'profile'; userId?: string }
  | { kind: 'feed' }
  | { kind: 'projects'; list?: string }
  | { kind: 'inbox' }
  | { kind: 'settings' }
  | { kind: 'climb'; climbId: string }
  | { kind: 'session'; sessionId: string }
  | { kind: 'gym'; slug: string };

const ONE = new Map<string, SheetRoute>([
  ['you', { kind: 'you' }],
  ['profile', { kind: 'profile' }],
  ['feed', { kind: 'feed' }],
  ['projects', { kind: 'projects' }],
  ['lists', { kind: 'projects' }],
  ['inbox', { kind: 'inbox' }],
  ['settings', { kind: 'settings' }],
]);

const decode = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** The sheet a path opens over the map, or null for the bare map and for every page that is not a sheet. */
export function sheetOf(pathname: string): SheetRoute | null {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length === 1) return ONE.get(parts[0]!) ?? null;
  if (parts.length !== 2 || !parts[1]) return null;
  const id = decode(parts[1]);
  switch (parts[0]) {
    case 'climb':
      return { kind: 'climb', climbId: id };
    case 'climber':
      return { kind: 'profile', userId: id };
    case 'lists':
      return { kind: 'projects', list: id };
    case 'session':
      return { kind: 'session', sessionId: id };
    case 'gym':
      return { kind: 'gym', slug: id };
    case 'settings':
      // The Settings sheet opens on its Delete account page itself when it sees this address (wave-2 contract).
      return id === 'delete' ? { kind: 'settings' } : null;
    default:
      return null;
  }
}

/** One key per open sheet: a new key slides the old sheet out and the new one in. */
export function sheetKey(r: SheetRoute): string {
  switch (r.kind) {
    case 'profile':
      return r.userId ? `profile:${r.userId}` : 'profile';
    case 'projects':
      return r.list ? `projects:${r.list}` : 'projects';
    case 'climb':
      return `climb:${r.climbId}`;
    case 'session':
      return `session:${r.sessionId}`;
    case 'gym':
      return `gym:${r.slug}`;
    default:
      return r.kind;
  }
}

/** The router's place in the tab's history (TanStack keeps it in the history state), or null when it has none. */
export function historyIndex(state: unknown): number | null {
  const i = (state as { __TSR_index?: unknown } | null)?.__TSR_index;
  return typeof i === 'number' ? i : null;
}

/**
 * Closing a sheet goes back to the map's own history entry, so Back afterwards does not reopen the sheet: the number of
 * steps to go back, or null when the map's entry is not behind this one (then the sheet's entry becomes the map).
 */
export function stepsToMap(at: number | null, mapAt: number | null): number | null {
  return at !== null && mapAt !== null && at > mapAt ? at - mapAt : null;
}

/** How far below its smallest height a sheet must be dragged or flung, as a share of that height, to close. */
export const CLOSE_PAST = 0.4;

/**
 * A drag on a sheet's grabber that ends low enough closes it: started at `from`, moved `dy` px down, let go at `v` px
 * per ms (down is positive). The kit's sheet then springs to its smallest height and the host closes it from there.
 */
export function dragCloses(from: Detent, dy: number, v: number, vh: number): boolean {
  const at = Math.max(-12, detentOffset(from, vh) + dy) + v * FLING_MS;
  return at > detentOffset('small', vh) + vh * DETENT_FRACTION.small * CLOSE_PAST;
}
